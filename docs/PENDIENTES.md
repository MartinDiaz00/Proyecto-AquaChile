# Pendientes

Estado al 2026-12-08 (sesión de cierre EFT). Marca `[x]` solo lo verificado por código, pruebas o ejecución contra Neon.

## Fase 0 verificada (2026-12-08, solo lectura)

- [x] Pruebas/build/arranque reproducidos y coincidentes con el reporte: backend 77/77, frontend 38/38 (16 archivos), build OK, `/health` OK. Detalle y diferencias en `docs/ESTADO_VERIFICADO.md`.
- [x] Migración 11 confirmada en Neon por `information_schema` (solo lectura); `postulaciones.id` es UUID en esta base.
- [x] Lista «Por verificar» marcada en `docs/ESTADO_VERIFICADO.md`. Brechas que pasan a fases siguientes: OpenAPI manual e incompleta sin `swagger-jsdoc`/`swagger-ui-express`; IA sin fallback determinista general; **tutorial guiado faltante**; **simulación Entra ID faltante** (sí existe validación `@aquachile.cl`); **validación de RUT y formato +56 faltante**; logotipo oficial aún no entregado (paleta derivada no oficial en `docs/MARCA.md`).
- [x] Procedimiento de entrega Git documentado en `docs/ENTREGA_GIT.md` (clonar el remoto y trabajar en `feat/entrega-eft`; no se hizo `git init` ni commits).
- [ ] **Deuda de dependencias (`npm audit`, sin corregir en Fase 0):** backend 2 críticas (`proxy-addr`, `cross-spawn`) y 4 altas; frontend 4 altas (`vite`, `react-router`, `source-map-js`, `xlsx` sin fix publicado). Corregir en una fase con regresión completa; detalle en `docs/ESTADO_VERIFICADO.md` §4.

## Completado y verificado

- [x] Rúbrica EFT resumida en `docs/RUBRICA_RESUMEN.md` (81 líneas).
- [x] Auditoría inicial y mapa de talento explicado en `docs/AUDITORIA.md`.
- [x] Mapa de talento persistente: migración `09`, API con historial y carga del último análisis.
- [x] Estados con transiciones compartidas, reversión motivada, historial inmutable y actualización en una transacción.
- [x] Interfaz Avanzar/Revertir con motivo y línea de tiempo del historial.
- [x] Documentos PDF por defecto para CV, listados e informe de evaluación; DOCX editable para CV.
- [x] CORS con allowlist, helmet, rate limit de login/webhooks, SSL configurable y dominio interno.
- [x] **Migración 11 aplicada en Neon**: `ofertas.estado`, `solicitudes.fecha_limite` + `evaluador_id`, `postulaciones.codigo`/`carpeta_nombre`, `documentos_postulacion`, `notificaciones` y `eventos_calendario`. Además `historial_estados.entidad_id` pasó a TEXT porque en la base real las postulaciones usan UUID. Verificado por `information_schema` tras aplicar.
- [x] **Resend del proceso con trazabilidad**: `services/notificaciones.js` + tabla `notificaciones` (enviada/fallida, proveedor_id, error). Cubre confirmación al postulante y aviso al equipo al postular (`postulacion_recibida`), creación/asignación de solicitud, y avance/reversión/cierre de solicitud y postulación (equipo + persona cuando hay correo). Envío no bloqueante tras el COMMIT. Probado con mocks (77/77 backend); el envío real no se ejecutó en esta sesión para no despachar correos de prueba.
- [x] **Google Calendar + Meet**: `conferenceData` con `conferenceDataVersion: 1`, invitados de prueba (máx. 5, validados), persistencia local en `eventos_calendario` (ID, estado, Meet, HTML, invitados) y reprogramación que conserva Meet solo si se vuelve a pedir. Probado con mock de `googleapis`. El token de Google local sigue pendiente de reautorización: la integración real no se presenta como verificada.
- [x] **Carpeta de postulación**: código único `POST-######` (o `POST-` + 12 hex si el ID es UUID), carpeta privada en Drive por postulación, endpoints de consulta, subida de informe psicolaboral/transcripción (PDF/DOC/DOCX/TXT validados por contenido) y descarga autorizada. UI en Ofertas y postulaciones.
- [x] **Kanban persistente** (`/tablero`): tres columnas desde el estado real de `solicitudes`, Avanzar/Revertir con motivo obligatorio contra el endpoint transaccional, fecha límite y marca de atraso.
- [x] **Dashboard de jefatura** (`/jefatura`, solo rol Jefatura con 403 en la API para otros roles): indicadores, gráficos de barras CSS accesibles, carga por responsable/evaluador, solicitudes atrasadas según `fecha_limite`, filtro por responsable.
- [x] **Estados de oferta**: borrador/publicada/despublicada/cerrada con sincronización de `publicada` por compatibilidad; portal público sigue filtrando `publicada = TRUE`. Verificado en runtime: ofertas públicas devuelven `estado`.
- [x] **Evaluación cierra con historial**: al guardar una evaluación, la solicitud avanza paso a paso hasta Finalizada registrando historial y notificación (antes era un UPDATE directo sin bitácora).
- [x] Registro de correcciones, informe de pruebas y pendientes actualizados.

## Fase 1 completada (2026-12-08): cobertura ≥85 % por capa

- [x] Backend **91,97 %** de líneas (129/129 pruebas; `test:coverage` con chequeo de umbral en exit 0).
- [x] Frontend **92,28 %** de líneas con inclusión completa `all: true` (136/136 pruebas en 35 archivos; umbral `lines: 85` en `vite.config.js`). Detalle y metodología en `docs/INFORME_PRUEBAS.md`.

## Perfil 360, IA revisable y bandeja operativa (2026-12-08)

- [x] **Expediente 360** (`/candidatos/:id`): endpoint `GET /api/candidatos/:id/expediente` que reúne postulaciones, solicitudes, agenda, evaluaciones, documentos (perfil y carpeta), historial y notificaciones. Migración 14 vincula postulación ↔ candidato (respaldo automático por correo único; vinculación manual desde la propia ficha).
- [x] **IA en el expediente:** pestaña IA con análisis de CV por citas, aceptación campo por campo (solo se escriben los campos aceptados vía el endpoint de edición existente), guía de entrevista generada y nota de proveedor/fallback. Sin puntajes ni descarte automático.
- [x] **Bandeja operativa:** centro de notificaciones con pestañas Todas/No leídas, marcar leída/todas (migración 15: `notificaciones.leida_en`), navegación al caso relacionado y **buscador global Ctrl+K** (candidatos, solicitudes, ofertas y postulaciones según permisos de lectura de cada listado).
- [x] **Correcciones contra la BD real:** cast `$1::varchar` en publicación de ofertas y migración 13 que alinea el CHECK de estado; ambas verificadas por HTTP en vivo (ver `docs/DECISIONES.md`).
- [x] **Teléfono de formularios + borrar solicitud + perfiles completos (2026-12-10):** el validador acepta el móvil chileno con y sin `+` (`569…`, como llega desde Google Forms); `DELETE /api/solicitudes/:id` con bloqueo 409 si tiene evaluación y botón en la UI; Candidatos muestra chip Completo/Incompleto y filtro «Solo perfiles completos» activado por defecto; el webhook de Google Forms avisa `candidato_registrado` al equipo (ver `docs/GOOGLE_FORMS_CANDIDATOS.md`). Además, `apiFetch` reintenta una vez ante el arranque en frío de Render, los datos se recargan solos al volver a la pestaña y el backend puede activar `KEEP_ALIVE=true` para no dormir la instancia gratuita.
- [x] Comandos reproducibles de pruebas/cobertura documentados en `README.md` («Pruebas y cobertura») y en `docs/INFORME_PRUEBAS.md`.

## Fases 2, 3 y 6 (2026-12-08)

- [x] **Fase 2 — scripts de prueba real:** `backend/scripts/prueba-resend.js` y `backend/scripts/prueba-calendar.js` creados; el de Resend se niega a enviar sin destinatario autorizado (exit 2 verificado).
- [x] **Flujo real verificado contra servicios (2026-12-08):** el token de Google resultó vigente: se creó una postulación real con CV en Drive (código `POST-…`), se aceptó a la persona (`Recibida → Evaluando` por API tras la migración 13) y se agendó una entrevista real con Meet (enlace generado y evento persistido), con invitación enviada por Google al correo del invitado. La notificación al equipo por Resend quedó **enviada**; las dirigidas al correo externo del postulante quedaron **fallidas** en la tabla `notificaciones` porque el remitente actual (`onboarding@resend.dev`, sin dominio verificado) solo entrega al dueño de la cuenta de Resend. **Pendiente humano para entregar también al postulante:** verificar un dominio en Resend y configurarlo en `RESEND_FROM_EMAIL`, o ejecutar `node scripts/prueba-resend.js` con `DESTINATARIO_PRUEBA_EMAIL` autorizado para confirmar el canal.
- [x] **Fase 3 — Swagger/OpenAPI completo:** `swagger-jsdoc` + `swagger-ui-express` instalados; `/api/docs` sirve la UI sin CDN y `/api/openapi.json` expone 47 rutas (todos los routers montados). Verificado en runtime: `/api/docs` HTTP 200.
- [x] **Fase 3 — IA con fallback determinista:** si Ollama no responde (o no es local), `analizarCv`, aspectos a indagar y guía de entrevista usan extracción/plantillas locales literales (`IA_FALLBACK_LOCAL`, desactivable). Probado en `backend/services/llm.test.js`.
- [x] **Fase 3 — RUT y teléfono +56:** utilidades espejo front/back con dígito verificador (módulo 11) y normalización; aplicadas en candidatos (formulario web), postulaciones públicas y webhook de Google Forms. Migración `12_rut_candidatos.sql` **aplicada en Neon** y verificada.
- [x] **Fase 3 — Tutorial guiado por rol:** componente omitible y reabrible desde el menú; pasos distintos para administrador, analista, evaluador y jefatura.
- [x] **Fase 3 — Entra ID simulado:** documentado en `docs/ENTRA_ID_SIMULADO.md` (sin conexión real; el login no fue modificado).
- [x] **Fase 6 — Documentación de entrega:** `docs/ARQUITECTURA.md`, `docs/PREGUNTAS_DEFENSA.md` (46 preguntas), `docs/GUIA_DEMO.md`, `docs/MANUAL_USUARIO.md` (con marcadores de captura para la Fase 5) y `scripts/verificar-entrega.ps1`.
- [ ] **Fase 4 — Rediseño visual completo:** hecho el alcance acotado (tokens de espaciado/radio/sombra en `:root`, correcciones de contraste AA en intranet/portal sin tocar el login, documentadas en `docs/MARCA.md`). Pendiente: rediseño pantalla por pantalla, logotipo oficial (no entregado) y capturas en 3 anchos en `docs/evidencias/rediseno/` (requieren sesión demo).

## Prioridad alta restante
- [ ] **Prueba E2E con navegador y capturas reales**: no se ejecutó login porque `DEMO_EMAIL`/`DEMO_PASSWORD` están ausentes del entorno (verificado: sin valores en `backend/.env` ni en el proceso). Con esas variables se debe recorrer oferta → postulación → carpeta → correo → solicitud → Meet → estados → Kanban → mapa → jefatura y guardar capturas en el manual.
- [x] **Google OAuth real verificado:** el refresh token vigente permitió subir un CV real a Drive y crear/reprogramar un evento con Meet real (verificado por API). Solo reautorizar con `npm run autorizar-drive` si vuelve a aparecer `invalid_grant`. Mantener la rotación de secretos pegados en sesiones anteriores como tarea de seguridad previa a publicar.
- [ ] **Ollama remoto para Render**: el túnel público respondía 403 por el host; no afirmar integración remota hasta resolver `OLLAMA_HOST`/`OLLAMA_ORIGINS` y verificar desde Render con `OLLAMA_URL` pública.
- [ ] **Commit/push**: la carpeta local no tiene `.git`; no se hizo commit. Al publicar: clonar el remoto, aplicar estos cambios en `main`, buscar credenciales en el diff y recién entonces commitear/pushear con confirmación del usuario.

## Prioridad media restante

- [ ] Logotipo oficial en `frontend/public/brand/`; reemplazar el marcador actual cuando el equipo lo entregue. (Contraste AA de la paleta derivada ya corregido y medido en `docs/MARCA.md`.)
- [ ] Vistas diferenciadas por rol más allá de permisos de menú/rutas (hoy: rutas y menú por rol, portal público de postulante; falta home diferenciado por rol).
- [ ] Validación con esquema compartido (Zod o equivalente) y mensajes específicos junto a cada campo en todos los formularios.
- [x] Tutorial guiado por rol, omitible y repetible (Fase 3).
- [x] Simulación documentada de Microsoft Entra ID (`docs/ENTRA_ID_SIMULADO.md`, Fase 3).
- [ ] Eliminar todo el código legado de OneDrive (rutas, textos y referencias de interfaz; aún quedan mensajes en `archivos.js`).
- [ ] Migrar JWT a cookie httpOnly/SameSite/Secure o documentar formalmente por qué no es viable y su mitigación.
- [x] Proveedor de IA configurable por entorno (`OLLAMA_URL`/`OLLAMA_MODEL`) con fallback determinista local y advertencias de revisión humana en la UI (Fase 3). Pendiente menor: unificar también `buscarPerfilesParaCargo`/`analizarPerfilesParaPlanilla` con fallback si Ollama falla (hoy el mapa/planilla/duplicados ya tienen modo local por defecto).

## Documentación restante

- [x] `docs/ARQUITECTURA.md` con diagrama Mermaid, flujo de petición y estado real de integraciones (Fase 6).
- [x] `docs/PREGUNTAS_DEFENSA.md` con 46 preguntas y respuestas breves (Fase 6).
- [x] `docs/GUIA_DEMO.md` y `docs/MANUAL_USUARIO.md` creados (Fase 6); el manual conserva marcadores `[CAPTURA: ...]` hasta la Fase 5.
- [ ] `docs/ERS.md` (especificación de requerimientos formal).
- [ ] `docs/INFORME_TECNICO.md` (puede consolidarse desde `ARQUITECTURA.md` + `INFORME_PRUEBAS.md` + `AUDITORIA.md`).
- [ ] Capturas reales del manual y de `docs/evidencias/rediseno/` (requieren la prueba E2E/Fase 5 con credenciales demo).
- [x] Despliegue y limitaciones documentados en `README.md` y `docs/ARQUITECTURA.md`. Nota operativa: **aplicar las migraciones pendientes en Neon antes de desplegar el backend nuevo** (11 y 12 ya están aplicadas en la base actual).

## Entrega / externo

- [ ] Verificar `DEMO_EMAIL`/`DEMO_PASSWORD` y probar `https://aqua-chile-front.onrender.com`; no se ejecutó por falta de credenciales en el entorno.
- [ ] Revisar historial remoto de Git y aportes por integrante con `gitleaks`/`trufflehog` antes de publicar.
- [ ] Generar comprimido final sin `.env`, secretos, CV reales, `node_modules`, `dist`, `coverage` ni `storage`.
