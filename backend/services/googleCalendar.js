const { google } = require("googleapis");
const { randomUUID } = require("node:crypto");

const CALENDAR_FIELDS = "id,summary,description,location,start,end,status,htmlLink,hangoutLink,conferenceData,attendees,extendedProperties";

class GoogleCalendarError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "GoogleCalendarError";
    this.status = status;
  }
}

function crearCalendario() {
  const requeridas = [
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "GOOGLE_OAUTH_REFRESH_TOKEN",
  ];
  const faltantes = requeridas.filter((variable) => !process.env[variable]);
  if (faltantes.length) {
    throw new GoogleCalendarError(
      `Google Calendar no está configurado. Faltan variables: ${faltantes.join(", ")}.`,
      503
    );
  }

  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_OAUTH_CLIENT_ID,
    process.env.GOOGLE_OAUTH_CLIENT_SECRET,
    "http://localhost:3000/oauth2callback"
  );
  auth.setCredentials({ refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN });
  return google.calendar({ version: "v3", auth });
}

function prepararError(error, operacion) {
  if (error instanceof GoogleCalendarError) return error;
  const codigo = Number(error.code || error.response?.status);
  const detalle = error.response?.data?.error?.message || error.message || "error de Google Calendar";
  const status = codigo === 404 ? 404 : Number.isFinite(codigo) ? 502 : 503;
  return new GoogleCalendarError(
    `No se pudo ${operacion} en Google Calendar: ${detalle}`,
    status
  );
}

function obtenerCalendarId() {
  return process.env.GOOGLE_CALENDAR_ID || "primary";
}

function obtenerZonaHoraria() {
  return process.env.GOOGLE_CALENDAR_TIME_ZONE || "America/Santiago";
}

function crearDatosTiempo(inicio, duracionMinutos) {
  const fechaInicio = new Date(inicio);
  const fechaFin = new Date(fechaInicio.getTime() + duracionMinutos * 60_000);
  const timeZone = obtenerZonaHoraria();
  return {
    start: { dateTime: fechaInicio.toISOString(), timeZone },
    end: { dateTime: fechaFin.toISOString(), timeZone },
  };
}

function mapearEvento(evento, valoresPredeterminados = {}) {
  const entradaVideo = (evento.conferenceData?.entryPoints || []).find((punto) => punto.entryPointType === "video");
  return {
    id: evento.id || valoresPredeterminados.id || "",
    resumen: evento.summary || valoresPredeterminados.resumen || "Cita",
    descripcion: evento.description || "",
    ubicacion: evento.location || "",
    inicio: evento.start?.dateTime || evento.start?.date || "",
    fin: evento.end?.dateTime || evento.end?.date || "",
    estado: evento.status || valoresPredeterminados.estado || "confirmada",
    meetLink: evento.hangoutLink || entradaVideo?.uri || valoresPredeterminados.meetLink || "",
    htmlLink: evento.htmlLink || valoresPredeterminados.htmlLink || "",
    invitados: (evento.attendees || []).map((asistente) => asistente.email).filter(Boolean),
    candidatoId: evento.extendedProperties?.private?.candidatoId
      || valoresPredeterminados.candidatoId
      || "",
    tipo: evento.extendedProperties?.private?.tipo || valoresPredeterminados.tipo || "",
  };
}

function prepararVideollamada({ conMeet = false, invitados = [] } = {}) {
  const correos = [...new Set((invitados || []).map((c) => String(c || "").trim().toLowerCase()).filter(Boolean))];
  const cambios = {};
  if (correos.length) cambios.attendees = correos.map((email) => ({ email }));
  if (conMeet) {
    cambios.conferenceData = {
      createRequest: { requestId: `aq-${randomUUID()}`, conferenceSolutionKey: { type: "hangoutsMeet" } },
    };
  }
  return {
    ...cambios,
    sendUpdates: correos.length ? "all" : "none",
    conferenceDataVersion: conMeet ? 1 : undefined,
  };
}

async function listarEventos() {
  const calendario = crearCalendario();
  const desde = new Date();
  const hasta = new Date(desde.getTime() + 90 * 24 * 60 * 60 * 1000);
  try {
    const respuesta = await calendario.events.list({
      calendarId: obtenerCalendarId(),
      timeMin: desde.toISOString(),
      timeMax: hasta.toISOString(),
      maxResults: 100,
      singleEvents: true,
      orderBy: "startTime",
      privateExtendedProperty: "aplicacion=sgp-aquachile",
      fields: `items(${CALENDAR_FIELDS})`,
    });
    return (respuesta.data.items || []).map((evento) => mapearEvento(evento));
  } catch (error) {
    throw prepararError(error, "consultar eventos");
  }
}

async function crearEvento({ resumen, descripcion, ubicacion, inicio, duracionMinutos, candidatoId, tipo, conMeet = false, invitados = [] }) {
  const calendario = crearCalendario();
  const videollamada = prepararVideollamada({ conMeet, invitados });
  try {
    const respuesta = await calendario.events.insert({
      calendarId: obtenerCalendarId(),
      sendUpdates: videollamada.sendUpdates,
      ...(videollamada.conferenceDataVersion ? { conferenceDataVersion: videollamada.conferenceDataVersion } : {}),
      requestBody: {
        summary: resumen,
        description: descripcion,
        location: ubicacion || undefined,
        ...crearDatosTiempo(inicio, duracionMinutos),
        ...(videollamada.attendees ? { attendees: videollamada.attendees } : {}),
        ...(videollamada.conferenceData ? { conferenceData: videollamada.conferenceData } : {}),
        extendedProperties: {
          private: {
            aplicacion: "sgp-aquachile",
            candidatoId: String(candidatoId),
            tipo,
          },
        },
      },
      fields: CALENDAR_FIELDS,
    });
    return mapearEvento(respuesta.data, {
      resumen,
      candidatoId: String(candidatoId),
      tipo,
    });
  } catch (error) {
    throw prepararError(error, "crear el evento");
  }
}

async function obtenerEventoDeLaAplicacion(calendario, eventoId) {
  let respuesta;
  try {
    respuesta = await calendario.events.get({
      calendarId: obtenerCalendarId(),
      eventId: eventoId,
      fields: CALENDAR_FIELDS,
    });
  } catch (error) {
    throw prepararError(error, "consultar la cita");
  }

  if (respuesta.data.extendedProperties?.private?.aplicacion !== "sgp-aquachile") {
    throw new GoogleCalendarError("No se encontró una cita de la aplicación con ese identificador.", 404);
  }
  return respuesta.data;
}

async function actualizarEvento({
  eventoId,
  resumen,
  descripcion,
  ubicacion,
  inicio,
  duracionMinutos,
  candidatoId,
  tipo,
  conMeet = false,
  invitados = [],
}) {
  const calendario = crearCalendario();
  await obtenerEventoDeLaAplicacion(calendario, eventoId);
  const videollamada = prepararVideollamada({ conMeet, invitados });
  try {
    const respuesta = await calendario.events.patch({
      calendarId: obtenerCalendarId(),
      eventId: eventoId,
      sendUpdates: videollamada.sendUpdates,
      ...(videollamada.conferenceDataVersion ? { conferenceDataVersion: videollamada.conferenceDataVersion } : {}),
      requestBody: {
        summary: resumen,
        description: descripcion,
        location: ubicacion || "",
        ...crearDatosTiempo(inicio, duracionMinutos),
        ...(videollamada.attendees ? { attendees: videollamada.attendees } : {}),
        ...(videollamada.conferenceData ? { conferenceData: videollamada.conferenceData } : {}),
        extendedProperties: {
          private: {
            aplicacion: "sgp-aquachile",
            candidatoId: String(candidatoId),
            tipo,
          },
        },
      },
      fields: CALENDAR_FIELDS,
    });
    return mapearEvento(respuesta.data, {
      id: eventoId,
      resumen,
      candidatoId: String(candidatoId),
      tipo,
    });
  } catch (error) {
    throw prepararError(error, "actualizar la cita");
  }
}

async function eliminarEvento(eventoId) {
  const calendario = crearCalendario();
  await obtenerEventoDeLaAplicacion(calendario, eventoId);
  try {
    await calendario.events.delete({
      calendarId: obtenerCalendarId(),
      eventId: eventoId,
      sendUpdates: "none",
    });
    return { id: eventoId };
  } catch (error) {
    throw prepararError(error, "cancelar la cita");
  }
}

module.exports = {
  GoogleCalendarError,
  listarEventos,
  crearEvento,
  actualizarEvento,
  eliminarEvento,
  prepararVideollamada,
};
