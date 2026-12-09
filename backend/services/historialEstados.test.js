const assert = require("node:assert/strict");
const { test } = require("node:test");
const { cambiarEstadoConHistorial, listarHistorial } = require("./historialEstados");

function crearDb(estadoInicial = "Pendiente") {
  const consultas = [];
  const historial = [];
  let estado = estadoInicial;
  let cola = Promise.resolve();
  const cliente = {
    query: async (sql, params = []) => {
      consultas.push({ sql, params });
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
      if (sql.startsWith("SELECT id, estado FROM solicitudes")) return { rows: [{ id: Number(params[0]), estado }] };
      if (sql.startsWith("UPDATE solicitudes")) { estado = params[0]; return { rows: [{ id: Number(params[1]), estado }] }; }
      if (sql.startsWith("INSERT INTO historial_estados")) {
        const fila = { id: historial.length + 1, entidad_id: params[1], estado_anterior: params[2], estado_nuevo: params[3], tipo: params[4], motivo: params[5], usuario_id: params[6] };
        historial.push(fila);
        return { rows: [fila] };
      }
      throw new Error(`Consulta inesperada: ${sql}`);
    },
    release: () => { consultas.push({ sql: "RELEASE" }); },
  };
  const db = {
    connect: async () => {
      // Simula el bloqueo FOR UPDATE: cada operación accede en orden, nunca intercalada.
      const anterior = cola;
      let liberar;
      cola = new Promise((resolve) => { liberar = resolve; });
      await anterior;
      const queryOriginal = cliente.query;
      cliente.query = async (sql, params) => {
        try { return await queryOriginal(sql, params); } finally { if (sql === "COMMIT" || sql === "ROLLBACK") liberar(); }
      };
      return cliente;
    },
    query: async (sql, params) => {
      consultas.push({ sql, params });
      return { rows: historial };
    },
  };
  return { db, consultas, historial, obtenerEstado: () => estado };
}

test("cambio válido: transacción, historial y COMMIT", async () => {
  const { db, consultas, historial } = crearDb();
  const notificaciones = [];
  const resultado = await cambiarEstadoConHistorial({ db, entidadTipo: "solicitud", entidadId: 4, estadoNuevo: "En proceso", usuarioId: 2, notificar: async (evento) => { notificaciones.push(evento); } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resultado.registro.estado, "En proceso");
  assert.equal(historial[0].estado_anterior, "Pendiente");
  assert.equal(historial[0].tipo, "avance");
  assert.ok(consultas.some(({ sql }) => sql.startsWith("SELECT id, estado FROM solicitudes") && sql.includes("FOR UPDATE")));
  assert.ok(consultas.some(({ sql }) => sql === "COMMIT"));
  assert.equal(notificaciones[0].estadoNuevo, "En proceso");
});

test("reversión guarda motivo; inválida revierte y no escribe historial", async () => {
  const { db, consultas, historial } = crearDb("En proceso");
  await assert.rejects(
    () => cambiarEstadoConHistorial({ db, entidadTipo: "solicitud", entidadId: 4, estadoNuevo: "Pendiente" }),
    (error) => error.status === 422 && /motivo/i.test(error.message)
  );
  assert.ok(consultas.some(({ sql }) => sql === "ROLLBACK"));
  assert.equal(historial.length, 0);

  const segunda = crearDb("Finalizada");
  await cambiarEstadoConHistorial({ db: segunda.db, entidadTipo: "solicitud", entidadId: 4, estadoNuevo: "En proceso", motivo: "Corrección de evaluación", notificar: async () => {} });
  assert.equal(segunda.historial[0].tipo, "reversion");
  assert.equal(segunda.historial[0].motivo, "Corrección de evaluación");
});

test("dos cambios simultáneos no se intercalan y ambos quedan en historial", async () => {
  const { db, historial, obtenerEstado } = crearDb("Pendiente");
  const resultados = await Promise.allSettled([
    cambiarEstadoConHistorial({ db, entidadTipo: "solicitud", entidadId: 4, estadoNuevo: "En proceso", notificar: async () => {} }),
    cambiarEstadoConHistorial({ db, entidadTipo: "solicitud", entidadId: 4, estadoNuevo: "En proceso", notificar: async () => {} }),
  ]);
  assert.equal(obtenerEstado(), "En proceso");
  assert.equal(historial.length, 1);
  assert.equal(resultados.filter((resultado) => resultado.status === "fulfilled").length, 1);
  assert.equal(resultados.filter((resultado) => resultado.status === "rejected").length, 1);
});

test("ID inválido y entidad inexistente se rechazan sin filtrar SQL", async () => {
  const { db } = crearDb();
  await assert.rejects(() => cambiarEstadoConHistorial({ db, entidadTipo: "solicitud", entidadId: "x", estadoNuevo: "En proceso" }), (error) => error.status === 400);
  await assert.rejects(() => cambiarEstadoConHistorial({ db, entidadTipo: "otro", entidadId: 1, estadoNuevo: "En proceso" }), (error) => error.status === 400);
  const dbVacia = { connect: async () => ({ query: async (sql) => sql.startsWith("SELECT") ? { rows: [] } : { rows: [] }, release() {} }) };
  await assert.rejects(() => cambiarEstadoConHistorial({ db: dbVacia, entidadTipo: "solicitud", entidadId: 99, estadoNuevo: "En proceso" }), (error) => error.status === 404);
});

test("listarHistorial valida entidad y consulta ordenada", async () => {
  const consultas = [];
  const db = { query: async (sql, params) => { consultas.push({ sql, params }); return { rows: [{ id: 1 }] }; } };
  assert.deepEqual(await listarHistorial({ db, entidadTipo: "solicitud", entidadId: 4 }), [{ id: 1 }]);
  assert.match(consultas[0].sql, /ORDER BY h\.creado_en ASC/);
  assert.deepEqual(consultas[0].params, ["solicitud", 4]);
  await assert.rejects(() => listarHistorial({ db, entidadTipo: "otro", entidadId: 4 }), (error) => error.status === 400);
  await assert.rejects(() => listarHistorial({ db, entidadTipo: "solicitud", entidadId: "x" }), (error) => error.status === 400);
});
