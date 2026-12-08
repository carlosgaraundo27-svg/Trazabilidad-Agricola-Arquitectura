# Continuidad — aceptación D de C en curso

**D10 completado con intervención manual del propietario:** confirmó reboot real manteniendo modo avión/USB; boot15→16. El harness Flutter quedó esperando VM discovery con logcat OEM cifrado HKS/HKE y se canceló sin atribuirle un aprobado. Se conservaron los mismos criterios en d_physical_cases.dart y se ejecutaron en sonda debug Android independiente del depurador, sin tocar logs/políticas/AV/SDK. Dos veredictos privados con runId único: offline conserva dfa528bd-ebd4-4b25-adf5-4441afada06b/mismo body/0 intentos y bloquea nueva confirmación por needsLogin; luego login HTTPS mismo dueño accepted/1, conteos independientes30→31. No navegador/reloj simulado. La sonda se reemplaza por APK debug normal conservado.

**D11 es ahora el siguiente paso manual, pendiente:** T0 definitivo2026-11-20T14:29:42.446Z (09:29:42.446 Lima), boot16/elapsed1439026ms. Límite2026-11-21T14:29:42.446Z (09:29:42.446 Lima). Desde el21/11 a las09:31 Lima, verificar offline con mismo usuario/boot/ancla y elapsed>=86400000; no habilitar reverse/login/logout/cambio de usuario/reinicio hasta terminar. Internet general restaurado a su estado anterior; reverse3043 retirado antes de abrir app normal para impedir revalidación. Borrador control756baf92-713c-4b50-a75a-2f060d1a6652 preservado. No aprobar24h por preparación. Si hay reboot o nueva validación online, ensayo interrumpido y nuevo T0, no resultado aprobado. D12 energía sigue pendiente/sin apagados bruscos. RF-03/DA01 implementación y D parcial, no completos.

[Matriz D vigente](incremento-D-matriz-android.md) prevalece sobre la preparación histórica inferior. Tras21/11 usar d_physical_probe.dart/D_PHASE=verify-24h-offline con D_RUN_ID único y leer d-probe-result.json privado mediante run-as, si VM discovery sigue bloqueado; comparte los mismos criterios del test ordinario y debe fallar si no transcurrió24h o cambió ancla/boot. Reinstalar app normal después, no dejar instalada la sonda. No hay proceso esperando24h.

**2026-11-20, D:** revisión de PR14/2f7064b confirmado, abierto/sin fusionar, tres checks aprobados y sin revisiones bloqueantes. Atomicidad/outbox/ACK, triggers inmutables, lease, replay, backoff/permisos/aislamiento revisados; evidencia C válida reutilizada. Cuatro S9382 secuenciales se conservan justificados. Corrección56a7fcb hace explícita la acción de login mismo dueño/permiso/asignación/reintento sin cambiar ID/body ni política.

[Matriz D](incremento-D-matriz-android.md): D03 force-stop con pendientes aprobado en HONOR/app normal+SQLite readonly y reapertura en proceso nuevo (pending/0, mismo hash, conteos25 sin cambio). D04 force-stop real esperando respuesta después del commit aprobado: SQLite in_flight/1/sin ACK, replay accepted/2, conteos25→27 en las4 tablas sin extra. D08 worker real seis503 en63,737859s/mismo hash/pausa durable; D09 otro proceso, manual intento7, misma identidad/body y conteos27→28. D06 UI401/403 y recuperación originales aprobada10s. No repetir toda la suite; un nuevo test Dart de acciones y dos unitarios del inyector aprobados, analyze sin incidencias.

**Preparación D10 histórica (ya ejecutada arriba):** dfa528bd-ebd4-4b25-adf5-4441afada06b/37.125kg/0 intentos, boot15, app debug normal offline, modo avión/reverse retirado. Evidencia anterior a reboot y SQLite/JSON/hash privados en .local/incremento-D, no publicar. Solicitud manual enviada y después confirmada por el propietario. No repetir reboot. Borrador control42.001kg conservado para D11.

**Ancla D11 anterior, invalidada por D10:**2026-11-20T13:58:52.556Z/boot15 se conserva solo como antecedente. El T0 vigente de14:29:42.446Z/boot16 está arriba y en d-24h.json; no usar el límite anterior ni presentar el bloqueo por reboot como24h transcurridas.

Fixture C único PID actual en .local/incremento-D/backend.pid, puerto3043/base ficticia existente001–008. Barreras hold-response/fail-six y conteos independientes solo en fixture protegido loopback; API producción/DDL/OpenAPI sin cambios. Demo001–007, SDK/AV/CSV intactos, sin nuevas copias/D:. Las fases nativas usan .local/incremento-D/run-phase.ps1 desde clients/android_b; app normal conservada app-D-normal.apk se reinstala solo después del harness. Consultar estado Git al continuar; cambios D se publican en #14, sin fusionarlo.

## Corte anterior C conservado

# Continuidad — C implementado y en revisión

**Retoma2026-11-20:** [PR14](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/14) abierto/sin fusionar.5fb8e09 tuvo verify/Compose aprobados y Sonar fallido exclusivamente por duplicación nueva5,5%>3%:19 líneas del cargador config de fixtures B/C. Corrección limitada: helper compartido, creación exclusiva y archivos inválidos conservados; dos regresiones Node aprobadas, configs reales B/C idénticas byte a byte, c_sync_test.dart otra vez aprobado en HONOR. Cuatro S7723 corregidos; cuatro S9382 menores mantienen ejecución secuencial justificada (rutas antes de escritura y semillas de una conexión transaccional/FK), sin silenciarlos o tocar gate. Checks exactos de la nueva cabeza se registran en el PR y LEER_PRIMERO.

Reanálisis8def2f8 confirmó duplicación0,0%, gate aprobado y4 S7723 CLOSED/FIXED;4 S9382 siguen OPEN. Import writeFile sobrante eliminado tras ese análisis (S1128), sin alterar lógica; comprobar la cabeza posterior por SHA. APK debug normal instalado de nuevo únicamente para sustituir el APK de integration_test; app abierta y sesión validada online verificadas, pendientes/conflictos ficticios conservados. Su código Android es idéntico al publicado5fb8e09. Evidencia privada app-normal-retoma.json/png y logs del fixture en .local/incremento-C; no publicarlos.

Al retomar no había servicios B/C ni puertos3042/3043; la sesión antigua desapareció y -1 no trae un stack Node. No afirmar causa interna: falta log del cierre durante interrupción. Una sola instancia C reiniciada sobre la base/config existentes3043 con stdout/stderr privados limpios; B no se inicia. HONOR reconectado/ADB autorizado y reverse3043 restablecido. Demo001–007, SDK/AV y datos previos conservados. App debug normal conservada para reinstalar únicamente después del APK de integración; no repetir SDK/instalaciones ni pruebas ajenas. [Detalle, evidencia y límites](incremento-C-android.md).

2026-11-19, Lima. Rama feat/offline-captura-outbox-sync, base main0ed299ffa31cd4666e556db38762df7bd313c4bb. #12→#11→#13 integrados por merge320e8bc→e305239→0ed299f conservando commits; verify/Compose/Sonar aprobados después de cada merge. [Main final verify/Compose](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/actions/runs/44665664490), [Sonar](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/runs/136054574277). Sonar main134 CODE_SMELL,0 BUG/VULNERABILITY; S4036 cerrado; nueve ROP/tres literales Docker/nueve críticos DDL y deuda heredada continúan, gate no los resuelve.

PR9 d478986 reconciliado y en borrador, decisiones útiles preservadas, sus tres checks aprobados. B implementado/pruebas HONOR en PR13, sin atribuirlas al PR9 documental.

C implementa O1–O10 aprobados: catálogo mínimo asignado, drafts/UUID, confirmación/outbox SQLite atómicas, body/ID/recibo inmutables, worker manual/foreground único, retry durable/replay y aislamiento. O5 explícito24h y bloqueo tras reboot sin validar; O8 inicial+5 con2/4/8/16/30s+jitter0–20%,Retry-After íntegro, pausa sin borrar y manual mismo ID/cuerpo/historial. [Contrato](../03-diseno-de-software/13-incremento-C-captura-offline.md), [evidencia y guía](incremento-C-android.md), OpenAPI/C4/matriz actualizados. Cambios de código principales201072a y29fd71e; corrección lifecycle6a0fb89. No fusionar C. Los checks finales corresponden al SHA publicado del PR, no a los de main/B.

Pruebas:23 Dart/Widget,34 Node unitarias,9 fases/casos C nativos y6 regresiones B afectados aprobados en HONOR físico. Incluye modo avión verificado y reverse3043 retirado, UI create/edit/confirm, procesos distintos aún offline y aceptación única al reconectar; corte real postcommit y otro proceso con replay sin duplicación;409,401,403/404, usuarios de distinta/misma organización; SQLitev1→v2, rollback por trigger y Retry-After25h durable. flutter analyze sin avisos al cierre; APK debug normal para prueba local, no distribución release. Resultados/fallos previos/límites detallados en evidencia: no reinicio físico del SO/24h reales/pérdida de clave/energía/SLA. La barrera multiconexión A no se acredita con PGlite:8 subcasos locales y detención por límite del adaptador, suite completa en CI PostgreSQL18 sin debilitarla.

Backend C existente HTTPS3043/PGlite privada .local/android-c-fixture/android_c_dev_20261120, ficticios001–008; usuario campo-c@example.test, contraseña solo credenciales.txt privado. Backend B3042 conservado. Verificar proceso/puerto antes de iniciar otro. Demo001–007 intacta, sin respaldo/recuperación/instalación repetidos ni nuevas copias/D:. SQLite2 es local/aditivo, servidor001–008 publicado intacto. SDK independiente verificado, señalado/AV/cuarentena intactos. CSV Kaspersky ya analizado; único paso manual del incidente: presentar borrador privado al soporte y guardar caso/dictamen.

Siguiente paso: revisar el PR C y probar la captura con la guía enlazada, sin fusionarlo. Los checks por SHA y URL final se registran en el PR y LEER_PRIMERO.md para evitar atribuir resultados históricos a una cabeza posterior.

## Cortes históricos conservados (no sustituyen este estado)

# Continuidad — Inventario, Reserva, Despacho y Entrega

**Reconciliación documental PR9:** main0ed299f conserva #11/#12/#13 por merge; B implementado/probado en PR13, sin código cliente añadido por este borrador. Se preservan los [contratos originales de B](../03-diseno-de-software/11-contratos-incremento-B.md) y el [corte de integración A](integracion-inventario-offline-A.md). Originales íntegros en6e1642b; no repetir recuperación, exportación CSV o instalaciones. O5/O8 de C ya aprobados expresamente por el propietario; C se desarrolla aparte. Este PR permanece en borrador.

## Corte vigente — main consolidado y B preparado para integrar

2026-11-19, Lima. PR12 integrado en320e8bc y PR11 en e305239, conservando commits. Los tres checks de main320e8bc y de ROP5e1df50 aprobaron antes del segundo merge; verificar los posteriores de main e305239. B/#13 partía de f4eaa1a (referencia esperada confirmada) y se actualiza con ambos merges sin cambiar su núcleo Dart/Kotlin. Conflictos solo documentales resueltos conservando decisiones/históricos. Publicar cabeza actualizada, comprobar checks y luego integrar #13 por merge si no hay bloqueos. PR9 sigue borrador documental a reconciliar; no inferir implementación móvil desde su diff.

B implementado/probado en HONOR Android16/API36: nueve casos nativos de aceptación+uno preparatorio, diez unitarias, análisis/APK debug y compilación release ofuscada;17 avisos de su cabeza inicial CLOSED/FIXED. SDK independiente verificado, sin reinstalar ni ejecutar el señalado. Sin atribuir cobertura a toda NA/SB; límites de restauración/clave física/DWARF/firma release conservados.

C aprobado para rama propia: O1/O2/O3/O4/O6/O7/O9/O10 por el alcance y A/B. O5/O8 aprobados expresamente por el propietario:24h desde identidad+catálogo completos, distinto de cookie8h, bloquear confirmaciones tras reboot sin revalidar; inicial+cinco reintentos2/4/8/16/30s+jitter0–20%/Retry-After mayor íntegro, contador/plazos durables y pausa sin borrar. Mantener ID/cuerpo tras incertidumbre y aislar dueño. Solo primer plano; no aprobación docente/agrícola, PWA/iOS, nuevas reglas, sustitutos o corrección de hechos aceptados.

Avisos pendientes conservados: nueve ROP CODE_SMELL, tres S7780 de rutas Docker, nueve críticos DDL/deuda heredada. Consultar Sonar main para el cierre real S4036, sin confundir gate con cero avisos. Demo001–007 intacta, sin SQL/reinicio/aplicar008; C usará datos ficticios aislados. CSV ya exportado/analizado, soporte pendiente de presentación/dictamen; no tocar antivirus/cuarentena ni SDK señalado. Los cortes inferiores son históricos.



### Cortes históricos reconciliados

## Estado vigente — B probado en Android físico, 2026-11-19

Rama activa **feat/android-sesion-sqlite**, base main **18d57e9**. [B: implementación, pruebas y límites](incremento-B-android.md), [SDK independiente](sdk-android-independiente.md). Sesión nativa y SQLite privados implementados; nueve casos de aceptación Android y uno de preparación aprobados, diez unitarias/análisis/APK aprobados. Puertos locales confirmación/ACK de B implementados y probados; no se afirma C/interfaz de captura/replay ni toda la matriz NA/SB. PR9 sigue borrador documental. [PR13 de B](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/13) abierto sin fusionar. Base de codigo db913b6; Sonar inicial rechazo17 hallazgos, corregidos sin suprimir ni bajar el gate (R8/firma release y generacion PFX, ademas de plantilla/auxiliares). Release ofuscada compila sin firma debug; aviso DWARF y limites documentados. Comprobar checks de la cabeza posterior; no usar como resultado actual el fallo de db913b6.

**ROP/#11** abierto/listo para revisar, sin fusionar, **5f738c8**.28962fe revisado sin defecto funcional nuevo; siete pruebas enfocadas aprobadas y nueve CODE_SMELL conservados/documentados. Verify/Compose/Sonar aprobados de5f738c8. El cuerpo del PR ya señala que el CSV está exportado y que el servicio local3041 no se afirma activo.

**Vulnerabilidad main**: S4036, scripts/verify-compose.js:27, Docker seleccionado por PATH; exposición local/CI, no endpoint ROP. Corrección separada [PR12](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/12), **eeaa763**, verify/Compose/Sonar aprobados,31 unitarias y mutación detectada. Ruta canónica fija + propietario/permisos Linux o firma/ACL Windows; sin PATH/fallback. Main sigue **18d57e9**,123 avisos/una vulnerabilidad hasta integración autorizada y reanálisis. Tres S7780 menores nuevos en literales de ruta del PR12 siguen pendientes; no se silencian. Nueve críticos DDL y deuda restante continúan; no reescribir migraciones.

**Incidente anterior** pendiente de soporte: CSV ya exportado/analizado, borrador privado actualizado con nueva instalación/análisis y anterior conservado. No se envió nada, ejecutó el SDK señalado o cambió antivirus. Nuevo SDK oficial independiente analizado antes de ejecutarse; análisis negativos/checksums no son dictamen del incidente anterior. Siguiente paso manual: presentar el caso privado al soporte y conservar identificador/respuesta, no exportar otra vez.

Demo001–007 intacta. Solo backend B HTTPS3042/PGlite nueva001–008, datos ficticios; ni demo.env ni Docker/respaldos/recuperación se repitieron. Sin traslado D: o copia nueva del repositorio. Revisar procesos existentes antes de arrancar otro backend.

## Histórico — los cortes siguientes no sustituyen el estado vigente
## Estado vigente — consolidación autorizada y decisiones C

2026-11-19, Lima. #12 integrado por merge conservando eeaa763 en main320e8bc; verify/Sonar aprobados y Compose en comprobación. Rama de trabajo feat/reporte-operativo-rop01 actualizada con ese main, conservando ambos historiales; único conflicto documental reconciliado sin descartar decisiones. No hay cambios del comportamiento ROP: se conserva su revisión de permisos/precisión/fechas/cursor/duplicados. Comprobar los checks de su cabeza actualizada antes de integrar #11.

#13/B permanece publicado en f4eaa1a con nueve casos nativos de aceptación+uno preparatorio y diez unitarias, gates aprobados. No atribuirle ausencia de implementación por los cortes históricos inferiores. Se integrará después de #11 si su diff actualizado y checks no tienen bloqueos; PR9 documental se reconciliará conservando decisiones.

C autorizado en rama propia posterior: O1/O2/O3/O4/O6/O7/O9/O10 aprobados por el alcance explícito actual y A/B; O5 y O8 aprobados expresamente en las respuestas del propietario de esta sesión:24h desde validación online+catálogo, bloqueo de nuevas confirmaciones tras reboot sin revalidación, cookie8h independiente; inicial+cinco reintentos2/4/8/16/30s con jitter0–20%, Retry-After mayor íntegro, pausa durable sin borrar. No se infiere aprobación docente/agrícola ni se habilita segundo plano/corrección de hechos sincronizados/exportación de datos.

Avisos conocidos: ROP9 CODE_SMELL, seguridad3 S7780 menores/nueve críticos DDL y deuda heredada siguen documentados. Consultar reanálisis de main para el cierre real S4036; gate no demuestra cero avisos. Demo001–007 intacta; C usará backend/base ficticios aislados. SDK oficial independiente ya verificado, sin reinstalar; SDK señalado/cuarentena/antivirus intactos. CSV ya analizado; caso de soporte pendiente de presentación, no exportación.


## Cortes históricos reconciliados de ROP y seguridad

## Estado vigente — cierre #10 y ROP-01, 2026-11-19

Único repositorio activo en C:, rama **feat/reporte-operativo-rop01**, basada en main **18d57e9**. #10 integrado por autorización posterior del propietario conservando los cinco commits hasta907cd26; sin bypass o force push. Verify/Compose/Sonar de main aprobaron. [Cierre y cinco CLOSED/FIXED](diagnostico-sonar-main-20261119.md):128→123 abiertos,122 CODE_SMELL y1 VULNERABILITY;93 heredados,20 Inventario,10 A. Pendientes PATH de Docker/nueve críticos DDL y resto del inventario; no resueltos por el gate.

**ROP-01 publicado en [PR #11](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/11), abierto y sin fusionar:** [contrato completado antes del código](../03-diseno-de-software/12-primer-reporte-operativo.md), [implementación y recorrido manual](reporte-operativo-rop01.md). API y pantalla sobre concesión shipment:read, sesión/organización/centro revalidados, una fila por despacho, kg/textos exactos, fechas/duración UTC, filtros de salida/estado/lote y cursor estable. Sin totales, datos personales de transporte, QR, ETL/datamart o mutación de historia. Check/OpenAPI/formato/build,30 unitarias,5 resultados de integración ROP aislada y E2E Chrome con estados/filtros/teclado/320–1440 aprobados localmente; el SHA publicado debe verificar CI propio y registrar los enlaces en el PR. No atribuir checks antiguos a una cabeza nueva.

**Prueba manual aislada prevista:** http://127.0.0.1:3041, inventario@example.test, credencial solo en .local/rop01-manual/credenciales.txt. Confirmar health antes de afirmar disponible. Base PGlite nueva/privada001–008, cuatro despachos ficticios, sin demo.env, DB demo001–007 o puerto3026. No repetir respaldo/recuperación, instalaciones o migración a D:; no se crean copias del repositorio.

**B permanece pendiente, #9 abierto/en borrador y solo documental.** Borrador de soporte intacto y no enviado en .local/sonar-reportes-20261119/BORRADOR-SOPORTE-KASPERSKY.md. Exportación y análisis del CSV ya cumplidos, con evidencia privada preservada. Pendiente actual: presentar el caso al soporte Kaspersky y conservar identificador/dictamen; no volver a exportar el CSV. No ejecutar/restaurar SDK o cambiar antivirus. ROP web no valida Android.

## Histórico — diagnóstico Sonar, incidente Dart y reporte propuesto, 2026-11-19
## Estado vigente — revisión ROP y vulnerabilidad separada, 2026-11-19

Rama activa **fix/docker-ejecutable-confiable**, desde main18d57e9. [Corrección S4036](correccion-docker-path.md): resolver Docker por ruta fija/canónica y verificación de permisos, sin PATH/fallback.31 unitarias/check/formato locales aprobados; publicar como PR separado de ROP y comprobar su SHA. Main conserva123 avisos/una vulnerabilidad hasta integración autorizada y reanálisis, no se silencian hallazgos ni cambia el gate.

**ROP-01/#11** permanece abierto y sin fusionar. Referencia28962fe revisada: sin defecto funcional/seguridad nuevo;7 pruebas enfocadas aprobadas. Actualización documental5f738c8 conserva la lógica y corrige el pendiente Kaspersky; verify/Compose/Sonar de esa cabeza aprobados. Sus9 CODE_SMELL siguen documentados (8 await secuenciales del fixture y foco de tabla desplazable). [Revisión en su propia rama](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/blob/5f738c8/docs/05-sprint01/revision-rop01.md).

**CSV ya exportado y analizado:** original/copia privada y borrador para soporte conservados fuera de Git. El pendiente del incidente es **presentar el caso al soporte** y conservar identificador/dictamen. No volver a pedir exportación. No se publica contenido, rutas o hashes del informe privado.

**SDK independiente autorizado:** Flutter estable3.50.0/revisiónab291203 del catálogo oficial actual, ZIP SHA-256 verificado en carpeta de herramientas separada del proyecto y del SDK señalado. Misma revisión registrada en el incidente: no implica falso positivo o resolución. Kaspersky actualizado informa análisis ZIP terminado sin detecciones, con5 objetos protegidos por contraseña como límite. Instalación/inspección/análisis posteriores aún deben quedar verificados antes de ejecutar; B y pruebas Android pendientes, sin avance a C. Ver estado final del procedimiento privado y entrega antes de asumir herramientas habilitadas.

No se ejecutó Docker local, SDK señalado, restauración de cuarentena, modificación de políticas/exclusiones, demo001–007 o nuevas copias del repositorio. El servidor de desarrollo ROP se detuvo de forma identificada antes de cambiar de rama; no afirmar3041 activo desde esta rama de seguridad.

## Histórico — cierre #10 y ROP-01

## Estado vigente — diagnóstico Sonar, incidente Dart y reporte propuesto, 2026-11-19

La primera publicación de #10 (81b1482) aprobó verify/Compose/Sonar, pero dejó S2699 sobre la prueba hija: se añadió aserción explícita sin debilitar el timeout ni la validación. El detalle está en el diagnóstico; el estado final depende de los checks de la nueva cabeza, enlazados en #10.

Carpeta activa única en C:, rama fix/sonar-ci-y-enlaces desde main6f0294d. PR #7/#8 ya integrados; no se repitieron merges, recuperación o respaldo. Main mantiene verify/Compose/Sonar aprobados. #9 sigue abierto/en borrador en6e1642b y contiene la preparación documental de B, sin cliente ni validación Android. Su continuidad/matriz más reciente se revisó desde ese commit; esta rama de corrección parte de main y no incorpora por accidente el borrador #9.

**Sonar128:** [diagnóstico e inventario por regla/archivo/impacto](diagnostico-sonar-main-20261119.md). API devuelve144 registros:128 abiertos/16 FIXED. Los128 son98 heredados,20 del incremento Inventario y10 de A/herramientas;123 CODE_SMELL y5 VULNERABILITY,0 BUG abiertos. No REOPENED actual; reaperturas pasadas indeterminadas porque144 respuestas de historial públicas están vacías. No confundir totales de main con delta del PR ni inventar transiciones. Nueve críticos DDL siguen abiertos; no se reescribieron migraciones ni se aceptaron issues o cambiaron gates.

**Corrección publicada:** [PR #10](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/10), abierto para revisión y sin fusionar, base main. Commits fe65b30 (CLI local de Playwright 1.65.0 en dos pasos CI, cuatro avisos de seguridad) y c0936d2 (recorrido lineal de enlaces tras reproducir timeout con 200000 corchetes); diagnóstico documental en 0244a18. Las 28 unitarias, check y formato locales están aprobados. Los checks de la cabeza final se registran en el PR; consultar su SHA actual, sin trasladar el resultado de una cabeza anterior. Pendiente PATH de docker, de menor impacto, y el resto documentado. Main conserva sus 128 avisos mientras #10 permanezca sin fusionar. Antes del push se revisaron archivos privados y candidatos a secretos; .local, dumps y el paquete privado de soporte quedaron excluidos.

**Android:** [evidencia y candidato oficial](incidente-dart-y-alternativa.md). B sigue bloqueado. Borrador privado para soporte en .local/sonar-reportes-20261119/BORRADOR-SOPORTE-KASPERSKY.md, sin envío. ZIP Dart anterior rehash coincide; hash del ejecutable/evento/fecha exacta no disponibles. Candidato Flutter3.47.9/Dart3.13.7 con metadatos oficiales/engine distinto, HEAD200 y SHA esperado; no descargado/escaneado/ejecutado ni declarado limpio. No checksum como prueba de seguridad. Instrucción histórica cerrada: CSV ya exportado y analizado; pendiente presentar el caso al soporte; no restaurar cuarentena o cambiar protecciones.

**Reportes:** [ROP-01 propuesto](../03-diseno-de-software/12-primer-reporte-operativo.md): salidas/entregas por centro para encargado logístico con shipment:read, cantidades exactas y duración de hechos concluidos. Lectura operativa, no ETL/Datamart ni RF-12 completo. Sin fórmulas agrícolas, liquidaciones o reglas no acordadas implementadas.

Demo001–007 sin SQL, login, migrate/seed o reinicios. Sin ejecución SDK/antivirus alterado, D: o copias completas. Los bloques inferiores son históricos; las prohibiciones antiguas de merge no deshacen las integraciones ya autorizadas.

## Histórico — CHECK equivalente y restauración revalidada, 2026-11-19

Continuar en la única carpeta activa, rama feat/offline-servidor-recibos. Base publicada de esta revisión ce9c3f6; los commits nuevos de herramientas/recomendaciones/documentación avanzan A conservando su historia, sin mover Inventario de dd18ced ni fusionar PR. Origin sigue siendo el bundle privado: publicar solo hacia la URL GitHub explícita. HEAD final con git rev-parse HEAD; verificar los checks de ese SHA, sin trasladar el verde de ce9c3f6.

**Endurecimiento posterior:** Sonar de f18867c rechazó rutas/argumentos CLI de las herramientas nuevas. Se corrigieron con alcance .local, rechazo de enlaces/traversal y validación de identificadores junto al proceso; doce regresiones Python aprobadas. Nueva revalidación exit0 en .local/publicacion-20261119/revalidacion-1795106883086.json, sin mutaciones. No se debilitó el gate ni se aceptaron avisos para volver a verde; comprobar checks del commit que incorpora el endurecimiento.

El análisis de c53a7d5 confirmó resueltas las rutas y Session, pero exigió cerrar también los switches/SQL de run. Se reemplazó el reenvío genérico por reconstrucción desde una gramática fija por herramienta: sin flags de salida arbitrarios, SQLCLI libre, plantillas externas o snapshots malformados. Catorce regresiones Python cubren comandos válidos e inyección real; el fallo histórico se conserva y se verifica el SHA posterior, sin asumir verde.

**Prioridad datos resuelta en su alcance:** [definiciones completas, versiones, pruebas y límites](revision-respaldo-check.md). El CHECK numérico original/restaurado solo difiere en agrupación AND. PostgreSQL18.6 aislado:80 inserciones y27 casos ternarios equivalentes; un límite realmente cambiado se detecta. Comparador versionado permite únicamente las dos cadenas exactas para esa restricción/metadatos, sin omitir otros CHECK o diferencias. Nueve regresiones Python y CLI no-cero ante discrepancia; guardas de fallo e imagen oficial obligatorias. El helper privado anterior delega en la versión corregida, sin ejecutar un nuevo Docker/dump/restore.

**Evidencia nueva:** .local/publicacion-20261119/revalidacion-1795106369563.json, status restored_snapshot_verified, rawMatchesSnapshot=false, matchesSnapshot=true, foreignKeysValid=true,001–007, exit0. Capturada de ambas bases vivas en READ ONLY, UTF8 y visibilidad completa; filas/hashes/migraciones/FK de origen siguen iguales al snapshot conservado y dump SHA/tamaño coinciden. La primera comparación también rechazó el carácter U+FFFD en el CHECK de unidad del reporte antiguo; fallo conservado. El catálogo original/restaurado usa°C idéntico; no se añadió excepción Unicode. Los tres reportes/dumps viejos quedan intactos, incluido el éxito inconsistente. Datos de restauración comprobados; propietarios/ACL y procedencia de imagen antigua no acreditados por esa validación. No llamar completa una certificación que incluya esos ámbitos.

**Revisión #8:** [identidad, permiso antes del replay, inmutabilidad, concurrencia, conflictos y UoW](revision-offline-A.md). Quince resultados propios de A aprobados en DB nueva y26 unitarias generales. Dos recomendaciones de dígitos atendidas con `\d` equivalente, manteniendo `[1-9]` y precisión. Consultar Sonar del SHA final antes de declarar cerradas las anotaciones. Veinte avisos/nueve críticos DDL de #7 siguen abiertos. [PR #7](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/7) y [#8](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/8) se mantienen abiertos y sin fusionar; checks y SHA final se registran en la entrega y descripción del PR tras publicar.

Demo sin mutaciones: solo lecturas en transacciones read-only para la revalidación; pruebas y DDL en bases nuevas. Sin SDK, antivirus, D: o copias nuevas. [B diseñado, aún no implementado](preparacion-offline-B.md); incidente pendiente del dictamen del proveedor. Los bloques siguientes son históricos.

## Histórico — publicación confirmada y preparación B, 2026-11-19

Único repositorio activo: RECUPERADO_20261117_213508/repos/repo-inventario. Rama feat/offline-servidor-recibos; HEAD ce9c3f68f43e435d0dc44c0e4f8f8148b54d54fc. Esta revisión actualiza documentación local sin cambiar de rama ni alterar los SHA publicados. Origin sigue siendo el bundle privado; referencias GitHub comprobadas por API, no por refs/remotes/origin del respaldo. El índice LEER_PRIMERO.md es el corte anterior y enlaza aquí; este bloque sustituye su estado de publicación pendiente.

**Publicados y verificados:** [PR #7](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/7), cabeza dd18ceddd185d72e32db7c5047e53bd5369434b7, base main47d827c; [PR #8 de A](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/8), creado sin duplicación, cabeza ce9c3f6, base feat/inventario-despacho-entrega en dd18ced. Ambos abiertos, sin fusionar. Diff remoto de A:4 commits/25 archivos propios; no008 ni código sync en Inventario. Pruebas/servidor/contratos A y su documentación están separados de #7.

**Checks actuales por SHA:** verify/Compose/Sonar aprobados en ambos. El audit fallido de22c6e4f queda histórico. [Enlaces de los seis checks y avisos Sonar](publicacion-inventario-offline-A.md): #7 mantiene20 issues/0 aceptados, incluidos nueve críticos DDL; #8 informa dos recomendaciones nuevas sobre `[0-9]` frente a `\d`, abiertas y documentadas, no resueltas por aprobar el gate. No se rebajaron pruebas, gates, perfiles o exclusiones; no hubo fallo real actual de CI que corregir.

**Respaldo encontrado, no aceptado:** tres reportes en .local/reactivacion-C-20261118/datos-logicos_* del19nov. Dumps y SHA/tamaños comprobados offline, FK sin huérfanos y migraciones001–007. En todos matchesSnapshot=false por una única diferencia de agrupación AND en la definición de un CHECK de temperatura. El último status restored_and_verified contradice esa comparación: helper local tenía comentado el raise y sobreescribía el fallo con éxito. Se preservó el helper modificado y se restauró su guarda original, con regresión offline; reportes y dumps intactos. No repetir respaldo ni declarar completo. Próximo paso: dictamen de comparación semántica explícita de esa restricción con evidencia existente, sin alterar los campos crudos. Propietarios/ACL no verificados.

**B preparado, no implementado:** [contrato de sesión/vault/SQLite y NA-01–08/SB-01–06](preparacion-offline-B.md). Node24.16 y Python3.12.10 firmados válidos, SQLite stdlib3.49.1; Java26.0.1 firmado pero compatibilidad Android no probada. Flutter/Dart/adb/emulator ausentes de PATH; rutas habituales Android Studio/SDK ausentes. No ejecutar el SDK señalado. Exportación del evento ya cumplida; paso actual del propietario: presentar el caso con detección/origen al soporte; registrar dictamen antes de herramientas nuevas verificadas y smoke real Android. No restaurar cuarentena/excluir archivos ni cambiar antivirus. Diseño/contratos avanzan sin SDK; C/D siguen pendientes.

Demo001–007 intacta, sin SQL, login, seeds, migraciones, reinicios o procedimientos Docker nuevos. No mover a D:, crear clones ni fusionar PR. [Informe detallado de esta revisión](publicacion-inventario-offline-A.md). Las secciones siguientes se conservan como historia, no como estado actual.

## Histórico — espacio de trabajo identificado, 2026-11-19

**Única carpeta para abrir en Codex:** `C:\Users\leona\Documents\Proyect_Final_Arquitectura\RECUPERADO_20261117_213508\repos\repo-inventario`. Es un repositorio independiente: `.git` directorio, git-dir=common-dir propio, sin commondir externo/alternates. El workspace padre no tiene Git. Su `LEER_PRIMERO.md` es el índice local de carpetas y enlaza aquí; este bloque es el único procedimiento vigente. Los bloques inferiores quedan históricos.

**Rama activa:** feat/offline-servidor-recibos; HEAD recibido **9c9cb3c06f725ffcb5975d27d69777e0c29e53d2**, limpio antes de esta organización. Código A en d282d1b/25a2a81, documentación A en9c9cb3c; esta actualización solo añade documentación y se guarda aparte, sin cambiar de rama. HEAD documental actual: `git rev-parse HEAD`. Objetivo: verificar respaldo/restauración y publicar Inventario antes de Flutter, sin nuevos módulos.

### Relación real de ramas y publicación

| Línea | Referencia local observada | Publicación verificada el19nov |
| --- | --- | --- |
| main | **No hay rama local main**. refs/remotes/origin/main apunta a47d827c; es referencia conservada del bundle | main GitHub=**47d827c1ac2ae0fe3c8050279f5e0ecdcd562d05** |
| Inventario / #7 | feat/inventario-despacho-entrega y fix/demo-recuperada-inventario=**dd18ceddd185d72e32db7c5047e53bd5369434b7** | [PR #7](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/7) abierto, sin fusionar; rama remota aún=**22c6e4f61bf2f575b0106af1d262a0b11de8c040** |
| Offline A | feat/offline-servidor-recibos=9c9cb3c al inicio; tres commits de A después de dd18ced, más la organización documental actual | No apareció rama remota A en la consulta; publicación no realizada/verificada |

Relación de antecesores, sin merges nuevos:

```text
47d827c main publicado
  ... 22c6e4f PR #7 publicado
        19b291d -> 0256966 -> dd18ced Inventario local / demo recuperada
                              d282d1b -> 25a2a81 -> 9c9cb3c offline A local
                                                    + organización documental
```

Comprobación antes de esta edición: main→Inventario local0/19 de diferencia; Inventario→A0/3; main→A0/22. Cambian solo los conteos de A al añadir el commit documental. No es que A esté integrado en main o en #7. Los tres commits19b291d/0256966/dd18ced faltan en la cabeza publicada de #7. El origin **no apunta a GitHub**, sino a `C:\Users\leona\Documents\Proyect_Final_Arquitectura\RECUPERACION_20261117_211416\all-refs.bundle`; no hacer push/fetch/prune suponiendo un remoto público. El GitHub del proyecto es `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura.git`. No se cambió configuración/remoto ni se repitió ningún push.

### Demo y datos: estado actual y pendientes

URL prevista **http://127.0.0.1:3026**. Windows netstat firmado no mostró entradas de3026/3037/3038/3001 en esta revisión; no se presenta como demo iniciada. Las sondas TCP cortas dieron10035/espera: por sí solas no certifican puerto libre. Un proceso Node observado no se atribuyó al proyecto ni se detuvo. No se cambió de rama ni se inició servidor, Docker, PostgreSQL o SDK.

Inventario usa **inventory_demo_20261118_151800**, migraciones **001–007**, configuración privada `.local/demo-20261118_151800/demo.env`. La contraseña está únicamente en su archivo privado local, nunca imprimirlo. A necesita **008** y una DB **nueva/aislada**: no usar demo.env, migrar la demo ni ejecutar seeds otra vez. Los directorios físicos PG18 de los originales se conservan sin arrancarlos. Proyecto/volumen efectivo Docker y dump/restauración siguen pendientes de evidencia nueva; no se ejecutó SQL o respaldo durante esta organización.

El [bloque PowerShell de respaldo existente](reactivacion-demo-C.md#único-bloque-para-docker-y-respaldorestauración-en-powershell-normal) y `.local/reactivacion-C-20261118/RESPALDAR_POWERSHELL_NORMAL.ps1` continúan conservados. Copiar su contenido en PowerShell normal, sin modificar ExecutionPolicy. Primero revisar si ya existe resultado del usuario; no repetir respaldos/intentonas a ciegas. Exigir dump privado, restauración en base nueva y `restored_and_verified`/comparación aprobada. Los resultados de lectura y las pruebas de A no sustituyen esa evidencia. No se recibió ni halló un resultado nuevo en la carpeta prevista.

### Cambiar entre Inventario y offline A

No cambiar archivos/rama debajo de un servidor activo, aunque solo parezca un cambio documental. **Primero detener únicamente la ejecución identificada de este repositorio** con Ctrl+C o `parar` en la consola del lanzador. No matar todos los node.exe ni PostgreSQL. Si no puede identificarse el proceso o puerto, detener el procedimiento; no forzar el switch. El estado Git limpio tampoco prueba que no haya servidor.

En la carpeta única, comprobar Git y puertos **antes de elegir una de las dos versiones**:

```powershell
Set-Location -LiteralPath 'C:\Users\leona\Documents\Proyect_Final_Arquitectura\RECUPERADO_20261117_213508\repos\repo-inventario'
git status --short --branch
if ($LASTEXITCODE -ne 0) { throw 'No continuar fuera del repositorio.' }
$Pending = @(git status --porcelain=v1 --untracked-files=normal)
if ($LASTEXITCODE -ne 0 -or $Pending.Count) { throw 'Conservar/revisar y guardar los cambios antes de cambiar de rama; no reset, clean o stash automático.' }
$Netstat = Join-Path $env:WINDIR 'System32\netstat.exe'
if ((Get-AuthenticodeSignature -LiteralPath $Netstat).Status -ne 'Valid') { throw 'Herramienta no verificada; detenerse.' }
$Tcp = @(& $Netstat -ano -p TCP)
if ($LASTEXITCODE -ne 0) { throw 'No se pudo comprobar la tabla TCP.' }
$Related = @($Tcp | Where-Object { $_ -match '^\s*TCP\s+\S+:(3026|3037|3038|3001)\s+' })
if ($Related.Count) { $Related; throw 'Hay entradas de puertos del proyecto: identificar estado/proceso y confirmar parada antes de continuar.' }
# Si se usó otro puerto, comprobarlo también y cerrar su servidor identificado.
git log -1 --oneline
```

Los archivos ignorados (`.local`, configuración, credenciales) no aparecen en ese status: conservarlos. No ponerlos en Git para conseguir árbol limpio. Si hay trabajo, guardar mediante commits revisados en su rama o acordar su conservación antes del cambio; nunca descartarlo automáticamente.

**Opción Inventario:** después de cumplir las comprobaciones, ejecutar solo este destino:

```powershell
git switch fix/demo-recuperada-inventario
if ($LASTEXITCODE -ne 0) { throw 'Switch rechazado; conservar todo y revisar.' }
git status --short --branch
git log -1 --oneline
# Esperado: dd18ced. Mismas fuentes que feat/inventario-despacho-entrega local.
& 'C:\Program Files\nodejs\node.exe' .local/reactivacion-C-20261118/servidor.mjs
```

No necesita008. Usa la demo ya existente001–007, sin seed/migrate. El lanzador rechaza otro directorio, DB o puerto ocupado. Parar con Ctrl+C o `parar` en esa misma consola. No ejecutar operaciones que escriben datos antes del respaldo verificable. La [guía funcional del recorrido](demo-inventario-recuperada.md) conserva los pasos; los resultados publicados allí son históricos.

**Opción A:** después de parar Inventario y repetir las comprobaciones, ejecutar solo este destino:

```powershell
git switch feat/offline-servidor-recibos
if ($LASTEXITCODE -ne 0) { throw 'Switch rechazado; conservar todo y revisar.' }
git status --short --branch
git log -1 --oneline
# No iniciar el lanzador demo.env bajo esta versión.
```

Elegir una DB NUEVA/aislada y configuración propia001–008 para probar A, con puerto distinto de3026. Seguir [reproducción y evidencia A](incremento-offline-A.md#reproducción-sin-tocar-datos-existentes), nunca reutilizar DATABASE_URL heredada de Inventario. No aplicar down de008 contra recibos aceptados ni conectar después la versión Inventario a esa base de A como si fuera su demo. No hay cliente Flutter/SQLite/outbox por este cambio de rama.

### Tres siguientes pasos y verificaciones de esta organización

1. Recibir/revisar el respaldo/restauración o, si no existe, ejecutar una vez el bloque preparado desde PowerShell normal, con la app identificada detenida; conservar salida y datos.
2. Publicar los tres commits de Inventario desde PowerShell normal con las credenciales del propietario, sin exponerlas. No repetir el fallo desde esta sesión ni publicar HEAD de A. Comando autorizado, condicionado a que el remoto no haya avanzado de forma divergente:

```powershell
git -c http.sslBackend=openssl push https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura.git dd18ced:refs/heads/feat/inventario-despacho-entrega
```

3. Verificar cabeza y verify/Compose/Sonar del SHA publicado, después login/recorrido/replay de demo respaldada y cierre de Inventario; revisar A como incremento dependiente. No fusionar #7. Fallo remoto histórico22c6e4f en audit≠auditoría completa local posterior0; no hay CI remoto de A. Los20 avisos Sonar/nueve críticos DDL siguen abiertos.

Esta tarea solo revisa metadatos, carpetas y documentación; no repite suites/build/audit, pushes, Docker o pruebas SQL. La evidencia anterior de A es25 unitarias/128 integración/17 E2E, no ejecución nueva. No se movieron carpetas/copias completas/volúmenes/SDK ni se cambió de rama. Originales, datos y kit D conservados. B–D siguen propuestos; no ejecutar el SDK detectado ni sus antiguos comandos de bootstrap. Sin aprobación docente/agrícola inferida.

## Histórico — servidor A separado y publicación bloqueada, 2026-11-19

Carpeta única conservada: `C:\Users\leona\Documents\Proyect_Final_Arquitectura\RECUPERADO_20261117_213508\repos\repo-inventario`. Rama activa **feat/offline-servidor-recibos**, base **dd18ced**, código en **d282d1b/25a2a81**; commit documental actual con `git rev-parse HEAD`. La rama local **feat/inventario-despacho-entrega** avanzó por comparación de referencia22c6e4f→dd18ced conservando19b291d/0256966/dd18ced; **fix/demo-recuperada-inventario** sigue en dd18ced. Sin force, squash, merge o cambio del origin/bundle. [Plan A–D](../03-diseno-de-software/10-plan-incrementos-offline.md), [implementación/evidencias/SDK](incremento-offline-A.md).

Publicación autorizada intentada y bloqueada: Schannel sin credenciales; OpenSSL, con TLS válido, no puede usar wincredman. No se cambió almacén/permisos/políticas. PR #7 consultado de nuevo: **abierto, sin fusionar, remoto22c6e4f**; verify histórico falla en audit, Compose histórico aprobado. Auditoría **completa actual dd18ced aprobada**, sin package/lock cambiados; no convierte CI remoto en verde. Comando de avance directo para PowerShell normal en la evidencia; no publicar A sobre la rama de #7. Faltan resultado de ese push y checks del SHA efectivamente publicado. Los20 avisos/nueve críticos DDL siguen abiertos, sin análisis de A remoto ni gate reducido.

Servidor A implementado/probado en DB **nuevas offline_a_***: PUT sync, canonización, recibo inmutable, dueño fijo y UoW compartida para alta/audit/recibo; revalida sesión/rol/asignación después de esperar identidad y antes de replay. Migración008 aditiva, sin backfill; down con recibos bloqueado. **25 unitarias,128 integración PostgreSQL y17 E2E**, formato/contratos/build aprobados. Pérdida real de respuesta postcommit, nuevo proceso Node, carreras y rollback incluidos. No equivale a Android/offline completo ni CD; B–D siguen planificados.

**Demo preservada, no migrada:** inventory_demo_20261118_151800 mantiene001–007 y huellas de todas las tablas iguales; ledger73.125kg sin doble descuento. Al leer estado final,3026 no respondía; no se arrancó ni regeneró la demo. Para operarla con su versión anterior: guardar/commit de trabajo, `git switch fix/demo-recuperada-inventario`, después `node .local/reactivacion-C-20261118/servidor.mjs`; Ctrl+C o `parar` detiene esa consola. No ejecutar migrate/seed del incremento A contra demo.env.

No se encontró resultado nuevo del respaldo/restauración en ubicaciones previstas ni se recibió ruta/salida del usuario: **pendiente de verificar**, no declarar que terminó. No repetir Docker denegado; bloque único anterior conservado. Capturas de lectura no son dumps. Flutter/Dart no están en PATH; dart.exe señalado sigue ausente. ZIP coincide con registro previo; HEAD oficial actual expone CRC32C, sin nueva comparación MD5 ni prueba de seguridad. No ejecutar/restaurar SDK o seguir sus antiguos comandos de bootstrap. D: pospuesto y kit intacto.

Siguiente: recibir/verificar backup/restauración y push normal de #7, comprobar CI de su SHA; después revisar A como rama dependiente. B requiere herramientas de procedencia verificable y NA-01–08 real en Android; no implementado. Sin aprobación docente/agrícola. Este bloque prevalece sobre estados actuales históricos inferiores.

## Histórico — continuar en C:, traslado pospuesto, 2026-11-18

Carpeta única: `C:\Users\leona\Documents\Proyect_Final_Arquitectura\RECUPERADO_20261117_213508\repos\repo-inventario`. Rama **fix/demo-recuperada-inventario**, HEAD al iniciar **0256966abc7d578464017dae7bb0e700653f4f1e**, limpio; los cambios nuevos de esta tarea son documentales y su SHA se obtiene con `git rev-parse HEAD`. Conservar originales/respaldos y el kit MIGRACION_D_20261118_215214 intactos. D: no se activa ni sus checks bloquean C:.

[Estado y único bloque PowerShell de respaldo](reactivacion-demo-C.md). Demo existente **http://127.0.0.1:3026**, configuración privada `.local/demo-20261118_151800/demo.env`, DB **inventory_demo_20261118_151800**, cluster **7707318725026357291** en 55433 y migraciones **001–007**. Sin seeds/migraciones nuevos. Iniciar desde la raíz con `node .local/reactivacion-C-20261118/servidor.mjs`; detener con Ctrl+C o `parar` en esa consola. No imprimir contraseñas ni iniciar dos servidores.

Comprobaciones **de esta reactivación**: salud/página200, me anónimo401, pantalla de acceso390/1440, huellas/conteos de todas las tablas iguales tras stop/start de solo la app; una admisión/reserva/salida/entrega de73.125kg, sin descuento adicional. 23 unitarias, check/formato/build aprobados. Primera parada propia abrupta por stdin cerrado; no se probó reinicio de DB/contenedor/Windows. El auxiliar visual inicial falló por codificación/espera; al usar navigateReady existente aprobó sin cambiar límites/aserciones. No se atribuye causa al antivirus.

**Respaldo lógico/restauración y volumen efectivo pendientes** por Docker denegado previamente, sin repetir el intento aquí ni cambiar permisos. Copia privada del helper existente bajo `.local/reactivacion-C-20261118/`, que escribe dumps/restauraciones nuevos sin tocar fuentes. Antes de login (crea sesión), replay o nuevas operaciones: ejecutar el bloque y revisar `restored_and_verified`. No se probaron ahora login autenticado, integración, E2E completos, Redis o Compose; los resultados 23/113/17 y replay200/nueva clave409 de la nota anterior son evidencia previa, no ejecución nueva. Las huellas no sustituyen un dump restaurable.

PR #7 consultado: **abierto, no fusionado**, cabeza **22c6e4f**, rama feat/inventario-despacho-entrega. Faltan allí **19b291d** y **0256966**, además de este estado documental; avance directo posible sin divergencia observada, preservando commits. Incorporación preparada localmente, **sin push**, sin cambiar origin (bundle local), sin force/merge. Verify remoto22c6e4f sigue fallido en audit, Compose aprobado; no atribuir verde remoto al audit local previo. Los **20 avisos Sonar/nueve críticos DDL siguen abiertos**. No se repitió instalación/auditoría sin cambios; retirada de advisory documentada previamente no es parche nuestro.

Siguiente tarea ejecutable: respaldo/restauración de la demo, login/replay con evidencia nueva, incorporación/publicación y checks del SHA final antes de evaluar cierre. O1–O10 siguen pendientes según la sección final de la especificación; no ejecutar Flutter/Dart/SDK, implementar offline ni fusionar PR. Este bloque sustituye afirmaciones de estado actual inferiores; conserva su historia.

## Histórico — demo reconstruida y E2E, 2026-11-18

Continuar en la copia RECUPERADO_20261117_213508/repos/repo-inventario, rama local fix/demo-recuperada-inventario, base 22c6e4f; no usar originales para cambios nuevos. [Guía](demo-inventario-recuperada.md), [evidencia](evidence/demo-recuperada-20261118/resultado.json), matriz actualizada con los 16 criterios transcritos; PDF/SDD sin resolver. Este estado sustituye las afirmaciones de estado actual de las notas históricas inferiores.

Demo **NUEVA FICTICIA**, no recuperación de datos anteriores: http://127.0.0.1:3026, DB inventory_demo_20261118_151800, migraciones001–007. Cuenta inventario@example.test; contraseña solo en .local/demo-20261118_151800/credenciales-locales.txt. Hay lote de 73.125 kg aprobado ficticiamente y sin admisión para recorrido manual, más lote automatizado entregado. Scripts/seed/fixtures existentes sin cambios. Entrega replay 200, nueva clave 409, ledger sin cambios y una sola salida/entrega; persistencia tras stop/start de la **app**, no DB/contenedor/Windows. UI 390/1440 comprobada. No repetir seeds para comprobar persistencia.

SQL 55433 identifica trazabilidad 001/dos pre-lotes y bases recovery_* de pruebas del 17 nov; no prueba demo anterior de Inventario. Nativas/respaldos físicos no arrancados. Docker denegó acceso en **un intento**; no repetir desde esta sesión ni cambiar permisos/políticas. Identidad del volumen, dump lógico/restauración pendientes: pegar el único bloque de PowerShell normal de la guía. No sustituir ese resultado por el nuevo fixture ni por integración aprobada.

Checks del 18 nov: 23 unitarias, 113 integración en DB inventory_int_20261118_151800,4 enfocados y17 E2E completos, formato/check/build aprobados. Se reprodujeron tres timeouts de navegación; readiness sola no bastó. Cambio final: preparar contextos independientes en paralelo y esperar documento/UI sin recursos secundarios; todas las aserciones y límites originales conservados. Regresión nueva de recurso retenido roja con load, verde con commit+UI. No se bloqueó Kaspersky ni se confirma causa única a partir de su demora de 18.3 s.

GHSA-fc5q-39xc-vjpf retirada oficialmente el 18 nov; registry latest 4.0.7 sin release parcheado. Auditoría **completa** exit 0/cero hallazgos con package/lock intactos; retiro de advisory, no parche nuestro ni certificación de ausencia de riesgo. Mantener patrones confiables. No afirmar verde remoto sin nueva ejecución. Los 20 avisos Sonar/nueve DDL siguen abiertos, sin gate/perfil/exclusiones modificados. Fuente y detalle en revision-picomatch.md.

No ejecutar Flutter/Dart/SDK ni diagnose-android.js. O1–O10 siguen propuestas, sin implementación. Sin publicación/merge de PR #7. Antes de offline: respaldo/restauración verificable y decisiones pendientes. CI no es CD, caché no rendimiento medido; pallets/parcialidades/devoluciones/correcciones posteriores continúan diferidos. Sin aprobación docente/agrícola.


Estado documental vigente 2026-11-17: matriz actualizada con los 16 criterios transcritos por el estudiante, pendiente de cotejo PDF y significado docente de SDD; ver última sección. O1–O10 pendientes, PR #7 sin fusionar. Las notas fechadas antes se conservan como historial.

2026-11-16. Rama feat/inventario-despacho-entrega, [PR #7 abierto, sin fusionar](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/7). Base main **47d827c1ac2ae0fe3c8050279f5e0ecdcd562d05**: PR #6 corrigió los ocho defectos de fiabilidad y fue integrado conservando commits; verify/compose/SonarCloud de ese main aprobaron. [Revisión](revision-sonar-main.md), [checks posteriores al merge](evidence/sonar-main/after.json). Las notas anteriores sobre main rojo quedan sustituidas por esa comprobación, sin modificar el gate.

D1=A–D9=A **adoptadas** para el prototipo académico con las precisiones del usuario. [Especificación](../03-diseno-de-software/07-especificacion-inventario-despacho-entrega.md), [ADR-014](../02-arquitectura/11-decisiones-inventario-despacho.md), [implementación/comandos/evidencias](inventario-implementacion.md). La rama documental e2fe6df se incorporó conservando historia. PR #7 implementa G, UI, contratos, migraciones aditivas 006/007 y pruebas; no atribuirlo a main mientras siga abierto.

Admisión única explícita en cuarentena por cantidad real/evidencia actual; Calidad closed/accepted habilita solicitar liberación logística, sin liberar ni despachar automáticamente. Reserva de lote completo sin TTL reduce disponibilidad; salida H→T una sola vez; entrega T→E sin segundo descuento de H. Cancelación previa libera R atómicamente. Transporte completo antes de salir; guías históricas únicas por organización/centro, solo regla de demostración. Correcciones previas auditadas; edición ordinaria/cancelación/devolución posterior bloqueadas. RF-10 parcial, sin empaque simulado. Transporte fuera del DTO/caché QR.

No inventar pérdidas, conversiones ni movimientos históricos. La muestra no reduce inventario. Cantidades exactas en milésimas; fixture 37.125+36.000=73.125 kg, nunca un lote fijo de 1000 kg. Permisos por acción/organización/centro revalidados antes del replay; transacción única para operación, movimiento, evento, audit y clave. Bloqueos lote→entrada→despacho y versiones. Sin aprobación docente, validación agrícola ni mejora de rendimiento afirmada.

Revisión de HEAD y .local/inventory-export.json: el export publica objetos Git; se verificaron árboles/commits. [Triage](revision-sonar-logistica.md): retirado workflow diagnóstico inseguro, corregidos defectos JavaScript y ocho repeticiones SQL aplicables. En 4453ec7 verify/compose/SonarCloud aprobaron; **20 advertencias abiertas**, incluidas **nueve S1192 críticas de mantenibilidad DDL**, cinco VARCHAR2 de dialecto Oracle y seis await secuenciales justificados. Sin BUG/VULNERABILITY ni issues aceptadas en esa evidencia. Las nueve DDL siguen como deuda abierta, sin declararlas falsos positivos ni ocultarlas. [Resultado por SHA](evidence/logistics/critical-after.json). Consultar los checks de la cabeza final por separado en PR #7.

Pruebas: PostgreSQL real, barreras concurrentes, cada permiso, 42 fallos reales de rollback, guías históricas, precisión de 1 ms, tres E2E logísticos y 13 previos, Redis real en CI, reinicio Compose preservando hechos/cantidades. Mutaciones de elegibilidad/estado/masa detectadas y restauradas. No reducir límites de acceso ni aserciones. Los tiempos de pruebas no son benchmarks.

Pendientes: pallets/empaque con composición/origen, parcialidades, devoluciones, correcciones posteriores, traslados y conciliación requieren decisiones nuevas. Offline, reportes/ETL/Datamart, CD persistente, escala medida, k6, DNS/CDN, informe y presentación conservan pendientes propios. CI no equivale a CD; caché funcional no demuestra rendimiento.

**PDF oficial de los 16 criterios no accesible**. La [matriz P01–P16](matriz-trabajo-final.md) sigue provisional, sin títulos/ponderaciones oficiales ni nota inventada. Al obtener el PDF, sustituir correspondencia por sus criterios literales conservando evidencia.

Integración local solo en bases nuevas del cluster exclusivo .acopio-runtime puerto 55434. La suite revierte migraciones: nunca demo/datos reales. Conservar evidencia/bases y detener únicamente ese cluster al finalizar. La demo crea hechos ficticios nuevos y requiere ALLOW_DEMO_SEED=true fuera de producción; no rellena históricos. Mantener PR #7 abierto sin merge.

## Revisión adicional y siguiente incremento — 2026-11-16

[Revisión por clave de los 20 avisos](revision-pr7.md): nueve S1192 DDL documentados individualmente, cinco VARCHAR2 no aplicables a PostgreSQL y seis await secuenciales justificados. No se cambian 001–007, gate, perfiles, exclusiones ni aceptación manual. Nuevas pruebas de cancelación draft sin movimiento y lectura de detalle/historia con barrera contra salida; mutación de FOR SHARE detectada/restaurada. El dictamen y checks de cabeza final constan en PR #7, que permanece sin fusionar.

[Especificación offline](../03-diseno-de-software/08-especificacion-offline-cosecha.md) y ADR-015 son propuestas sin código; O1–O10 requieren respuesta. Flutter aún no existe; recomendación Android+SQLite no cambia la referencia móvil ni adopta PWA. PDF oficial no accesible en esta sesión; ruta/enlace solicitados, matriz con columnas implementado/probado/despliegue/pendiente sigue provisional.

## Matriz con transcripción y decisiones offline — 2026-11-17

La [matriz](matriz-trabajo-final.md) ya utiliza exactamente los 16 criterios transcritos por el estudiante, con fuente “transcripción proporcionada por el estudiante; pendiente de cotejar con el PDF original”. Sustituye P01–P16 provisionales, conserva las carpetas y no afirma lectura del PDF/aprobación docente/ponderaciones. Cada criterio tiene alcance, estado cumplido/parcial/pendiente, evidencia, brecha/tarea y separación implementado/probado/despliegue. SDD queda pendiente de aclaración con la docente.

Se revisaron esquema, migraciones/seed/fixtures ficticios, comandos reproducibles y exclusión de secretos/datos personales para GitHub. Caché funcional no equivale a rendimiento medido y CI no acredita CD. Los 20 avisos Sonar, incluidos nueve críticos DDL, siguen documentados abiertos; no se alteran gate, pruebas ni migraciones.

La [propuesta offline](../03-diseno-de-software/08-especificacion-offline-cosecha.md) añade O1–O10 como pregunta/recomendación/consecuencia/dependencia y preparación Android. No hay cliente Flutter versionado; flutter/adb/emulator no encontrados en PATH de esta sesión, sin afirmar inexistencia de SDK fuera de PATH. No se instala ni implementa nada offline. PR #7 permanece sin fusionar. Orden siguiente: PDF/SDD → decisiones offline → entorno persistente/DNS-CDN/CD → k6/medición/escala → informe/presentación.

### Bloqueo de auditoría descubierto al publicar la matriz

En a1ec289 verify falló en npm audit por GHSA-fc5q-39xc-vjpf, picomatch@4.0.7 en Vite/tinyglobby/fdir; tests de verify omitidos por el fallo previo. Advisory actualizada 2026-11-17, sin versión corregida indicada en la consulta. Compose y SonarCloud sí aprobaron. Los resultados 23/113/2/16 son de f8b386f, no del verify fallido. Los 20 avisos/nueve DDL permanecen aparte. PR #7 sin fusionar y bloqueado para integrar mientras audit falle. Documentado en matriz; no se cambian dependencias, gate ni pruebas en esta tarea. Priorizar triage/parche compatible en incremento específico antes de integrar.

## Diagnóstico picomatch y propuesta concreta offline — 2026-11-17

[Revisión de seguridad](revision-picomatch.md): GHSA-fc5q-39xc-vjpf/CVE-2026-112366, <=4.0.7; ningún release corregido publicado. Vite 8.3.8/tinyglobby 0.2.17/fdir 6.5.0 ya son latest y siguen introduciéndolo. Clasificación dev/build, no runtime Express final omit=dev; esto no resuelve audit completo. npm ci y revalidación del lockfile por npm exit 0 con hashes package/lock idénticos; auditfull exit 1 (4 high en misma cadena), auditprod diagnóstico exit 0; 23 unitarias/formato/check/build aprobados. No cambios de dependencias/override/QualityGate/migraciones/pruebas. Verify y PR #7 siguen bloqueados; consultar checks del SHA documental final en PR. No fusionar. Los 20 avisos/nueve críticos DDL permanecen separados y abiertos.

La [propuesta O1–O10](../03-diseno-de-software/08-especificacion-offline-cosecha.md) ahora es concreta para aprobar: Flutter Android + SQLite; O5 habilitación local 24 h/campos mínimos y continuidad del mismo boot (reboot sin red conserva previos pero bloquea nuevas confirmaciones hasta validar online); O6 cookie 8 h/jar seguro+CSRF, sin refresh, prueba nativa NA-01–08 solo diseñada por falta de SDK/proyecto; O7 mismo ID/cuerpo inmutable y replay PUT, sin sustituir tras intento; O8 inicial + 5 reintentos y pausa respetando Retry-After; O9 espacios por organización/actor, logout offline no afirma revocación remota y nunca borra cola ni deja B enviar A. Valores pendientes de aceptación académica, nada offline implementado.
