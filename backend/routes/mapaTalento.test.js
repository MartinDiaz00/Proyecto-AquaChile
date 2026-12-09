const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { crearRouterMapaTalento, validarAnalisis } = require("./mapaTalento");

const resultado = { grupos: [{ nombre: "Operaciones", descripcion: "Perfiles similares", habilidades: ["Buceo"], candidatoIds: [1] }], sinDatos: [] };

function montar(pool) {
  const app = express();
  app.use(express.json());
  app.use(crearRouterMapaTalento({
    pool,
    autenticar: (req, _res, next) => { req.user = { id: 7, rol: "Analista de Reclutamiento" }; next(); },
    autorizar: () => (_req, _res, next) => next(),
  }));
  return app;
}

async function conServidor(app, accion) {
  const servidor = await new Promise((resolve) => { const http = app.listen(0, "127.0.0.1", () => resolve(http)); });
  try { return await accion(`http://127.0.0.1:${servidor.address().port}`); }
  finally { await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve())); }
}

test("validarAnalisis exige objeto, listas y tamaño razonable", () => {
  assert.equal(validarAnalisis({ parametros: { modo: "local" }, resultado }).resultado.grupos.length, 1);
  assert.ok(validarAnalisis(null).error);
  assert.ok(validarAnalisis({ parametros: [], resultado }).error);
  assert.ok(validarAnalisis({ parametros: {}, resultado: [] }).error);
  assert.ok(validarAnalisis({ parametros: {}, resultado: { grupos: [{ nombre: "x".repeat(1_100_000) }], sinDatos: [] } }).error);
});

test("guarda análisis con usuario, lista historial y recupera por ID", async () => {
  const consultas = [];
  const fila = { id: 3, parametros_usados: { modo: "local" }, resultado, creado_por: 7, creado_en: new Date().toISOString() };
  const pool = { query: async (sql, parametros) => {
    consultas.push({ sql, parametros });
    if (sql.startsWith("INSERT")) return { rows: [fila] };
    if (sql.includes("WHERE id")) return { rows: parametros[0] === 3 ? [fila] : [] };
    return { rows: [{ id: 3, grupos: 1, sin_datos: 0 }] };
  } };
  await conServidor(montar(pool), async (base) => {
    const lista = await fetch(`${base}/`);
    assert.equal(lista.status, 200);
    assert.equal((await lista.json())[0].id, 3);
    const detalle = await fetch(`${base}/3`);
    assert.equal((await detalle.json()).resultado.grupos[0].nombre, "Operaciones");
    assert.equal((await fetch(`${base}/99`)).status, 404);
    assert.equal((await fetch(`${base}/x`)).status, 400);
    const creado = await fetch(`${base}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ parametros: { modo: "local" }, resultado }) });
    assert.equal(creado.status, 201);
    assert.equal((await creado.json()).id, 3);
  });
  const insercion = consultas.find(({ sql }) => sql.startsWith("INSERT"));
  assert.deepEqual(insercion.parametros.at(-1), 7);
  assert.doesNotMatch(JSON.stringify(insercion.parametros), /password|token/i);
});

test("errores de persistencia no filtran SQL", async () => {
  const pool = { query: async () => { throw new Error("error privado de SQL"); } };
  await conServidor(montar(pool), async (base) => {
    const respuesta = await fetch(`${base}/`);
    assert.equal(respuesta.status, 500);
    assert.doesNotMatch((await respuesta.json()).error, /privado de SQL/);
  });
});
