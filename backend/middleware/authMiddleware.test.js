const assert = require("node:assert/strict");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");

const SECRETO = "secreto-de-prueba-del-middleware-con-largo-valido";
const estado = {
  usuario: { id: 7, nombre: "Ana Admin", email: "ana@aquachile.cl", activo: true, rol: "Administrador académico" },
  fallarDb: false,
};

function cargarMiddleware(t) {
  const dbPath = require.resolve("../db");
  const original = require.cache[dbPath];
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async () => {
        if (estado.fallarDb) throw new Error("bd caída");
        return { rows: estado.usuario ? [estado.usuario] : [] };
      },
    },
  };
  const mwPath = require.resolve("./authMiddleware");
  const originalMw = require.cache[mwPath];
  delete require.cache[mwPath];
  const restaurado = process.env.JWT_SECRET;
  process.env.JWT_SECRET = SECRETO;
  t.after(() => {
    if (original) require.cache[dbPath] = original; else delete require.cache[dbPath];
    if (originalMw) require.cache[mwPath] = originalMw; else delete require.cache[mwPath];
    if (restaurado === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = restaurado;
  });
  return require(mwPath);
}

function respuestaFalsa() {
  return {
    codigo: null,
    cuerpo: null,
    status(codigo) { this.codigo = codigo; return this; },
    json(cuerpo) { this.cuerpo = cuerpo; return this; },
  };
}

const tokenValido = () => jwt.sign({ sub: "7" }, SECRETO, { expiresIn: "1h" });

test("sin token, esquema incorrecto o token inválido/expirado responde 401", async (t) => {
  const { authenticateToken } = cargarMiddleware(t);
  estado.usuario = { id: 7, nombre: "Ana Admin", email: "ana@aquachile.cl", activo: true, rol: "Administrador académico" };
  estado.fallarDb = false;

  let paso = false;
  const res1 = respuestaFalsa();
  await authenticateToken({ headers: {} }, res1, () => { paso = true; });
  assert.equal(res1.codigo, 401);
  assert.equal(paso, false);

  const res2 = respuestaFalsa();
  await authenticateToken({ headers: { authorization: `Token ${tokenValido()}` } }, res2, () => { paso = true; });
  assert.equal(res2.codigo, 401);

  const res3 = respuestaFalsa();
  await authenticateToken({ headers: { authorization: "Bearer token-basura" } }, res3, () => { paso = true; });
  assert.equal(res3.codigo, 401);

  const expirado = jwt.sign({ sub: "7", exp: Math.floor(Date.now() / 1000) - 60 }, SECRETO);
  const res4 = respuestaFalsa();
  await authenticateToken({ headers: { authorization: `Bearer ${expirado}` } }, res4, () => { paso = true; });
  assert.equal(res4.codigo, 401);
});

test("token válido autentica usuarios activos y rechaza inexistentes/inactivos", async (t) => {
  const { authenticateToken } = cargarMiddleware(t);
  estado.usuario = { id: 7, nombre: "Ana Admin", email: "ana@aquachile.cl", activo: true, rol: "Administrador académico" };
  estado.fallarDb = false;

  const req = { headers: { authorization: `Bearer ${tokenValido()}` } };
  let paso = false;
  await authenticateToken(req, respuestaFalsa(), () => { paso = true; });
  assert.equal(paso, true);
  assert.equal(req.user.id, 7);
  assert.equal(req.user.rol, "Administrador académico");

  estado.usuario = null;
  const resNo = respuestaFalsa();
  await authenticateToken({ headers: { authorization: `Bearer ${tokenValido()}` } }, resNo, () => { paso = false; });
  assert.equal(resNo.codigo, 401);

  estado.usuario = { id: 7, nombre: "Ana", email: "ana@aquachile.cl", activo: false, rol: "Administrador académico" };
  const resInactivo = respuestaFalsa();
  await authenticateToken({ headers: { authorization: `Bearer ${tokenValido()}` } }, resInactivo, () => {});
  assert.equal(resInactivo.codigo, 401);
});

test("errores de BD responden 500 y falta de JWT_SECRET responde 500", async (t) => {
  const { authenticateToken } = cargarMiddleware(t);
  estado.fallarDb = true;
  const resDb = respuestaFalsa();
  await authenticateToken({ headers: { authorization: `Bearer ${tokenValido()}` } }, resDb, () => {});
  assert.equal(resDb.codigo, 500);

  estado.fallarDb = false;
  delete process.env.JWT_SECRET;
  const resSinSecreto = respuestaFalsa();
  await authenticateToken({ headers: { authorization: `Bearer ${tokenValido()}` } }, resSinSecreto, () => {});
  assert.equal(resSinSecreto.codigo, 500);
});

test("requireRole exige sesión y rol permitido (401/403/pase)", async (t) => {
  const { requireRole } = cargarMiddleware(t);
  const soloAdmin = requireRole("Administrador académico");

  const resSinUser = respuestaFalsa();
  soloAdmin({}, resSinUser, () => {});
  assert.equal(resSinUser.codigo, 401);

  const resDenegado = respuestaFalsa();
  let paso = false;
  soloAdmin({ user: { rol: "Profesional Evaluador" } }, resDenegado, () => { paso = true; });
  assert.equal(resDenegado.codigo, 403);
  assert.equal(paso, false);

  soloAdmin({ user: { rol: "Administrador académico" } }, respuestaFalsa(), () => { paso = true; });
  assert.equal(paso, true);
});
