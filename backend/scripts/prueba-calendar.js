// Prueba manual real de Google Calendar + Meet (Fase 2).
// Requiere OAuth autorizado (npm run autorizar-drive) y, opcionalmente,
// CANDIDATO_PRUEBA_ID y PRUEBA_CALENDAR_GUEST_EMAIL en backend/.env.
// Crea un evento de prueba con Meet, lo reprograma y lo elimina (salvo --conservar).
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { crearEvento, actualizarEvento, eliminarEvento } = require("../services/googleCalendar");

function proximaFecha(dias) {
  const fecha = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  fecha.setSeconds(0, 0);
  return fecha.toISOString();
}

async function main() {
  const candidatoId = Number(process.env.CANDIDATO_PRUEBA_ID || 1);
  const invitado = String(process.env.PRUEBA_CALENDAR_GUEST_EMAIL || "").trim();
  const invitados = invitado ? [invitado] : [];
  const conservar = process.argv.includes("--conservar") || process.env.PRUEBA_CALENDAR_CONSERVAR === "true";

  const inicio = proximaFecha(2);
  const creado = await crearEvento({
    resumen: "Entrevista de prueba: SGP Psicolaboral AquaChile",
    descripcion: "Evento de prueba creado por scripts/prueba-calendar.js. Puede eliminarse.",
    ubicacion: "",
    inicio,
    duracionMinutos: 30,
    candidatoId,
    tipo: "Entrevista",
    conMeet: true,
    invitados,
  });
  console.log(`EVENTO_CREADO id=${creado.id} meet=${creado.meetLink || "(sin enlace)"} html=${creado.htmlLink || "(sin enlace)"} invitados=${invitados.join(",") || "(ninguno)"}`);

  const reinicio = new Date(new Date(inicio).getTime() + 60 * 60 * 1000).toISOString();
  const actualizado = await actualizarEvento({
    eventoId: creado.id,
    resumen: creado.resumen,
    descripcion: creado.descripcion,
    ubicacion: creado.ubicacion,
    inicio: reinicio,
    duracionMinutos: 30,
    candidatoId,
    tipo: "Entrevista",
    conMeet: Boolean(creado.meetLink),
    invitados,
  });
  console.log(`EVENTO_REPROGRAMADO id=${actualizado.id} inicio=${actualizado.inicio} meet=${actualizado.meetLink || "(sin enlace)"}`);

  if (conservar) {
    console.log("EVENTO_CONSERVADO: no se eliminó (modo conservar).");
    return;
  }
  await eliminarEvento(creado.id);
  console.log(`EVENTO_ELIMINADO id=${creado.id}`);
  console.log("CALENDAR_MEET_OK");
}

main().catch((error) => {
  console.error(`CALENDAR_PRUEBA_FALLIDA status=${error.status || "?"}`);
  console.error(error.message);
  console.log("Revisa GOOGLE_OAUTH_* (refresh token vigente vía npm run autorizar-drive) y GOOGLE_CALENDAR_ID en backend/.env.");
  process.exitCode = 1;
});
