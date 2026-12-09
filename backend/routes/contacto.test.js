const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");

const estado = {
  filasInsert: [{ id: 31 }],
  fallarInsert: false,
  disponible: true,
  resultadoEnvio: { notificacionEquipo: { enviado: true }, confirmacionContacto: { enviado: true } },
  fallarEnvio: false,
  envios: [],
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  const resendPath = require.resolve("../services/resend");
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async () => {
        if (estado.fallarInsert) throw new Error("bd caída");
        return { rows: estado.filasInsert };
      },
    },
  };
  require.cache[authPath] = {
    id: authPath, filename: authPath, loaded: true,
    exports: {
      authenticateToken: (req, _res, next) => {
        req.user = { id: Number(req.get("x-user-id")) || 1, rol: "Administrador académico" };
        next();
      },
      requireRole: () => (_req, _res, next) => next(),
    },
  };
  require.cache[resendPath] = {
    id: resendPath, filename: resendPath, loaded: true,
    exports: {
      resendDisponible: () => estado.disponible,
      enviarMensajeContacto: async (datos) => {
        estado.envios.push(datos);
        if (estado.fallarEnvio) throw new Error("Resend rechazó todo");
        return estado.resultadoEnvio;
      },
    },
  };
  const routePath = require.resolve("./contacto");
  delete require.cache[routePath];
  return require(routePath);
}

function iniciarServidor(t) {
  const originales = process.env.CONTACT_FORM_WEBHOOK_SECRET;
  process.env.CONTACT_FORM_WEBHOOK_SECRET = "secreto-de-prueba";
  t.after(() => {
    if (originales === undefined) delete process.env.CONTACT_FORM_WEBHOOK_SECRET;
    else process.env.CONTACT_FORM_WEBHOOK_SECRET = originales;
  });
  const app = express();
  app.use(express.json());
  app.use("/api/contacto", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/contacto`);
    });
  });
}

const CUERPO = {
  form_response_id: "resp-1",
  nombre: "Ana Soto",
  correo: "ana@example.com",
  institucion: "Duoc UC",
  asunto: "Consulta",
  mensaje: "Hola, quiero información.",
};

function reiniciar() {
  estado.filasInsert = [{ id: 31 }];
  estado.fallarInsert = false;
  estado.disponible = true;
  estado.fallarEnvio = false;
  estado.envios = [];
  estado.resultadoEnvio = { notificacionEquipo: { enviado: true }, confirmacionContacto: { enviado: true } };
}

test("webhook exige secreto, valida campos y guarda la respuesta una sola vez", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = (cuerpo, secreto = "secreto-de-prueba") => fetch(`${base}/ingresos`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-contact-webhook-secret": secreto },
    body: JSON.stringify(cuerpo),
  });

  assert.equal((await post(CUERPO, "otro")).status, 401);
  assert.equal((await post({ ...CUERPO, form_response_id: "" })).status, 400);
  assert.equal((await post({ ...CUERPO, nombre: "" })).status, 400);
  assert.equal((await post({ ...CUERPO, asunto: "x".repeat(201) })).status, 400);
  assert.equal((await post({ ...CUERPO, correo: "no-es-correo" })).status, 400);

  const creada = await post(CUERPO);
  assert.equal(creada.status, 201);
  assert.deepEqual(await creada.json(), { recibido: true });

  estado.filasInsert = [];
  const duplicada = await post({ ...CUERPO, form_response_id: "resp-2" });
  assert.equal(duplicada.status, 200);
  assert.deepEqual(await duplicada.json(), { recibido: true, duplicado: true });

  estado.fallarInsert = true;
  assert.equal((await post({ ...CUERPO, form_response_id: "resp-3" })).status, 500);
});

test("enviar usa Resend cuando está disponible y valida los datos", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = (cuerpo, userId = 1) => fetch(`${base}/enviar`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": String(userId) },
    body: JSON.stringify(cuerpo),
  });

  const ok = await post(CUERPO, 41);
  assert.equal(ok.status, 201);
  assert.equal((await ok.json()).enviado, true);
  assert.equal(estado.envios.length, 1);

  assert.equal((await post({ ...CUERPO, correo: "malo" }, 42)).status, 400);

  estado.disponible = false;
  assert.equal((await post(CUERPO, 43)).status, 503);

  estado.disponible = true;
  estado.resultadoEnvio = {
    notificacionEquipo: { enviado: false, error: "falló equipo" },
    confirmacionContacto: { enviado: false, error: "falló confirmación" },
  };
  const parcial = await post(CUERPO, 44);
  assert.equal(parcial.status, 201);

  estado.fallarEnvio = true;
  assert.equal((await post(CUERPO, 45)).status, 502);
});

test("enviar limita a 5 mensajes por minuto por usuario", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = () => fetch(`${base}/enviar`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": "777" },
    body: JSON.stringify(CUERPO),
  });
  const estados = [];
  for (let i = 0; i < 6; i += 1) estados.push((await post()).status);
  assert.deepEqual(estados, [201, 201, 201, 201, 201, 429]);
});
