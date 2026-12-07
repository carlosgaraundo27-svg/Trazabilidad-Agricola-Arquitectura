import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trazabilidad_android_b/main.dart';
import 'package:trazabilidad_android_b/session.dart';
import 'package:trazabilidad_android_b/transport.dart';

class _StubHttpHeaders implements HttpHeaders {
  final _values = <String, List<String>>{};
  @override
  ContentType? contentType;

  @override
  void set(String name, Object value, {bool preserveHeaderCase = false}) {
    _values[name.toLowerCase()] = [value.toString()];
  }

  @override
  String? value(String name) => _values[name.toLowerCase()]?.first;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StubHttpClientResponse extends Stream<List<int>>
    implements HttpClientResponse {
  @override
  final int statusCode;
  @override
  final List<Cookie> cookies;
  @override
  final HttpHeaders headers = _StubHttpHeaders();
  final List<int> _body;

  _StubHttpClientResponse({
    required this.statusCode,
    required this.cookies,
    String body = '{}',
  }) : _body = utf8.encode(body);

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) => Stream<List<int>>.fromIterable([_body]).listen(
    onData,
    onError: onError,
    onDone: onDone,
    cancelOnError: cancelOnError,
  );

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StubHttpClientRequest implements HttpClientRequest {
  @override
  bool followRedirects = true;
  @override
  final HttpHeaders headers = _StubHttpHeaders();
  @override
  final List<Cookie> cookies = <Cookie>[];
  final HttpClientResponse _response;

  _StubHttpClientRequest(this._response);

  @override
  void write(Object? object) {}

  @override
  Future<HttpClientResponse> close() async => _response;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StubHttpClient implements HttpClient {
  @override
  Duration? connectionTimeout;
  final HttpClientResponse Function(String method, Uri url) _responder;

  _StubHttpClient(this._responder);

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async =>
      _StubHttpClientRequest(_responder(method, url));

  @override
  void close({bool force = false}) {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StubHttpOverrides extends HttpOverrides {
  final HttpClientResponse Function(String method, Uri url) _responder;

  _StubHttpOverrides(this._responder);

  @override
  HttpClient createHttpClient(SecurityContext? context) =>
      _StubHttpClient(_responder);
}

Cookie _makeSessionCookie({
  String name = 'session',
  String value = 'opaque-token',
  bool secure = true,
  bool httpOnly = true,
  SameSite? sameSite = SameSite.strict,
  String? domain,
  String? path = '/api/v1',
  int? maxAge = 3600,
}) => Cookie(name, value)
  ..secure = secure
  ..httpOnly = httpOnly
  ..sameSite = sameSite
  ..domain = domain
  ..path = path
  ..maxAge = maxAge;

void main() {
  group('resolveApiOrigin (Debug vs Release fail-closed)', () {
    test('Debug permite fallback y origenes HTTP locales de desarrollo', () {
      expect(
        resolveApiOrigin('', releaseMode: false),
        Uri.parse('http://localhost:3000'),
      );
      for (final local in [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://10.0.2.2:3000',
      ]) {
        expect(
          resolveApiOrigin(local, releaseMode: false),
          Uri.parse(local),
          reason: local,
        );
      }
      expect(
        () => resolveApiOrigin('http://api.example.test', releaseMode: false),
        throwsArgumentError,
      );
    });

    test('Release falla cerrado sin API_ORIGIN (sin fallback a localhost)', () {
      for (final empty in ['', '   ']) {
        expect(
          () => resolveApiOrigin(empty, releaseMode: true),
          throwsStateError,
        );
      }
    });

    test('Release rechaza cualquier origen HTTP plano', () {
      for (final insecure in [
        'http://api.example.test',
        'http://api.example.test:3000',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://10.0.2.2:3000',
      ]) {
        expect(
          () => resolveApiOrigin(insecure, releaseMode: true),
          throwsArgumentError,
          reason: insecure,
        );
      }
    });

    test('Release rechaza localhost, *.localhost, loopback y direcciones locales incluso por HTTPS', () {
      for (final local in [
        'https://localhost',
        'https://localhost:3443',
        'https://LOCALHOST:3443',
        'https://api.localhost',
        'https://sub.app.localhost:8443',
        'https://127.0.0.1:3443',
        'https://127.0.1.1:3443',
        'https://127.255.255.254:3443',
        'https://10.0.2.2:3443',
        'https://0.0.0.0:3443',
        'https://[::1]:3443',
        'https://servidor.local',
      ]) {
        expect(
          () => resolveApiOrigin(local, releaseMode: true),
          throwsArgumentError,
          reason: local,
        );
      }
    });

    test('Release acepta un origen HTTPS publico valido', () {
      expect(
        resolveApiOrigin('https://traza.example.test', releaseMode: true),
        Uri.parse('https://traza.example.test'),
      );
      expect(
        resolveApiOrigin('https://traza.example.test:8443', releaseMode: true),
        Uri.parse('https://traza.example.test:8443'),
      );
    });

    test('Mensajes de error nunca exponen valores de entrada ni secretos', () {
      const secretUrl = 'http://usuario:supersecreto@api.example.test';
      expect(
        () => resolveApiOrigin(secretUrl, releaseMode: true),
        throwsA(
          isA<ArgumentError>().having(
            (e) => e.toString(),
            'message',
            allOf(isNot(contains('supersecreto')), isNot(contains('usuario'))),
          ),
        ),
      );
    });
  });

  group('Destination y Credential.fromCookie (Debug vs Release)', () {
    final now = DateTime.utc(2026, 12, 6);

    test(
      'Destination.isLocalHost distingue hosts locales/loopback de publicos',
      () {
        for (final localHost in [
          'localhost',
          'LOCALHOST',
          'api.localhost',
          'sub.app.localhost',
          '127.0.0.1',
          '127.0.1.1',
          '127.255.255.254',
          '10.0.2.2',
          '0.0.0.0',
          '::1',
          '[::1]',
          'nodo.local',
        ]) {
          expect(Destination.isLocalHost(localHost), isTrue, reason: localHost);
        }
        for (final publicHost in [
          'traza.example.test',
          'mylocalhost.example.test',
          'local.example.test',
        ]) {
          expect(
            Destination.isLocalHost(publicHost),
            isFalse,
            reason: publicHost,
          );
        }
      },
    );

    test(
      'Debug permite HTTP local y cookie sin Secure solo en hosts locales',
      () {
        final localOrigin = Uri.parse('http://localhost:3000');
        expect(
          Destination.isLocalHttp(localOrigin, releaseMode: false),
          isTrue,
        );
        final dest = Destination(localOrigin, releaseMode: false);
        expect(
          dest.allow(Uri.parse('http://localhost:3000/api/v1/auth/me')),
          isTrue,
        );
        expect(
          Credential.fromCookie(
            _makeSessionCookie(secure: false),
            localOrigin,
            now,
            releaseMode: false,
          ).origin,
          localOrigin,
        );
        // Aun en Debug, un origen HTTPS exige cookie Secure
        expect(
          () => Credential.fromCookie(
            _makeSessionCookie(secure: false),
            Uri.parse('https://traza.example.test'),
            now,
            releaseMode: false,
          ),
          throwsA(isA<SessionFailure>()),
        );
      },
    );

    test(
      'Release bloquea isLocalHttp, Destination local y cookies no seguras',
      () {
        final localOrigin = Uri.parse('http://localhost:3000');
        final remoteHttps = Uri.parse('https://traza.example.test');
        final localHttps = Uri.parse('https://localhost:3443');

        expect(
          Destination.isLocalHttp(localOrigin, releaseMode: true),
          isFalse,
        );
        expect(
          () => Destination(localOrigin, releaseMode: true),
          throwsArgumentError,
        );
        expect(
          () => Destination(localHttps, releaseMode: true),
          throwsArgumentError,
        );

        // Cookie sin Secure siempre rechazada en Release
        expect(
          () => Credential.fromCookie(
            _makeSessionCookie(secure: false),
            localOrigin,
            now,
            releaseMode: true,
          ),
          throwsA(isA<SessionFailure>()),
        );
        expect(
          () => Credential.fromCookie(
            _makeSessionCookie(secure: false),
            remoteHttps,
            now,
            releaseMode: true,
          ),
          throwsA(isA<SessionFailure>()),
        );
        // En Release tampoco se acepta cookie aunque tenga Secure si el origen es HTTP o local
        expect(
          () => Credential.fromCookie(
            _makeSessionCookie(secure: true),
            localOrigin,
            now,
            releaseMode: true,
          ),
          throwsA(isA<SessionFailure>()),
        );
        expect(
          () => Credential.fromCookie(
            _makeSessionCookie(secure: true),
            localHttps,
            now,
            releaseMode: true,
          ),
          throwsA(isA<SessionFailure>()),
        );

        // En Release un origen HTTPS publico con cookie Secure+HttpOnly+Strict funciona
        final cred = Credential.fromCookie(
          _makeSessionCookie(secure: true),
          remoteHttps,
          now,
          releaseMode: true,
        );
        expect(cred.origin, remoteHttps);
        final dest = Destination(remoteHttps, releaseMode: true);
        expect(
          dest.allow(Uri.parse('https://traza.example.test/api/v1/auth/me')),
          isTrue,
        );
        expect(
          dest.allow(Uri.parse('http://traza.example.test/api/v1/auth/me')),
          isFalse,
        );
      },
    );

    test('Credential.fromCookie en Release valida todos los atributos obligatorios de seguridad', () {
      final remoteHttps = Uri.parse('https://traza.example.test');
      final invalidCookies = <String, Cookie>{
        'sin Secure': _makeSessionCookie(secure: false),
        'sin HttpOnly': _makeSessionCookie(httpOnly: false),
        'SameSite.lax': _makeSessionCookie(sameSite: SameSite.lax),
        'SameSite.none': _makeSessionCookie(sameSite: SameSite.none),
        'sin SameSite': _makeSessionCookie(sameSite: null),
        'con Domain': _makeSessionCookie(domain: 'traza.example.test'),
        'path raiz': _makeSessionCookie(path: '/'),
        'path parcial': _makeSessionCookie(path: '/api'),
        'path nulo': _makeSessionCookie(path: null),
        'maxAge nulo': _makeSessionCookie(maxAge: null),
        'maxAge cero': _makeSessionCookie(maxAge: 0),
        'maxAge negativo': _makeSessionCookie(maxAge: -60),
        'maxAge excesivo': _makeSessionCookie(maxAge: 28801),
        'nombre invalido': _makeSessionCookie(name: 'sid'),
        'valor vacio': _makeSessionCookie(value: ''),
      };

      for (final entry in invalidCookies.entries) {
        expect(
          () => Credential.fromCookie(
            entry.value,
            remoteHttps,
            now,
            releaseMode: true,
          ),
          throwsA(
            isA<SessionFailure>().having(
              (e) => e.kind,
              'kind',
              Failure.protocol,
            ),
          ),
          reason: entry.key,
        );
      }

      final boundary = Credential.fromCookie(
        _makeSessionCookie(maxAge: 28800),
        remoteHttps,
        now,
        releaseMode: true,
      );
      expect(boundary.expires, now.add(const Duration(hours: 8)));
    });
  });

  group('HttpsSessionApi y flujo login() (propagacion Release vs Debug)', () {
    test('HttpsSessionApi propaga releaseMode: true al Destination y bloquea origenes locales/HTTP', () {
      for (final rejected in [
        'http://localhost:3000',
        'http://traza.example.test',
        'https://localhost:3443',
        'https://api.localhost:3443',
        'https://127.0.0.1:3443',
        'https://10.0.2.2:3443',
      ]) {
        expect(
          () => HttpsSessionApi(Uri.parse(rejected), releaseMode: true),
          throwsArgumentError,
          reason: rejected,
        );
      }

      final releaseApi = HttpsSessionApi(
        Uri.parse('https://traza.example.test'),
        releaseMode: true,
      );
      expect(releaseApi.destination.releaseMode, isTrue);

      final debugApi = HttpsSessionApi(
        Uri.parse('http://localhost:3000'),
        releaseMode: false,
      );
      expect(debugApi.destination.releaseMode, isFalse);
    });

    test('Flujo login() en Release conserva restricciones de cookies y solo acepta cookie segura', () async {
      final remoteHttps = Uri.parse('https://traza.example.test');
      final api = HttpsSessionApi(remoteHttps, releaseMode: true);

      final insecureCases = <String, Cookie>{
        'sin Secure': _makeSessionCookie(secure: false),
        'sin HttpOnly': _makeSessionCookie(httpOnly: false),
        'SameSite=Lax': _makeSessionCookie(sameSite: SameSite.lax),
        'con Domain': _makeSessionCookie(domain: 'traza.example.test'),
        'path invalido': _makeSessionCookie(path: '/'),
        'maxAge fuera de limite': _makeSessionCookie(maxAge: 28801),
      };

      for (final entry in insecureCases.entries) {
        await HttpOverrides.runZoned(
          () async {
            await expectLater(
              api.login('operador@example.test', 'clave-prueba'),
              throwsA(
                isA<SessionFailure>().having(
                  (e) => e.kind,
                  'kind',
                  Failure.protocol,
                ),
              ),
              reason: entry.key,
            );
          },
          createHttpClient: (_) => _StubHttpOverrides(
            (_, _) => _StubHttpClientResponse(
              statusCode: 200,
              cookies: [entry.value],
            ),
          ).createHttpClient(null),
        );
      }

      await HttpOverrides.runZoned(
        () async {
          final cred = await api.login('operador@example.test', 'clave-prueba');
          expect(cred.origin, remoteHttps);
          expect(cred.value, 'opaque-token');
        },
        createHttpClient: (_) => _StubHttpOverrides(
          (_, _) => _StubHttpClientResponse(
            statusCode: 200,
            cookies: [_makeSessionCookie()],
          ),
        ).createHttpClient(null),
      );
    });

    test('Flujo login() en Debug permite HTTP local sin Secure pero sigue exigiendo HttpOnly y SameSite=Strict', () async {
      final localHttp = Uri.parse('http://localhost:3000');
      final debugApi = HttpsSessionApi(localHttp, releaseMode: false);

      await HttpOverrides.runZoned(
        () async {
          final cred = await debugApi.login(
            'operador@example.test',
            'clave-prueba',
          );
          expect(cred.origin, localHttp);
        },
        createHttpClient: (_) => _StubHttpOverrides(
          (_, _) => _StubHttpClientResponse(
            statusCode: 200,
            cookies: [_makeSessionCookie(secure: false)],
          ),
        ).createHttpClient(null),
      );

      await HttpOverrides.runZoned(
        () async {
          await expectLater(
            debugApi.login('operador@example.test', 'clave-prueba'),
            throwsA(
              isA<SessionFailure>().having(
                (e) => e.kind,
                'kind',
                Failure.protocol,
              ),
            ),
          );
        },
        createHttpClient: (_) => _StubHttpOverrides(
          (_, _) => _StubHttpClientResponse(
            statusCode: 200,
            cookies: [_makeSessionCookie(secure: false, httpOnly: false)],
          ),
        ).createHttpClient(null),
      );
    });
  });

  group('Inicializacion de sesion (configuredSession y SessionApp)', () {
    test('configuredSession no puede omitir resolveApiOrigin ni propagacion releaseMode', () {
      expect(
        () => configuredSession(apiOrigin: '', releaseMode: true),
        throwsStateError,
      );
      expect(
        () => configuredSession(
          apiOrigin: 'http://localhost:3000',
          releaseMode: true,
        ),
        throwsArgumentError,
      );
      expect(
        () => configuredSession(
          apiOrigin: 'https://api.localhost',
          releaseMode: true,
        ),
        throwsArgumentError,
      );

      final configured = configuredSession(
        apiOrigin: 'https://traza.example.test',
        releaseMode: true,
      );
      addTearDown(configured.session.dispose);
      final api = configured.session.api as HttpsSessionApi;
      expect(api.destination.origin, Uri.parse('https://traza.example.test'));
      expect(api.destination.releaseMode, isTrue);
    });

    testWidgets(
      'SessionApp falla cerrado en UI cuando API_ORIGIN falta o es invalido en Release',
      (tester) async {
        await tester.pumpWidget(
          SessionApp(
            sessionFactory: () =>
                configuredSession(apiOrigin: '', releaseMode: true),
          ),
        );
        expect(
          find.text('Falta un origen HTTPS valido para esta instalacion.'),
          findsOneWidget,
        );
        expect(find.byKey(const Key('email')), findsNothing);
        expect(find.byKey(const Key('password')), findsNothing);
        expect(find.text('Iniciar sesion'), findsNothing);
      },
    );

    test(
      'Manifiestos Android bloquean backup y cleartext global y confinan HTTP local a debug',
      () {
        final mainManifest = File(
          'android/app/src/main/AndroidManifest.xml',
        ).readAsStringSync();
        final debugManifest = File(
          'android/app/src/debug/AndroidManifest.xml',
        ).readAsStringSync();
        final debugNetConfig = File(
          'android/app/src/debug/res/xml/network_security_config_debug.xml',
        ).readAsStringSync();

        expect(mainManifest, contains('android:allowBackup="false"'));
        expect(mainManifest, contains('android:usesCleartextTraffic="false"'));
        expect(mainManifest, isNot(contains('usesCleartextTraffic="true"')));
        expect(mainManifest, isNot(contains('network_security_config_debug')));

        expect(debugManifest, contains('android:allowBackup="false"'));
        expect(debugManifest, contains('android:usesCleartextTraffic="false"'));
        expect(debugManifest, isNot(contains('usesCleartextTraffic="true"')));
        expect(
          debugManifest,
          contains(
            'android:networkSecurityConfig="@xml/network_security_config_debug"',
          ),
        );

        expect(
          debugNetConfig,
          contains('<base-config cleartextTrafficPermitted="false" />'),
        );
        expect(
          debugNetConfig,
          contains('<domain includeSubdomains="false">10.0.2.2</domain>'),
        );
        expect(
          debugNetConfig,
          contains('<domain includeSubdomains="false">127.0.0.1</domain>'),
        );
        expect(
          debugNetConfig,
          contains('<domain includeSubdomains="false">localhost</domain>'),
        );
      },
    );
  });
}
