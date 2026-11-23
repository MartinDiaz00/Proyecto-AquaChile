const crypto = require("node:crypto");
const express = require("express");
const pool = require("../db");
const { authenticateToken } = require("../middleware/authMiddleware");
const { esCorreoValido, sanearTexto } = require("../utils/texto");
const { resendDisponible, enviarMensajeContacto } = require("../services/resend");

const router = express.Router();
const CAMPOS = {
  nombre: { etiqueta: "el nombre", maximo: 150, requerido: true },
  correo: { etiqueta: "el correo", maximo: 255, requerido: true },
  institucion: { etiqueta: "la institución", maximo: 200, requerido: false },
  asunto: { etiqueta: "el asunto", maximo: 200, requerido: true },
  mensaje: { etiqueta: "el mensaje", maximo: 10000, requerido: true },
};

function validarSecreto(req) {
  const esperado = process.env.CONTACT_FORM_WEBHOOK_SECRET;
  const recibido = req.get("x-contact-webhook-secret");
  if (!esperado || !recibido) return false;

  const esperadoBuffer = Buffer.from(esperado);
  const recibidoBuffer = Buffer.from(recibido);
  return esperadoBuffer.length === recibidoBuffer.length &&
    crypto.timingSafeEqual(esperadoBuffer, recibidoBuffer);
}

function validarTexto(valor, campo) {
  const definicion = CAMPOS[campo];
  const resultado = sanearTexto(valor, {
    campo: definicion.etiqueta,
    requerido: definicion.requerido,
  });
  if (resultado.error) return { error: resultado.error };
  const texto = resultado.valor || "";
  if (texto.length > definicion.maximo) {
    return { error: `El campo ${definicion.etiqueta} supera el máximo de ${definicion.maximo} caracteres.` };
  }
  return { valor: texto };
}

router.post("/ingresos", async (req, res) => {
  if (!validarSecreto(req)) {
    return res.status(401).json({ error: "No autorizado." });
  }

  const formResponseId = String(req.body?.form_response_id || "").trim();
  if (!formResponseId || formResponseId.length > 500) {
    return res.status(400).json({ error: "Identificador de respuesta inválido." });
  }

  const datos = {};
  for (const campo of Object.keys(CAMPOS)) {
    const resultado = validarTexto(req.body?.[campo], campo);
    if (resultado.error) return res.status(400).json({ error: resultado.error });
    datos[campo] = resultado.valor;
  }
  if (!esCorreoValido(datos.correo)) {
    return res.status(400).json({ error: "El correo no tiene un formato válido." });
  }

  try {
    const resultado = await pool.query(
      `INSERT INTO mensajes_contacto
         (form_response_id, nombre, correo, institucion, asunto, mensaje)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (form_response_id) DO NOTHING
       RETURNING id`,
      [
        formResponseId,
        datos.nombre,
        datos.correo,
        datos.institucion,
        datos.asunto,
        datos.mensaje,
      ]
    );
    if (!resultado.rows[0]) {
      return res.status(200).json({ recibido: true, duplicado: true });
    }
    return res.status(201).json({ recibido: true });
  } catch (error) {
    console.error("Error guardando respuesta del formulario de contacto:", error);
    return res.status(500).json({ error: "No se pudo guardar la respuesta de contacto." });
  }
});

const enviosPorUsuario = new Map();
function limitarEnvios(req, res, next) {
  const ahora = Date.now();
  const recientes = (enviosPorUsuario.get(req.user.id) || []).filter((tiempo) => ahora - tiempo < 60_000);
  if (recientes.length >= 5) {
    return res.status(429).json({ error: "Ya enviaste varios mensajes. Espera un minuto antes de intentarlo otra vez." });
  }
  recientes.push(ahora);
  enviosPorUsuario.set(req.user.id, recientes);
  return next();
}

router.post("/enviar", authenticateToken, limitarEnvios, async (req, res) => {
  if (!resendDisponible()) {
    return res.status(503).json({ error: "El envío de contacto no está configurado en el backend." });
  }

  const datos = {};
  for (const campo of Object.keys(CAMPOS)) {
    const resultado = validarTexto(req.body?.[campo], campo);
    if (resultado.error) return res.status(400).json({ error: resultado.error });
    datos[campo] = resultado.valor;
  }
  if (!esCorreoValido(datos.correo)) {
    return res.status(400).json({ error: "El correo no tiene un formato válido." });
  }

  try {
    const resultado = await enviarMensajeContacto(datos);
    if (!resultado.notificacionEquipo.enviado) {
      console.error("Resend no pudo notificar al equipo:", resultado.notificacionEquipo.error);
    }
    if (!resultado.confirmacionContacto.enviado) {
      console.error("Resend no pudo enviar la confirmación al remitente:", resultado.confirmacionContacto.error);
    }
    return res.status(201).json({ enviado: true, ...resultado });
  } catch (error) {
    console.error("Error enviando mensaje de contacto con Resend:", error);
    return res.status(502).json({ error: "No se pudo enviar el mensaje. Inténtalo más tarde." });
  }
});

module.exports = router;
