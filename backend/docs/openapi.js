const spec = {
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
        properties: { email: { type: "string", format: "email", example: "administrador@aquachile.cl" }, password: { type: "string", format: "password", example: "ClaveDePrueba2026!" } },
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
    "/ofertas/{id}/publicacion": { patch: { tags: ["Administración de ofertas"], summary: "Publica o despublica", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], requestBody: { content: { "application/json": { schema: { type: "object", properties: { publicada: { type: "boolean" } } } } } }, responses: { 200: { description: "Estado actualizado" }, 404: { description: "No encontrada" } } } },
    "/postulaciones/oferta/{id}": { post: { tags: ["Postulaciones públicas"], summary: "Registra postulación y almacena CV privado", parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], requestBody: { required: true, content: { "multipart/form-data": { schema: { $ref: "#/components/schemas/Postulacion" } } } }, responses: { 201: { description: "Postulación y CV almacenados" }, 400: { description: "Datos o archivo inválido" }, 404: { description: "Oferta no publicada" }, 413: { description: "Archivo demasiado grande" } } } },
    "/postulaciones": { get: { tags: ["Postulaciones internas"], summary: "Lista postulaciones y ofertas", security: [{ bearerAuth: [] }], responses: { 200: { description: "Postulaciones recibidas" }, 403: { description: "Sin permiso" } } } },
    "/postulaciones/{id}": { get: { tags: ["Postulaciones internas"], summary: "Detalle de una postulación", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Postulación" }, 404: { description: "No encontrada" } } } },
    "/postulaciones/{id}/cv": { get: { tags: ["Postulaciones internas"], summary: "Recupera el CV privado", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Archivo PDF/DOC/DOCX", content: { "application/octet-stream": {} } }, 404: { description: "Archivo no encontrado" } } } },
    "/postulaciones/{id}/estado": { patch: { tags: ["Postulaciones internas"], summary: "Actualiza estado de postulación", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Estado actualizado" }, 400: { description: "Estado inválido" } } } },
    "/candidatos": { get: { tags: ["Candidatos"], summary: "Lista candidatos", security: [{ bearerAuth: [] }], responses: { 200: { description: "Lista de candidatos" } } }, post: { tags: ["Candidatos"], summary: "Crea candidato", security: [{ bearerAuth: [] }], responses: { 201: { description: "Candidato creado" }, 400: { description: "Validación fallida" } } } },
    "/solicitudes": { get: { tags: ["Solicitudes"], summary: "Lista solicitudes psicolaborales", security: [{ bearerAuth: [] }], responses: { 200: { description: "Lista de solicitudes" } } }, post: { tags: ["Solicitudes"], summary: "Crea solicitud psicolaboral", security: [{ bearerAuth: [] }], responses: { 201: { description: "Solicitud creada" } } } },
    "/solicitudes/{id}/estado": { patch: { tags: ["Solicitudes"], summary: "Actualiza Pendiente, En proceso o Finalizada", security: [{ bearerAuth: [] }], parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Estado actualizado" }, 400: { description: "Estado inválido" } } } },
    "/evaluaciones/{solicitudId}": { get: { tags: ["Evaluaciones"], summary: "Consulta evaluación de una solicitud", security: [{ bearerAuth: [] }], parameters: [{ name: "solicitudId", in: "path", required: true, schema: { type: "integer" } }], responses: { 200: { description: "Evaluación o vacío" } } } },
    "/evaluaciones": { post: { tags: ["Evaluaciones"], summary: "Registra o actualiza evaluación", security: [{ bearerAuth: [] }], responses: { 201: { description: "Evaluación guardada" }, 400: { description: "Validación fallida" } } } },
  },
};

function registrarDocumentacion(app) {
  app.get("/api/openapi.json", (_req, res) => res.json(spec));
  app.get("/api/docs", (_req, res) => {
    res.type("html").send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Swagger — AquaChile API</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>window.addEventListener('load',()=>{window.ui=SwaggerUIBundle({url:'/api/openapi.json',dom_id:'#swagger-ui',deepLinking:true,persistAuthorization:true,displayRequestDuration:true});});</script></body></html>`);
  });
}

module.exports = { spec, registrarDocumentacion };
