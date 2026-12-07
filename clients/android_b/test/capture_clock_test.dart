import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:trazabilidad_android_b/capture_clock.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('org.trazabilidad/session-vault');

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null);
  });

  test('AndroidCaptureClock decodifica reloj monotónico válido', () async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
          expect(call.method, 'clock');
          return <String, dynamic>{
            'boot': 7,
            'elapsedMs': 123456,
            'process': 'proc-01',
          };
        });

    final stamp = await AndroidCaptureClock().now();
    expect(stamp.boot, 7);
    expect(stamp.elapsedMs, 123456);
    expect(stamp.process, 'proc-01');
  });

  test(
    'AndroidCaptureClock falla cerrado cuando el canal devuelve null',
    () async {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async => null);

      await expectLater(AndroidCaptureClock().now(), throwsStateError);
    },
  );
}
