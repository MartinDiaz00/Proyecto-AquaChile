# Auditoría técnica inicial

Fecha: 2026-12-08. Alcance: solo lectura sobre `Proyecto-AquaChile-main` antes de los cambios de la EFT.
Fuentes: `README.md`, código de `backend/` y `frontend/`, `docs/RUBRICA_RESUMEN.md` (resumen de la rúbrica leída una vez).
No se incluyen valores de `.env`, claves ni datos personales.

## 1. Estado ejecutado y no ejecutado

| Comprobación | Resultado |
|---|---|
| Backend `npm test` (`routes/*.test.js`) | **27/27 correctas** |
| Backend `node --test` (todas las pruebas encontradas) | **55/55 correctas** |
| Frontend `npm test` | **14 archivos, 35/35 correctas** |
| Frontend `npm run build` | Correcto; warning de chunk JS > 500 kB |
| Prueba del sitio desplegado con navegador | **No ejecutada**: no hay `DEMO_EMAIL`/`DEMO_PASSWORD` en el entorno y no se dispone de una sesión de navegador autenticada. No se inventan resultados ni capturas. |
| Cobertura inicial | Frontend ~64 % de sentencias antes de esta fase; no se declara cumplimiento global en esta auditoría. |

Enlaces: `docs/evidencias/backend-tests-fase0.log`, `backend-tests-completo-fase0.log`, `frontend-tests-fase0.log`, `frontend-coverage-fase0.log`, `frontend-build-fase0.log`.

## 2. Mapa de talento: funcionamiento y pérdida del análisis

Archivos: `frontend/src/pages/MapaTalento.jsx`, `backend/routes/ia.js`, `backend/services/mapaTalento.js`, `backend/services/llm.jsx`.

Flujo actual:

1. El frontend llama `POST /api/ia/mapa-talento`.
2. El backend lee candidatos (solo campos profesionales: cargo, familia, perfil, educación, habilidades).
3. Por defecto usa reglas locales deterministas (`mapaTalento.js`): clasifica por área con palabras clave ponderadas y agrupa.
4. Si `MAPA_TALENTO_USAR_IA=true`, usa Ollama. La variable decide el modo, pero la respuesta no informa con claridad cuál se usó.
5. La respuesta contiene `grupos` y `sinDatos`, y se muestra en pantalla.

**Por qué se pierde:** `MapaTalento.jsx` guarda el resultado únicamente en `useState(null)`. No existe tabla, endpoint de historial ni almacenamiento local. Al cambiar de pestaña/ruta, el componente se desmonta y el estado desaparece. Regenerarlo vuelve a consultar y no conserva parámetros ni criterios. Tampoco hay advertencia explícita de sesgos ni marca de revisión humana en la vista.

## 3. Bugs funcionales y errores observados

| ID | Severidad | Hallazgo | Archivos |
|---|---|---|---|
| B01 | Alta | El análisis del mapa de talento no persiste al cambiar de pestaña. | `frontend/src/pages/MapaTalento.jsx` |
| B02 | Alta | Cambio de estado sin motivo obligatorio, sin historial ni reversión. | `frontend/src/pages/Solicitudes.jsx`, `backend/routes/solicitudes.js`, `backend/routes/postulaciones.js` |
| B03 | Alta | No hay Kanban; los estados no tienen trazabilidad de responsable/fecha. | `frontend/src/pages/Solicitudes.jsx`, `backend/routes/solicitudes.js` |
| B04 | Alta | Los documentos generados se entregan como DOCX/XLSX; no existe PDF por defecto en backend. | `backend/services/cvDocument.js`, `frontend/src/utils/excel.js` |
| B05 | Media | Estados duplicados e inconsistentes entre módulos: solicitudes usa Pendiente/En proceso/Finalizada; postulaciones usa Recibida/En revisión/Evaluando/Descartada/Contratada; frontend repite listas. | `backend/routes/*.js`, `frontend/src/context/DataContext.jsx`, `frontend/src/utils/reclutamiento.js` |
| B06 | Media | El login exige rol activo correctamente, pero no limita usuarios internos a `@aquachile.cl`. | `backend/routes/auth.js`, `backend/scripts/crear-admin.js` |
| B07 | Media | `AuthContext` y `DataContext` recargan datos de forma no coordinada; un cambio puede no reflejarse inmediatamente en otra vista. | `frontend/src/context/*.jsx` |
| B08 | Media | Muchos formularios usan validación manual y no muestran errores específicos junto a cada campo con `is-invalid`/`invalid-feedback`. | `frontend/src/pages/*.jsx` |
| B09 | Media | `MapaTalento` muestra “Criterio IA” incluso cuando el agrupador fue local determinista. | `frontend/src/pages/MapaTalento.jsx` |
B10 | Baja | No existe el logotipo oficial de AquaChile en `frontend/public/brand/`; el componente `Brand` dibuja un SVG propio. | `frontend/src/components/Brand.jsx` |
B11 | Baja | Warnings de reglas React (`set-state-in-effect`, `only-export-components`) y chunk grande de Vite. | varios |
B12 | Baja | Falta `frontend/.env` local; el valor por defecto apunta a `localhost:4000`, por lo que no impide desarrollo, pero confunde en despliegue. | `frontend/src/services/api.js` |

Los `console.error` de pruebas negativas son esperados y no son fallos de test.

## 4. Validaciones faltantes, campo por campo

| Formulario / API | Ya valida | Falta o es débil |
|---|---|---|
| Login | Correo y contraseña presentes; bcrypt contra BD; JWT con expiración. | Validación Zod compartida; mensajes por campo; rate limit dedicado; dominio corporativo solo si corresponde a cuentas internas; bloqueo por intentos. |
| Usuarios | Nombre ≥2, correo formato, contraseña ≥10, rol permitido; backend repite. | Dominio `@aquachile.cl`; contraseña fuerte (no solo largo); confirmación de contraseña; correo normalizado y mensaje junto al campo. |
| Ofertas | Texto saneado, largo, modalidad, fecha, cupos, sueldo min/max, booleano; frontend y backend. | Estado borrador/publicada/despublicada/cerrada no modelado como enum único; errores junto a cada campo; límites máximos de funciones/requisitos coherentes con formulario. |
| Postulación pública | Nombre, correo, teléfono, CV presente, MIME, extensión, firma real PDF/DOC/DOCX, ≤10 MB; multer 413. | DOCX solo verifica firma ZIP (no OOXML completo); código único de postulación y carpeta de expediente no existen; no se guarda informe ni transcripción; no se valida duplicado de forma explícita en UI; teléfono no se valida como formato. |
| Candidato | Nombre, correo, cargo, familia, largos y saneado; frontend repite. | Teléfono; confirmación de correo; mensajes por campo; validación de familia cerrada compartida. |
| Solicitud de evaluación | Candidato, cargo, familia, fecha, responsable, largos, fecha límite ausente. | `fecha_limite`; motivo de cambio de estado; observaciones estructuradas; errores junto a campos. |
| Evaluación | Solicitud, fecha válida, resultado en enum, observaciones ≤5000. | Confirmación, adjunto de informe, bloqueo por rol ya existe. |
| Contacto | Nombre, correo, institución, asunto, mensaje, largos, secreto webhook. | Rate limit del webhook está en el frontend/Google Form, no en esta ruta; mensajes por campo. |
| Google Form candidato | Nombre, correo, teléfono, cargo, familia, token webhook, rate limit. | Token en header correcto, pero falta documentar rotación; familia fija puede quedar desactualizada. |
| Calendar | Candidato, tipo, fecha futura con zona, duración, ubicación, observaciones. | Participantes/invitados, Meet (`conferenceData`), persistencia del evento/ID/estado/URL; reprogramación real. |
| IA | IDs, largos, CV analizable, tipo, tamaño, timeout. | Modo IA/local explícito en respuesta; criterios y sesgos en UI; fallback determinista configurable; proveedor configurable. |

## 5. Problemas de seguridad

| ID | Severidad | Hallazgo | Evidencia / riesgo | Mitigación necesaria |
|---|---|---|---|---|
| S01 | Alta | CORS abierto (`app.use(cors())`). | `backend/server.js`. Cualquier origen puede leer respuestas si obtiene un token. | Allowlist desde `CORS_ORIGINS`, `credentials` controlado. |
| S02 | Alta | Token JWT en `localStorage`/`sessionStorage`. | `frontend/src/context/AuthContext.jsx`, `services/api.js`. Robo por XSS. | Migrar a cookie httpOnly/SameSite/Secure o documentar no viabilidad; CSP, no HTML peligroso y expiración corta como mitigación. |
| S03 | Alta | SSL de Neon desactiva verificación de certificado (`rejectUnauthorized: false`). | `backend/db.js`. Riesgo de MITM. | Verificar certificado por defecto; opción explícita solo para desarrollo. |
| S04 | Media | Rate limiting solo parcial (IA, postulaciones, Google Form, contacto). Login sin límite global robusto. | `routes/ia.js`, `postulaciones.js`, `googleForm.js`, `contacto.js`. | `express-rate-limit` en login y webhooks, con IP detrás de proxy configurada. |
| S05 | Media | Sin `helmet`/CSP y sin política de cabeceras global. | `server.js`. | Añadir `helmet` y revisar `crossOriginResourcePolicy` para descargas. |
| S06 | Media | No hay restricción de dominio corporativo en la creación de usuarios. | `routes/auth.js`. | Validar dominio en backend; cuentas demo simuladas explícitas. |
| S07 | Media | Historial Git no auditable: la carpeta no contiene `.git`. | `Test-Path .git` = False. | Revisar el repositorio remoto; buscar secretos en historial antes de publicar. No se puede ejecutar `git log -p` localmente. |
| S08 | Media | Webhooks protegidos por secreto compartido, pero son endpoints públicos y dependen de configuración. | `routes/contacto.js`, `googleForm.js`. | Comparación segura ya existe; rotar secretos, limitar origen/IP cuando sea posible y registrar fallos. |
| S09 | Media | Error de Drive en `candidatos.js` elimina archivos remotos sin una transacción global que garantice consistencia con la base. | `routes/candidatos.js`. | Ordenar eliminación/registro y documentar compensación; no borrar hasta confirmar operación. |
| S10 | Baja | `docs/openapi.js` incluye un ejemplo de contraseña literal (`ClaveDePrueba2026!`). | No es una credencial real, pero enseña una contraseña en documentación. | Sustituir por marcador `CLAVE_FICTICIA_DEMO` sin valor real. |
| S11 | Baja | Secretos en el historial no verificables sin Git. | No se encontraron credenciales hardcodeadas en los archivos actuales revisados (`neon`, `scripts`, frontend/backend), solo referencias a `process.env`. | Escaneo con `gitleaks`/`trufflehog` sobre el repositorio remoto antes de cada commit. |

No se muestran ni se copian valores de `backend/.env`; en esta copia del proyecto ni siquiera existe.

## 6. Brecha frente a la rúbrica EFT

Niveles de esfuerzo: **S** (horas, cambio localizado), **M** (1–2 días), **L** (3–5 días), **XL** (requiere infraestructura/credenciales externas o semanas).

### Encargo EFT-E01 a E12

| Indicador | Peso | Estado actual | Archivos afectados | Esfuerzo |
|---|---:|---|---|---|
| EFT-E01 Interfaz React/UX responsive | 2 % | Parcial: Bootstrap y diseño coherentes, pero falta logo oficial y validación de marca/contraste. | `frontend/src/components/Brand.jsx`, `styles/theme.css`, `public/brand/` | M |
| EFT-E02 Formularios/validaciones | 2 % | Parcial: valida en ambos lados en flujos existentes, pero falta Zod compartido y mensajes campo a campo. | `backend/routes/*.js`, `backend/schemas/`, `frontend/src/pages/*` | L |
| EFT-E03 Git, documentos y mantenimiento | 3 % | Parcial: README y docs existen; no hay Git local, ERS ni registro de correcciones; despliegue no verificado. | `README.md`, `docs/*`, raíz | M (externo Git/deploy) |
| EFT-E04 Backend, BD, REST y Swagger | 5 % | Bueno: monolito real, Neon, CRUD y OpenAPI; falta completar esquemas/errores en todas las rutas y modelo de estados. | `backend/routes/*`, `backend/docs/openapi.js` | M |
| EFT-E05 JWT, roles y privacidad | 3 % | Parcial-bueno: bcrypt, JWT, roles en API, CV privados; debilidades S01–S06. | `authMiddleware.js`, `auth.js`, `server.js`, `db.js`, frontend auth | L |
| EFT-E06 Ofertas y portal público | 3 % | Bueno: ofertas CRUD, publicación, portal, búsqueda, filtros, detalle y postulación pública. | `routes/ofertas.js`, `pages/Oportunidades.jsx`, `OfertasAdmin.jsx` | M |
| EFT-E07 Carpeta privada de CV | 4 % | Parcial: CV en Drive en carpeta privada, descarga autorizada; falta carpeta por postulación con código único, informe y transcripción. | `routes/postulaciones.js`, `services/googleDrive.js` | L |
| EFT-E08 Resend | 4 % | Parcial: solo contacto; faltan confirmación de postulante, aviso al analista y eventos de asignación/avance/cierre con registro. | `services/resend.js`, `routes/contacto.js` | M |
| EFT-E09 Calendar y Meet | 4 % | Parcial: Calendar sin Meet, invitados, persistencia ni reprogramación completa. | `services/googleCalendar.js`, `routes/calendario.js`, `pages/Calendar.jsx` | L |
| EFT-E10 Evaluaciones, Kanban y jefatura | 4 % | Parcial: solicitudes/evaluaciones existen; falta Kanban, historial/reversión, dashboard de jefatura con gráficos y atrasos. | `routes/solicitudes.js`, `pages/Solicitudes.jsx`, `Dashboard.jsx` | L |
| EFT-E11 IA y revisión humana | 2 % | Bueno-parcial: IA local con límites y revisión, pero criterios/sesgos/modo no se muestran bien y el proveedor no es configurable con fallback documentado. | `services/llm.jsx`, `routes/ia.js`, `MapaTalento.jsx` | M |
| EFT-E12 Testing y cobertura por capa | 4 % | Pendiente de volver a medir tras cambios; la base tiene 55 backend y 35 frontend; ejecutar cobertura completa y cerrar ≥85 % en cada capa. | `backend/*.test.js`, `frontend/src/**/*.test.jsx`, configuración | L |

### Presentación EFT-P01 a P08

| Indicador | Peso | Preparación actual | Esfuerzo |
|---|---:|---|---|
| P01 Problema, usuarios y metodología | 8 % | Documentación y comparación existen; falta lámina inicial de flujo y ensayo. | S |
| P02 Portal, postulación y carpeta | 6 % | Flujo público existe; carpeta/expediente completo y trazabilidad requieren cierre. | M |
| P03 Resend, Calendar y Meet | 7 % | Solo contacto/Calendar básicos; Meet e invitaciones faltan. | L |
| P04 Proceso, Kanban y jefatura | 7 % | Kanban y dashboard de jefatura faltan. | L |
| P05 Arquitectura, seguridad y API | 9 % | Docs y Swagger presentes; hay que ensayar defensa de S01–S06 y Entra ID simulado. | M |
| P06 IA y pruebas demostrables | 7 % | IA real local y pruebas existen; falta reporte 85 % por capa tras los cambios. | M |
| P07 Presentación personal y comunicación | 8 % | Depende del equipo: preparación, vestimenta y tiempo. | S |
| P08 Respuestas y defensa individual | 8 % | Requiere matriz de aportes por integrante y ensayo de preguntas técnicas. | M |

## 7. Prioridades de corrección

1. Persistencia del mapa y estados con historial/reversión (observaciones directas del docente).
2. PDF por defecto y editable secundario.
3. Resend para eventos del proceso, Calendar/Meet con persistencia.
4. Seguridad: CORS, SSL, helmet, rate limit, cookie/httpOnly o mitigación documentada, dominio interno.
5. Validaciones compartidas, mensajes por campo y modelo de ofertas/estados.
6. Documentación de marca, ERS, arquitectura, manual, pruebas, correcciones y preguntas de defensa.
7. Pruebas de ambas capas hasta ≥85 % de líneas y evidencia reproducible.
