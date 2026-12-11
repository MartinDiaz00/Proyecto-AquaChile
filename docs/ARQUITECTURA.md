# Arquitectura — SGP Psicolaboral · AquaChile

Aplicación web académica (DSY1104, Duoc UC) para reclutamiento y evaluación
psicolaboral: portal público de ofertas, postulaciones con carpeta privada,
solicitudes con estados e historial, agenda con Google Calendar/Meet, mapa de
talento persistente, panel de jefatura en solo lectura y apoyo de IA local con
revisión humana obligatoria.

## Capas

```mermaid
flowchart LR
    subgraph Cliente["Frontend (React 19 + Vite + Bootstrap 5.3)"]
        UI["Páginas según rol<br/>Router 7: portal público + intranet"]
        CTX["AuthContext / DataContext / ToastContext"]
        UI --> CTX
    end
    subgraph Servidor["Backend (Express 5, monolito)"]
        API["Rutas /api/*<br/>JWT + requireRole por endpoint"]
        DOM["Dominio compartido<br/>shared/estados.json"]
        SVC["Servicios: Resend, Calendar, Drive, IA (Ollama/local), documentos"]
        PDF["Generación PDF/DOCX<br/>(pdfkit + docx)"]
        API --> DOM
        API --> SVC
        API --> PDF
    end
    subgraph Datos["Persistencia"]
        NEON[("Neon PostgreSQL<br/>migraciones neon/01–12")]
        DRIVE[("Google Drive<br/>carpetas privadas por postulación")]
    end
    subgraph Externos["Servicios externos"]
        RESEND["Resend (correos del proceso)"]
        GCAL["Google Calendar + Meet"]
        OLLAMA["Ollama local (qwen2.5:7b)<br/>o fallback determinista"]
    end
    UI -- "HTTPS/JSON + Bearer JWT" --> API
    API --> NEON
    SVC --> DRIVE
    SVC --> RESEND
    SVC --> GCAL
    SVC --> OLLAMA
```

- **Frontend:** SPA con rutas públicas (`/oportunidades`, detalle, `/postular/:id`)
  sin sesión y rutas internas protegidas por rol (menú y guardas en la UI; la
  autorización real se exige en cada endpoint del backend). Contextos para
  sesión, datos del dominio y notificaciones toast. El login no se rediseña.
- **Backend:** monolito Express con routers por recurso, middleware JWT +
  roles en cada ruta privada, validación en servidor con mensajes por campo,
  rate limiting en login/webhooks, `helmet` y CORS con allowlist.
- **Dominio compartido:** `shared/estados.json` es la única fuente de estados y
  transiciones (solicitud secuencial; postulación con saltos permitidos según
  definición); frontend y backend lo consumen igual.
- **Base de datos:** Neon (PostgreSQL). Migraciones idempotentes numeradas en
  `neon/`; la 09 creó el mapa persistente, la 10 el historial inmutable, la 11
  notificaciones/eventos/carpeta/fecha límite, la 12 el RUT de candidatos, la 13
  la alineación del CHECK de estado de postulaciones con el dominio compartido,
  la 14 el vínculo postulación ↔ candidato y la 15 el estado leído de notificaciones.
  En la base real, `postulaciones.id` es UUID y `ofertas.id` entero: el código
  acepta ambos esquemas de ID.
- **Documentos:** se generan en el backend; PDF por defecto (`application/pdf`)
  y DOCX editable solo para el CV generado.

## Flujo completo de una petición (postulación pública)

1. La persona abre `/oportunidades`, consulta el detalle y completa
   `/postular/:id` con nombre, correo, teléfono opcional (formato +56) y CV.
2. El frontend valida por campo y envía `multipart/form-data` a
   `POST /api/postulaciones/oferta/:id` (sin sesión, con límite por IP).
3. El backend valida tipo/tamaño y **firma real** del CV (PDF/DOC/DOCX), abre
   una transacción, verifica que la oferta esté publicada, inserta la
   postulación y deriva su código único (`POST-…`) y carpeta.
4. Sube el CV a la carpeta privada de Drive de esa postulación; si algo falla,
   revierte la transacción y limpia el archivo huérfano.
5. Confirma (COMMIT) y **después**, sin bloquear la respuesta, notifica por
   Resend a la persona y al equipo, registrando el resultado en la tabla
   `notificaciones`.
6. Internamente, el analista revisa la carpeta (`/postulaciones/:id/carpeta`:
   CV, informe psicolaboral y transcripción, solo con rol autorizado), crea
   solicitudes si corresponde y agenda con Meet; cada cambio de estado guarda
   historial inmutable en la misma transacción que el nuevo estado.

## Tecnologías y por qué

| Pieza | Elección | Motivo |
|---|---|---|
| Frontend | React 19 + Vite 8 + React Router 7 | SPA rápida en desarrollo y build; rutas por rol y portal público en una sola app. |
| UI | Bootstrap 5.3 + Bootstrap Icons + tokens CSS propios | Componentes consistentes y accesibles sin dependencias pesadas de UI; los colores se sobrescriben por variables (ver `docs/MARCA.md`). |
| Backend | Express 5 (monolito) | Alcance académico: despliegue simple, sin microservicios innecesarios. |
| Datos | PostgreSQL en Neon + migraciones SQL numeradas | Persistencia real, relaciones e índices; historial inmutable con trigger. |
| Auth | JWT Bearer + bcrypt + roles por endpoint | Estándar simple para la rúbrica; la evolución a Entra ID está simulada (cuentas locales del dominio institucional con rol único, sin conexión a un tenant real). |
| Correo | Resend desde el backend | Plantillas HTML, registro de éxito/error en BD, sin exponer la clave en el frontend. |
| Agenda | Google Calendar API (googleapis) | Eventos con invitados y Meet (`conferenceData`), con espejo local persistente. |
| Archivos | Google Drive (carpetas privadas por entidad) | CV e informes fuera del disco efímero del hosting; descarga solo autorizada. |
| IA | Ollama local (`OLLAMA_URL`/`OLLAMA_MODEL`) con fallback determinista local | Sin costo por uso ni envío de CV a terceros por defecto (solo localhost o túnel propio explícito); si Ollama no responde, extracción local literal con citas. |
| Documentos | pdfkit (PDF) + docx (editable) | PDF por defecto generado en servidor, no impresión del navegador. |
| API docs | OpenAPI 3 servida con swagger-ui-express + swagger-jsdoc | Contrato visible en `/api/docs` y `/api/openapi.json` sin CDN externo para la UI. |
| Pruebas | `node:test` + c8 (backend), Vitest + Testing Library (frontend) | Sin servicios reales en tests; umbral de líneas ≥85 % verificado por comando en ambas capas. |

## Integraciones externas: estado real

| Integración | Estado |
|---|---|
| Resend | Implementado con registro en BD y probado con mocks. Envío real pendiente de validación humana: `backend/scripts/prueba-resend.js` con `DESTINATARIO_PRUEBA_EMAIL` autorizado. |
| Google Calendar + Meet | Implementado (crear/reprogramar con `conferenceDataVersion: 1`, invitados y persistencia local) y probado con mock de `googleapis`. Requiere refresh token vigente: `backend/scripts/prueba-calendar.js` tras reautorizar con `npm run autorizar-drive`. |
| Google Drive | Implementado para CV/reportes/carpetas; depende de la misma autorización OAuth. |
| Ollama | Local verificado en desarrollo (`qwen2.5:7b`); acceso remoto para Render pendiente (túnel propio con `OLLAMA_PERMITIR_REMOTO=true`). Sin Ollama, el fallback local cubre análisis de CV, aspectos y guía. |
| Microsoft Entra ID | **Simulado**, sin conexión real: cuentas locales del dominio institucional con rol único por usuario, equivalentes a los claims de una app registration (flujo OIDC reemplazado por el login local actual). |

## Despliegue y limitaciones conocidas

- Dos servicios en Render (backend Express + frontend estático) alimentados
  desde GitHub con despliegue automático al empujar a `main`. Antes de
  desplegar el backend nuevo en un entorno nuevo hay que aplicar las
  migraciones pendientes en Neon en orden (01 a 15).
- El disco de Render es efímero: por eso los archivos viven en Drive y la
  evidencia/pruebas viven en el repo, no en el servidor.
- Variables obligatorias del backend en `.env` (sin valores en el repo):
  `DATABASE_URL`, `JWT_SECRET` (≥32 caracteres), CORS, Resend, Google OAuth,
  Ollama y secretos de webhooks. Detalle en `backend/.env.example`.
