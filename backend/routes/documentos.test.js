const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { crearRouterDocumentos, MIME_PDF, MIME_DOCX } = require("./documentos");

const candidato = { id: 1, nombre: "Camila Ejemplo", correo: "camila.ejemplo@example.com", telefono: "+56 9 0000 0000", cargo_postulado: "Buzo", familia_cargo: "Operaciones", perfil_profesional: "Perfil ficticio con experiencia en operaciones.", educacion: "Técnico ficticio", habilidades: "Bioseguridad, trabajo en equipo" };
const solicitud = { id: 4, candidato_nombre: "Camila Ejemplo", cargo: "Buzo", familia_cargo: "Operaciones", responsable: "Equipo Ficticio", estado: "Finalizada", fecha_solicitud: "2026-12-08" };
const evaluacion = { id: 2, solicitud_id: 4, fecha_evaluacion: "2026-12-08", resultado: "Recomendado", observaciones: "Observación profesional ficticia." };

function montar(pool) {
  const app = express();
  app.use("/api/documentos", crearRouterDocumentos({
    pool,
    autenticar: (_req, _res, next) => next(),
    autorizar: () => (_req, _res, next) => next(),
  }));
  return app;
}

async function conServidor(app, accion) {
  const servidor = await new Promise((resolve) => {
    const http = app.listen(0, "127.0.0.1", () => resolve(http));
  });
  try { return await accion(`http://127.0.0.1:${servidor.address().port}`); }
  finally { await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve())); }
}

function poolFicticio({ sinCandidato = false, sinSolicitud = false, sinEvaluacion = false } = {}) {
  return { query: async (sql) => {
    if (sql.includes("FROM candidatos")) return { rows: sinCandidato ? [] : [candidato] };
    if (sql.includes("FROM solicitudes s")) return { rows: sinSolicitud ? [] : [solicitud] };
    if (sql.includes("FROM evaluaciones")) return { rows: sinEvaluacion ? [] : [evaluacion] };
    if (sql.includes("SELECT s.id, c.nombre")) return { rows: [{ id: 4, candidato: "Camila Ejemplo", cargo: "Buzo", estado: "Finalizada", fecha_solicitud: "2026-12-08" }] };
    throw new Error(`Consulta inesperada: ${sql}`);
  } };
}

test("CV se entrega en PDF por defecto y DOCX solo como editable", async () => {
  await conServidor(montar(poolFicticio()), async (base) => {
    const pdf = await fetch(`${base}/api/documentos/candidatos/1/cv`);
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("content-type"), MIME_PDF);
    assert.match(pdf.headers.get("content-disposition"), /\.pdf"/);
    assert.equal(pdf.headers.get("cache-control"), "private, no-store");
    const pdfBytes = Buffer.from(await pdf.arrayBuffer());
    assert.equal(pdfBytes.subarray(0, 5).toString(), "%PDF-");

    const docx = await fetch(`${base}/api/documentos/candidatos/1/cv?formato=docx`);
    assert.equal(docx.status, 200);
    assert.equal(docx.headers.get("content-type"), MIME_DOCX);
    assert.equal(Buffer.from(await docx.arrayBuffer()).subarray(0, 2).toString(), "PK");
  });
});

test("CV valida ID, formato y candidato inexistente", async () => {
  await conServidor(montar(poolFicticio({ sinCandidato: true })), async (base) => {
    assert.equal((await fetch(`${base}/api/documentos/candidatos/x/cv`)).status, 400);
    assert.equal((await fetch(`${base}/api/documentos/candidatos/1/cv?formato=xlsx`)).status, 400);
    assert.equal((await fetch(`${base}/api/documentos/candidatos/1/cv`)).status, 404);
  });
});

test("listado de solicitudes sale en PDF por defecto", async () => {
  await conServidor(montar(poolFicticio()), async (base) => {
    const respuesta = await fetch(`${base}/api/documentos/solicitudes`);
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get("content-type"), MIME_PDF);
    assert.equal(Buffer.from(await respuesta.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    assert.equal((await fetch(`${base}/api/documentos/solicitudes?formato=xlsx`)).status, 400);
  });
});

test("informe de evaluación solo existe si hay evaluación", async () => {
  await conServidor(montar(poolFicticio()), async (base) => {
    const pdf = await fetch(`${base}/api/documentos/solicitudes/4/evaluacion`);
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("content-type"), MIME_PDF);
  });
  await conServidor(montar(poolFicticio({ sinEvaluacion: true })), async (base) => {
    assert.equal((await fetch(`${base}/api/documentos/solicitudes/4/evaluacion`)).status, 404);
  });
  await conServidor(montar(poolFicticio({ sinSolicitud: true })), async (base) => {
    assert.equal((await fetch(`${base}/api/documentos/solicitudes/4/evaluacion`)).status, 404);
  });
});
