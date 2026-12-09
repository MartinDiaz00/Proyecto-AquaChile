# SGP Psicolaboral — Aplicación web AquaChile

Aplicación web Full Stack para gestionar candidatos, solicitudes y evaluaciones psicolaborales.

## Tecnologías
- Frontend: React + Vite + Bootstrap.
- Backend: Node.js + Express.
- Base de datos: PostgreSQL en Neon.

## Cambios de esta versión
- Interfaz unificada y adaptable, con navegación lateral agrupada por tareas y acciones secundarias plegables.
- Login renovado con selector de cuentas activas, ingreso manual, contraseña visible/oculta y sesión persistente opcional.
- Contraseñas almacenadas como hash con bcrypt.
- Sesiones mediante JWT, conservadas en el navegador solo cuando el usuario lo solicita.
- Roles y permisos comprobados también en el backend.
- Pantalla de administración de usuarios, disponible solo para Administrador académico.
- Formulario de contacto con envío de correo mediante Resend desde el backend.
- Conserva las funciones existentes de candidatos, solicitudes, evaluaciones y dashboard.
- Saneado de texto: tildes, Ñ y símbolos se guardan siempre en UTF-8 válido.
- Validación de datos en la API (correos, fechas, largos y referencias).
- Sugerencias de aspectos a indagar con IA generativa, opcionales y editables.
- Extracción asistida de información profesional desde CV PDF/DOCX con citas verificables y revisión humana.
- Mapa descriptivo de talento con clústeres visuales basados en habilidades, experiencia y características profesionales.
- Detección asistida de posibles candidatos duplicados, con revisión humana.
- Búsqueda asistida de perfiles similares para una solicitud, basada en criterios laborales explícitos.
- Planilla inteligente con sugerencias profesionales respaldadas por citas, alertas de duplicados y exportación a Excel.
- Guías de entrevista generadas localmente con IA, adaptadas al cargo y al perfil, para apoyo del entrevistador.
- Agenda de entrevistas y evaluaciones sincronizada con Google Calendar.

## Roles
- **Administrador académico:** administración de usuarios, candidatos, solicitudes y evaluaciones.
- **Analista de Reclutamiento:** creación/edición de candidatos y creación de solicitudes.
- **Profesional Evaluador:** consulta de solicitudes, registro de evaluaciones y avance de estado.
- **Jefatura o contraparte simulada:** consulta del dashboard y solicitudes, sin modificar registros.

Los permisos son una propuesta coherente con los permisos simulados del MVP. El backend los valida en cada endpoint protegido.

## 1. Configurar Neon
1. Abre Neon y entra a SQL Editor.
2. Copia y ejecuta el archivo `neon/01_roles_y_usuarios.sql` (crea roles y usuarios del sistema).
3. Copia y ejecuta el archivo `neon/02_tablas_principales.sql` (crea `candidatos`, `solicitudes` y `evaluaciones`).
4. Ninguno de los scripts elimina ni modifica tablas existentes; solo crean si no existen.
5. Para habilitar CV y Google Drive, ejecuta también `neon/04_archivos_google_drive.sql`. Si ya tenías instalada la versión de OneDrive, esta migración conserva sus referencias antiguas.
6. Para guardar los datos del CV generado, ejecuta `neon/05_datos_cv_candidatos.sql`.
7. Ejecuta `neon/06_compatibilidad_candidatos.sql` para asegurar que la tabla tenga las columnas que utiliza la aplicación y mantener compatibles `correo` y `email`.
8. Para guardar automáticamente las respuestas de contacto, ejecuta `neon/07_mensajes_contacto.sql`.

## Enviar respuestas de Google Forms a Neon

Las respuestas del formulario de contacto se guardan en la tabla `mensajes_contacto`, separadas de los candidatos. La integración usa un activador de Google Apps Script y un endpoint HTTPS del backend protegido por un secreto compartido. **No pongas `DATABASE_URL` ni credenciales de Neon en Apps Script.**

1. Ejecuta `neon/07_mensajes_contacto.sql` en el SQL Editor de Neon.
2. Sube el proyecto a un repositorio privado de GitHub (no incluyas `backend/.env`) y crea en Render un **Web Service** desde ese repositorio. Usa `backend` como **Root Directory**, `npm install` como **Build Command** y `npm start` como **Start Command**. Conserva la configuración de Node del proyecto.
3. En **Environment** de Render, configura al menos `DATABASE_URL` con la cadena de Neon y `CONTACT_FORM_WEBHOOK_SECRET` con un secreto aleatorio. Para otras funciones del backend en Render, configura también sus variables requeridas (`JWT_SECRET`, credenciales de administrador y `GOOGLE_*`) como secretos del servicio. No pegues esos valores en el repositorio ni en esta conversación.
4. Genera un secreto localmente en PowerShell con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Usa el mismo valor para `CONTACT_FORM_WEBHOOK_SECRET` en Render y la propiedad `CONTACT_WEBHOOK_SECRET` de Apps Script. No guardes ese valor en un archivo `.gs`.
5. Espera a que Render despliegue y copie la URL HTTPS pública del servicio. Comprueba que `https://TU-SERVICIO.onrender.com/health` responde `{"ok":true}`.
6. En el formulario, vincula las respuestas a una hoja de Google Sheets. Desde esa hoja abre **Extensiones > Apps Script** y copia el contenido de `docs/google-forms-contacto.gs`.
7. En Apps Script, abre **Configuración del proyecto > Propiedades del script** y añade:
   - `CONTACT_WEBHOOK_URL` = `https://TU-SERVICIO.onrender.com/api/contacto/ingresos`
   - `CONTACT_WEBHOOK_SECRET` = el mismo secreto configurado en Render.
8. Ejecuta una vez `crearActivadorContacto` desde Apps Script y concede los permisos solicitados. El activador enviará cada respuesta nueva; si el formulario usa títulos de preguntas distintos, actualiza los nombres `"Nombre"`, `"Correo electrónico"`, `"Institución/empresa"`, `"Asunto"` y `"Mensaje"` en el script para que coincidan exactamente con los encabezados de la hoja.
9. Envía una respuesta de prueba y revisa Neon con:

```sql
SELECT id, nombre, correo, institucion, asunto, recibido_en
FROM mensajes_contacto
ORDER BY recibido_en DESC
LIMIT 10;
```

El mensaje se guarda con su texto completo en Neon. La respuesta se identifica de forma única para evitar duplicados si el activador reintenta el envío. El plan de Render puede dormir o tener límites; antes de usarlo con datos reales, revisa disponibilidad, costos y las políticas de privacidad aplicables.

## Codificación de texto (tildes, Ñ y símbolos)

La base de datos es UTF-8. Si un texto entra con la codificación rota, queda el carácter
`�` (U+FFFD) y se ve como "conexi�n" en pantalla. Para evitarlo:

- El backend sanea todo texto que entra (`backend/utils/texto.js`): repara mojibake
  ("conexiÃ³n" → "conexión"), quita caracteres de control y rechaza con un mensaje claro
  los textos donde el carácter original ya se perdió.
- La base tiene restricciones `CHECK` que impiden guardar `�` en cualquier columna de texto.
- Si necesitas revisar o reparar datos existentes:

```powershell
cd backend
npm run reparar-texto           # repara y aplica las restricciones
npm run reparar-texto -- --dry  # solo informa, no escribe
```

Este script también aplica `neon/03_sanitizacion_texto.sql`. Si prefieres ejecutarlo a mano,
copia y pega ese archivo en el SQL Editor de Neon **después** de la reparación.

## 2. Configurar backend
El backend requiere Node.js `>=20.16 <21` o `>=22.3` para procesar PDF con la
versión actual del extractor.

En PowerShell, desde la carpeta raíz del proyecto:

```powershell
cd backend
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edita `backend/.env` y completa estas variables, conservando tu `DATABASE_URL` actual si ya estaba configurada:
- `DATABASE_URL`: cadena de conexión de Neon.
- `JWT_SECRET`: secreto aleatorio largo, mínimo 32 caracteres.
- `LOGIN_ACCOUNT_SELECTOR`: `true` por defecto para la demostración académica; muestra nombre, correo y rol de las cuentas activas en el login, nunca contraseñas. Usa `false` en producción para dejar solo el ingreso manual y las cuentas recientes del navegador.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`: credenciales para crear el primer administrador. La contraseña debe tener al menos 12 caracteres.
- Para activar Google Drive, completa las variables `GOOGLE_*` descritas en la sección siguiente.

No compartas el archivo `.env` ni lo subas a GitHub.

## Formulario de contacto con Resend

El formulario de **Contacto** envía los mensajes desde el backend con Resend; la clave
no se incluye en el frontend. El mensaje se envía al equipo y se envía una confirmación
HTML al correo de quien completó el formulario. Configura en `backend/.env`:

- `RESEND_API_KEY`: clave secreta de Resend.
- `RESEND_TO_EMAIL`: buzón que recibirá los mensajes.
- `RESEND_FROM_EMAIL`: remitente verificado en Resend. Para pruebas puede usarse
  `onboarding@resend.dev`, sujeto a las restricciones de la cuenta; para producción,
  verifica un dominio en Resend y usa una dirección de ese dominio.

El endpoint requiere una sesión iniciada y limita los envíos por usuario. El correo
del remitente del formulario se configura como `Reply-To`; el nombre, correo,
institución, asunto y mensaje se validan en el backend. No uses variables `VITE_*`
para la clave de Resend.

Las sugerencias de IA se ejecutan localmente con [Ollama](https://ollama.com/download/windows)
y el modelo `qwen2.5:7b`; no requieren clave de API ni generan cargos por uso. Instala
Ollama y ejecuta `ollama run qwen2.5:7b` para descargar e iniciar el modelo. El archivo
del modelo ocupa aproximadamente 4.7 GB; el rendimiento depende de la memoria y el
hardware del equipo. El backend se conecta a `http://127.0.0.1:11434` por defecto.
Puedes cambiar `OLLAMA_MODEL` o `OLLAMA_URL` en `backend/.env` si necesitas otro modelo
o dirección. La función envía al modelo únicamente el nombre del cargo y su familia;
no envía datos del candidato ni notas de evaluación. Mantén Ollama en ejecución
mientras uses las sugerencias.

El mapa de talento usa por defecto un **agrupador local e inmediato**, sin Ollama ni servicios externos. Aplica reglas transparentes sobre habilidades, educación, área de cargo y experiencia explícitamente descrita; no puntúa ni recomienda personas para contratación. Los perfiles sin información profesional se muestran por separado.

Para probar la agrupación experimental con IA local, configura `MAPA_TALENTO_USAR_IA=true` en `backend/.env`, mantén Ollama activo y acepta tiempos de varios minutos en CPU. Ese modo no envía nombres, correos ni teléfonos al modelo. **No es necesario para presentar el mapa.**

La detección de posibles duplicados usa por defecto una comparación local e inmediata
de nombre, correo y teléfono; no requiere Ollama. La similitud profesional por sí sola
no marca a dos personas como duplicadas. Las coincidencias son sugerencias y deben
confirmarse manualmente. La aplicación nunca fusiona ni elimina registros automáticamente.
El análisis experimental con Ollama puede activarse con `POSIBLES_DUPLICADOS_USAR_IA=true`.

La **Planilla inteligente** reúne por candidato habilidades explícitas, experiencia
respaldada por texto, citas verificables, cargos relacionados disponibles en el sistema
y posibles duplicados. Usa por defecto un análisis **local e inmediato, sin Ollama**,
y funciona en los mismos perfiles profesionales sin enviar datos a servicios externos.
Se accede desde la navegación principal, se puede exportar a Excel y cada fila tiene
un estado de revisión humana que se conserva en el navegador actual. Su análisis usa
el perfil profesional, educación y habilidades registrados; no procesa los CV adjuntos.
Solo muestra citas que pueden verificarse en el texto original y no decide contrataciones.
El modo experimental con IA local puede activarse con `PLANILLA_INTELIGENTE_USAR_IA=true`.

En **Candidatos**, el botón **Analizar con IA** extrae propuestas de perfil
profesional, educación y habilidades desde un CV PDF o DOCX almacenado en Google
Drive. Cada propuesta incluye citas verificadas contra el texto extraído. La IA no
guarda los cambios: el usuario debe revisar las citas, editar el formulario y
guardar manualmente. El análisis se ejecuta solo si Ollama está en `localhost`;
antes de enviarlo al modelo se ocultan correos electrónicos y teléfonos con
etiqueta, pero el CV puede contener otros datos personales, por lo que solo deben
procesarse documentos cuyo uso esté autorizado. Los PDF escaneados requieren OCR
previo y los archivos DOC antiguos deben convertirse a PDF o DOCX.

Al crear una solicitud, la búsqueda de perfiles relacionados compara el cargo y los
criterios indicados con habilidades, educación y experiencia profesional registrada.
Envía al Ollama configurado los campos profesionales, sin las columnas de nombre ni
contacto. Revisa que los textos libres de los perfiles no incluyan datos personales.
Presenta coincidencias para revisión y no determina aptitud ni recomienda contratar
o descartar a una persona.

## Pruebas y cobertura

Las pruebas no llaman servicios reales: Resend, Google Calendar/Drive y el
proveedor de IA se simulan. Ambas capas exigen al menos 85 % de líneas.

```powershell
cd backend
npm.cmd test                  # pruebas de rutas
npm.cmd run test:all          # todas las pruebas del backend
npm.cmd run test:coverage     # cobertura con umbral de 85 % de líneas (falla si no se alcanza)
npm.cmd run test:coverage:report

cd ..\frontend
npm.cmd test
npm.cmd run test:coverage     # vitest con umbral de 85 % de líneas configurado en vite.config.js
npm.cmd run build
```

Los reportes quedan en `backend/coverage/` y `frontend/coverage/`. El detalle
de resultados y comandos reproducibles está en `docs/INFORME_PRUEBAS.md`.

## Guardar CV y reportes en Google Drive

La aplicación sigue usando Neon como fuente principal de los candidatos. Google Drive guarda los CV y los archivos Excel cuando una persona autorizada los sube o genera desde la interfaz. El backend usa OAuth para acceder al **Mi unidad de la cuenta institucional autorizada**; los archivos consumirán el almacenamiento de esa cuenta.

1. En [Google Cloud Console](https://console.cloud.google.com/), crea o selecciona un proyecto aprobado por tu institución y habilita **Google Drive API** y **Google Calendar API**.
2. Configura la pantalla de consentimiento OAuth. Si está disponible, selecciona audiencia **Interna** para limitar la autorización a las cuentas de la institución. Si la política de Workspace lo exige, pide al administrador que autorice la aplicación y el acceso a Drive.
3. Crea un **ID de cliente OAuth** de tipo **Aplicación web** y agrega exactamente `http://localhost:3000/oauth2callback` como URI de redirección autorizada. Copia el ID y el secreto al `backend/.env` como `GOOGLE_OAUTH_CLIENT_ID` y `GOOGLE_OAUTH_CLIENT_SECRET`.
4. Inicia sesión en Google Drive con la cuenta que será propietaria de los archivos. Dentro de **Mi unidad**, crea una carpeta raíz llamada `AquaChile` y otra llamada `Reportes`. Copia sus IDs desde las URL (`/folders/...`) a `GOOGLE_DRIVE_FOLDER_AQUACHILE_ID` y `GOOGLE_DRIVE_FOLDER_REPORTES_ID` en `backend/.env`. La aplicación creará automáticamente dentro de `AquaChile` una carpeta por candidato, nombrada con su nombre e ID para evitar colisiones, y guardará allí sus CV. No hagas públicas las carpetas.
5. Desde PowerShell, dentro de `backend`, ejecuta `npm run autorizar-drive`. Abre la URL que aparece, confirma que es la cuenta institucional correcta y acepta los permisos de Google Drive y Calendar. El script guarda automáticamente el refresh token en `backend/.env`; no lo compartas. Si ya autorizaste Drive antes, vuelve a ejecutar este paso para conceder el nuevo permiso de Calendar.
6. Ejecuta `neon/04_archivos_google_drive.sql`, `neon/05_datos_cv_candidatos.sql` y `neon/06_compatibilidad_candidatos.sql` en Neon, reinicia el backend y prueba una carga. La última migración conserva los correos existentes y adapta tablas preexistentes que usan `email` en vez de `correo`. En **Candidatos**, los roles Administrador académico y Analista de Reclutamiento pueden generar un CV Word con los datos registrados, subir/eliminar CV PDF, DOC o DOCX de hasta 10 MB y guardar un Excel. En **Solicitudes**, esos roles pueden guardar el Excel filtrado. La aplicación limita los reportes a 15 MB.

La integración solicita los permisos OAuth `drive` y `calendar.events`. Usa una cuenta institucional dedicada y obtén autorización para manejar CV, reportes y eventos de agenda. La página **Agenda** crea eventos en `GOOGLE_CALENDAR_ID` (`primary` por defecto) y muestra los eventos que crea la aplicación; no envía invitaciones por correo. Para usar un calendario compartido, configura su ID y confirma que la cuenta autorizada tenga acceso. `GOOGLE_CALENDAR_TIME_ZONE` usa `America/Santiago` por defecto. Si la pantalla OAuth está en modo **Prueba** para una aplicación externa, Google puede hacer expirar el refresh token después de 7 días; usa la audiencia interna institucional o consulta al administrador antes de operar con datos reales. Para un backend desplegado, configura también `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `GOOGLE_CALENDAR_ID`, `GOOGLE_CALENDAR_TIME_ZONE` y los IDs de carpeta en las variables secretas del servicio, nunca en el frontend.

Antes de subir cada Excel, la aplicación solicita confirmación: el listado de candidatos contiene datos de contacto y el reporte de solicitudes contiene “Aspectos a Indagar”. Confirma que su almacenamiento en Google Drive está autorizado y que la carpeta tiene acceso restringido. La exportación normal a Excel sigue disponible aunque Google Drive no esté configurado.

Los reportes se guardan en `Reportes` con fecha en el nombre. Si se vuelve a subir el mismo tipo de reporte durante ese día, se reemplaza el archivo con ese nombre en Google Drive. Los CV se guardan bajo `AquaChile/<nombre del candidato (ID)>`; el CV generado usa los datos de contacto, perfil profesional, educación, habilidades y postulación capturados en la ficha, con un encabezado visual y secciones ordenadas. Se puede regenerar con el botón **Generar CV Word**, que actualiza ese mismo documento en Drive. Completa y verifica esos datos antes de generarlo; no se incluyen experiencia laboral ni resultados de evaluaciones. Al eliminar un candidato desde la aplicación, también se eliminan sus CV de Google Drive.

Si migras desde una versión anterior, los CV ya almacenados en OneDrive no se copian automáticamente. Sus enlaces se conservan en la aplicación, pero debes borrar esos archivos directamente en OneDrive y luego quitar su referencia antigua desde la aplicación antes de eliminar al candidato.

Crea la primera cuenta administradora:

```powershell
npm run crear-admin
```

Después inicia el backend:

```powershell
npm run dev
```

El backend estará disponible en `http://localhost:4000`. La ruta raíz debe responder `API SGP Psicolaboral funcionando` y `/health` devuelve un estado JSON.

## 3. Configurar frontend
Abre una segunda terminal en la raíz del proyecto:

```powershell
cd frontend
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

El frontend usará `http://localhost:4000/api` por defecto. Si el backend está desplegado en Render, modifica `frontend/.env` y coloca la URL de tu servicio terminada en `/api`, por ejemplo `https://TU-SERVICIO.onrender.com/api`.

Abre la URL local que muestre Vite, normalmente `http://localhost:5173`.

## 4. Primer inicio de sesión
Usa el correo y contraseña definidos en `backend/.env` en `ADMIN_EMAIL` y `ADMIN_PASSWORD`.

Luego entra a **Usuarios** desde el menú para crear cuentas con sus roles. En el login puedes seleccionar una cuenta activa o escribir el correo manualmente; siempre debes ingresar su contraseña. No existe una contraseña universal ni se puede cambiar el rol desde el formulario: el rol lo asigna el backend. La opción **Mantener sesión iniciada** guarda la sesión en este navegador; si se desmarca, la sesión dura solo hasta cerrar la pestaña.

## Endpoints de autenticación
- `GET /api/auth/cuentas` — lista cuentas activas para el selector del login, sin contraseñas ni hashes; se desactiva con `LOGIN_ACCOUNT_SELECTOR=false`.
- `POST /api/auth/login` — recibe `{ "email": "...", "password": "..." }`.
- `GET /api/auth/me` — devuelve el usuario asociado al token.
- `GET /api/auth/usuarios` — lista usuarios; requiere Administrador académico.
- `POST /api/auth/usuarios` — crea usuario; requiere Administrador académico.
- `PATCH /api/auth/usuarios/:id/estado` — activa/desactiva cuenta; requiere Administrador académico.

## Endpoints de negocio
- `GET /api/candidatos`, `GET /api/candidatos/:id`, `POST /api/candidatos`, `PUT /api/candidatos/:id`, `DELETE /api/candidatos/:id`.
- `POST /api/archivos/candidatos/:id/cv`, `GET /api/archivos/cvs`, `DELETE /api/archivos/cvs/:id` — CV y enlaces de Google Drive; requiere rol Administrador académico o Analista de Reclutamiento. `DELETE /api/archivos/cvs/:id/referencia` quita metadatos antiguos de OneDrive, pero no elimina el archivo remoto.
- `POST /api/archivos/reportes/candidatos`, `POST /api/archivos/reportes/solicitudes` — recibe el Excel generado por el frontend y lo sube a Google Drive.
- `GET /api/solicitudes`, `POST /api/solicitudes`, `PATCH /api/solicitudes/:id/estado`.
- `GET /api/evaluaciones/:solicitudId`, `POST /api/evaluaciones`.
- `POST /api/ia/aspectos-indagar` — sugiere aspectos de entrevista usando el cargo y su familia; requiere Administrador académico o Analista de Reclutamiento.
- `POST /api/ia/mapa-talento` — agrupa perfiles por similitud profesional con reglas locales inmediatas; `MAPA_TALENTO_USAR_IA=true` activa opcionalmente Ollama. Requiere Administrador académico o Analista de Reclutamiento.
- `POST /api/ia/posibles-duplicados` — identifica pares con coincidencias explícitas localmente; `POSIBLES_DUPLICADOS_USAR_IA=true` activa opcionalmente Ollama. Requiere Administrador académico o Analista de Reclutamiento.
- `POST /api/ia/planilla-inteligente` — extrae sugerencias profesionales con evidencia verificable localmente; `PLANILLA_INTELIGENTE_USAR_IA=true` activa opcionalmente Ollama. Requiere Administrador académico o Analista de Reclutamiento.
- `POST /api/ia/analizar-cv` — analiza un CV PDF/DOCX en Google Drive y devuelve propuestas con citas verificables; requiere Administrador académico o Analista de Reclutamiento.
- `POST /api/ia/recomendar-candidatos` — busca perfiles con coincidencias laborales explícitas para el cargo; requiere Administrador académico o Analista de Reclutamiento.
- `GET /api/calendario/eventos` — consulta eventos de la aplicación en Google Calendar; requiere sesión.
- `POST /api/calendario/eventos` — agenda una entrevista o evaluación psicolaboral; requiere Administrador académico, Analista de Reclutamiento o Profesional Evaluador.

Todos devuelven `400` con un mensaje en español cuando el dato es inválido
(formato de correo, fecha, largo máximo, candidato o solicitud inexistente,
o texto con caracteres de codificación rotos).

## Datos ficticios para demostrar el Mapa de Talento

El proyecto incluye `backend/scripts/poblar-candidatos-demo.js` con 10 candidatos ficticios de operaciones acuícolas, calidad, mantenimiento, personas y logística. Hay perfiles sólidos, un perfil parcial y otro sin información profesional para comprobar todos los estados del mapa. Los correos usan el dominio reservado `example.com` y no representan personas reales.

Desde `backend`, la inspección no modifica datos:

```powershell
node scripts/poblar-candidatos-demo.js
```

**Advertencia:** el siguiente comando reemplaza todos los candidatos. También elimina sus solicitudes, evaluaciones y referencias de CV, e intenta borrar los CV asociados de Google Drive. No elimina archivos antiguos almacenados directamente en OneDrive.

```powershell
node scripts/poblar-candidatos-demo.js --aplicar
```

La carga se ejecuta en una transacción y verifica el conteo final. Si falla la parte de base de datos, la transacción se revierte para evitar cambios parciales.

## Importante antes de desplegar
- Configura `DATABASE_URL` y `JWT_SECRET` en el entorno del backend (por ejemplo Render).
- Configura `VITE_API_URL` para apuntar al backend desplegado y vuelve a construir el frontend.
- No expongas `DATABASE_URL` ni `JWT_SECRET` en variables `VITE_*` del frontend.
- Prueba todos los roles y endpoints antes de usar datos reales.
- Este MVP no implementa restablecimiento de contraseña ni recuperación por correo.
