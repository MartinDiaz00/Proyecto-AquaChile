const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");

const estado = {
  filas: [{ id: 4, cargo: "Buzo" }],
  candidatoExiste: true,
  evaluador: { id: 3, email: "evaluador@aquachile.cl" },
  creada: { id: 21, estado: "Pendiente" },
  fallarLista: false,
  fallarInsert: false,
  fallarBusqueda: false,
  notificaciones: [],
  historial: [{ id: 1, estado_nuevo: "En proceso" }],
  errorHistorial: null,
  errorCambio: null,
  cambios: [],
  solicitudBorrableExiste: true,
  tieneEvaluacion: false,
  fallarDelete: false,
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  const historialPath = require.resolve("../services/historialEstados");
  const notificacionesPath = require.resolve("../services/notificaciones");
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql) => {
        if (sql.startsWith("SELECT * FROM solicitudes")) {
          if (estado.fallarLista) throw new Error("bd caída");
          return { rows: estado.filas };
        }
        if (sql.includes("SELECT id FROM candidatos")) {
          if (estado.fallarBusqueda) throw new Error("bd caída");
          return { rows: estado.candidatoExiste ? [{ id: 3 }] : [] };
        }
        if (sql.includes("FROM usuarios_sistema")) return { rows: estado.evaluador ? [estado.evaluador] : [] };
        if (sql.includes("INSERT INTO solicitudes")) {
          if (estado.fallarInsert) throw new Error("insert falló");
          return { rows: [estado.creada] };
        }
        if (sql.includes("SELECT id, cargo FROM solicitudes")) {
          return { rows: estado.solicitudBorrableExiste ? [{ id: 21, cargo: "Buzo" }] : [] };
        }
        if (sql.includes("SELECT id FROM evaluaciones WHERE solicitud_id")) {
          return { rows: estado.tieneEvaluacion ? [{ id: 9 }] : [] };
        }
        if (sql.startsWith("DELETE FROM solicitudes")) {
          if (estado.fallarDelete) throw new Error("delete falló");
          return { rows: [] };
        }
        throw new Error(`Consulta inesperada: ${sql}`);
      },
    },
  };
  require.cache[authPath] = {
    id: authPath, filename: authPath, loaded: true,
    exports: {
      authenticateToken: (req, _res, next) => { req.user = { id: 1, rol: "Administrador académico" }; next(); },
      requireRole: (...roles) => (req, res, next) => (roles.includes(req.user.rol) ? next() : res.status(403).json({ error: "sin permiso" })),
    },
  };
  require.cache[historialPath] = {
    id: historialPath, filename: historialPath, loaded: true,
    exports: {
      listarHistorial: async (datos) => {
        estado.cambios.push({ tipo: "listar", datos });
        if (estado.errorHistorial) throw estado.errorHistorial;
        return estado.historial;
      },
      cambiarEstadoConHistorial: async (datos) => {
        estado.cambios.push({ tipo: "cambiar", datos });
        if (estado.errorCambio) throw estado.errorCambio;
        return { registro: { id: Number(datos.entidadId), estado: datos.estadoNuevo }, historial: estado.historial[0] };
      },
    },
  };
  require.cache[notificacionesPath] = {
    id: notificacionesPath, filename: notificacionesPath, loaded: true,
    exports: {
      notificarEventoProceso: async (datos) => { estado.notificaciones.push(datos); return { enviado: true, id: "email-test" }; },
    },
  };
  const routePath = require.resolve("./solicitudes");
  delete require.cache[routePath];
  return require(routePath);
}

function iniciarServidor(t) {
  const app = express();
  app.use(express.json());
  app.use("/api/solicitudes", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/solicitudes`);
    });
  });
}

function reiniciar() {
  estado.filas = [{ id: 4, cargo: "Buzo" }];
  estado.candidatoExiste = true;
  estado.evaluador = { id: 3, email: "evaluador@aquachile.cl" };
  estado.creada = { id: 21, estado: "Pendiente" };
  estado.fallarLista = false;
  estado.fallarInsert = false;
  estado.fallarBusqueda = false;
  estado.notificaciones = [];
  estado.historial = [{ id: 1, estado_nuevo: "En proceso" }];
  estado.errorHistorial = null;
  estado.errorCambio = null;
  estado.cambios = [];
  estado.solicitudBorrableExiste = true;
  estado.tieneEvaluacion = false;
  estado.fallarDelete = false;
}

const CUERPO = {
  candidato_id: 3, cargo: "Buzo profesional", familia_cargo: "Operaciones",
  fecha_solicitud: "2026-12-01", responsable: "Ana",
};

test("GET lista solicitudes y devuelve 500 si la consulta falla", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const ok = await fetch(`${base}/`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json())[0].cargo, "Buzo");

  estado.fallarLista = true;
  assert.equal((await fetch(`${base}/`)).status, 500);
});

test("POST crea solicitud, guarda fecha límite y notifica al equipo sin evaluador", async (t) => {
  reiniciar();
  process.env.RESEND_TO_EMAIL = "equipo@aquachile.cl";
  const base = await iniciarServidor(t);
  const respuesta = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...CUERPO, fecha_limite: "2026-12-20" }),
  });
  assert.equal(respuesta.status, 201);
  assert.equal((await respuesta.json()).id, 21);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(estado.notificaciones.length, 1);
  assert.equal(estado.notificaciones[0].evento, "solicitud_creada");
  assert.equal(estado.notificaciones[0].destinatario, "equipo@aquachile.cl");
});

test("POST con evaluador notifica la asignación al correo del evaluador", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const respuesta = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...CUERPO, evaluador_id: 3 }),
  });
  assert.equal(respuesta.status, 201);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(estado.notificaciones[0].evento, "solicitud_asignada");
  assert.equal(estado.notificaciones[0].destinatario, "evaluador@aquachile.cl");
});

test("POST valida candidato, campos, fechas, evaluador y errores de guardado", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = (cuerpo) => fetch(`${base}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });

  assert.equal((await post({ ...CUERPO, candidato_id: 0 })).status, 400);
  assert.equal((await post({ ...CUERPO, cargo: "" })).status, 400);
  assert.equal((await post({ ...CUERPO, cargo: "x".repeat(151) })).status, 400);
  assert.equal((await post({ ...CUERPO, fecha_solicitud: "2026-99-99" })).status, 400);
  assert.equal((await post({ ...CUERPO, fecha_limite: "no-fecha" })).status, 400);
  assert.equal((await post({ ...CUERPO, evaluador_id: "abc" })).status, 400);

  estado.candidatoExiste = false;
  assert.equal((await post(CUERPO)).status, 400);
  reiniciar();

  estado.evaluador = null;
  assert.equal((await post({ ...CUERPO, evaluador_id: 99 })).status, 400);
  reiniciar();

  estado.fallarBusqueda = true;
  assert.equal((await post(CUERPO)).status, 500);
  reiniciar();

  estado.fallarInsert = true;
  assert.equal((await post(CUERPO)).status, 500);
});

test("historial y cambio de estado delegan en el servicio transaccional", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  const historial = await fetch(`${base}/4/historial`);
  assert.equal(historial.status, 200);
  assert.equal((await historial.json())[0].estado_nuevo, "En proceso");

  const cambio = await fetch(`${base}/4/estado`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado_nuevo: "En proceso", motivo: "Inicio" }),
  });
  assert.equal(cambio.status, 200);
  const cuerpo = await cambio.json();
  assert.equal(cuerpo.estado, "En proceso");
  assert.equal(cuerpo.historial.id, 1);

  const conError = new Error("transición inválida"); conError.status = 422;
  estado.errorCambio = conError;
  const invalido = await fetch(`${base}/4/estado`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado_nuevo: "Finalizada" }),
  });
  assert.equal(invalido.status, 422);

  estado.errorCambio = new Error("falla genérica");
  assert.equal((await fetch(`${base}/4/estado`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado_nuevo: "En proceso" }),
  })).status, 500);

  const error404 = new Error("no encontrada"); error404.status = 404;
  estado.errorHistorial = error404;
  assert.equal((await fetch(`${base}/99/historial`)).status, 404);
  estado.errorHistorial = new Error("genérico");
  assert.equal((await fetch(`${base}/4/historial`)).status, 500);
});

test("DELETE elimina sin evaluacion, bloquea con evaluacion y valida id/existencia", async (t) => {
  reiniciar();
  process.env.RESEND_TO_EMAIL = "equipo@aquachile.cl";
  const base = await iniciarServidor(t);
  const borrar = (ruta) => fetch(`${base}${ruta}`, { method: "DELETE" });

  assert.equal((await borrar("/abc")).status, 400);

  estado.solicitudBorrableExiste = false;
  assert.equal((await borrar("/99")).status, 404);
  reiniciar();

  estado.tieneEvaluacion = true;
  const bloqueada = await borrar("/21");
  assert.equal(bloqueada.status, 409);
  assert.match((await bloqueada.json()).error, /evaluaci/);
  reiniciar();

  const ok = await borrar("/21");
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { mensaje: "Solicitud eliminada correctamente.", id: 21 });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(estado.notificaciones.length, 1);
  assert.equal(estado.notificaciones[0].evento, "solicitud_eliminada");

  estado.fallarDelete = true;
  assert.equal((await borrar("/21")).status, 500);
});
