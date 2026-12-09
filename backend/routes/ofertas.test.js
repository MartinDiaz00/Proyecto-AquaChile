const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const {
  crearRouterOfertas,
  prepararOferta,
  ROLES_EDICION,
} = require("./ofertas");

function ofertaValida() {
  return {
    cargo: "Buzo profesional",
    categoria: "Operaciones",
    ubicacion: "Puerto Montt",
    modalidad: "presencial",
    fecha_publicacion: "2026-12-01",
    cupos: 2,
    descripcion: "Trabajo en centros de cultivo.",
    funciones: "Realizar inspecciones submarinas.",
    requisitos: "Certificación vigente.",
    beneficios: "Seguro complementario.",
    sueldo_min: 900000,
    sueldo_max: 1200000,
    publicada: true,
  };
}

async function iniciarServidor(t, pool, opciones = {}) {
  const rolesSolicitados = [];
  let autenticaciones = 0;
  const app = express();
  app.use(express.json());
  app.use("/api/ofertas", crearRouterOfertas({
    pool,
    authenticateToken: opciones.authenticateToken || ((req, _res, next) => {
      autenticaciones += 1;
      req.user = { id: 1, rol: ROLES_EDICION[0] };
      next();
    }),
    requireRole: (...roles) => {
      rolesSolicitados.push(roles);
      return (_req, _res, next) => next();
    },
  }));
  const server = await new Promise((resolve) => {
    const httpServer = app.listen(0, "127.0.0.1", () => resolve(httpServer));
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}/api/ofertas`,
    rolesSolicitados,
    autenticaciones: () => autenticaciones,
  };
}

test("prepararOferta normaliza datos válidos y acepta sueldos nulos", () => {
  const entrada = { ...ofertaValida(), modalidad: "Híbrida", cupos: "3", sueldo_min: null };
  const { datos, error } = prepararOferta(entrada);
  assert.equal(error, null);
  assert.equal(datos.modalidad, "hibrida");
  assert.equal(datos.cupos, 3);
  assert.equal(datos.sueldo_min, null);
  assert.equal(datos.sueldo_max, 1200000);

  const borrador = prepararOferta({ ...ofertaValida(), publicada: undefined, beneficios: "" });
  assert.equal(borrador.error, null);
  assert.equal(borrador.datos.publicada, false);
  assert.equal(borrador.datos.beneficios, "");

  const cerrada = prepararOferta({ ...ofertaValida(), estado: "Cerrada" });
  assert.equal(cerrada.error, null);
  assert.equal(cerrada.datos.estado, "cerrada");
  assert.equal(cerrada.datos.publicada, false);
  assert.equal(prepararOferta({ ...ofertaValida(), estado: "publicada" }).datos.publicada, true);
  assert.match(prepararOferta({ ...ofertaValida(), estado: "archivada" }).error, /estado/i);
});

test("prepararOferta rechaza modalidad, cupos, fechas, sueldos y publicación inválidos", () => {
  const casos = [
    [{ ...ofertaValida(), modalidad: "online" }, /modalidad/i],
    [{ ...ofertaValida(), cupos: 1.5 }, /cupos/i],
    [{ ...ofertaValida(), cupos: 0 }, /cupos/i],
    [{ ...ofertaValida(), fecha_publicacion: "2026-02-30" }, /fecha/i],
    [{ ...ofertaValida(), sueldo_min: 1000, sueldo_max: 999 }, /sueldo máximo/i],
    [{ ...ofertaValida(), sueldo_min: -1 }, /sueldo_min/i],
    [{ ...ofertaValida(), publicada: "true" }, /publicada/i],
    [{ ...ofertaValida(), cargo: "" }, /cargo/i],
  ];
  for (const [entrada, mensaje] of casos) {
    const resultado = prepararOferta(entrada);
    assert.equal(resultado.datos, null);
    assert.match(resultado.error, mensaje);
  }
});

test("GET público aplica publicada, búsqueda y categoría con parámetros SQL", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [{ id: 8, cargo: "Buzo profesional", publicada: true }] };
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const response = await fetch(
    `${servidor.baseUrl}/publicas?busqueda=${encodeURIComponent("buzo")}&categoria=Operaciones`
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json())[0].id, 8);
  assert.equal(consultas.length, 1);
  assert.match(consultas[0].sql, /publicada = TRUE/);
  assert.match(consultas[0].sql, /cargo ILIKE \$1/);
  assert.match(consultas[0].sql, /categoria = \$2/);
  assert.deepEqual(consultas[0].parametros, ["%buzo%", "Operaciones"]);
  assert.equal(servidor.autenticaciones(), 0);
});

test("el detalle público no expone ofertas ausentes o no publicadas y valida el ID", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [] };
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const oculta = await fetch(`${servidor.baseUrl}/publicas/15`);
  assert.equal(oculta.status, 404);
  assert.match(consultas[0].sql, /id = \$1 AND publicada = TRUE/);
  assert.deepEqual(consultas[0].parametros, [15]);

  const invalida = await fetch(`${servidor.baseUrl}/publicas/no-es-id`);
  assert.equal(invalida.status, 400);
  assert.equal(consultas.length, 1);
  assert.equal(servidor.autenticaciones(), 0);
});

test("los endpoints administrativos exigen autenticación y los dos roles de gestión", async (t) => {
  let consultas = 0;
  const pool = {
    async query() {
      consultas += 1;
      return { rows: [] };
    },
  };
  const servidor = await iniciarServidor(t, pool, {
    authenticateToken: (_req, res) => res.status(401).json({ mensaje: "Debes iniciar sesión." }),
  });
  const response = await fetch(servidor.baseUrl + "/");
  assert.equal(response.status, 401);
  assert.equal(consultas, 0);
  assert.ok(servidor.rolesSolicitados.length > 0);
  for (const roles of servidor.rolesSolicitados) assert.deepEqual(roles, ROLES_EDICION);
});

test("POST crea una oferta real mediante INSERT parametrizado", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [{ id: 21, cargo: parametros[0], publicada: parametros[12] }] };
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const response = await fetch(servidor.baseUrl + "/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(ofertaValida()),
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { id: 21, cargo: "Buzo profesional", publicada: true });
  assert.match(consultas[0].sql, /INSERT INTO ofertas/);
  assert.match(consultas[0].sql, /\$13/);
  assert.equal(consultas[0].parametros.length, 14);
  assert.equal(consultas[0].parametros[13], "publicada");
  assert.equal(consultas[0].parametros[3], "presencial");
});

test("POST devuelve 400 sin consultar la base si faltan datos y 409 ante un conflicto único", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      const error = new Error("duplicada");
      error.code = "23505";
      throw error;
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const invalida = await fetch(servidor.baseUrl + "/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...ofertaValida(), requisitos: "" }),
  });
  assert.equal(invalida.status, 400);
  assert.match((await invalida.json()).error, /requisitos/i);
  assert.equal(consultas.length, 0);

  const conflicto = await fetch(servidor.baseUrl + "/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(ofertaValida()),
  });
  assert.equal(conflicto.status, 409);
  assert.equal(consultas.length, 1);
});

test("PUT reemplaza una oferta y devuelve 404 cuando no existe", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [] };
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const response = await fetch(`${servidor.baseUrl}/99`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...ofertaValida(), cargo: "Cargo actualizado" }),
  });
  assert.equal(response.status, 404);
  assert.match(consultas[0].sql, /UPDATE ofertas SET/);
  assert.match(consultas[0].sql, /actualizado_en = NOW\(\)/);
  assert.equal(consultas[0].parametros.length, 15);
  assert.equal(consultas[0].parametros[0], "Cargo actualizado");
  assert.equal(consultas[0].parametros[13], "publicada");
  assert.equal(consultas[0].parametros[14], 99);
});

test("PATCH publica o despublica y el detalle administrativo valida IDs", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [{ id: parametros[1], publicada: parametros[0] }] };
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const invalida = await fetch(`${servidor.baseUrl}/7/publicacion`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ publicada: "sí" }),
  });
  assert.equal(invalida.status, 400);
  assert.equal(consultas.length, 0);

  const publicada = await fetch(`${servidor.baseUrl}/7/publicacion`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ publicada: true }),
  });
  assert.equal(publicada.status, 200);
  assert.deepEqual(await publicada.json(), { id: 7, publicada: true });
  assert.deepEqual(consultas[0].parametros, [true, 7]);

  const detalleInvalido = await fetch(`${servidor.baseUrl}/abc`);
  assert.equal(detalleInvalido.status, 400);
  assert.equal(consultas.length, 1);
});

test("PATCH acepta el ciclo completo de estado y rechaza estados inválidos", async (t) => {
  const consultas = [];
  const pool = {
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [{ id: parametros[1], estado: parametros[0], publicada: parametros[0] === "publicada" }] };
    },
  };
  const servidor = await iniciarServidor(t, pool);
  const invalida = await fetch(`${servidor.baseUrl}/7/publicacion`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado: "archivada" }),
  });
  assert.equal(invalida.status, 400);
  assert.equal(consultas.length, 0);

  const cerrada = await fetch(`${servidor.baseUrl}/7/publicacion`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado: "cerrada" }),
  });
  assert.equal(cerrada.status, 200);
  assert.deepEqual(await cerrada.json(), { id: 7, estado: "cerrada", publicada: false });
  assert.match(consultas[0].sql, /publicada = \(\$1::varchar = 'publicada'\)/);
});
