const express = require("express");
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { sanearTexto, excedeLargo, mensajeExcedeLargo } = require("../utils/texto");
const {
  GoogleCalendarError,
  listarEventos,
  crearEvento,
  actualizarEvento,
  eliminarEvento,
} = require("../services/googleCalendar");

const router = express.Router();
const CREADORES = ["Administrador académico", "Analista de Reclutamiento", "Profesional Evaluador"];
const TIPOS_CITA = ["Entrevista", "Evaluación psicolaboral"];

router.use(authenticateToken);

router.get("/eventos", async (_req, res) => {
  try {
    res.json({ eventos: await listarEventos() });
  } catch (error) {
    console.error("Error consultando Google Calendar:", error);
    const status = error instanceof GoogleCalendarError ? error.status : 502;
    const mensaje = error instanceof GoogleCalendarError
      ? error.message
      : "No se pudieron consultar las citas de Google Calendar.";
    res.status(status).json({ error: mensaje });
  }
});

function validarDatosEvento(body) {
  const candidatoId = Number(body?.candidato_id);
  if (!Number.isInteger(candidatoId) || candidatoId < 1) {
    return { error: "Selecciona un candidato válido." };
  }

  const tipo = sanearTexto(body?.tipo, { campo: "el tipo de cita", requerido: true });
  if (tipo.error) return { error: tipo.error };
  if (!TIPOS_CITA.includes(tipo.valor)) {
    return { error: "El tipo de cita no es válido." };
  }

  const inicio = typeof body?.inicio === "string" ? body.inicio : "";
  const fechaInicio = new Date(inicio);
  if (
    !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(inicio) ||
    Number.isNaN(fechaInicio.getTime()) ||
    fechaInicio.getTime() <= Date.now()
  ) {
    return { error: "La fecha de la cita debe ser futura e incluir zona horaria." };
  }

  const duracionMinutos = Number(body?.duracion_minutos);
  if (!Number.isInteger(duracionMinutos) || duracionMinutos < 15 || duracionMinutos > 240) {
    return { error: "La duración debe ser de 15 a 240 minutos." };
  }

  const ubicacion = sanearTexto(body?.ubicacion, { campo: "la ubicación", requerido: false });
  const observaciones = sanearTexto(body?.observaciones, { campo: "las observaciones", requerido: false });
  if (ubicacion.error) return { error: ubicacion.error };
  if (observaciones.error) return { error: observaciones.error };
  if (excedeLargo(ubicacion.valor || "", 250, "la ubicación")) {
    return { error: mensajeExcedeLargo("la ubicación", 250) };
  }
  if (excedeLargo(observaciones.valor || "", 2000, "las observaciones")) {
    return { error: mensajeExcedeLargo("las observaciones", 2000) };
  }

  return {
    candidatoId,
    tipo: tipo.valor,
    inicio,
    duracionMinutos,
    ubicacion: ubicacion.valor || "",
    observaciones: observaciones.valor || "",
  };
}

async function prepararEvento(candidatoId, tipo, observaciones) {
  const resultado = await pool.query(
    "SELECT nombre, cargo_postulado FROM candidatos WHERE id = $1",
    [candidatoId]
  );
  const candidato = resultado.rows[0];
  if (!candidato) return null;
  return {
    resumen: `${tipo}: ${candidato.nombre}`,
    descripcion: [
      `Candidato: ${candidato.nombre}`,
      `Cargo registrado: ${candidato.cargo_postulado || "No indicado"}`,
      `Tipo de cita: ${tipo}`,
      observaciones ? `Observaciones: ${observaciones}` : "",
    ].filter(Boolean).join("\n"),
  };
}

function responderError(res, error, operacion) {
  console.error(`Error al ${operacion} en Google Calendar:`, error);
  const status = error instanceof GoogleCalendarError ? error.status : 502;
  const mensaje = error instanceof GoogleCalendarError
    ? error.message
    : `No se pudo ${operacion} en Google Calendar.`;
  return res.status(status).json({ error: mensaje });
}

router.post("/eventos", requireRole(...CREADORES), async (req, res) => {
  const datos = validarDatosEvento(req.body);
  if (datos.error) return res.status(400).json({ error: datos.error });
  try {
    const datosEvento = await prepararEvento(datos.candidatoId, datos.tipo, datos.observaciones);
    if (!datosEvento) return res.status(404).json({ error: "No se encontró el candidato seleccionado." });
    const evento = await crearEvento({ ...datosEvento, ...datos });
    return res.status(201).json(evento);
  } catch (error) {
    return responderError(res, error, "crear la cita");
  }
});

router.patch("/eventos/:id", requireRole(...CREADORES), async (req, res) => {
  const eventoId = String(req.params.id || "");
  if (!/^[a-zA-Z0-9_-]{1,256}$/.test(eventoId)) {
    return res.status(400).json({ error: "El identificador de la cita no es válido." });
  }
  const datos = validarDatosEvento(req.body);
  if (datos.error) return res.status(400).json({ error: datos.error });

  try {
    const datosEvento = await prepararEvento(datos.candidatoId, datos.tipo, datos.observaciones);
    if (!datosEvento) return res.status(404).json({ error: "No se encontró el candidato seleccionado." });
    const evento = await actualizarEvento({ eventoId, ...datosEvento, ...datos });
    return res.json(evento);
  } catch (error) {
    return responderError(res, error, "actualizar la cita");
  }
});

router.delete("/eventos/:id", requireRole(...CREADORES), async (req, res) => {
  const eventoId = String(req.params.id || "");
  if (!/^[a-zA-Z0-9_-]{1,256}$/.test(eventoId)) {
    return res.status(400).json({ error: "El identificador de la cita no es válido." });
  }

  try {
    const resultado = await eliminarEvento(eventoId);
    return res.json({ mensaje: "Cita cancelada correctamente.", ...resultado });
  } catch (error) {
    return responderError(res, error, "cancelar la cita");
  }
});

module.exports = router;
