const assert = require("node:assert/strict");
const { test } = require("node:test");
const { notificarEventoProceso, notificarEstadoConRegistro } = require("./notificaciones");

function crearDb({ fallar = false } = {}) {
  const registros = [];
  return {
    registros,
    query: async (sql, parametros) => {
      if (fallar) throw new Error("tabla ausente");
      registros.push({ sql, parametros });
      return { rows: [] };
    },
  };
}

test("notificarEventoProceso envía y registra el resultado en notificaciones", async () => {
  const db = crearDb();
  const enviados = [];
  const resultado = await notificarEventoProceso({
    db,
    enviar: async (datos) => { enviados.push(datos); return { enviado: true, id: "email-9" }; },
    evento: "postulacion_recibida",
    destinatario: "persona@example.com",
    entidadTipo: "postulacion",
    entidadId: 42,
    asunto: "Postulación recibida",
    titulo: "Postulación recibida",
    descripcion: "Recibimos tu postulación.",
    detalles: [{ etiqueta: "Código", valor: "POST-000042" }],
  });

  assert.deepEqual(resultado, { enviado: true, id: "email-9" });
  assert.equal(enviados[0].destinatario, "persona@example.com");
  assert.match(enviados[0].html, /POST-000042/);
  assert.equal(db.registros.length, 1);
  assert.match(db.registros[0].sql, /INSERT INTO notificaciones/);
  assert.equal(db.registros[0].parametros[0], "postulacion_recibida");
  assert.equal(db.registros[0].parametros[5], "enviada");
  assert.equal(db.registros[0].parametros[6], "email-9");
});

test("un fallo de registro en BD no lanza ni bloquea el envío", async () => {
  const resultado = await notificarEventoProceso({
    db: crearDb({ fallar: true }),
    enviar: async () => ({ enviado: false, error: "Resend no configurado" }),
    evento: "solicitud_creada",
    destinatario: "equipo@example.com",
    asunto: "Nueva solicitud",
    titulo: "Nueva solicitud",
  });
  assert.equal(resultado.enviado, false);
});

test("notificarEstadoConRegistro avisa al equipo y a la persona cuando hay correo", async () => {
  process.env.RESEND_TO_EMAIL = "equipo@example.com";
  const db = crearDb();
  const destinos = [];
  await notificarEstadoConRegistro({
    db,
    enviarEstado: async (datos) => { destinos.push(datos.destinatario); return { enviado: true, id: `id-${destinos.length}` }; },
    entidadTipo: "postulacion",
    entidadId: 7,
    estadoAnterior: "Recibida",
    estadoNuevo: "En revisión",
    tipo: "avance",
    correoPersona: "persona@example.com",
  });
  assert.deepEqual(destinos, ["equipo@example.com", "persona@example.com"]);
  assert.equal(db.registros.length, 2);
  assert.equal(db.registros[1].parametros[0], "estado_actualizado_persona");
});
