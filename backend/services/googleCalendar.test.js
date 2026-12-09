const assert = require("node:assert/strict");
const { test } = require("node:test");

test("crea citas en el calendario configurado sin enviar invitaciones", async (t) => {
  const googleapisPath = require.resolve("googleapis");
  const servicePath = require.resolve("./googleCalendar");
  const googleapisOriginal = require.cache[googleapisPath];
  const serviceOriginal = require.cache[servicePath];
  const variables = [
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "GOOGLE_OAUTH_REFRESH_TOKEN",
    "GOOGLE_CALENDAR_ID",
    "GOOGLE_CALENDAR_TIME_ZONE",
  ];
  const valoresOriginales = Object.fromEntries(variables.map((variable) => [
    variable,
    process.env[variable],
  ]));
  for (const variable of variables) process.env[variable] = `test-${variable}`;
  process.env.GOOGLE_CALENDAR_ID = "primary";
  process.env.GOOGLE_CALENDAR_TIME_ZONE = "America/Santiago";

  let opcionesInsertar;
  let opcionesActualizar;
  let opcionesEliminar;
  let citaPropia = true;
  require.cache[googleapisPath] = {
    id: googleapisPath,
    filename: googleapisPath,
    loaded: true,
    exports: {
      google: {
        auth: {
          OAuth2: class {
            setCredentials(credentials) {
              assert.equal(credentials.refresh_token, "test-GOOGLE_OAUTH_REFRESH_TOKEN");
            }
          },
        },
        calendar({ version }) {
          assert.equal(version, "v3");
          return {
            events: {
              insert: async (opciones) => {
                opcionesInsertar = opciones;
                return {
                  data: {
                    id: "evento-1",
                    summary: opciones.requestBody.summary,
                    start: opciones.requestBody.start,
                    end: opciones.requestBody.end,
                    status: "confirmed",
                    htmlLink: "https://calendar.google.com/evento-1",
                    hangoutLink: opciones.requestBody.conferenceData ? "https://meet.google.com/abc-defg-hij" : undefined,
                    attendees: opciones.requestBody.attendees || [],
                  },
                };
              },
              get: async () => ({
                data: {
                  id: "evento-1",
                  extendedProperties: { private: { aplicacion: citaPropia ? "sgp-aquachile" : "externa" } },
                },
              }),
              patch: async (opciones) => {
                opcionesActualizar = opciones;
                return {
                  data: {
                    id: opciones.eventId,
                    summary: opciones.requestBody.summary,
                    description: opciones.requestBody.description,
                    location: opciones.requestBody.location,
                    start: opciones.requestBody.start,
                    end: opciones.requestBody.end,
                    extendedProperties: { private: opciones.requestBody.extendedProperties.private },
                  },
                };
              },
              delete: async (opciones) => {
                opcionesEliminar = opciones;
              },
            },
          };
        },
      },
    },
  };
  delete require.cache[servicePath];
  t.after(() => {
    if (googleapisOriginal) require.cache[googleapisPath] = googleapisOriginal;
    else delete require.cache[googleapisPath];
    if (serviceOriginal) require.cache[servicePath] = serviceOriginal;
    else delete require.cache[servicePath];
    for (const variable of variables) {
      if (valoresOriginales[variable] === undefined) delete process.env[variable];
      else process.env[variable] = valoresOriginales[variable];
    }
  });

  const { crearEvento, actualizarEvento, eliminarEvento } = require("./googleCalendar");
  const evento = await crearEvento({
    resumen: "Entrevista: Ana",
    descripcion: "Cita de evaluación",
    ubicacion: "Sala 2",
    inicio: "2030-01-02T15:00:00.000Z",
    duracionMinutos: 60,
    candidatoId: 12,
    tipo: "Entrevista",
  });

  assert.equal(evento.id, "evento-1");
  assert.equal(opcionesInsertar.calendarId, "primary");
  assert.equal(opcionesInsertar.sendUpdates, "none");
  assert.equal(opcionesInsertar.requestBody.attendees, undefined);
  assert.equal(opcionesInsertar.conferenceDataVersion, undefined);
  assert.equal(opcionesInsertar.requestBody.extendedProperties.private.candidatoId, "12");
  assert.equal(opcionesInsertar.requestBody.start.timeZone, "America/Santiago");

  const eventoMeet = await crearEvento({
    resumen: "Entrevista: Ana",
    descripcion: "Con Meet",
    ubicacion: "",
    inicio: "2030-01-04T15:00:00.000Z",
    duracionMinutos: 30,
    candidatoId: 12,
    tipo: "Entrevista",
    conMeet: true,
    invitados: ["Ana@Example.com", "ana@example.com", "evaluador@example.com"],
  });
  assert.equal(eventoMeet.meetLink, "https://meet.google.com/abc-defg-hij");
  assert.deepEqual(eventoMeet.invitados, ["ana@example.com", "evaluador@example.com"]);
  assert.equal(opcionesInsertar.conferenceDataVersion, 1);
  assert.equal(opcionesInsertar.sendUpdates, "all");
  assert.equal(opcionesInsertar.requestBody.conferenceData.createRequest.conferenceSolutionKey.type, "hangoutsMeet");
  assert.ok(opcionesInsertar.requestBody.conferenceData.createRequest.requestId.startsWith("aq-"));

  const citaActualizada = await actualizarEvento({
    eventoId: "evento-1",
    resumen: "Evaluación psicolaboral: Ana",
    descripcion: "Observaciones: Llevar CV",
    ubicacion: "",
    inicio: "2030-01-03T15:00:00.000Z",
    duracionMinutos: 45,
    candidatoId: 12,
    tipo: "Evaluación psicolaboral",
  });
  assert.equal(citaActualizada.resumen, "Evaluación psicolaboral: Ana");
  assert.equal(opcionesActualizar.requestBody.location, "");
  assert.equal(opcionesActualizar.requestBody.end.dateTime, "2030-01-03T15:45:00.000Z");
  assert.equal(opcionesActualizar.requestBody.extendedProperties.private.aplicacion, "sgp-aquachile");

  await eliminarEvento("evento-1");
  assert.equal(opcionesEliminar.eventId, "evento-1");
  await assert.rejects(async () => {
    citaPropia = false;
    await eliminarEvento("evento-1");
  }, { name: "GoogleCalendarError", status: 404 });
});
