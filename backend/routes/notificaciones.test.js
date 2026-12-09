const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { crearRouterNotificaciones, ROLES_LECTORES } = require("./notificaciones");

async function iniciarServidor(t, pool) {
  const rolesSolicitados = [];
  const app = express();
  app.use("/api/notificaciones", crearRouterNotificaciones({
    pool,
    authenticateToken: (req, _res, next) => { req.user = { id: 1, rol: "Administrador académico" }; next(); },
    requireRole: (...roles) => {
      rolesSolicitados.push(roles);
      return (_req, res, next) => next();
    },
  }));
  const server = await new Promise((resolve) => {
    const httpServer = app.listen(0, "127.0.0.1", () => resolve(httpServer));
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return { baseUrl: `http://127.0.0.1:${server.address().port}/api/notificaciones`, rolesSolicitados };
}

test("lista las últimas notificaciones solo para roles internos lectores", async (t) => {
  const filas = [
    { id: 3, evento: "postulacion_recibida_equipo", destinatario: "equipo@aquachile.cl", entidad_tipo: "postulacion", entidad_id: "9", asunto: "Nueva persona postulante a Buzo · POST-000009", estado: "enviada", creado_en: "2026-12-08T10:00:00Z" },
    { id: 2, evento: "reunion_agendada", destinatario: "juanito@gmail.com", entidad_tipo: null, entidad_id: null, asunto: "Reunión agendada: Entrevista", estado: "fallida", creado_en: "2026-12-08T09:00:00Z" },
  ];
  const pool = { query: async (sql) => {
    assert.match(sql, /ORDER BY creado_en DESC, id DESC/);
    assert.match(sql, /LIMIT 20/);
    return { rows: filas };
  } };
  const servidor = await iniciarServidor(t, pool);
  const respuesta = await fetch(`${servidor.baseUrl}/`);
  assert.equal(respuesta.status, 200);
  const cuerpo = await respuesta.json();
  assert.equal(cuerpo[0].evento, "postulacion_recibida_equipo");
  assert.deepEqual(servidor.rolesSolicitados[0], ROLES_LECTORES);
  assert.equal(servidor.rolesSolicitados.length, 3);
});

test("PATCH leida y marcar-todas actualizan leida_en y validan el ID", async (t) => {
  const pool = {
    query: async (sql, parametros = []) => {
      if (sql.includes("SET leida_en = NOW() WHERE id")) {
        return { rows: Number(parametros[0]) === 99 ? [] : [{ id: parametros[0], leida_en: "2026-12-08T12:00:00Z" }], rowCount: 1 };
      }
      if (sql.includes("SET leida_en = NOW() WHERE leida_en IS NULL")) {
        return { rows: [], rowCount: 4 };
      }
      return { rows: [] };
    },
  };
  const servidor = await iniciarServidor(t, pool);

  const leida = await fetch(`${servidor.baseUrl}/3/leida`, { method: "PATCH" });
  assert.equal(leida.status, 200);
  assert.equal((await leida.json()).leida_en, "2026-12-08T12:00:00Z");

  assert.equal((await fetch(`${servidor.baseUrl}/99/leida`, { method: "PATCH" })).status, 404);
  assert.equal((await fetch(`${servidor.baseUrl}/abc/leida`, { method: "PATCH" })).status, 400);

  const todas = await fetch(`${servidor.baseUrl}/marcar-todas`, { method: "PATCH" });
  assert.equal(todas.status, 200);
  assert.deepEqual(await todas.json(), { marcadas: 4 });
});

test("error de consulta responde 500 sin datos", async (t) => {
  const pool = { query: async () => { throw new Error("bd caída"); } };
  const servidor = await iniciarServidor(t, pool);
  const respuesta = await fetch(`${servidor.baseUrl}/`);
  assert.equal(respuesta.status, 500);
  assert.match((await respuesta.json()).error, /notificaciones/);
});
