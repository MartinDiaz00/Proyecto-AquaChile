# Preguntas probables de defensa (material de estudio)

Respuestas breves para estudiar; no son un guion para leer en la exposición.

## Frontend y backend

1. **¿Por qué monolito y no microservicios?** Alcance académico y despliegue simple: un Express sirve la API REST y el estado vive en Neon; separar servicios agregaría red y despliegues sin beneficio para 4 roles y un flujo lineal.
2. **¿Qué hace el frontend y qué el backend?** El frontend muestra y valida UX; el backend autoriza, valida reglas y persiste. Nada de seguridad depende solo del menú: cada endpoint privado exige JWT y rol.
3. **¿Por qué React con contextos y no Redux?** El estado global es sesión, datos del dominio y toasts; Context alcanza y evita dependencias. Los datos remotos se cargan una vez y se actualizan tras mutaciones.
4. **¿Cómo se protege una ruta en el frontend?** Guardas `SoloConPermiso` por rol y rutas públicas separadas. Es UX: si alguien llama la API sin token, responde 401 igual.
5. **¿Qué pasa si el backend no responde?** La UI muestra error comprensible y estados de carga/vacío; no quedan datos cargados fantasma porque el contexto parte vacío.

## API y base de datos

6. **¿Cómo está organizada la API?** REST por recurso bajo `/api`: auth, candidatos, solicitudes, evaluaciones, ofertas, postulaciones, archivos, calendario, ia, mapa-talento, documentos, contacto y jefatura.
7. **¿Dónde está la especificación?** OpenAPI 3 en `/api/docs` con Swagger UI y el JSON en `/api/openapi.json` (47 rutas), generada con swagger-jsdoc desde `backend/docs/openapi.js`.
8. **¿Cómo versionan el esquema?** Migraciones SQL numeradas e idempotentes en `neon/` (01 a 12); nunca se modifica una migración ya aplicada, se agrega la siguiente.
9. **¿Por qué el historial es inmutable?** Es bitácora de auditoría: un trigger impide UPDATE/DELETE; el cambio de estado y su fila de historial se escriben en una sola transacción con `FOR UPDATE`.
10. **¿Por qué `historial_estados.entidad_id` es texto?** Porque coexisten solicitudes con ID entero y postulaciones con UUID en la base real; texto admite ambos sin perder la compatibilidad.
11. **¿Qué es el código `POST-…`?** Identificador legible y único de la carpeta privada de cada postulación, derivado del ID (numérico rellenado o resumen hex del UUID).

## JWT, roles y privacidad

12. **¿Cómo funciona el login?** Email + contraseña contra `usuarios_sistema` con `bcrypt.compare`; si calza y la cuenta está activa, se firma un JWT con expiración configurable.
13. **¿Dónde viaja el token?** Cabecera `Authorization: Bearer` en cada llamada autenticada; el middleware verifica firma, expiración, existencia y estado activo de la cuenta en BD.
14. **¿Qué pasa con un token de un usuario desactivado?** El middleware lo rechaza con 401 porque consulta la cuenta actual, no solo la firma.
15. **¿Cómo se aplican los roles?** `requireRole(...)` por endpoint en el backend (401 sin sesión, 403 sin rol) y permisos equivalentes en menú/rutas del frontend.
16. **¿Quién puede ver un CV?** Solo roles de gestión con sesión; el endpoint de descarga exige autorización y el archivo nunca es público ni lleva enlace compartido.
17. **¿Por qué el token vive en storage del navegador?** Decisión académica conocida y documentada como riesgo (S02 en `docs/AUDITORIA.md`); la evolución propuesta es cookie `httpOnly`/`SameSite`/`Secure`, no aplicada sin aprobación.
18. **¿Cómo se simula Entra ID?** Cuentas locales solo `@aquachile.cl` con rol único por usuario, espejo del modelo de claims; el flujo OIDC real está documentado en `docs/ENTRA_ID_SIMULADO.md` y no se conecta a ningún tenant.

## Resend, Calendar y Drive

19. **¿Cómo se envían los correos del proceso?** Desde el backend con Resend: confirmación al postulante, aviso al equipo/analista, asignación y cambios/cierre de estado, sin adjuntos ni datos sensibles.
20. **¿Qué pasa si Resend falla?** No se revierte el negocio: el envío es post-COMMIT y no bloqueante; el intento queda en la tabla `notificaciones` como fallido con su error.
21. **¿Cómo se crea el Meet?** `events.insert` con `conferenceData.createRequest` y `conferenceDataVersion: 1`; si hay invitados, `sendUpdates: "all"`.
22. **¿Cómo se persiste la reserva?** Espejo local en `eventos_calendario`: ID de Google, fechas, estado, enlace Meet/HTML e invitados; al listar se enriquece con ese registro.
23. **¿Cómo se reprograma conservando Meet?** Se vuelve a pedir videollamada en el PATCH solo si el usuario la solicita en el formulario; si no, no se crea una nueva.
24. **¿Dónde viven los CV?** En carpetas privadas de Drive por candidato/postulación; la BD guarda metadatos (item, tipo, tamaño) y descarga solo con rol autorizado.
25. **¿Qué pasa si Drive falla a mitad de una postulación?** Se revierte la transacción y se elimina el archivo huérfano en Drive; no queda postulación sin CV ni CV sin postulación.

## IA y proceso

26. **¿Qué IA usan y dónde corre?** Ollama local (`qwen2.5:7b`) por defecto solo en localhost; un túnel remoto exige habilitación explícita `OLLAMA_PERMITIR_REMOTO=true`.
27. **¿Qué pasa si Ollama no responde?** Fallback determinista local: extracción literal de oraciones del CV con citas, lista de aspectos y guía de entrevista por plantilla, todo marcado para revisión humana.
28. **¿La IA descarta candidatos?** No: agrupa, sugiere y extrae propuestas con citas verificables; nunca puntúa, ordena ni decide contratación, y la UI lo advierte.
29. **¿Qué datos salen hacia el modelo?** Solo texto profesional anonimizado (sin nombre/correo/teléfono salvo reglas de redacción); el CV se trata como contenido no confiable.
30. **¿Cómo se revierte un estado?** Botón Revertir con motivo obligatorio: el backend valida la transición contra `shared/estados.json`, bloquea la fila (`FOR UPDATE`) y escribe estado + historial en una transacción.
31. **¿Se puede saltar de Pendiente a Finalizada?** En solicitudes no (secuencia estricta); en postulaciones la definición compartida permite saltos de avance. La regla vive en un solo JSON consumido por ambas capas.
32. **¿Qué pasa con dos cambios simultáneos?** El segundo espera el bloqueo de fila y luego se valida contra el estado ya actualizado; no hay corrupción ni historial perdido.
33. **¿Cómo se calcula un atraso?** Solicitud no finalizada con `fecha_limite` anterior a hoy; el panel de jefatura y el tablero lo muestran, y la fecha límite es opcional al crear.

## Pruebas y despliegue

34. **¿Cómo prueban sin servicios reales?** Mocks de Resend/Google/Ollama y BD simulada por pruebas; ninguna prueba llama servicios externos.
35. **¿Qué cobertura tienen?** Líneas: backend 91,41 % y frontend 93,31 % con inclusión completa de archivos (`npm run test:coverage` en cada capa, con umbral 85 % que hace fallar el comando si baja).
36. **¿Qué NO está probado en vivo?** El envío real de Resend y la creación real de Meet (requieren validación humana con credenciales); están probados con mocks y tienen scripts `backend/scripts/prueba-*.js`.
37. **¿Cómo despliegan?** Dos servicios en Render desde GitHub (API + frontend estático) con variables de entorno; las migraciones SQL se aplican manualmente en Neon antes de desplegar código nuevo.
38. **Limitación del hosting:** el disco de Render es efímero, por eso archivos y reportes viven en Drive/BD y el túnel de Ollama es solo para desarrollo.
39. **¿Cómo reproducen todo local?** `npm install` en ambas carpetas, `.env` desde `.env.example`, aplicar `neon/01…12` en orden, `npm run dev` en backend y frontend; detalle en `README.md`.
40. **¿Qué harían con más tiempo?** Cookie httpOnly tras aprobación, E2E con Playwright y credenciales demo, captchas/rate-limit distribuido, y notificaciones in-app además del correo.

## Diseño y defensa

41. **¿De dónde sale la paleta?** Es una derivación del diseño existente, documentada como **no oficial** en `docs/MARCA.md` porque el logotipo/manual oficial no fue entregado.
42. **¿Por qué no redibujaron el logo?** El marcador provisional se reemplaza tal cual cuando llegue el archivo oficial, respetando zona de protección y sin recolorear.
43. **Contraste AA: ¿qué corrigieron?** Texto secundario y botón primario no llegaban a 4,5:1; se oscurecieron solo en intranet/portal (login intacto) y quedó medido en `docs/MARCA.md`.
44. **Accesibilidad aplicada:** labels asociados, foco visible, `aria-label` en acciones de íconos, roles de diálogo/progreso, navegación por teclado en modales y `prefers-reduced-motion` respetado.
45. **Decisión más discutible:** mantener JWT en storage del navegador por alcance académico, documentando el riesgo S02 y la migración a cookie httpOnly como propuesta aprobada pendiente.
46. **¿Qué comportamiento defenderían con una demo en vivo?** El flujo completo: oferta publicada → postulación con código y carpeta → solicitud con fecha límite → agenda con Meet → avance/reversión con historial → Kanban → panel de jefatura de solo lectura.
