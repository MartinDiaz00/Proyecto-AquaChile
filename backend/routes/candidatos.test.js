const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");

class GoogleDriveErrorMock extends Error {
  constructor(message, status = 502) { super(message); this.name = "GoogleDriveError"; this.status = status; }
}

const estado = {
  filas: [{ id: 3, nombre: "Ana Soto" }],
  existe: true,
  tieneSolicitudes: false,
  archivos: [],
  fallar: false,
  fallarUpdateConColumna: false,
  fallarUpdate: false,
  eliminadosDrive: [],
  fallarDrive: false,
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  const drivePath = require.resolve("../services/googleDrive");
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql) => {
        if (estado.fallar) throw new Error("bd caída");
        if (sql.startsWith("SELECT * FROM candidatos ORDER")) return { rows: estado.filas };
        if (sql.startsWith("SELECT * FROM candidatos WHERE")) return { rows: estado.existe ? [{ id: 3, nombre: "Ana Soto" }] : [] };
        if (sql.startsWith("INSERT INTO candidatos")) return { rows: [{ id: 9, nombre: "Nuevo" }] };
        if (sql.startsWith("SELECT id FROM candidatos")) return { rows: estado.existe ? [{ id: 3 }] : [] };
        if (sql.startsWith("UPDATE candidatos")) {
          if (estado.fallarUpdateConColumna && sql.includes("actualizado_en")) {
            const error = new Error("columna actualizado_en no existe"); error.code = "42703"; throw error;
          }
          if (estado.fallarUpdate) throw new Error("update falló");
          return { rows: [{ id: 3, nombre: "Actualizado" }] };
        }
        if (sql.includes("FROM historial_estados")) return { rows: [{ id: 1, estado_nuevo: "En proceso" }] };
        if (sql.includes("FROM notificaciones")) return { rows: [{ id: 3, evento: "postulacion_recibida_equipo" }] };
        if (sql.includes("FROM documentos_postulacion")) return { rows: [{ id: 5, tipo: "informe_psicolaboral" }] };
        if (sql.startsWith("SELECT * FROM solicitudes")) return { rows: [{ id: 4, cargo: "Buzo" }] };
        if (sql.includes("FROM solicitudes WHERE candidato_id")) return { rows: estado.tieneSolicitudes ? [{ id: 1 }] : [] };
        if (sql.startsWith("SELECT id, candidato_id, drive_item_id")) return { rows: [{ id: 16, nombre_archivo: "CV.pdf" }] };
        if (sql.includes("FROM archivos_candidato")) return { rows: estado.archivos };
        if (sql.startsWith("UPDATE postulaciones SET candidato_id")) return { rows: [] };
        if (sql.startsWith("DELETE FROM candidatos")) return { rows: [] };
        if (sql.includes("FROM postulaciones p")) return { rows: [{ id: "post-1", codigo: "POST-1", estado: "Evaluando" }] };
        if (sql.includes("FROM eventos_calendario")) return { rows: [{ id: "ev-1", resumen: "Entrevista" }] };
        if (sql.includes("FROM evaluaciones e")) return { rows: [{ id: 9, resultado: "Recomendado" }] };
        if (sql.includes("FROM archivos_candidato")) return { rows: [{ id: 16, nombre_archivo: "CV.pdf" }] };
        if (sql.includes("FROM documentos_postulacion")) return { rows: [{ id: 5, tipo: "informe_psicolaboral" }] };
        if (sql.includes("FROM historial_estados")) return { rows: [{ id: 1, estado_nuevo: "En proceso" }] };
        if (sql.includes("FROM notificaciones")) return { rows: [{ id: 3, evento: "postulacion_recibida_equipo" }] };
        throw new Error(`Consulta inesperada: ${sql}`);
      },
    },
  };
  require.cache[authPath] = {
    id: authPath, filename: authPath, loaded: true,
    exports: {
      authenticateToken: (req, _res, next) => {
        req.user = { id: 1, rol: req.get("x-rol") || "Administrador académico" };
        next();
      },
      requireRole: (...roles) => (req, res, next) => (roles.includes(req.user.rol) ? next() : res.status(403).json({ error: "sin permiso" })),
    },
  };
  require.cache[drivePath] = {
    id: drivePath, filename: drivePath, loaded: true,
    exports: {
      GoogleDriveError: GoogleDriveErrorMock,
      eliminarArchivo: async (id) => {
        if (estado.fallarDrive) throw new GoogleDriveErrorMock("Drive no disponible", 503);
        estado.eliminadosDrive.push(id);
      },
    },
  };
  const routePath = require.resolve("./candidatos");
  delete require.cache[routePath];
  return require(routePath);
}

function iniciarServidor(t) {
  const app = express();
  app.use(express.json());
  app.use("/api/candidatos", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/candidatos`);
    });
  });
}

function reiniciar() {
  estado.filas = [{ id: 3, nombre: "Ana Soto" }];
  estado.existe = true;
  estado.tieneSolicitudes = false;
  estado.archivos = [];
  estado.fallar = false;
  estado.fallarUpdateConColumna = false;
  estado.fallarUpdate = false;
  estado.eliminadosDrive = [];
  estado.fallarDrive = false;
}

const CUERPO = {
  nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1234 5678",
  cargo_postulado: "Buzo", familia_cargo: "Operaciones",
};

test("GET lista y detalle con validación de ID, 404 y error 500", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  assert.equal((await (await fetch(`${base}/`)).json())[0].id, 3);
  assert.equal((await (await fetch(`${base}/3`)).json()).nombre, "Ana Soto");
  assert.equal((await fetch(`${base}/abc`)).status, 400);

  estado.existe = false;
  assert.equal((await fetch(`${base}/3`)).status, 404);

  estado.fallar = true;
  assert.equal((await fetch(`${base}/`)).status, 500);
  assert.equal((await fetch(`${base}/3`)).status, 500);
});

test("POST crea con datos válidos y rechaza campos inválidos o correo malo", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = (cuerpo) => fetch(`${base}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });

  assert.equal((await post({ ...CUERPO, nombre: "" })).status, 400);
  assert.equal((await post({ ...CUERPO, nombre: "x".repeat(151) })).status, 400);
  assert.equal((await post({ ...CUERPO, correo: "no-es-correo" })).status, 400);
  assert.equal((await post({ ...CUERPO, cargo_postulado: "" })).status, 400);
  assert.equal((await post({ ...CUERPO, rut: "12345678-9" })).status, 400);
  assert.equal((await post({ ...CUERPO, telefono: "123" })).status, 400);
  assert.equal((await post({ ...CUERPO, rut: "11.111.111-1" })).status, 201);

  const creada = await post(CUERPO);
  assert.equal(creada.status, 201);
  assert.equal((await creada.json()).id, 9);

  estado.fallar = true;
  assert.equal((await post(CUERPO)).status, 500);

  reiniciar();
  const prohibido = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-rol": "Profesional Evaluador" },
    body: JSON.stringify(CUERPO),
  });
  assert.equal(prohibido.status, 403);
});

test("PUT actualiza y reintenta sin actualizado_en cuando la columna no existe", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const put = (ruta, cuerpo) => fetch(`${base}${ruta}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });

  assert.equal((await put("/abc", CUERPO)).status, 400);
  assert.equal((await put("/3", { ...CUERPO, correo: "malo" })).status, 400);

  estado.existe = false;
  assert.equal((await put("/3", CUERPO)).status, 404);
  reiniciar();

  const ok = await put("/3", CUERPO);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).nombre, "Actualizado");

  estado.fallarUpdateConColumna = true;
  const reintento = await put("/3", CUERPO);
  assert.equal(reintento.status, 200);

  estado.fallarUpdate = true;
  assert.equal((await put("/3", CUERPO)).status, 500);
});

test("DELETE bloquea con solicitudes o CV legados, elimina archivos de Drive y borra", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const borrar = (ruta, rol) => fetch(`${base}${ruta}`, { method: "DELETE", headers: rol ? { "x-rol": rol } : {} });

  assert.equal((await borrar("/abc")).status, 400);
  assert.equal((await borrar("/3", "Analista de Reclutamiento")).status, 403);

  estado.existe = false;
  assert.equal((await borrar("/3")).status, 404);
  reiniciar();

  estado.tieneSolicitudes = true;
  assert.equal((await borrar("/3")).status, 400);
  reiniciar();

  estado.archivos = [{ id: 1, drive_item_id: "d1", storage_provider: "onedrive" }];
  const legado = await borrar("/3");
  assert.equal(legado.status, 409);
  reiniciar();

  estado.archivos = [
    { id: 1, drive_item_id: "d1", storage_provider: "google_drive" },
    { id: 2, drive_item_id: "d2", storage_provider: "google_drive" },
  ];
  const ok = await borrar("/3");
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { mensaje: "Candidato eliminado correctamente.", id: 3 });
  assert.deepEqual(estado.eliminadosDrive, ["d1", "d2"]);

  estado.fallarDrive = true;
  assert.equal((await borrar("/3")).status, 503);

  estado.fallarDrive = false;
  estado.fallar = true;
  assert.equal((await borrar("/3")).status, 500);
});

test("expediente 360 agrega postulaciones, agenda, documentos, historial y notificaciones", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  const ok = await fetch(`${base}/3/expediente`);
  assert.equal(ok.status, 200);
  const cuerpo = await ok.json();
  assert.equal(cuerpo.candidato.id, 3);
  assert.equal(cuerpo.postulaciones[0].codigo, "POST-1");
  assert.equal(cuerpo.solicitudes[0].id, 4);
  assert.equal(cuerpo.eventos[0].id, "ev-1");
  assert.equal(cuerpo.evaluaciones[0].resultado, "Recomendado");
  assert.equal(cuerpo.documentos.candidato[0].id, 16);
  assert.equal(cuerpo.documentos.postulacion[0].tipo, "informe_psicolaboral");
  assert.equal(cuerpo.historial[0].estado_nuevo, "En proceso");
  assert.equal(cuerpo.notificaciones[0].evento, "postulacion_recibida_equipo");

  assert.equal((await fetch(`${base}/abc/expediente`)).status, 400);

  estado.existe = false;
  assert.equal((await fetch(`${base}/3/expediente`)).status, 404);
  reiniciar();

  const evaluador = await fetch(`${base}/3/expediente`, { headers: { "x-rol": "Profesional Evaluador" } });
  assert.equal(evaluador.status, 200);

  estado.fallar = true;
  assert.equal((await fetch(`${base}/3/expediente`)).status, 500);
});
