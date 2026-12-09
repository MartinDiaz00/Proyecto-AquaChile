const express = require("express");
const poolPorDefecto = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { sanearTexto, excedeLargo, mensajeExcedeLargo, esCorreoValido } = require("../utils/texto");
const {
  GoogleCalendarError,
  listarEventos,
  crearEvento,
  actualizarEvento,
  eliminarEvento,
} = require("../services/googleCalendar");
const { notificarEventoProceso } = require("../services/notificaciones");

const CREADORES = ["Administrador académico", "Analista de Reclutamiento", "Profesional Evaluador"];
const TIPOS_CITA = ["Entrevista", "Evaluación psicolaboral"];

function normalizarInvitados(valor) {
  if (valor === undefined || valor === null || valor === "") return { invitados: [] };
  const lista = Array.isArray(valor) ? valor : String(valor).split(/[,;]/);
  if (lista.length > 5) return { error: "Agrega como máximo 5 invitados de prueba." };
  const correos = [];
  for (const item of lista) {
    const correo = String(item || "").trim().toLowerCase();
    if (!correo) continue;
    if (!esCorreoValido(correo)) return { error: `El correo de invitado "${correo}" no es válido.` };
    if (!correos.includes(correo)) correos.push(correo);
  }
  return { invitados: correos };
}

function validarDatosEvento(body) {
  const candidatoId = Number(body?.candidato_id);
  if (!Number.isInteger(candidatoId) || candidatoId < 1) {
    return { error: "Selecciona un candidato válido." };
  }

  let solicitudId = null;
  if (body?.solicitud_id !== undefined && body?.solicitud_id !== null && body?.solicitud_id !== "") {
    solicitudId = Number(body.solicitud_id);
    if (!Number.isInteger(solicitudId) || solicitudId < 1) {
      return { error: "La solicitud vinculada no es válida." };
    }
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

  let conMeet = false;
  if (body?.con_meet !== undefined) {
    if (typeof body.con_meet !== "boolean") return { error: "El campo con_meet debe ser verdadero o falso." };
    conMeet = body.con_meet;
  } else if (body?.conMeet !== undefined) {
    if (typeof body.conMeet !== "boolean") return { error: "El campo con_meet debe ser verdadero o falso." };
    conMeet = body.conMeet;
  }

  const { invitados, error: errorInvitados } = normalizarInvitados(body?.invitados_prueba ?? body?.invitados);
  if (errorInvitados) return { error: errorInvitados };

  return {
    candidatoId,
    solicitudId,
    tipo: tipo.valor,
    inicio,
    duracionMinutos,
    ubicacion: ubicacion.valor || "",
    observaciones: observaciones.valor || "",
    conMeet,
    invitados,
  };
}

async function persistirEventoLocal(db, evento, datos, usuarioId) {
  try {
    await db.query(
      `INSERT INTO eventos_calendario
         (google_event_id, candidato_id, solicitud_id, tipo, resumen, descripcion, ubicacion,
          inicio, fin, estado, meet_link, html_link, invitados, creado_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (google_event_id) DO UPDATE SET
         candidato_id = EXCLUDED.candidato_id,
         solicitud_id = EXCLUDED.solicitud_id,
         tipo = EXCLUDED.tipo,
         resumen = EXCLUDED.resumen,
         descripcion = EXCLUDED.descripcion,
         ubicacion = EXCLUDED.ubicacion,
         inicio = EXCLUDED.inicio,
         fin = EXCLUDED.fin,
         estado = EXCLUDED.estado,
         meet_link = EXCLUDED.meet_link,
         html_link = EXCLUDED.html_link,
         invitados = EXCLUDED.invitados,
         actualizado_en = NOW()`,
      [
        evento.id,
        datos.candidatoId,
        datos.solicitudId || null,
        datos.tipo,
        evento.resumen || null,
        evento.descripcion || "",
        evento.ubicacion || "",
        evento.inicio || null,
        evento.fin || null,
        evento.estado || "confirmada",
        evento.meetLink || null,
        evento.htmlLink || null,
        JSON.stringify(evento.invitados || datos.invitados || []),
        usuarioId || null,
      ]
    );
    return true;
  } catch (error) {
    console.error("No se pudo persistir la cita localmente:", error.message);
    return false;
  }
}

async function enriquecerConRegistroLocal(db, eventos) {
  if (!eventos.length) return eventos;
  try {
    const resultado = await db.query(
      `SELECT google_event_id, estado, meet_link, html_link, solicitud_id
       FROM eventos_calendario
       WHERE google_event_id = ANY($1::text[])`,
      [eventos.map((evento) => evento.id)]
    );
    const porId = new Map((resultado.rows || []).map((fila) => [fila.google_event_id, fila]));
    return eventos.map((evento) => {
      const local = porId.get(evento.id);
      if (!local) return evento;
      return {
        ...evento,
        estado: local.estado || evento.estado,
        meetLink: evento.meetLink || local.meet_link || "",
        htmlLink: evento.htmlLink || local.html_link || "",
        solicitudId: local.solicitud_id || evento.solicitudId || null,
      };
    });
  } catch (error) {
    console.error("No se pudo consultar el registro local de citas:", error.message);
    return eventos;
  }
}

function crearRouterCalendario(dependencias = {}) {
  const db = dependencias.pool || poolPorDefecto;
  const autenticar = dependencias.authenticateToken || authenticateToken;
  const autorizarRol = dependencias.requireRole || requireRole;
  const listar = dependencias.listarEventos || listarEventos;
  const crear = dependencias.crearEvento || crearEvento;
  const actualizar = dependencias.actualizarEvento || actualizarEvento;
  const eliminar = dependencias.eliminarEvento || eliminarEvento;
  const persistir = dependencias.persistirEventoLocal || persistirEventoLocal;
  const notificar = dependencias.notificar || ((datos) => notificarEventoProceso({ db, ...datos }));

  function avisarInvitados(evento, datos, accion) {
    const invitados = datos.invitados || [];
    if (!invitados.length) return;
    Promise.resolve()
      .then(async () => {
        for (const destinatario of invitados) {
          await notificar({
            evento: accion,
            destinatario,
            asunto: `${accion === "reunion_agendada" ? "Reunión agendada" : "Reunión reprogramada"}: ${evento.resumen}`,
            titulo: accion === "reunion_agendada" ? "Tienes una reunión agendada" : "Tu reunión fue reprogramada",
            descripcion: `Te invitamos a la siguiente reunión por Google Meet: ${evento.resumen}. El enlace exacto es el siguiente:`,
            detalles: [
              { etiqueta: "Fecha y hora", valor: String(evento.inicio || "").replace("T", " ").slice(0, 16) },
              { etiqueta: "Enlace de Meet", valor: evento.meetLink || "Revisa la invitación de Google Calendar" },
              ...(evento.htmlLink ? [{ etiqueta: "Evento en Google Calendar", valor: evento.htmlLink }] : []),
            ],
          });
        }
      })
      .catch((error) => console.error("No se pudo notificar a los invitados de la reunión:", error.message));
  }

  const router = express.Router();
  router.use(autenticar);

  router.get("/eventos", async (_req, res) => {
    try {
      const eventos = await listar();
      res.json({ eventos: await enriquecerConRegistroLocal(db, eventos) });
    } catch (error) {
      console.error("Error consultando Google Calendar:", error);
      const status = error instanceof GoogleCalendarError ? error.status : 502;
      const mensaje = error instanceof GoogleCalendarError
        ? error.message
        : "No se pudieron consultar las citas de Google Calendar.";
      res.status(status).json({ error: mensaje });
    }
  });

  async function prepararEvento(candidatoId, tipo, observaciones) {
    const resultado = await db.query(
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

  router.post("/eventos", autorizarRol(...CREADORES), async (req, res) => {
    const datos = validarDatosEvento(req.body);
    if (datos.error) return res.status(400).json({ error: datos.error });
    try {
      const datosEvento = await prepararEvento(datos.candidatoId, datos.tipo, datos.observaciones);
      if (!datosEvento) return res.status(404).json({ error: "No se encontró el candidato seleccionado." });
      const evento = await crear({ ...datosEvento, ...datos });
      const persistido = await persistir(db, evento, datos, req.user?.id || null);
      avisarInvitados({ ...evento, resumen: evento.resumen || datosEvento.resumen }, datos, "reunion_agendada");
      return res.status(201).json({ ...evento, persistido });
    } catch (error) {
      return responderError(res, error, "crear la cita");
    }
  });

  router.patch("/eventos/:id", autorizarRol(...CREADORES), async (req, res) => {
    const eventoId = String(req.params.id || "");
    if (!/^[a-zA-Z0-9_-]{1,256}$/.test(eventoId)) {
      return res.status(400).json({ error: "El identificador de la cita no es válido." });
    }
    const datos = validarDatosEvento(req.body);
    if (datos.error) return res.status(400).json({ error: datos.error });
    try {
      const datosEvento = await prepararEvento(datos.candidatoId, datos.tipo, datos.observaciones);
      if (!datosEvento) return res.status(404).json({ error: "No se encontró el candidato seleccionado." });
      const evento = await actualizar({ eventoId, ...datosEvento, ...datos });
      const persistido = await persistir(db, evento, datos, req.user?.id || null);
      avisarInvitados({ ...evento, resumen: evento.resumen || datosEvento.resumen }, datos, "reunion_reprogramada");
      return res.json({ ...evento, persistido });
    } catch (error) {
      return responderError(res, error, "actualizar la cita");
    }
  });

  router.delete("/eventos/:id", autorizarRol(...CREADORES), async (req, res) => {
    const eventoId = String(req.params.id || "");
    if (!/^[a-zA-Z0-9_-]{1,256}$/.test(eventoId)) {
      return res.status(400).json({ error: "El identificador de la cita no es válido." });
    }
    try {
      const resultado = await eliminar(eventoId);
      let persistido = false;
      try {
        const actualizada = await db.query(
          "UPDATE eventos_calendario SET estado = 'cancelada', actualizado_en = NOW() WHERE google_event_id = $1",
          [eventoId]
        );
        persistido = (actualizada.rows || []).length >= 0;
      } catch (errorPersistencia) {
        console.error("No se pudo marcar la cita local como cancelada:", errorPersistencia.message);
      }
      return res.json({ mensaje: "Cita cancelada correctamente.", ...resultado, persistido });
    } catch (error) {
      return responderError(res, error, "cancelar la cita");
    }
  });

  return router;
}

const router = crearRouterCalendario();
module.exports = router;
module.exports.crearRouterCalendario = crearRouterCalendario;
module.exports.validarDatosEvento = validarDatosEvento;
module.exports.normalizarInvitados = normalizarInvitados;
module.exports.persistirEventoLocal = persistirEventoLocal;
