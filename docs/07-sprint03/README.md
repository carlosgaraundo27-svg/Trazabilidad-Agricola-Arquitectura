# Sprint 3 — Calidad, endurecimiento, seguridad móvil y validación EQ-01

Índice de documentación técnica y evidencias del Sprint 3 de **TRAZA — Trazabilidad Agrícola**.

## Entregables y reportes integrados

1. [Entrega final consolidada de Sprint 3](ENTREGA_FINAL_SPRINT03.md): matriz de cierre alineada a `main @ ba081114`, PRs integrados (#16–#26), CI/SonarCloud (PR y post-merge), riesgos y pendientes externos declarados con honestidad.
2. [Guía práctica de defensa final (10–12 min)](GUIA_DEFENSA_FINAL_SPRINT03.md): guion cronometrado por segmento, preguntas técnicas del docente y checklist previo de demostración.
3. [Cierre documental post-merge (Fase 36.1)](FASE_36_1_CIERRE_DOCUMENTAL_POST_MERGE.md): auditoría del estado real de `main`, CI post-merge `49127204327`, SonarCloud y dictamen de preparación de entrega.
4. [Fase 36 — Validación sostenida EQ-01 de rendimiento QR](FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md): ensayo `100 VU / 10 min` en laboratorio controlado (`12.341/12.341` HTTP 200 válidos, `p95 = 249,999 ms`, `0 %` 5xx, `100` IPs reales) y evidencias sanitizadas en [evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/eq01-summary.json).
5. [GEO-01 — Mapa interactivo y georreferenciación de parcelas](GEO_01_MAPA_INTERACTIVO_PARCELAS.md): integración Leaflet en web administrativa sin exponer coordenadas exactas en QR público.
6. [Fase 34 — Auditoría Android Release](FASE_34_AUDITORIA_ANDROID_RELEASE.md): AOT ofuscado, R8, `proguard-rules.pro`, firma fail-closed y protección `age` de símbolos (PR #21 y PR #24).
7. [Fase 33 — Migraciones Expand-and-Contract y backup/restore PostgreSQL 18](FASE_33_MIGRACIONES_BACKUP_RESTORE.md) y [Política formal Expand-and-Contract](POLITICA_MIGRACIONES_EXPAND_CONTRACT.md) (PR #20).
8. [Fase 32 — Endurecimiento HTTP y Docker Compose de producción con Nginx](FASE_32_HARDENING_HTTP_Y_COMPOSE_PRODUCCION.md) (PR #19; complementado con remediación Nginx/GEO-01 en PR #25).
9. [Fase 21 — Diagnóstico SonarCloud en `main`](FASE_21_DIAGNOSTICO_SONARCLOUD_MAIN.md) y [Fase 22 — Implementación de cobertura real Dart y Python](FASE_22_IMPLEMENTACION_COBERTURA.md) (PR #16).

## Navegación relacionada

- [Índice principal de documentación](../README.md)
- [Índice del Sprint 2 (incluye screening histórico de 2.000 VU)](../06-sprint02/README.md)
- [Índice del Sprint 1](../05-sprint01/README.md)
