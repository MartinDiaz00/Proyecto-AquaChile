# Guía de demo (10 minutos)

Ruta sugerida para la exposición. Cada paso indica qué mostrar y qué decir en una frase; el resto del tiempo queda para preguntas y para mostrar el código (`docs/ARQUITECTURA.md`).

## Antes de empezar (no cuenta en los 10 minutos)

- Backend y frontend corriendo en local; sesión iniciada con cuenta demo de administrador.
- Una oferta ya publicada en el portal y un candidato ficticio de ejemplo.
- Pestaña de Swagger (`/api/docs`) lista por si preguntan por la API.

## Guion por paso

1. **Problema (1 min):** reclutamiento y evaluaciones psicolaborales desordenados en planillas/correos sueltos. Presentar: «una aplicación web con portal público, carpeta privada por postulación y un solo flujo de estados trazable».
2. **Portal público (1,5 min):** `/oportunidades` sin login → buscar/filtrar → detalle con funciones, requisitos y beneficios → **Postular**.
3. **Postulación y carpeta (2 min):** enviar con un CV ficticio → mostrar el código `POST-…` de confirmación → entrar como analista y abrir la carpeta (CV privado, solo con sesión).
4. **Solicitud y estados (2 min):** crear solicitud con fecha límite → avanzar el estado con motivo → revertir con motivo → mostrar el historial inmutable en el detalle.
5. **Agenda con Meet (1,5 min):** agendar entrevista marcando Meet e invitado de prueba → mostrar el enlace guardado en la cita. *(Si Google no está autorizado en el momento, decir explícitamente que la integración está probada con mock y mostrar el registro local; no presentar el mock como llamada real.)*
6. **Tablero + jefatura (1 min):** el mismo cambio se ve en el Kanban; cambiar a la cuenta de jefatura y mostrar el panel de solo lectura y que la API responde 403 al intentar editar.
7. **Mapa de talento (1 min):** generar el mapa, cambiar de pestaña y volver: el análisis sigue guardado, con historial consultable y la advertencia de revisión humana.
8. **Cierre técnico (1 min):** Swagger en `/api/docs`, cobertura 91,41 % backend y 93,31 % frontend sobre el umbral 85 %, y estado real de integraciones.

## Contingencias

- **Ollama caído:** las funciones de IA usan el fallback local determinista; seguir la demo sin mencionar el fallo salvo que pregunten.
- **Google/Resend no disponibles:** mostrar los registros en BD (`notificaciones`, `eventos_calendario`) y declarar el estado real (mock probado, envío real pendiente de validación humana).
- **Credenciales demo:** nunca escribirlas en pantalla; si el login asistido está desactivado, ingresar manualmente fuera del tiempo cronometrado.
