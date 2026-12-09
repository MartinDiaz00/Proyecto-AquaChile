const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");

class GoogleDriveErrorMock extends Error {
  constructor(message, status = 502) { super(message); this.name = "GoogleDriveError"; this.status = status; }
}

const PDF_VALIDO = Buffer.from("%PDF-1.7\ncontenido\n%%EOF");
const DOC_VALIDO = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);
const DOCX_VALIDO = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const estado = {
  filasCvs: [{ id: 1, candidato_id: 3 }],
  candidato: { id: 3, nombre: "Ana Soto", correo: "ana@example.com", telefono: "", cargo_postulado: "Buzo", familia_cargo: "Operaciones", perfil_profesional: "Perfil", educacion: "Técnico", habilidades: "Buceo" },
  archivoRef: { id: 1, drive_item_id: "drive-1", storage_provider: "google_drive" },
  fallarDb: false,
  fallarInsert: false,
  insertado: { id: 77, candidato_id: 3, drive_item_id: "drive-1", nombre_archivo: "cv.pdf", web_url: "https://drive.example/cv", tipo_contenido: "application/pdf", tamano_bytes: 10, storage_provider: "google_drive", creado_en: "2026-12-01" },
  subidas: [],
  eliminados: [],
  errorSubida: null,
  errorEliminacion: null,
  fallarDocx: false,
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  const drivePath = require.resolve("../services/googleDrive");
  const cvDocPath = require.resolve("../services/cvDocument");
  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql) => {
        if (estado.fallarDb) throw new Error("bd caída");
        if (sql.startsWith("SELECT id, candidato_id") && sql.includes("FROM archivos_candidato")) return { rows: estado.filasCvs };
        if (sql.includes("FROM candidatos")) return { rows: estado.candidato ? [estado.candidato] : [] };
        if (sql.includes("INSERT INTO archivos_candidato")) {
          if (estado.fallarInsert) throw new Error("insert falló");
          return { rows: [estado.insertado] };
        }
        if (sql.includes("SELECT storage_provider FROM archivos_candidato")) return { rows: estado.archivoRef ? [estado.archivoRef] : [] };
        if (sql.startsWith("SELECT id, drive_item_id, storage_provider FROM archivos_candidato")) return { rows: estado.archivoRef ? [estado.archivoRef] : [] };
        if (sql.startsWith("DELETE FROM archivos_candidato")) return { rows: [] };
        throw new Error(`Consulta inesperada: ${sql}`);
      },
    },
  };
  require.cache[authPath] = {
    id: authPath, filename: authPath, loaded: true,
    exports: {
      authenticateToken: (req, _res, next) => { req.user = { id: 1, rol: "Administrador académico" }; next(); },
      requireRole: () => (_req, _res, next) => next(),
    },
  };
  require.cache[drivePath] = {
    id: drivePath, filename: drivePath, loaded: true,
    exports: {
      GoogleDriveError: GoogleDriveErrorMock,
      subirArchivo: async (datos) => {
        if (estado.errorSubida) throw estado.errorSubida;
        estado.subidas.push(datos);
        return { id: `drive-${estado.subidas.length}`, name: datos.nombre, webUrl: "https://drive.example/archivo" };
      },
      eliminarArchivo: async (id) => {
        if (estado.errorEliminacion) throw estado.errorEliminacion;
        estado.eliminados.push(id);
      },
    },
  };
  require.cache[cvDocPath] = {
    id: cvDocPath, filename: cvDocPath, loaded: true,
    exports: {
      crearCvDocx: async () => {
        if (estado.fallarDocx) throw new Error("docx falló");
        return Buffer.from("contenido-docx-generado");
      },
    },
  };
  const routePath = require.resolve("./archivos");
  delete require.cache[routePath];
  return require(routePath);
}

function iniciarServidor(t) {
  const app = express();
  app.use("/api/archivos", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/archivos`);
    });
  });
}

function reiniciar() {
  estado.filasCvs = [{ id: 1, candidato_id: 3 }];
  estado.candidato = { id: 3, nombre: "Ana Soto", correo: "ana@example.com", telefono: "", cargo_postulado: "Buzo", familia_cargo: "Operaciones", perfil_profesional: "Perfil", educacion: "Técnico", habilidades: "Buceo" };
  estado.archivoRef = { id: 1, drive_item_id: "drive-1", storage_provider: "google_drive" };
  estado.fallarDb = false;
  estado.fallarInsert = false;
  estado.subidas = [];
  estado.eliminados = [];
  estado.errorSubida = null;
  estado.errorEliminacion = null;
  estado.fallarDocx = false;
}

test("GET /cvs lista referencias y devuelve 500 si falla la consulta", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const ok = await fetch(`${base}/cvs`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json())[0].id, 1);

  estado.fallarDb = true;
  assert.equal((await fetch(`${base}/cvs`)).status, 500);
});

test("POST CV acepta PDF/DOC/DOCX válidos y rechaza tipo/firma/tamaño inválidos", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const subir = (ruta, cuerpo, tipo) => fetch(`${base}${ruta}`, {
    method: "POST",
    headers: { "content-type": tipo },
    body: cuerpo,
  });

  assert.equal((await subir("/candidatos/abc/cv", PDF_VALIDO, "application/pdf")).status, 400);

  const pdf = await subir("/candidatos/3/cv", PDF_VALIDO, "application/pdf");
  assert.equal(pdf.status, 201);
  assert.equal(estado.subidas[0].tipoContenido, "application/pdf");

  assert.equal((await subir("/candidatos/3/cv", DOC_VALIDO, "application/msword")).status, 201);
  assert.equal((await subir("/candidatos/3/cv", DOCX_VALIDO, MIME_DOCX)).status, 201);
  assert.equal((await subir("/candidatos/3/cv", Buffer.from("texto plano"), "text/plain")).status, 415);
  assert.equal((await subir("/candidatos/3/cv", Buffer.from("no es pdf"), "application/pdf")).status, 415);
  assert.equal((await subir("/candidatos/3/cv", Buffer.from(""), "application/pdf")).status, 400);

  estado.candidato = null;
  assert.equal((await subir("/candidatos/3/cv", PDF_VALIDO, "application/pdf")).status, 404);
  reiniciar();

  estado.errorSubida = new GoogleDriveErrorMock("Drive no configurado", 503);
  assert.equal((await subir("/candidatos/3/cv", PDF_VALIDO, "application/pdf")).status, 503);
  reiniciar();

  estado.fallarInsert = true;
  const sinReferencia = await subir("/candidatos/3/cv", PDF_VALIDO, "application/pdf");
  assert.equal(sinReferencia.status, 500);
  assert.equal(estado.eliminados.length, 1);
});

test("generar-cv exige contenido previo, genera DOCX y propaga errores", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const generar = (ruta) => fetch(`${base}${ruta}`, { method: "POST" });

  assert.equal((await generar("/candidatos/abc/generar-cv")).status, 400);

  estado.candidato = null;
  assert.equal((await generar("/candidatos/3/generar-cv")).status, 404);
  reiniciar();

  estado.candidato = { ...estado.candidato, perfil_profesional: "", educacion: "", habilidades: "" };
  assert.equal((await generar("/candidatos/3/generar-cv")).status, 400);
  reiniciar();

  const ok = await generar("/candidatos/3/generar-cv");
  assert.equal(ok.status, 201);
  assert.equal(estado.subidas[0].tipoContenido, MIME_DOCX);

  estado.fallarDocx = true;
  assert.equal((await generar("/candidatos/3/generar-cv")).status, 500);
});

test("DELETE referencia y archivo respetan el proveedor y limpian Drive", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  assert.equal((await fetch(`${base}/cvs/abc/referencia`, { method: "DELETE" })).status, 400);

  estado.archivoRef = null;
  assert.equal((await fetch(`${base}/cvs/9/referencia`, { method: "DELETE" })).status, 404);
  assert.equal((await fetch(`${base}/cvs/9`, { method: "DELETE" })).status, 404);
  reiniciar();

  // Referencia en Google Drive no se quita a mano.
  const conflicto = await fetch(`${base}/cvs/1/referencia`, { method: "DELETE" });
  assert.equal(conflicto.status, 409);

  // Referencia legada (OneDrive) sí se puede quitar.
  estado.archivoRef = { id: 1, drive_item_id: null, storage_provider: "onedrive" };
  const quitada = await fetch(`${base}/cvs/1/referencia`, { method: "DELETE" });
  assert.equal(quitada.status, 200);

  // El DELETE de archivo con proveedor legado responde 409 con el mensaje de OneDrive.
  const legado = await fetch(`${base}/cvs/1`, { method: "DELETE" });
  assert.equal(legado.status, 409);

  reiniciar();
  const eliminado = await fetch(`${base}/cvs/1`, { method: "DELETE" });
  assert.equal(eliminado.status, 200);
  assert.deepEqual(estado.eliminados, ["drive-1"]);

  estado.errorEliminacion = new GoogleDriveErrorMock("Drive caído", 503);
  assert.equal((await fetch(`${base}/cvs/1`, { method: "DELETE" })).status, 503);
  reiniciar();

  estado.fallarDb = true;
  assert.equal((await fetch(`${base}/cvs/1/referencia`, { method: "DELETE" })).status, 500);
  assert.equal((await fetch(`${base}/cvs/1`, { method: "DELETE" })).status, 500);
});

test("POST reportes valida tipo, cuerpo y nombre, y sube XLSX a Drive", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const post = (tipo, cuerpo, nombre) => fetch(`${base}/reportes/${tipo}`, {
    method: "POST",
    headers: { "content-type": MIME_XLSX, "x-report-name": nombre },
    body: cuerpo,
  });

  assert.equal((await post("otro", Buffer.from("x"), "Reporte_2026-12-08.xlsx")).status, 400);
  assert.equal((await post("solicitudes", Buffer.from(""), "Reporte_2026-12-08.xlsx")).status, 400);
  assert.equal((await post("solicitudes", Buffer.from("xlsx"), "nombre-malo.xlsx")).status, 400);

  const ok = await post("solicitudes", Buffer.from("contenido-xlsx"), "Solicitudes_2026-12-08.xlsx");
  assert.equal(ok.status, 201);
  assert.equal(estado.subidas[0].carpeta, "reportes");

  estado.errorSubida = new GoogleDriveErrorMock("Drive caído", 502);
  assert.equal((await post("candidatos", Buffer.from("xlsx"), "Candidatos_2026-12-08.xlsx")).status, 502);
});
