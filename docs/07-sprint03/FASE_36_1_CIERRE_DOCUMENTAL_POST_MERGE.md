# FASE 36.1 — Cierre documental post-merge y preparación de entrega final

- **Proyecto:** TRAZA — Trazabilidad Agrícola
- **Repositorio oficial:** `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`
- **Rama de trabajo documental:** `docs/sprint03-cierre-final-postmerge`
- **Worktree aislado:** `wt-sprint03-fase36-1-cierre-docs`
- **SHA base de `main` verificado:** `ba08111442a3d473e7cede2aa48cc0a47aa74329` (merge commit de PR #26)
- **Fecha de cierre documental:** `2026-12-13`

---

## 1. SHA de `main` verificado

- **`github/main`:** `ba08111442a3d473e7cede2aa48cc0a47aa74329` (`Merge pull request #26 from carlosgaraundo27-svg/feat/sprint03-fase36-eq01-sustained`).
- **Distinción trazable de SHAs de Fase 36:**
  - Código EQ-01 medido: `6d6fcd426672d9ea174aa97e51b3359e388086e3` (run `49120173203`, **7/7 `success`**, EQ-01 `APROBADO`).
  - HEAD final de PR #26: `7a9336868e10a52686d231147b16d2d1b8a2cb9a` (run `49124227429`, **7/7 `success`**, SonarCloud PR #26 `OK` `88,8 %`).
  - Merge commit en `main`: `ba08111442a3d473e7cede2aa48cc0a47aa74329` (PR #26 `closed / merged`).

---

## 2. Estado del CI post-merge (`49127204327` en `main @ ba081114`)

Enlace oficial: `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/actions/runs/49127204327`

- **Intento #1 (preservado sin ocultación):**
  - `verify` (`151121651243`, `146 s`): `success`
  - `compose` (`151121651344`, `201 s`): `success`
  - `jest` (`151121651014`, `52 s`): `success`
  - `python` (`151121651288`, `7 s`): `success`
  - `laboratory / laboratory` (`151121651301`, `1.797 s` = `29 min 57 s`): `success` (ejecutó progresión completa + meseta sostenida EQ-01 dentro del presupuesto de 50 min)
  - `flutter` (`151121651208`, `109 s`): **`failure`** por causa externa transitoria comprobada en logs: `Could not GET 'https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-gradle-plugins-bom/2.2.20/kotlin-gradle-plugins-bom-2.2.20.pom'. Received status code 429 from server: Too Many Requests` (`[!] Gradle threw an error while downloading artifacts from the network`).
  - `sonar` (`151131727219`): `skipped` (por dependencia de `flutter`).
- **Intento #2 (`POST /actions/runs/49127204327/rerun-failed-jobs`, sin modificar código):**
  - `flutter` (`151133994804`, `313 s`): **`completed / success`**
  - `sonar` (`151135814873`): **`completed / success`**
  - Resultado definitivo del run `49127204327` en `main @ ba081114`: **`7/7 completed / success`**.

---

## 3. Estado de SonarCloud (`main` vs PR #26)

Se verificaron de forma separada ambas vistas en la API oficial de SonarCloud:

- **SonarCloud `branch=main` (`ba08111442a3d473e7cede2aa48cc0a47aa74329`, análisis `2026-12-13T16:04:17+0000`, `projectVersion = 0.2.0`):**
  - **Quality Gate:** **`OK` (`PASSED`)**
  - **New Code Coverage:** **`88,7 %`** (`3.019` líneas nuevas a cubrir, `309` sin cubrir; umbral `>= 80 %`)
  - **Cobertura global del repositorio:** **`79,1 %`**
  - **Security / Reliability / Maintainability:** **`A` / `A` / `A`** (`0` vulnerabilidades, `0` bugs, `0` security hotspots, `0,0 %` duplicación)
- **SonarCloud `pullRequest=26` (`7a9336868e10a52686d231147b16d2d1b8a2cb9a`, análisis `2026-12-13T15:16:34+0000`):**
  - **Quality Gate:** **`OK` (`PASSED`)** · New Code Coverage: **`88,8 %`** · Cobertura global: `79,3 %` · Ratings: **`A/A/A`** · `0` bugs/vulns/hotspots.

---

## 4. Documentos actualizados y nuevos

Cambios **exclusivamente documentales** (cero archivos de código funcional, workflows o infraestructura modificados):

| Archivo | Acción | Contenido clave |
| --- | --- | --- |
| [ENTREGA_FINAL_SPRINT03.md](ENTREGA_FINAL_SPRINT03.md) | Actualizado | Alineado a `main @ ba081114`, PR #26 marcado `Integrado`, tabla completa PR #16–#26, diferenciación PR vs post-merge (`49127204327` intentos #1 y #2) y SonarCloud `main` (`88,7 %` nuevo / `79,1 %` global), conservando incidencias históricas y bloqueadores externos. |
| [FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md](FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md) | Actualizado | Cabecera alineada diferenciando `6d6fcd4` (código medido EQ-01), `7a93368` (HEAD PR #26) y `ba081114` (merge commit en `main`), manteniendo intactas todas las métricas y limitaciones. |
| [GUIA_DEFENSA_FINAL_SPRINT03.md](GUIA_DEFENSA_FINAL_SPRINT03.md) | Nuevo | Guía práctica cronometrada de `10–12 minutos` (9 segmentos `0:00–12:00` con pantalla, guion oral, evidencias, preguntas técnicas del docente y respuestas breves) más checklist previo de demostración y prohibiciones operativas. |
| [docs/07-sprint03/README.md](README.md) | Actualizado | Índice de Sprint 3 actualizado incluyendo entrega final alineada, guía de defensa y cierre documental Fase 36.1. |
| [docs/06-sprint02/README.md](../06-sprint02/README.md) | Actualizado | Referencia cruzada al cierre Sprint 3 (`ba081114`) y guía de defensa sin alterar resultados históricos de Sprint 2. |
| [docs/README.md](../README.md) | Actualizado | Enlace principal actualizado incluyendo la guía de defensa final Sprint 3. |
| [FASE_36_1_CIERRE_DOCUMENTAL_POST_MERGE.md](FASE_36_1_CIERRE_DOCUMENTAL_POST_MERGE.md) | Nuevo | Este informe final de cierre documental post-merge. |

---

## 5. Guía de defensa y checklist verificado

[GUIA_DEFENSA_FINAL_SPRINT03.md](GUIA_DEFENSA_FINAL_SPRINT03.md) cubre los 9 bloques exigidos (`0:00–12:00`) más la verificación real del entorno local demostrativo:
- Contenedores permanentes saludables (`repo-inventario-app-1`, `repo-inventario-db-1`, `repo-inventario-redis-1` en estado `Up 2 hours (healthy)`).
- Backend local operativo: `GET http://127.0.0.1:3000/health` → `HTTP 200 {"status":"ok"}`.
- Evidencias EQ-01 y reportes accesibles localmente sin depender exclusivamente de Internet.

---

## 6. Pruebas documentales ejecutadas

- `npm run check` (`scripts/check.js`: sintaxis de módulos, límites de imports, OpenAPI 3.1 y verificación exhaustiva de enlaces Markdown relativos): **OK (`exit 0`)**.
- Prettier (`--check --end-of-line auto` sobre archivos aplicables) y `git diff --check`: **OK**.
- Auditoría de SHAs y afirmaciones: confirmada correspondencia exacta entre `6d6fcd4`, `7a93368`, `ba081114`, `49120173203`, `49124227429`, `49127204327`, SonarCloud PR #26 (`88,8 %`) y SonarCloud `main` (`88,7 %` nuevo / `79,1 %` global), sin afirmaciones de infraestructura externa inexistente.

---

## 7. Pull Request documental y protecciones

- **Rama publicada:** `docs/sprint03-cierre-final-postmerge` contra `main` (`ba08111442a3d473e7cede2aa48cc0a47aa74329`).
- **PR documental:** abierto sin merge y sin auto-merge (URL y estado reportados al cierre de la publicación).
- **Protecciones confirmadas:** `repo-inventario` intacto (`chore/preparacion-sprint02`, `402ae50533b8d40f31a10221f9af29ba2ece07f6`, staging vacío, `origin -> all-refs.bundle`); worktrees históricos intactos; PR #22 y PR #9 intactos; contenedores permanentes `repo-inventario-{app,db,redis}-1` intactos y `healthy`; sin despliegue ni cambios funcionales.

---

## 8. Riesgos y pendientes

- **Infraestructura externa pendiente (bloqueador de despliegue público):** dominio `trazaagricola.com` sin registrar, sin VPS contratado, sin DNS productivo, sin certificados TLS reales, sin almacenamiento externo `rclone`/identidad privada `age` del propietario y sin entornos GitHub (`production`/`android-release`).
- **Incidencia recurrente externa de Maven Central (`HTTP 429`) en runners públicos:** documentada en runs `49117460168` y `49127204327` (intento #1); recomendable incorporar caché Gradle en una mejora futura sin relajar las verificaciones.
- **Escenarios históricos pendientes fuera del alcance de Sprint 3:** disponibilidad mensual EQ-03, ETL/Datamart EQ-07 y ensayo físico de corte eléctrico móvil D12.

---

## 9. Dictamen de preparación de entrega

**LISTO PARA SUSTENTACIÓN Y ENTREGA UNIVERSITARIA DEL SPRINT 3.**

La rama `main` (`ba08111442a3d473e7cede2aa48cc0a47aa74329`) cuenta con **7/7 jobs de GitHub Actions aprobados** (`49127204327`, intento #2), **SonarCloud Quality Gate `PASSED`** (`88,7 %` en código nuevo, `A/A/A`, `0` vulnerabilidades/bugs/hotspots), **EQ-01 `APROBADO`** en laboratorio controlado (`100 VU / 10 min`, `p95 = 249,999 ms`, `0 %` 5xx), entorno demostrativo local saludable, documentación alineada sin datos obsoletos y guía práctica de defensa de `10–12 minutos` lista para su exposición ante el docente.
