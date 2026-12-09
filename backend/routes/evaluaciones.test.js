const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");

const estado = {
  filasSolicitud: [{ id: 4, estado: "Pendiente" }],
  filaEvaluacion: { id: 11, solicitud_id: 4, resultado: "Recomendado" },
  fallarConsulta: false,
  fallarUpsert: false,
  llamadasHistorial: [],
  fallarHistorial: false,
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  const historialPath = require.resolve("../services/historialEstados");
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql) => {
        if (estado.fallarConsulta && sql.includes("SELECT id, estado FROM solicitudes")) throw new Error("bd caída");
        if (sql.startsWith("SELECT * FROM evaluaciones")) {
          if (estado.fallarConsulta) throw new Error("bd caída");
          return { rows: estado.filaEvaluacion ? [estado.filaEvaluacion] : [] };
        }
        if (sql.includes("SELECT id, estado FROM solicitudes")) return { rows: estado.filasSolicitud };
        if (sql.includes("INSERT INTO evaluaciones")) {
          if (estado.fallarUpsert) throw new Error("upsert falló");
          return { rows: [estado.filaEvaluacion] };
        }
        throw new Error(`Consulta inesperada: ${sql}`);
      },
    },
  };
  require.cache[authPath] = {
    id: authPath, filename: authPath, loaded: true,
    exports: {
      authenticateToken: (req, _res, next) => { req.user = { id: 2, rol: "Profesional Evaluador" }; next(); },
      requireRole: (...roles) => (req, res, next) => (roles.includes(req.user.rol) ? next() : res.status(403).json({ error: "sin permiso" })),
    },
  };
  require.cache[historialPath] = {
    id: historialPath, filename: historialPath, loaded: true,
    exports: {
      cambiarEstadoConHistorial: async (datos) => {
        if (estado.fallarHistorial) throw new Error("historial falló");
        estado.llamadasHistorial.push(datos);
        return { registro: {}, historial: {} };
      },
    },
  };
  const routePath = require.resolve("./evaluaciones");
  delete require.cache[routePath];
  return require(routePath);
}

function iniciarServidor(t) {
  const app = express();
  app.use(express.json());
  app.use("/api/evaluaciones", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/evaluaciones`);
    });
  });
}

function reiniciar() {
  estado.filasSolicitud = [{ id: 4, estado: "Pendiente" }];
  estado.filaEvaluacion = { id: 11, solicitud_id: 4, resultado: "Recomendado" };
  estado.fallarConsulta = false;
  estado.fallarUpsert = false;
  estado.fallarHistorial = false;
  estado.llamadasHistorial = [];
}

test("GET devuelve la evaluación o null y valida el ID", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const ok = await fetch(`${base}/4`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).id, 11);

  estado.filaEvaluacion = null;
  const nula = await fetch(`${base}/4`);
  assert.equal(await nula.json(), null);

  const invalido = await fetch(`${base}/abc`);
  assert.equal(invalido.status, 400);

  estado.fallarConsulta = true;
  const fallo = await fetch(`${base}/4`);
  assert.equal(fallo.status, 500);
});

test("POST guarda la evaluación y avanza la solicitud paso a paso con historial", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const respuesta = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ solicitud_id: 4, fecha_evaluacion: "2026-12-01", resultado: "Recomendado", observaciones: "Sin observaciones" }),
  });
  assert.equal(respuesta.status, 201);
  assert.deepEqual(estado.llamadasHistorial.map((l) => l.estadoNuevo), ["En proceso", "Finalizada"]);
  assert.equal(estado.llamadasHistorial[0].usuarioId, 2);
  assert.match(estado.llamadasHistorial[0].motivo, /Evaluación registrada: Recomendado/);
});

test("POST no repite historial si ya está Finalizada y tolera fallos del historial", async (t) => {
  reiniciar();
  estado.filasSolicitud = [{ id: 4, estado: "Finalizada" }];
  const base = await iniciarServidor(t);
  const respuesta = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ solicitud_id: 4, fecha_evaluacion: "2026-12-01", resultado: "No recomendado", observaciones: "" }),
  });
  assert.equal(respuesta.status, 201);
  assert.equal(estado.llamadasHistorial.length, 0);

  reiniciar();
  estado.fallarHistorial = true;
  const segunda = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ solicitud_id: 4, fecha_evaluacion: "2026-12-01", resultado: "Recomendado", observaciones: "" }),
  });
  assert.equal(segunda.status, 201);
});

test("POST valida datos, fecha, largo, existencia y errores de guardado", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = (cuerpo) => fetch(`${base}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });

  assert.equal((await post({ solicitud_id: 0, fecha_evaluacion: "2026-12-01", resultado: "Recomendado" })).status, 400);
  assert.equal((await post({ solicitud_id: 4, fecha_evaluacion: "2026-12-01", resultado: "Malo" })).status, 400);
  assert.equal((await post({ solicitud_id: 4, fecha_evaluacion: "2026-99-99", resultado: "Recomendado" })).status, 400);
  assert.equal((await post({ solicitud_id: 4, fecha_evaluacion: "2026-12-01", resultado: "Recomendado", observaciones: "x".repeat(5001) })).status, 400);

  estado.filasSolicitud = [];
  assert.equal((await post({ solicitud_id: 99, fecha_evaluacion: "2026-12-01", resultado: "Recomendado" })).status, 400);

  reiniciar();
  estado.fallarUpsert = true;
  assert.equal((await post({ solicitud_id: 4, fecha_evaluacion: "2026-12-01", resultado: "Recomendado" })).status, 500);
});
