# Registro de correcciones

| Origen | Observación | Cambio aplicado | Evidencia |
|---|---|---|---|
| Docente | El análisis del mapa de talento se borra al cambiar de pestaña | Migración `09_mapa_talento_analisis.sql`; API `/api/mapa-talento` con historial; la vista carga el último análisis y permite consultar versiones | `backend/routes/mapaTalento.test.js`, `frontend/src/pages/MapaTalento.test.jsx` |
| Docente | Falta cambiar estado y volver atrás si hay error | Contrato compartido `shared/estados.json`; transiciones con reversión motivada; historial inmutable; transacción `FOR UPDATE`; interfaz Avanzar/Revertir y línea de tiempo | `backend/domain/estados.test.js`, `backend/services/historialEstados.test.js`, `backend/routes/postulaciones.test.js`, `frontend/src/pages/Solicitudes.jsx`, `DetalleSolicitud.jsx` |
| Docente | Documentos descargables por defecto en PDF | Endpoint `/api/documentos`: CV PDF por defecto y DOCX editable; listado PDF; informe de evaluación PDF | `backend/routes/documentos.test.js` |
| Docente | Identidad visual | Paleta derivada documentada; marcador de logotipo oficial pendiente; no se redibuja el logotipo | `docs/MARCA.md`, `frontend/public/brand/README.md` |
| EFT | Seguridad | CORS con allowlist, helmet, rate limit en login/webhooks, verificación SSL de Neon configurable, dominio interno validado | `backend/server.js`, `backend/db.js`, `backend/utils/correoInstitucional.test.js`, `docs/AUDITORIA.md` |
| EFT | Documentación | Rúbrica resumida, auditoría, pendientes, pruebas y este registro | `docs/RUBRICA_RESUMEN.md`, `docs/AUDITORIA.md`, `docs/PENDIENTES.md`, `docs/INFORME_PRUEBAS.md` |

| EFT (sesión 2026-12-08) | Notificaciones, agenda, carpeta, Kanban y jefatura incompletos | Migración 11 aplicada en Neon; Resend del proceso con registro en `notificaciones`; Calendar con Meet e invitados persistido en `eventos_calendario`; carpeta de postulación con código `POST-…`, informe y transcripción en Drive; estados de oferta; Kanban `/tablero`; panel `/jefatura` solo lectura con 403 fuera del rol; `historial_estados.entidad_id` a TEXT por IDs UUID reales | `backend/services/notificaciones.test.js`, `backend/services/googleCalendar.test.js`, `backend/routes/postulaciones.test.js`, `backend/routes/jefatura.test.js`, `frontend/src/pages/Kanban.test.jsx`, `frontend/src/pages/Jefatura.test.jsx`, `docs/INFORME_PRUEBAS.md` |

No se atribuyen responsables individuales sin evidencia de Git. Completar esa columna en el repositorio real.
