const swaggerJsdoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

const definicion = {
  openapi: "3.0.3",
  info: {
    title: "SGP Psicolaboral — AquaChile API",
    version: "1.0.0",
    description: "API REST para ofertas, postulaciones, candidatos y evaluaciones psicolaborales. JWT se envía como Bearer en Authorization.",
  },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
    schemas: {
      Error: { type: "object", properties: { error: { type: "string", example: "Datos inválidos." } } },
      Login: {
        type: "object", required: ["email", "password"],
        properties: { email: { type: "string", format: "email", example: "administrador@aquachile.cl" }, password: { type: "string", format: "password", example: "CLAVE_FICTICIA_DEMO" } },
      },
      Oferta: {
        type: "object", required: ["cargo", "categoria", "ubicacion", "modalidad", "fecha_publicacion", "cupos", "descripcion", "funciones", "requisitos"],
        properties: {
          cargo: { type: "string", example: "Mecánico de Mantenimiento Industrial" },
          categoria: { type: "string", example: "Operario Calificado" },
          ubicacion: { type: "string", example: "Puerto Montt" },
          modalidad: { type: "string", enum: ["Presencial", "Hibrida", "Remota"], example: "Presencial" },
          fecha_publicacion: { type: "string", format: "date", example: "2026-11-30" },
          cupos: { type: "integer", minimum: 1, example: 2 },
          descripcion: { type: "string", example: "Mantenimiento de equipos de planta." },
          funciones: { type: "string", example: "Mantenimiento preventivo y correctivo." },
          requisitos: { type: "string", example: "Técnico en mecánica y experiencia industrial." },
          beneficios: { type: "string", example: "Capacitación y beneficios de planta." },
          sueldo_min: { type: "integer", nullable: true, example: 650000 },
          sueldo_max: { type: "integer", nullable: true, example: 850000 },
          publicada: { type: "boolean", example: true },
          estado: { type: "string", enum: ["borrador", "publicada", "despublicada", "cerrada"], example: "publicada" },
        },
      },
      Postulacion: {
        type: "object", required: ["nombre", "correo", "cv"],
        properties: {
          nombre: { type: "string", example: "Postulante Ficticio" },
          correo: { type: "string", format: "email", example: "postulante@example.com" },
          telefono: { type: "string", example: "+56 9 0000 0000" },
          cv: { type: "string", format: "binary", description: "PDF, DOC o DOCX de prueba, máximo 10 MB." },
        },
      },
    },
  },
  paths: {
    "/auth/login": { post: { tags: ["Autenticación"], summary: "Inicia sesión y devuelve JWT", requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Login" } } } }, responses: { 200: { description: "Token y usuario" }, 400: { description: "Datos incompletos" }, 401: { description: "Credenciales incorrectas" } } } },
    "/auth/me": { get: { tags: ["Autenticación"], summary: "Consulta el usuario autenticado", security: [{ bearerAuth: [] }], responses: { 200: { description: "Usuario actual" }, 401: { description: "Token ausente o inválido" } } } },
    "/ofertas/publicas": { get: { tags: ["Ofertas públicas"], summary: "Lista ofertas publicadas", parameters: [{ name: "busqueda", in: "query", schema: { type: "string", example: "mecánico" } }, { name: "categoria", in: "query", schema: { type: "string", example: "Operario Calificado" } }], responses: { 200: { description: "Lista pública" } } } },
    "/ofertas/publicas/{id}": { get: { tags: ["Ofertas públicas"], summary: "Detalle público de una oferta", parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Oferta publicada" }, 404: { description: "No encontrada" } } } },
    "/ofertas": {
      get: { tags: ["Administración de ofertas"], summary: "Lista todas las ofertas", security: [{ bearerAuth: [] }], responses: { 200: { description: "Lista de ofertas" }, 401: { description: "No autenticado" }, 403: { description: "Sin permiso" } } },
      post: { tags: ["Administración de ofertas"], summary: "Crea una oferta", security: [{ bearerAuth: [] }], requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Oferta" } } } }, responses: { 201: { description: "Oferta creada" }, 400: { description: "Validación fallida" } } },
    },
    "/ofertas/{id}": {
      get: { tags: ["Administración de ofertas"], summary: "Consulta una oferta", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Oferta" }, 404: { description: "No encontrada" } } },
      put: { tags: ["Administración de ofertas"], summary: "Actualiza una oferta", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Oferta" } } } }, responses: { 200: { description: "Oferta actualizada" }, 400: { description: "Validación fallida" }, 404: { description: "No encontrada" } } },
    },
    "/ofertas/{id}/publicacion": { patch: { tags: ["Administración de ofertas"], summary: "Publica o despublica", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], requestBody: { content: { "application/json": { schema: { type: "object", properties: { publicada: { type: "boolean" }, estado: { type: "string", enum: ["borrador", "publicada", "despublicada", "cerrada"] } } } } } }, responses: { 200: { description: "Estado actualizado" }, 404: { description: "No encontrada" } } } },
    "/postulaciones/oferta/{id}": { post: { tags: ["Postulaciones públicas"], summary: "Registra postulación y almacena CV privado", parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], requestBody: { required: true, content: { "multipart/form-data": { schema: { $ref: "#/components/schemas/Postulacion" } } } }, responses: { 201: { description: "Postulación y CV almacenados" }, 400: { description: "Datos o archivo inválido" }, 404: { description: "Oferta no publicada" }, 413: { description: "Archivo demasiado grande" } } } },
    "/postulaciones": { get: { tags: ["Postulaciones internas"], summary: "Lista postulaciones y ofertas", security: [{ bearerAuth: [] }], responses: { 200: { description: "Postulaciones recibidas" }, 403: { description: "Sin permiso" } } } },
    "/postulaciones/{id}": { get: { tags: ["Postulaciones internas"], summary: "Detalle de una postulación", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Postulación" }, 404: { description: "No encontrada" } } } },
    "/postulaciones/{id}/cv": { get: { tags: ["Postulaciones internas"], summary: "Recupera el CV privado", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Archivo PDF/DOC/DOCX", content: { "application/octet-stream": {} } }, 404: { description: "Archivo no encontrado" } } } },
    "/postulaciones/{id}/estado": { patch: { tags: ["Postulaciones internas"], summary: "Actualiza estado de postulación", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Estado actualizado" }, 400: { description: "Estado inválido" } } } },
    "/postulaciones/{id}/carpeta": { get: { tags: ["Postulaciones internas"], summary: "Consulta la carpeta privada (CV, informe y transcripción)", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Carpeta con código y documentos" }, 404: { description: "No encontrada" } } } },
    "/postulaciones/{id}/documentos": { post: { tags: ["Postulaciones internas"], summary: "Guarda informe o transcripción en la carpeta privada", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { tipo: { type: "string", enum: ["informe_psicolaboral", "transcripcion", "otro"] }, archivo: { type: "string", format: "binary" } } } } } }, responses: { 201: { description: "Documento guardado" }, 400: { description: "Tipo o archivo inválido" } } } },
    "/calendario/eventos": { get: { tags: ["Agenda"], summary: "Lista citas (Meet guardado cuando existe)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Citas" } } }, post: { tags: ["Agenda"], summary: "Crea cita con Meet e invitados opcionales y persiste la reserva", security: [{ bearerAuth: [] }], requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["candidato_id", "tipo", "inicio", "duracion_minutos"], properties: { candidato_id: { type: "integer" }, solicitud_id: { type: "integer", nullable: true }, tipo: { type: "string", enum: ["Entrevista", "Evaluación psicolaboral"] }, inicio: { type: "string", format: "date-time" }, duracion_minutos: { type: "integer", minimum: 15, maximum: 240 }, con_meet: { type: "boolean" }, invitados_prueba: { type: "array", items: { type: "string", format: "email" }, maxItems: 5 } } } } } }, responses: { 201: { description: "Cita creada con meetLink cuando aplica" }, 400: { description: "Validación fallida" } } } },
    "/jefatura/resumen": { get: { tags: ["Jefatura"], summary: "Panel de solo lectura de jefatura (403 fuera del rol)", security: [{ bearerAuth: [] }], parameters: [{ name: "responsable", in: "query", schema: { type: "string" } }, { name: "evaluador_id", in: "query", schema: { type: "integer" } }], responses: { 200: { description: "Indicadores, carga y atrasos" }, 403: { description: "Sin permiso" } } } },
    "/candidatos": { get: { tags: ["Candidatos"], summary: "Lista candidatos", security: [{ bearerAuth: [] }], responses: { 200: { description: "Lista de candidatos" } } }, post: { tags: ["Candidatos"], summary: "Crea candidato", security: [{ bearerAuth: [] }], responses: { 201: { description: "Candidato creado" }, 400: { description: "Validación fallida" } } } },
    "/solicitudes": { get: { tags: ["Solicitudes"], summary: "Lista solicitudes psicolaborales", security: [{ bearerAuth: [] }], responses: { 200: { description: "Lista de solicitudes" } } }, post: { tags: ["Solicitudes"], summary: "Crea solicitud psicolaboral", security: [{ bearerAuth: [] }], responses: { 201: { description: "Solicitud creada" } } } },
    "/solicitudes/{id}/estado": { patch: { tags: ["Solicitudes"], summary: "Actualiza Pendiente, En proceso o Finalizada", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Estado actualizado" }, 400: { description: "Estado inválido" } } } },
    "/evaluaciones/{solicitudId}": { get: { tags: ["Evaluaciones"], summary: "Consulta evaluación de una solicitud", security: [{ bearerAuth: [] }], parameters: [{ name: "solicitudId", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Evaluación o vacío" } } } },
    "/evaluaciones": { post: { tags: ["Evaluaciones"], summary: "Registra o actualiza evaluación", security: [{ bearerAuth: [] }], responses: { 201: { description: "Evaluación guardada" }, 400: { description: "Validación fallida" } } } },
    "/auth/cuentas": { get: { tags: ["Autenticación"], summary: "Directorio público de cuentas para el selector de acceso (sin credenciales)", responses: { 200: { description: "Cuentas activas" } } } },
    "/auth/usuarios": { get: { tags: ["Autenticación"], summary: "Lista usuarios (solo administrador)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Usuarios" }, 403: { description: "Sin permiso" } } }, post: { tags: ["Autenticación"], summary: "Crea usuario interno (@aquachile.cl)", security: [{ bearerAuth: [] }], responses: { 201: { description: "Usuario creado" }, 400: { description: "Validación fallida" }, 409: { description: "Correo duplicado" } } } },
    "/auth/usuarios/{id}/estado": { patch: { tags: ["Autenticación"], summary: "Activa o desactiva una cuenta (solo administrador)", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Estado actualizado" }, 400: { description: "Datos inválidos o cuenta propia" }, 404: { description: "No encontrado" } } } },
    "/candidatos/{id}": { get: { tags: ["Candidatos"], summary: "Detalle de candidato", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Candidato" }, 404: { description: "No encontrado" } } }, put: { tags: ["Candidatos"], summary: "Actualiza candidato", security: [{ bearerAuth: [] }], responses: { 200: { description: "Actualizado" }, 400: { description: "Validación fallida" } } }, delete: { tags: ["Candidatos"], summary: "Elimina candidato sin solicitudes ni CV legados", security: [{ bearerAuth: [] }], responses: { 200: { description: "Eliminado" }, 400: { description: "Tiene solicitudes asociadas" }, 409: { description: "CV legados en OneDrive" } } } },
    "/solicitudes/{id}/historial": { get: { tags: ["Solicitudes"], summary: "Bitácora de cambios de estado de una solicitud", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Historial ordenado" } } } },
    "/archivos/cvs": { get: { tags: ["Archivos"], summary: "Lista referencias de CV en Drive", security: [{ bearerAuth: [] }], responses: { 200: { description: "Referencias" } } } },
    "/archivos/candidatos/{id}/cv": { post: { tags: ["Archivos"], summary: "Sube el CV de un candidato (PDF/DOC/DOCX, máx. 10 MB)", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 201: { description: "CV guardado" }, 400: { description: "Archivo inválido" }, 413: { description: "Archivo demasiado grande" }, 415: { description: "Tipo no permitido" } } } },
    "/archivos/candidatos/{id}/generar-cv": { post: { tags: ["Archivos"], summary: "Genera el CV en Word desde los datos del candidato", security: [{ bearerAuth: [] }], responses: { 201: { description: "CV generado" }, 400: { description: "Sin datos profesionales" } } } },
    "/archivos/cvs/{id}": { delete: { tags: ["Archivos"], summary: "Elimina un CV de Google Drive", security: [{ bearerAuth: [] }], responses: { 200: { description: "Eliminado" }, 409: { description: "CV legado en OneDrive" } } } },
    "/archivos/cvs/{id}/referencia": { delete: { tags: ["Archivos"], summary: "Quita la referencia de un CV legado ya eliminado de OneDrive", security: [{ bearerAuth: [] }], responses: { 200: { description: "Referencia eliminada" }, 409: { description: "CV en Google Drive" } } } },
    "/archivos/reportes/{tipo}": { post: { tags: ["Archivos"], summary: "Guarda un reporte Excel (candidatos|solicitudes) en Drive", security: [{ bearerAuth: [] }], responses: { 201: { description: "Reporte guardado" }, 400: { description: "Tipo, cuerpo o nombre inválido" } } } },
    "/contacto/enviar": { post: { tags: ["Contacto"], summary: "Envía un mensaje de contacto con Resend (requiere sesión)", security: [{ bearerAuth: [] }], responses: { 201: { description: "Enviado" }, 400: { description: "Validación fallida" }, 429: { description: "Límite por usuario" }, 503: { description: "Resend no configurado" } } } },
    "/ia/analizar-cv": { post: { tags: ["IA"], summary: "Analiza un CV con IA local y citas verificables (sin descarte automático)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Sugerencias con evidencias" }, 502: { description: "IA no disponible" } } } },
    "/ia/aspectos-indagar": { post: { tags: ["IA"], summary: "Sugiere aspectos a indagar según cargo y familia", security: [{ bearerAuth: [] }], responses: { 200: { description: "Sugerencia" }, 400: { description: "Validación fallida" } } } },
    "/ia/entrevista-candidatos/{id}": { post: { tags: ["IA"], summary: "Genera la guía de entrevista de un candidato", security: [{ bearerAuth: [] }], responses: { 200: { description: "Secciones con preguntas" }, 404: { description: "Candidato no encontrado" } } } },
    "/ia/mapa-talento": { post: { tags: ["IA"], summary: "Agrupa perfiles (local por defecto; IA opcional por env)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Grupos y perfiles sin datos" } } } },
    "/ia/planilla-inteligente": { post: { tags: ["IA"], summary: "Sugerencias locales/IA para la planilla inteligente", security: [{ bearerAuth: [] }], responses: { 200: { description: "Sugerencias por candidato" } } } },
    "/ia/posibles-duplicados": { post: { tags: ["IA"], summary: "Detecta posibles duplicados (local por defecto)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Pares sugeridos" } } } },
    "/ia/recomendar-candidatos": { post: { tags: ["IA"], summary: "Busca perfiles con coincidencias explícitas para un cargo", security: [{ bearerAuth: [] }], responses: { 200: { description: "Perfiles sugeridos" }, 400: { description: "Validación fallida" } } } },
    "/mapa-talento": { get: { tags: ["Mapa de talento"], summary: "Historial de análisis guardados", security: [{ bearerAuth: [] }], responses: { 200: { description: "Análisis guardados" } } }, post: { tags: ["Mapa de talento"], summary: "Guarda un análisis del mapa", security: [{ bearerAuth: [] }], responses: { 201: { description: "Análisis guardado" } } } },
    "/mapa-talento/{id}": { get: { tags: ["Mapa de talento"], summary: "Recupera un análisis guardado", security: [{ bearerAuth: [] }], responses: { 200: { description: "Análisis" }, 404: { description: "No encontrado" } } } },
    "/documentos/candidatos/{id}/cv": { get: { tags: ["Documentos"], summary: "Descarga el CV generado (PDF por defecto, DOCX editable con ?formato=docx)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Documento", content: { "application/pdf": {} } } } } },
    "/documentos/solicitudes": { get: { tags: ["Documentos"], summary: "Descarga el listado de solicitudes en PDF", security: [{ bearerAuth: [] }], responses: { 200: { description: "PDF" } } } },
    "/documentos/solicitudes/{id}/evaluacion": { get: { tags: ["Documentos"], summary: "Descarga el informe de evaluación en PDF", security: [{ bearerAuth: [] }], responses: { 200: { description: "PDF" }, 404: { description: "Sin evaluación" } } } },
    "/calendario/eventos/{id}": { patch: { tags: ["Agenda"], summary: "Reprograma una cita (con Meet si se solicita)", security: [{ bearerAuth: [] }], responses: { 200: { description: "Cita actualizada" }, 400: { description: "Validación fallida" } } }, delete: { tags: ["Agenda"], summary: "Cancela una cita", security: [{ bearerAuth: [] }], responses: { 200: { description: "Cita cancelada" } } } },
    "/google-form/candidatos": { post: { tags: ["Integraciones"], summary: "Webhook de Google Forms para crear candidatos (header x-webhook-token)", parameters: [{ name: "x-webhook-token", in: "header", required: true, schema: { type: "string" } }], responses: { 201: { description: "Candidato creado" }, 200: { description: "Duplicado" }, 401: { description: "Token inválido" }, 429: { description: "Límite alcanzado" } } } },
  },
};

// La especificación se construye con swagger-jsdoc desde la definición central
// (sin comentarios @swagger dispersos por las rutas).
const spec = swaggerJsdoc({ definition: definicion, apis: [] });

function registrarDocumentacion(app) {
  app.get("/api/openapi.json", (_req, res) => res.json(spec));
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: "SGP Psicolaboral · AquaChile API",
      swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
    }),
  );
}

module.exports = { spec, registrarDocumentacion };
