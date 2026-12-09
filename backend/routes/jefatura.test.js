const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { crearRouterJefatura, ROL_JEFATURA } = require("./jefatura");

async function iniciarServidor(t, pool) {
  const rolesSolicitados = [];
  const app = express();
  app.use("/api/jefatura", crearRouterJefatura({
    pool,
    authenticateToken: (req, _res, next) => { req.user = { id: 9, rol: ROL_JEFATURA }; next(); },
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
  return { baseUrl: `http://127.0.0.1:${server.address().port}/api/jefatura`, rolesSolicitados };
}

test("resumen de jefatura agrega solicitudes, carga, atrasos y separa por estado", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros = []) {
      consultas.push({ sql, parametros });
      if (sql.includes("COUNT(*) FILTER") && sql.includes("sin_fecha_limite")) {
        return { rows: [{ total: 10, pendientes: 4, en_proceso: 3, finalizadas: 3, atrasadas: 2, proximas_a_vencer: 1, sin_fecha_limite: 1 }] };
      }
      if (sql.includes("GROUP BY COALESCE(u.nombre")) {
        return { rows: [{ responsable: "María Evaluadora", evaluador_id: 3, total: 6, pendientes: 2, en_proceso: 2, finalizadas: 2, atrasadas: 2 }] };
      }
      if (sql.includes("candidato_nombre")) {
        return { rows: [{ id: 8, candidato_nombre: "Camila Soto", cargo: "Buzo", estado: "En proceso", responsable: "María", fecha_limite: "2026-11-01", evaluador_id: 3 }] };
      }
      if (sql.includes("FROM postulaciones")) return { rows: [{ estado: "Recibida", total: 5 }, { estado: "Evaluando", total: 2 }] };
      if (sql.includes("FROM ofertas")) return { rows: [{ estado: "publicada", total: 3 }, { estado: "borrador", total: 1 }] };
      if (sql.includes("FROM evaluaciones")) return { rows: [{ resultado: "Recomendado", total: 4 }] };
      if (sql.includes("FROM eventos_calendario")) return { rows: [{ total: 2 }] };
      throw new Error(`Consulta inesperada: ${sql}`);
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const respuesta = await fetch(`${servidor.baseUrl}/resumen?responsable=María&evaluador_id=3`);
  assert.equal(respuesta.status, 200);
  const cuerpo = await respuesta.json();

  assert.deepEqual(servidor.rolesSolicitados, [[ROL_JEFATURA]]);
  assert.equal(cuerpo.solicitudes.total, 10);
  assert.equal(cuerpo.solicitudes.atrasadas, 2);
  assert.equal(cuerpo.cargaPorResponsable[0].responsable, "María Evaluadora");
  assert.equal(cuerpo.solicitudesAtrasadas[0].candidato_nombre, "Camila Soto");
  assert.equal(cuerpo.postulaciones.porEstado.Evaluando, 2);
  assert.equal(cuerpo.ofertas.porEstado.publicada, 3);
  assert.equal(cuerpo.evaluaciones.porResultado.Recomendado, 4);
  assert.equal(cuerpo.proximasCitas7Dias, 2);
  assert.deepEqual(cuerpo.filtros, { responsable: "María", evaluadorId: 3 });
  assert.ok(consultas.some(({ sql }) => sql.includes("s.evaluador_id = $2")));

  const invalido = await fetch(`${servidor.baseUrl}/resumen?evaluador_id=abc`);
  assert.equal(invalido.status, 400);
});
