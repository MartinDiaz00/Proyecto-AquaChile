const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const CLAVE = "clave-de-prueba-1234";
let hashValido;

const estado = {
  usuarioLogin: null,
  filasCuentas: [],
  filasUsuarios: [],
  filaRol: { id: 2 },
  fallo: false,
  falloInsert: null,
  insertado: null,
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql, parametros = []) => {
        if (estado.fallo) throw new Error("bd caída");
        if (sql.includes("u.password_hash")) return { rows: estado.usuarioLogin ? [estado.usuarioLogin] : [] };
        if (sql.includes("FROM usuarios_sistema u") && sql.includes("WHERE u.activo = TRUE")) return { rows: estado.filasCuentas };
        if (sql.includes("SELECT id FROM roles_sistema")) return { rows: estado.filaRol ? [estado.filaRol] : [] };
        if (sql.includes("INSERT INTO usuarios_sistema")) {
          if (estado.falloInsert) throw estado.falloInsert;
          estado.insertado = parametros;
          return { rows: [{ id: 55, nombre: parametros[0], email: parametros[1], activo: true, creado_en: "2026-12-01" }] };
        }
        if (sql.includes("UPDATE usuarios_sistema SET activo")) {
          return { rows: estado.usuarioLogin ? [{ id: parametros[1], activo: parametros[0] }] : [] };
        }
        if (sql.includes("FROM usuarios_sistema u JOIN roles_sistema")) return { rows: estado.filasUsuarios };
        throw new Error(`Consulta inesperada: ${sql}`);
      },
    },
  };
  require.cache[authPath] = {
    id: authPath, filename: authPath, loaded: true,
    exports: {
      authenticateToken: (req, _res, next) => {
        req.user = { id: Number(req.get("x-user-id")) || 1, rol: req.get("x-rol") || "Administrador académico" };
        next();
      },
      requireRole: (...roles) => (req, res, next) => (roles.includes(req.user.rol) ? next() : res.status(403).json({ mensaje: "sin permiso" })),
    },
  };
  const routePath = require.resolve("./auth");
  delete require.cache[routePath];
  return require(routePath);
}

async function iniciarServidor(t) {
  hashValido = await bcrypt.hash(CLAVE, 4);
  const app = express();
  app.use(express.json());
  app.use("/api/auth", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/auth`);
    });
  });
}

function reiniciar() {
  estado.usuarioLogin = {
    id: 5, nombre: "Admin Demo", email: "admin@aquachile.cl",
    password_hash: hashValido, activo: true, rol: "Administrador académico",
  };
  estado.filasCuentas = [{ id: 5, nombre: "Admin Demo", email: "admin@aquachile.cl", rol: "Administrador académico" }];
  estado.filasUsuarios = [{ id: 5, nombre: "Admin Demo", email: "admin@aquachile.cl", activo: true, creado_en: "2026-12-01", rol: "Administrador académico" }];
  estado.filaRol = { id: 2 };
  estado.fallo = false;
  estado.falloInsert = null;
  estado.insertado = null;
  process.env.JWT_SECRET = "secreto-de-prueba-para-tests-con-largo-suficiente";
  delete process.env.LOGIN_ACCOUNT_SELECTOR;
}

const postJson = (base, ruta, cuerpo, extra = {}) => fetch(`${base}${ruta}`, {
  method: "POST",
  headers: { "content-type": "application/json", ...extra },
  body: JSON.stringify(cuerpo),
});

test("login: valida campos, rechaza credenciales malas/inactivo y emite JWT válido", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  assert.equal((await postJson(base, "/login", { email: "", password: "" })).status, 400);

  estado.usuarioLogin = null;
  assert.equal((await postJson(base, "/login", { email: "nadie@aquachile.cl", password: "x" })).status, 401);

  reiniciar();
  assert.equal((await postJson(base, "/login", { email: "admin@aquachile.cl", password: "incorrecta" })).status, 401);

  estado.usuarioLogin.activo = false;
  assert.equal((await postJson(base, "/login", { email: "admin@aquachile.cl", password: CLAVE })).status, 401);

  reiniciar();
  const ok = await postJson(base, "/login", { email: "ADMIN@aquachile.cl", password: CLAVE });
  assert.equal(ok.status, 200);
  const datos = await ok.json();
  assert.equal(datos.usuario.rol, "Administrador académico");
  assert.equal(datos.usuario.password_hash, undefined);
  const payload = jwt.verify(datos.token, process.env.JWT_SECRET);
  assert.equal(payload.sub, "5");

  process.env.JWT_SECRET = "corta";
  assert.equal((await postJson(base, "/login", { email: "admin@aquachile.cl", password: CLAVE })).status, 500);

  reiniciar();
  estado.fallo = true;
  assert.equal((await postJson(base, "/login", { email: "admin@aquachile.cl", password: CLAVE })).status, 500);
});

test("cuentas públicas lista usuarios activos o devuelve [] si el selector está desactivado", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  const lista = await fetch(`${base}/cuentas`);
  assert.equal(lista.status, 200);
  assert.equal((await lista.json())[0].email, "admin@aquachile.cl");

  process.env.LOGIN_ACCOUNT_SELECTOR = "false";
  assert.deepEqual(await (await fetch(`${base}/cuentas`)).json(), []);
  delete process.env.LOGIN_ACCOUNT_SELECTOR;

  estado.fallo = true;
  assert.equal((await fetch(`${base}/cuentas`)).status, 500);
});

test("me devuelve el usuario autenticado y usuarios exige rol administrador", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  const me = await fetch(`${base}/me`, { headers: { "x-user-id": "5" } });
  assert.equal((await me.json()).usuario.id, 5);

  const lista = await fetch(`${base}/usuarios`);
  assert.equal(lista.status, 200);
  assert.equal((await lista.json())[0].rol, "Administrador académico");

  const prohibido = await fetch(`${base}/usuarios`, { headers: { "x-rol": "Profesional Evaluador" } });
  assert.equal(prohibido.status, 403);

  estado.fallo = true;
  assert.equal((await fetch(`${base}/usuarios`)).status, 500);
});

test("crear usuario valida nombre, correo, dominio, clave, rol y guarda hash bcrypt", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const crear = (cuerpo) => postJson(base, "/usuarios", cuerpo);
  const valido = { nombre: "Nueva Persona", email: "nueva@aquachile.cl", password: "clave-larga-123", rol: "Analista de Reclutamiento" };

  assert.equal((await crear({ ...valido, nombre: "" })).status, 400);
  assert.equal((await crear({ ...valido, nombre: "A" })).status, 400);
  assert.equal((await crear({ ...valido, nombre: "x".repeat(151) })).status, 400);
  assert.equal((await crear({ ...valido, email: "no-es-correo" })).status, 400);
  assert.equal((await crear({ ...valido, email: "externo@gmail.com" })).status, 400);
  assert.equal((await crear({ ...valido, password: "corta" })).status, 400);
  assert.equal((await crear({ ...valido, rol: "Rol inventado" })).status, 400);

  estado.filaRol = null;
  assert.equal((await crear(valido)).status, 400);
  reiniciar();

  const creada = await crear(valido);
  assert.equal(creada.status, 201);
  assert.equal((await creada.json()).usuario.rol, "Analista de Reclutamiento");
  assert.notEqual(estado.insertado[2], valido.password);
  assert.match(estado.insertado[2], /^\$2[aby]\$/);

  const duplicado = new Error("duplicado"); duplicado.code = "23505";
  estado.falloInsert = duplicado;
  assert.equal((await crear(valido)).status, 409);

  estado.falloInsert = new Error("otra falla");
  assert.equal((await crear(valido)).status, 500);
});

test("patch de estado valida datos, protege la propia cuenta y actualiza", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const patch = (ruta, cuerpo, extra = {}) => fetch(`${base}${ruta}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", ...extra },
    body: JSON.stringify(cuerpo),
  });

  assert.equal((await patch("/usuarios/abc/estado", { activo: true })).status, 400);
  assert.equal((await patch("/usuarios/7/estado", { activo: "sí" })).status, 400);
  assert.equal((await patch("/usuarios/1/estado", { activo: false }, { "x-user-id": "1" })).status, 400);

  estado.usuarioLogin = null;
  assert.equal((await patch("/usuarios/7/estado", { activo: false })).status, 404);

  reiniciar();
  const ok = await patch("/usuarios/7/estado", { activo: false });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { id: 7, activo: false });

  estado.fallo = true;
  assert.equal((await patch("/usuarios/7/estado", { activo: true })).status, 500);
});
