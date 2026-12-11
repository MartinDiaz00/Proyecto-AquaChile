const crypto = require("node:crypto");
const express = require("express");
const poolPorDefecto = require("../db");
const {
  sanearTexto,
  excedeLargo,
  mensajeExcedeLargo,
  esCorreoValido,
} = require("../utils/texto");
const { esTelefonoChileValido, normalizarRut } = require("../utils/validaciones");
const { notificarEventoProceso } = require("../services/notificaciones");

const FAMILIAS_CARGO = new Set([
  "Profesional A",
  "Profesional B",
  "Operario Calificado",
  "Supervisor B",
  "Jefatura",
]);

const LARGOS = {
  nombre: 150,
  correo: 255,
  telefono: 50,
  rut: 12,
  cargo_postulado: 150,
  familia_cargo: 100,
  perfil_profesional: 2000,
  educacion: 4000,
  habilidades: 3000,
};

function compararTokenSeguro(tokenRecibido, tokenConfigurado) {
  const recibido = crypto.createHash("sha256").update(tokenRecibido).digest();
  const configurado = crypto.createHash("sha256").update(tokenConfigurado).digest();
  return crypto.timingSafeEqual(recibido, configurado);
}

function crearLimitador({ ventanaMs = 15 * 60 * 1000, maxSolicitudes = 20 } = {}) {
  const solicitudesPorIp = new Map();

  return (req, res, next) => {
    const ahora = Date.now();
    const ip = req.ip || req.socket.remoteAddress || "desconocida";
    let limite = solicitudesPorIp.get(ip);

    if (!limite || ahora - limite.inicio >= ventanaMs) {
      limite = { inicio: ahora, cantidad: 0 };
      solicitudesPorIp.set(ip, limite);
    }

    if (solicitudesPorIp.size > 10000) {
      for (const [ipRegistrada, registro] of solicitudesPorIp) {
        if (ahora - registro.inicio >= ventanaMs) solicitudesPorIp.delete(ipRegistrada);
      }
    }

    limite.cantidad += 1;
    if (limite.cantidad > maxSolicitudes) {
      const reintentarEn = Math.max(1, Math.ceil((limite.inicio + ventanaMs - ahora) / 1000));
      res.set("Retry-After", String(reintentarEn));
      return res.status(429).json({ error: "Se excedió el límite de envíos. Intenta más tarde." });
    }

    return next();
  };
}

function validarCandidato(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "El cuerpo debe ser un objeto JSON." };
  }

  const valores = {};
  for (const [campo, etiqueta, requerido] of [
    ["nombre", "el nombre", true],
    ["correo", "el correo", true],
    ["telefono", "el teléfono", false],
    ["rut", "el RUT", false],
    ["cargo_postulado", "el cargo", true],
    ["familia_cargo", "la familia de cargo", true],
    ["perfil_profesional", "el perfil profesional", false],
    ["educacion", "la educación", false],
    ["habilidades", "las habilidades", false],
  ]) {
    const entrada = body[campo];
    if (entrada !== undefined && entrada !== null && typeof entrada !== "string") {
      return { error: `El campo ${etiqueta} debe ser texto.` };
    }

    const { valor, error } = sanearTexto(entrada, { campo: etiqueta, requerido });
    if (error) return { error };
    if (valor !== null && excedeLargo(valor, LARGOS[campo], etiqueta)) {
      return { error: mensajeExcedeLargo(etiqueta, LARGOS[campo]) };
    }
    valores[campo] = valor;
  }

  valores.correo = valores.correo.toLowerCase();
  if (!esCorreoValido(valores.correo)) {
    return { error: "El correo no tiene un formato válido." };
  }
  if (valores.telefono && !esTelefonoChileValido(valores.telefono)) {
    return { error: "El teléfono debe tener formato +56 (ej: +56 9 1234 5678)." };
  }
  if (valores.rut) {
    const rutNormalizado = normalizarRut(valores.rut);
    if (!rutNormalizado) {
      return { error: "El RUT no tiene un formato válido (ej: 12345678-5)." };
    }
    valores.rut = rutNormalizado;
  }
  if (!FAMILIAS_CARGO.has(valores.familia_cargo)) {
    return { error: "La familia de cargo no es válida." };
  }

  return { datos: valores };
}

function crearRouterGoogleForm({
  pool = poolPorDefecto,
  obtenerToken = () => process.env.GOOGLE_FORM_TOKEN,
  limitador = crearLimitador(),
  notificar = null,
} = {}) {
  const notificarEvento = notificar || ((datos) => notificarEventoProceso({ db: pool, ...datos }));
  const router = express.Router();

  router.use(limitador);
  router.post("/candidatos", express.json({ limit: "10kb" }), async (req, res) => {
    const tokenConfigurado = obtenerToken();
    if (!tokenConfigurado) {
      console.error("GOOGLE_FORM_TOKEN no está configurado.");
      return res.status(500).json({ error: "El webhook no está configurado." });
    }

    const tokenRecibido = req.get("x-webhook-token") || "";
    if (!compararTokenSeguro(tokenRecibido, tokenConfigurado)) {
      return res.status(401).json({ error: "Token de webhook no válido." });
    }

    const { datos, error } = validarCandidato(req.body);
    if (error) return res.status(400).json({ error });

    try {
      const existente = await pool.query(
        "SELECT id FROM candidatos WHERE lower(btrim(correo)) = $1 LIMIT 1",
        [datos.correo]
      );
      if (existente.rows[0]) {
        // Si el formulario trae datos profesionales nuevos, se completan solo
        // los campos que ese candidato todavía tenía vacíos.
        if (datos.rut || datos.perfil_profesional || datos.educacion || datos.habilidades) {
          await pool.query(
            `UPDATE candidatos SET
               rut = COALESCE(rut, $2),
               perfil_profesional = CASE WHEN BTRIM(COALESCE(perfil_profesional, '')) = '' THEN $3 ELSE perfil_profesional END,
               educacion = CASE WHEN BTRIM(COALESCE(educacion, '')) = '' THEN $4 ELSE educacion END,
               habilidades = CASE WHEN BTRIM(COALESCE(habilidades, '')) = '' THEN $5 ELSE habilidades END
             WHERE id = $1`,
            [
              existente.rows[0].id,
              datos.rut || null,
              datos.perfil_profesional || "",
              datos.educacion || "",
              datos.habilidades || "",
            ]
          );
        }
        return res.status(200).json({
          estado: "duplicado",
          mensaje: "Ya existe un candidato con ese correo.",
          id: existente.rows[0].id,
        });
      }

      const resultado = await pool.query(
        `INSERT INTO candidatos
           (nombre, correo, telefono, rut, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT DO NOTHING
         RETURNING id, nombre, correo, telefono, rut, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades`,
        [
          datos.nombre,
          datos.correo,
          datos.telefono,
          datos.rut || null,
          datos.cargo_postulado,
          datos.familia_cargo,
          datos.perfil_profesional || "",
          datos.educacion || "",
          datos.habilidades || "",
        ]
      );

      if (resultado.rows[0]) {
        // Aviso al equipo de reclutamiento sin bloquear la respuesta al formulario.
        Promise.resolve()
          .then(() => notificarEvento({
            evento: "candidato_registrado",
            destinatario: process.env.RESEND_TO_EMAIL,
            entidadTipo: "candidato",
            entidadId: resultado.rows[0].id,
            asunto: `Nuevo candidato registrado: ${datos.nombre} — ${datos.cargo_postulado}`,
            titulo: "Nuevo candidato registrado",
            descripcion: "Se registró un nuevo candidato desde el formulario de Google Forms. Revísalo en la sección Candidatos.",
            detalles: [
              { etiqueta: "Nombre", valor: datos.nombre },
              { etiqueta: "Cargo al que postula", valor: datos.cargo_postulado },
              { etiqueta: "Familia de cargo", valor: datos.familia_cargo },
            ],
          }))
          .catch((errorNotificacion) => console.error("No se pudo notificar el candidato nuevo:", errorNotificacion.message));
        return res.status(201).json({
          estado: "creado",
          mensaje: "Candidato creado correctamente.",
          candidato: resultado.rows[0],
        });
      }

      const duplicadoConcurrente = await pool.query(
        "SELECT id FROM candidatos WHERE lower(btrim(correo)) = $1 LIMIT 1",
        [datos.correo]
      );
      if (duplicadoConcurrente.rows[0]) {
        return res.status(200).json({
          estado: "duplicado",
          mensaje: "Ya existe un candidato con ese correo.",
          id: duplicadoConcurrente.rows[0].id,
        });
      }

      console.error("El alta del candidato no insertó filas ni encontró un correo duplicado.");
      return res.status(500).json({ error: "No se pudo guardar el candidato." });
    } catch (errorConsulta) {
      console.error("Error guardando candidato desde Google Form:", errorConsulta);
      return res.status(500).json({ error: "No se pudo guardar el candidato." });
    }
  });

  return router;
}

module.exports = crearRouterGoogleForm();
module.exports.crearRouterGoogleForm = crearRouterGoogleForm;
module.exports.validarCandidato = validarCandidato;
