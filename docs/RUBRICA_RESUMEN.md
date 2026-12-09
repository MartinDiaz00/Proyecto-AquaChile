# Rúbrica EFT DSY1104 AquaChile 2026 — resumen operativo

Fuente leída una vez: `C:\Users\ignac\Downloads\DSY1104_EFT_AquaChile_2026.pdf` (9 páginas). Este documento es la referencia de trabajo; no reemplaza el PDF original. La solución es una **aplicación web académica** de reclutamiento y evaluación psicolaboral, no una tienda ni un proyecto distinto.

## Ponderación

- EFT: **40 %** de la asignatura.
- Encargo: **40 %** de la EFT; presentación/defensa: **60 %**.
- Niveles: **100 / 80 / 60 / 30 / 0 %**, aplicados a la ponderación de cada indicador.
- Evaluación individual: implementación, aportes verificables en GitHub, respuestas y dominio técnico.
- Defensa completa: hasta **30 minutos**, con **máximo 10 minutos de exposición** y el resto para preguntas, demostración y validación.

## Encargo — EFT-E01 a EFT-E12

| Indicador | Criterio | Peso | Evidencia mínima esperada |
|---|---|---:|---|
| EFT-E01 | Interfaz React y UX responsive | 2 % | Vistas claras, coherentes con identidad AquaChile, accesibles y adaptables. |
| EFT-E02 | Formularios y validaciones | 2 % | Validación frontend/backend, mensajes precisos junto a campos y manejo de envíos/API. |
| EFT-E03 | Git, documentos y mantenimiento | 3 % | ERS, manual, informe técnico, Git, despliegue, mantenimiento y mejoras documentados. |
| EFT-E04 | Backend, BD, REST y Swagger | 5 % | Backend monolítico, persistencia real, CRUD, reglas de negocio y Swagger funcional. |
| EFT-E05 | JWT, roles y privacidad | 3 % | JWT y permisos en interfaz/API, CV privados, sesiones seguras y evolución a Entra ID explicada. |
| EFT-E06 | Ofertas y portal público | 3 % | Gestionar ofertas; portal sin login con búsqueda, consulta y postulación. |
| EFT-E07 | Carpeta privada de CV | 4 % | Carpeta única automática; CV almacenado, asociado, persistente y solo accesible con autorización. |
| EFT-E08 | Notificaciones Resend | 4 % | Correos verificables, plantillas profesionales, resultados y errores registrados. |
| EFT-E09 | Agenda Google y Meet | 4 % | Crear/reprogramar Calendar con invitados y Meet; persistir reserva y estados. |
| EFT-E10 | Evaluaciones, Kanban y jefatura | 4 % | Solicitudes, estados, bitácora y panel jefatura actualizados con datos persistentes. |
| EFT-E11 | IA y revisión humana | 2 % | IA integrada al proceso; criterios, sesgos, límites y revisión humana claros. |
| EFT-E12 | Testing y cobertura por capa | 4 % | Unitarias e interfaz aprobadas; cobertura de líneas ≥85 % en cada capa por separado. |

**Suma encargo: 40 %.**

## Presentación — EFT-P01 a EFT-P08

| Indicador | Criterio | Peso | Evidencia esperada |
|---|---|---:|---|
| EFT-P01 | Problema, usuarios y metodología | 8 % | Explica problema, usuarios, metodología, decisiones y mejoras desde EA3. |
| EFT-P02 | Portal, postulación y carpeta | 6 % | Demuestra oferta → postulación → carpeta privada → consulta autorizada. |
| EFT-P03 | Resend, Calendar y Meet | 7 % | Correos reales, reserva, enlace Meet e invitaciones integradas. |
| EFT-P04 | Proceso, Kanban y jefatura | 7 % | Solicitudes, evaluadores, Kanban, bitácoras e indicadores con persistencia. |
| EFT-P05 | Arquitectura, seguridad y API | 9 % | Infraestructura, privacidad, REST/Swagger, JWT, roles y mantenimiento. |
| EFT-P06 | IA y pruebas demostrables | 7 % | Explica IA/sesgos/revisión e interpreta pruebas y cobertura ≥85 %. |
| EFT-P07 | Presentación personal y comunicación | 8 % | Imagen profesional, estructura, claridad y tiempo. |
| EFT-P08 | Respuestas y defensa individual | 8 % | Responde, justifica decisiones y acredita contribuciones en GitHub. |

**Suma presentación: 60 %.**

## Requisitos funcionales consolidados

1. Ofertas: borrador/publicar/despublicar/cerrar; datos completos, datos ficticios verosímiles y filtros públicos.
2. Carpeta privada: CV y, cuando corresponda, informe psicolaboral y anotaciones/transcripción autorizada; validación por contenido y tamaño.
3. Resend: confirmación postulante, aviso analista, asignación, avance y cierre; sin CV adjuntos ni claves expuestas.
4. Calendar/Meet: fecha, hora, participantes, invitados, reprogramación y persistencia de ID/estado/URL.
5. Interno: candidatos, solicitudes, analistas, evaluadores, bitácoras, observaciones, resultados y estados Pendiente → En proceso → Finalizada.
6. Jefatura: lectura, gráficos, filtros por evaluador/responsable, carga, plazos y atrasos.
7. Seguridad: JWT, roles efectivos, acceso separado, privacidad y dominio interno @aquachile.cl simulado si corresponde.
8. IA: síntesis/preguntas/estimación orientativa con CV ficticio, nunca descarte automático.
9. Entra ID: simulación o integración autorizada; no conexión corporativa obligatoria.
10. Tutorial guiado por perfiles internos, accesible y omisible.

## Entregables obligatorios

- Repositorio(s) público(s), historial y aportes por integrante.
- Comprimidos sin dependencias, `.env`, contraseñas, claves, tokens o credenciales.
- Manual profesional con capturas de portal, postulación, carpetas/CV, notificaciones, Calendar/Meet, roles, Kanban, jefatura e IA.
- Informe técnico, informe de pruebas, ERS y registro de correcciones EA2/EA3/AquaChile con responsables y evidencia.
- Enlaces despliegue o instrucciones verificables, cuentas/correos ficticios y limitaciones conocidas.

## Condiciones no negociables de presentación

- Formularios y recursos preparados antes; no completar entregas durante la exposición.
- No presentar mocks como integraciones reales.
- Mostrar estado real y evidencia técnica si algo falla.
- Vestimenta formal/semiformal, puntualidad, participación de todos y lenguaje técnico/funcional apropiado.
- La lámina inicial debe resumir el flujo completo; la lectura o video no reemplaza la defensa.

## Seguridad y alcance

- Solo candidatos, correos, CV y antecedentes ficticios.
- No publicar contraseñas, claves, tokens, CV reales ni información personal.
- Sin microservicios ni integraciones Microsoft Forms/Power Automate/Planner/OneDrive/SharePoint/Copilot obligatorias.
- Aplicación web académica, no productiva; Entra ID e infraestructura privada se documentan como evolución.
