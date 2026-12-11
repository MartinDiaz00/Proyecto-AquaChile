const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const solicitudesRouter = require("./routes/solicitudes");
const evaluacionesRouter = require("./routes/evaluaciones");
const authRouter = require("./routes/auth");
const candidatosRouter = require("./routes/candidatos");
const archivosRouter = require("./routes/archivos");
const contactoRouter = require("./routes/contacto");
const iaRouter = require("./routes/ia");
const calendarioRouter = require("./routes/calendario");
const googleFormRouter = require("./routes/googleForm");
const ofertasRouter = require("./routes/ofertas");
const postulacionesRouter = require("./routes/postulaciones");
const mapaTalentoRouter = require("./routes/mapaTalento");
const documentosRouter = require("./routes/documentos");
const jefaturaRouter = require("./routes/jefatura");
const notificacionesRouter = require("./routes/notificaciones");
const { registrarDocumentacion } = require("./docs/openapi");

const app = express();
const esProduccion = process.env.NODE_ENV === "production";
app.set("trust proxy", esProduccion || process.env.TRUST_PROXY === "true" ? 1 : false);

// El frontend desplegado en Render siempre está permitido, además de lo que
// configure CORS_ORIGINS (evita que un valor local en el entorno bloquee producción).
const origenesPermitidos = [...new Set([
  ...String(
    process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173"
  ).split(",").map((origen) => origen.trim().replace(/\/$/, "")).filter(Boolean),
  "https://aqua-chile-front.onrender.com",
])];

app.use(cors({
  origin(origen, callback) {
    // Herramientas sin Origin (curl, Google Apps Script) siguen la autenticación propia de cada ruta.
    if (!origen || origenesPermitidos.includes(origen.replace(/\/$/, ""))) return callback(null, true);
    return callback(new Error("Origen no permitido por CORS."));
  },
  credentials: false,
}));
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
      imgSrc: ["'self'", "data:", "https://unpkg.com"],
      connectSrc: ["'self'"],
    },
  },
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

const limitadorLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Demasiados intentos de acceso. Espera 15 minutos antes de reintentar." },
});
const limitadorWebhook = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones al webhook. Intenta más tarde." },
});
app.use("/api/auth/login", limitadorLogin);
app.use("/api/google-form", limitadorWebhook);
app.use("/api/contacto/ingresos", limitadorWebhook);

app.use("/api/google-form", googleFormRouter);
app.use(express.json());

// Rutas de la API
app.use("/api/auth", authRouter);
app.use("/api/solicitudes", solicitudesRouter);
app.use("/api/evaluaciones", evaluacionesRouter);
app.use("/api/candidatos", candidatosRouter);
app.use("/api/archivos", archivosRouter);
app.use("/api/contacto", contactoRouter);
app.use("/api/ia", iaRouter);
app.use("/api/calendario", calendarioRouter);
app.use("/api/ofertas", ofertasRouter);
app.use("/api/postulaciones", postulacionesRouter);
app.use("/api/mapa-talento", mapaTalentoRouter);
app.use("/api/documentos", documentosRouter);
app.use("/api/jefatura", jefaturaRouter);
app.use("/api/notificaciones", notificacionesRouter);
registrarDocumentacion(app);

// Ruta raíz y health
app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/", (_req, res) => res.send("API SGP Psicolaboral funcionando"));

// --- Middleware: ruta API no encontrada (404) ---
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Endpoint de API no encontrado." });
});

// --- Middleware: manejo global de errores (500) ---
app.use((err, _req, res, _next) => {
  console.error("Error no controlado:", err);
  if (err.message === "Origen no permitido por CORS.") {
    return res.status(403).json({ error: "El origen de la petición no está autorizado." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "La solicitud supera el tamaño máximo permitido." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "El cuerpo de la solicitud no es JSON válido." });
  }
  res.status(500).json({ error: "Error interno del servidor." });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Servidor corriendo en http://localhost:${PORT}`));

// Keep-alive opcional para el plan gratuito de Render: despierta la instancia
// cada 10 minutos con un ping al propio /health. Activar con KEEP_ALIVE=true.
if (process.env.KEEP_ALIVE === "true") {
  const urlBase = (process.env.RENDER_EXTERNAL_URL || "https://aqua-chile.onrender.com").replace(/\/$/, "");
  const intervalo = setInterval(() => {
    fetch(`${urlBase}/health`).catch(() => {});
  }, 10 * 60 * 1000);
  intervalo.unref?.();
  console.log(`Keep-alive activo: ping a ${urlBase}/health cada 10 minutos.`);
}
