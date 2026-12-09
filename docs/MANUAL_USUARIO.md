# Manual de usuario — SGP Psicolaboral · AquaChile

> **Capturas:** las imágenes están marcadas como `[CAPTURA: ...]`. En la Fase 5
> (E2E con navegador) deben reemplazarse por capturas reales con la cuenta demo.
> No usar capturas de otros sistemas ni imágenes con datos reales: solo
> candidatos y correos ficticios.

## Acceso y roles

| Rol | Qué puede hacer |
|---|---|
| Administrador académico | Todo: usuarios, ofertas, candidatos, solicitudes, agenda, mapa y documentos. |
| Analista de Reclutamiento | Ofertas y postulaciones, candidatos, solicitudes y agenda. |
| Profesional Evaluador | Solicitudes asignadas, tablero, agenda y registro de evaluaciones. |
| Jefatura o contraparte simulada | Solo lectura: solicitudes, tablero y panel de jefatura. La API responde 403 si intenta modificar. |
| Postulante (portal público) | Ver ofertas y postular con su CV, sin cuenta. |

Ingreso: en el login, seleccionar una cuenta del selector o escribir el correo
institucional `@aquachile.cl` y su contraseña.

`[CAPTURA: pantalla de login con selector de cuentas]`

## Portal público (sin login)

1. **Oportunidades:** buscar por texto (cargo, ubicación o palabras clave) y
   filtrar por categoría (familia de cargo). Las tarjetas muestran cargo,
   ubicación, modalidad y cupos.
2. **Detalle de oferta:** descripción, funciones, requisitos, beneficios y
   rango salarial; botón **Postular a esta oferta**.
3. **Formulario de postulación:** nombre, correo, teléfono opcional con formato
   `+56` (ej: +56 9 1234 5678) y CV en PDF, DOC o DOCX (máx. 10 MB). Al enviar,
   la aplicación muestra el **código de postulación** (ej: `POST-000042`) y
   envía una confirmación al correo si Resend está configurado.

`[CAPTURA: portal de oportunidades con búsqueda y filtros]`
`[CAPTURA: detalle de oferta con botón Postular]`
`[CAPTURA: confirmación de postulación con código]`

## Analista / Administrador: ofertas y postulaciones

- **Ofertas:** crear con cargo, categoría, ubicación, modalidad, fecha,
  cupos, descripción, funciones, requisitos, beneficios y sueldos; el estado
  puede ser Borrador, Publicada, Despublicada o Cerrada y se cambia con los
  botones de la tabla. Solo las **publicadas** aparecen en el portal.
- **Postulaciones:** pestaña junto a Ofertas. Permite cambiar el estado
  (Recibida → En revisión → Evaluando → Descartada/Contratada), descargar el
  CV y abrir la **carpeta privada**.

`[CAPTURA: administración de ofertas con estados]`

### Carpeta privada de postulación

Desde **Carpeta** en una postulación se ve su código, el nombre de la carpeta
y sus documentos: el CV del postulante y los que el equipo agregue
(**informe psicolaboral** o **transcripción**, en PDF/DOC/DOCX/TXT). Los
documentos solo se descargan con sesión autorizada.

`[CAPTURA: carpeta privada con CV, informe y transcripción]`

## Candidatos

- Crear/editar con nombre, correo, teléfono (+56), RUT opcional
  (ej: 12345678-5), cargo, familia de cargo, perfil, educación y habilidades.
  El RUT y el teléfono se validan en pantalla y en el servidor.
- **Subir CV** (PDF/DOC/DOCX) a Drive y **Generar CV Word** cuando existan
  perfil, educación o habilidades.
- **Analizar con IA** (solo en CV PDF/DOCX de Drive): propone textos con citas
  del CV; se revisan y se guardan manualmente desde el formulario.
- **Herramientas:** revisar posibles duplicados (sugerencias locales, nunca
  combina ni elimina) y guardar el Excel de candidatos en Drive.

`[CAPTURA: ficha de candidato con documentos y herramientas IA]`

## Solicitudes y evaluaciones

- **Nueva solicitud:** candidato, origen, cargo y familia, fecha de solicitud,
  **fecha límite** opcional, responsable, evaluador asignado opcional y
  aspectos a indagar (con sugerencia de IA opcional, siempre revisable).
- **Listado:** buscar por candidato/cargo, filtrar por estado/fecha; la fecha
  límite vencida se marca **Atrasada**.
- **Detalle:** datos completos, **historial de estados** (quién, cuándo y
  motivo) y formulario de evaluación psicolaboral (fecha, resultado y
  observaciones). Guardar la evaluación cierra el proceso dejando historial.
- **Exportar:** Excel con filtros activos; el respaldo en Drive es opcional y
  exige confirmación (contiene datos personales).
- **Tablero (Kanban):** columnas Pendiente / En proceso / Finalizada con los
  mismos botones Avanzar/Revertir.

`[CAPTURA: detalle de solicitud con historial de estados]`
`[CAPTURA: tablero Kanban con tarjetas y atrasos]`

### Procedimiento de reversión de estado (obligatorio leer)

1. En el listado, tablero o detalle, pulsar **Revertir**.
2. Escribir el **motivo** (obligatorio) y confirmar.
3. El estado anterior y el motivo quedan para siempre en el historial; no se
   pueden editar ni borrar. Una notificación del cambio se registra en el
   sistema (correo al equipo y, en postulaciones, también a la persona).

## Agenda

- Crear cita eligiendo candidato, tipo (Entrevista o Evaluación
  psicolaboral), fecha/hora futura, duración, lugar u observaciones.
- Marcar **Google Meet** para generar videollamada y agregar invitados de
  prueba (correos separados por coma, máx. 5). La cita guarda su enlace de
  Meet y su enlace de Google Calendar.
- Editar reprograma (Meet solo se regenera si se vuelve a marcar) y eliminar
  cancela la cita.

`[CAPTURA: formulario de agenda con Meet e invitados]`
`[CAPTURA: cita con enlace de Meet visible]`

## Mapa de talento

Genera agrupaciones por habilidades, educación, área y experiencia explícita.
El análisis **queda guardado**: al volver a la vista se carga el último y el
selector «Análisis guardados» permite consultar versiones anteriores. Es
descriptivo, no evaluativo: no puntúa ni descarta personas y exige revisión
humana.

`[CAPTURA: mapa de talento con selector de análisis guardados]`

## Panel de jefatura

Solo lectura: indicadores (totales, pendientes, en proceso, finalizadas,
atrasadas y próximas a vencer), gráficos por estado, carga por
responsable/evaluador y tabla de solicitudes atrasadas según su fecha
límite. Incluye filtro por responsable/evaluador. Cualquier intento de
edición desde este rol recibe 403 de la API.

`[CAPTURA: panel de jefatura con KPI, gráficos y atrasos]`

## Tutorial guiado

Al ingresar, un tutorial breve muestra las funciones según el rol. Se puede
**Omitir** (no vuelve a aparecer solo) y reabrir cuando quieras con el botón
de ayuda del menú de usuario.

## Documentos descargables

Los documentos generados por la aplicación se descargan en **PDF** por
defecto: CV generado, listado de solicitudes e informe de evaluación. Si
necesitas editar el CV, usa la opción secundaria en formato Word (DOCX).
Los CV que suben las personas no se convierten: quedan tal cual fueron
enviados, validados por tipo y tamaño.

## Problemas frecuentes

- **«Debes iniciar sesión»:** la sesión venció; vuelve a ingresar.
- **403 / sin permiso:** tu rol no puede realizar esa acción (jefatura es solo lectura).
- **Correo de confirmación no llegó:** el envío puede estar registrado como
  fallido en el sistema; revisa con el administrador la configuración de Resend.
- **El enlace de Meet no aparece:** la cita se creó sin marcar Meet; edítala y
  vuelve a marcar la videollamada.
