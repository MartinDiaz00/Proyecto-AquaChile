const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");

class GoogleDriveErrorMock extends Error {
  constructor(message, status = 502) { super(message); this.name = "GoogleDriveError"; this.status = status; }
}
class CvExtractionErrorMock extends Error {
  constructor(message, status = 422) { super(message); this.name = "CvExtractionError"; this.status = status; }
}
const errorTimeout = () => { const e = new Error("tiempo agotado"); e.name = "TimeoutError"; return e; };
const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const CANDIDATOS = [
  { id: 3, nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1111 1111", cargo_postulado: "Buzo", familia_cargo: "Operaciones", perfil_profesional: "Perfil", educacion: "Técnico", habilidades: "Buceo" },
  { id: 4, nombre: "Luis Díaz", correo: "luis@example.com", telefono: "+56 9 2222 2222", cargo_postulado: "Técnico", familia_cargo: "Mantenimiento", perfil_profesional: "Perfil 2", educacion: "Técnico 2", habilidades: "Bombas" },
];

const estado = {
  archivo: { id: 8, candidato_id: 3, drive_item_id: "drive-8", tipo_contenido: PDF, tamano_bytes: 1000, storage_provider: "google_drive" },
  candidato: CANDIDATOS[0],
  candidatos: CANDIDATOS,
  fallarDb: false,
  contenidoDescarga: Buffer.from("contenido del cv"),
  textoExtraido: "CV de Ana con correo ana@example.com y teléfono +56 9 1234 5678. Experiencia en buceo.",
  errorExtraccion: null,
  errorDescarga: null,
  errorAnalizarCv: null,
  textoAnalizado: null,
  errorSugerir: null,
  errorEntrevista: null,
  errorMapaLocal: null,
  errorPlanillaLocal: null,
  errorDuplicadosLocal: null,
  errorRecomendar: null,
};

function instalarMocks() {
  const dbPath = require.resolve("../db");
  const authPath = require.resolve("../middleware/authMiddleware");
  const llmPath = require.resolve("../services/llm.jsx");
  const drivePath = require.resolve("../services/googleDrive");
  const extractorPath = require.resolve("../services/cvExtractor");
  const mapaPath = require.resolve("../services/mapaTalento");
  const planillaPath = require.resolve("../services/planillaLocal");

  require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: {
      query: async (sql) => {
        if (estado.fallarDb) throw new Error("bd caída");
        if (sql.includes("FROM archivos_candidato")) return { rows: estado.archivo ? [estado.archivo] : [] };
        if (sql.includes("SELECT DISTINCT cargo")) return { rows: [{ cargo: "Buzo" }, { cargo: "Técnico" }] };
        if (sql.includes("WHERE id = $1") && sql.includes("FROM candidatos")) return { rows: estado.candidato ? [estado.candidato] : [] };
        if (sql.includes("FROM candidatos")) return { rows: estado.candidatos };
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
      requireRole: (...roles) => (req, res, next) => (roles.includes(req.user.rol) ? next() : res.status(403).json({ error: "sin permiso" })),
    },
  };
  require.cache[llmPath] = {
    id: llmPath, filename: llmPath, loaded: true,
    exports: {
      sugerirAspectosIndagar: async () => { if (estado.errorSugerir) throw estado.errorSugerir; return "Aspectos sugeridos"; },
      generarPreguntasEntrevista: async () => { if (estado.errorEntrevista) throw estado.errorEntrevista; return [{ titulo: "Experiencia" }]; },
      agruparPerfilesProfesionales: async () => ({ grupos: [{ nombre: "Operaciones", descripcion: "desc", habilidades: ["Buceo"], codigosPerfiles: ["P1"] }], sinDatos: ["P2"] }),
      detectarPosiblesDuplicados: async () => [{ codigoA: "P1", codigoB: "P2", nivel: "alto", motivos: ["mismo correo"] }],
      buscarPerfilesParaCargo: async () => { if (estado.errorRecomendar) throw estado.errorRecomendar; return [{ codigo: "P1", motivos: ["experiencia en buceo"] }]; },
      analizarPerfilesParaPlanilla: async () => [{ codigo: "C3", habilidades: "Buceo", experiencia: "2 años", cargosRelacionados: ["Buzo"], advertencias: [] }],
      analizarCv: async (texto) => {
        if (estado.errorAnalizarCv) throw estado.errorAnalizarCv;
        estado.textoAnalizado = texto;
        return { resumen: "Síntesis" };
      },
    },
  };
  require.cache[drivePath] = {
    id: drivePath, filename: drivePath, loaded: true,
    exports: {
      GoogleDriveError: GoogleDriveErrorMock,
      descargarArchivo: async () => {
        if (estado.errorDescarga) throw estado.errorDescarga;
        return estado.contenidoDescarga;
      },
    },
  };
  require.cache[extractorPath] = {
    id: extractorPath, filename: extractorPath, loaded: true,
    exports: {
      MIME_PDF: PDF,
      MIME_DOCX: DOCX,
      CvExtractionError: CvExtractionErrorMock,
      extraerTextoCv: async () => {
        if (estado.errorExtraccion) throw estado.errorExtraccion;
        return estado.textoExtraido;
      },
    },
  };
  require.cache[mapaPath] = {
    id: mapaPath, filename: mapaPath, loaded: true,
    exports: {
      agruparPerfilesProfesionales: () => {
        if (estado.errorMapaLocal) throw estado.errorMapaLocal;
        return { grupos: [{ nombre: "Operaciones", descripcion: "desc", habilidades: ["Buceo"], codigosPerfiles: ["P1"] }], sinDatos: ["P2"] };
      },
    },
  };
  require.cache[planillaPath] = {
    id: planillaPath, filename: planillaPath, loaded: true,
    exports: {
      analizarPerfilesLocal: () => {
        if (estado.errorPlanillaLocal) throw estado.errorPlanillaLocal;
        return [{ codigo: "C3", habilidades: "Buceo", experiencia: "2 años", cargosRelacionados: ["Buzo"], advertencias: [] }];
      },
      detectarPosiblesDuplicadosLocal: () => {
        if (estado.errorDuplicadosLocal) throw estado.errorDuplicadosLocal;
        return [{ codigoA: "P1", codigoB: "P2", nivel: "alto", motivos: ["mismo correo"] }];
      },
    },
  };
  const routePath = require.resolve("./ia");
  delete require.cache[routePath];
  return require(routePath);
}

function iniciarServidor(t) {
  const app = express();
  app.use(express.json());
  app.use("/api/ia", instalarMocks());
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      t.after(() => new Promise((done) => server.close(done)));
      resolve(`http://127.0.0.1:${server.address().port}/api/ia`);
    });
  });
}

let contadorUsuario = 100;
function reiniciar() {
  contadorUsuario += 1;
  estado.archivo = { id: 8, candidato_id: 3, drive_item_id: "drive-8", tipo_contenido: PDF, tamano_bytes: 1000, storage_provider: "google_drive" };
  estado.candidato = CANDIDATOS[0];
  estado.candidatos = CANDIDATOS;
  estado.fallarDb = false;
  estado.contenidoDescarga = Buffer.from("contenido del cv");
  estado.textoExtraido = "CV de Ana con correo ana@example.com y teléfono +56 9 1234 5678. Experiencia en buceo.";
  estado.errorExtraccion = null;
  estado.errorDescarga = null;
  estado.errorAnalizarCv = null;
  estado.textoAnalizado = null;
  estado.errorSugerir = null;
  estado.errorEntrevista = null;
  estado.errorMapaLocal = null;
  estado.errorPlanillaLocal = null;
  estado.errorDuplicadosLocal = null;
  estado.errorRecomendar = null;
  delete process.env.MAPA_TALENTO_USAR_IA;
  delete process.env.PLANILLA_INTELIGENTE_USAR_IA;
  delete process.env.POSIBLES_DUPLICADOS_USAR_IA;
}

const post = (base, ruta, cuerpo = {}, userId) => fetch(`${base}${ruta}`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-user-id": String(userId ?? contadorUsuario) },
  body: JSON.stringify(cuerpo),
});

test("analizar-cv valida IDs y estado del archivo, redacta datos y trunca textos largos", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  assert.equal((await post(base, "/analizar-cv", { candidatoId: 0, archivoId: 8 })).status, 400);
  assert.equal((await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 0 })).status, 400);

  estado.archivo = null;
  assert.equal((await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 })).status, 404);
  reiniciar();

  estado.archivo.storage_provider = "onedrive";
  assert.equal((await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 })).status, 409);
  reiniciar();

  estado.archivo.tipo_contenido = "application/msword";
  assert.equal((await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 })).status, 415);
  reiniciar();

  estado.archivo.tamano_bytes = 11 * 1024 * 1024;
  assert.equal((await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 })).status, 413);
  reiniciar();

  estado.contenidoDescarga = Buffer.alloc(11 * 1024 * 1024);
  assert.equal((await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 })).status, 413);
  reiniciar();

  const ok = await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).sugerencias.resumen, "Síntesis");
  assert.doesNotMatch(estado.textoAnalizado, /ana@example\.com/);
  assert.doesNotMatch(estado.textoAnalizado, /1234 5678/);
  assert.match(estado.textoAnalizado, /\[correo omitido\]/);

  estado.textoExtraido = "x".repeat(25_000);
  const truncado = await post(base, "/analizar-cv", { candidatoId: 3, archivoId: 8 });
  assert.equal(truncado.status, 200);
  assert.match((await truncado.json()).advertencia, /solo el inicio/);
  assert.equal(estado.textoAnalizado.length, 24_000);
});

test("analizar-cv propaga errores de Drive/extracción y degrada IA caída o lenta", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const cuerpo = { candidatoId: 3, archivoId: 8 };

  estado.errorDescarga = new GoogleDriveErrorMock("Drive no configurado", 503);
  assert.equal((await post(base, "/analizar-cv", cuerpo)).status, 503);
  reiniciar();

  estado.errorExtraccion = new CvExtractionErrorMock("PDF corrupto", 422);
  assert.equal((await post(base, "/analizar-cv", cuerpo)).status, 422);
  reiniciar();

  estado.errorAnalizarCv = errorTimeout();
  assert.equal((await post(base, "/analizar-cv", cuerpo)).status, 504);
  reiniciar();

  estado.errorAnalizarCv = new Error("Ollama caído");
  assert.equal((await post(base, "/analizar-cv", cuerpo)).status, 502);
  reiniciar();

  estado.fallarDb = true;
  assert.equal((await post(base, "/analizar-cv", cuerpo)).status, 500);
});

test("aspectos-indagar y entrevista validan entradas y errores de IA", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  assert.equal((await post(base, "/aspectos-indagar", { cargo: "", familia_cargo: "Operaciones" })).status, 400);
  assert.equal((await post(base, "/aspectos-indagar", { cargo: "Buzo", familia_cargo: "" })).status, 400);
  assert.equal((await post(base, "/aspectos-indagar", { cargo: "x".repeat(151), familia_cargo: "Operaciones" })).status, 400);
  assert.equal((await post(base, "/aspectos-indagar", { cargo: "Buzo", familia_cargo: "y".repeat(101) })).status, 400);
  const sugerencia = await post(base, "/aspectos-indagar", { cargo: "Buzo", familia_cargo: "Operaciones" });
  assert.equal((await sugerencia.json()).sugerencia, "Aspectos sugeridos");
  estado.errorSugerir = new Error("caído");
  assert.equal((await post(base, "/aspectos-indagar", { cargo: "Buzo", familia_cargo: "Operaciones" })).status, 502);
  reiniciar();

  assert.equal((await post(base, "/entrevista-candidatos/abc")).status, 400);
  estado.candidato = null;
  assert.equal((await post(base, "/entrevista-candidatos/3")).status, 404);
  reiniciar();
  estado.candidato = { ...CANDIDATOS[0], cargo_postulado: "" };
  assert.equal((await post(base, "/entrevista-candidatos/3")).status, 400);
  reiniciar();

  const guia = await post(base, "/entrevista-candidatos/3");
  assert.equal(guia.status, 200);
  assert.equal((await guia.json()).secciones[0].titulo, "Experiencia");

  estado.errorEntrevista = errorTimeout();
  assert.equal((await post(base, "/entrevista-candidatos/3")).status, 504);
  reiniciar();
  estado.errorEntrevista = new Error("caído");
  assert.equal((await post(base, "/entrevista-candidatos/3")).status, 502);
});

test("mapa, planilla y duplicados funcionan en modo local y con IA según env", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);

  const mapa = await post(base, "/mapa-talento");
  assert.equal(mapa.status, 200);
  const cuerpoMapa = await mapa.json();
  assert.deepEqual(cuerpoMapa.grupos[0].candidatoIds, [3]);
  assert.deepEqual(cuerpoMapa.sinDatos, [4]);

  process.env.MAPA_TALENTO_USAR_IA = "true";
  assert.equal((await post(base, "/mapa-talento")).status, 200);
  delete process.env.MAPA_TALENTO_USAR_IA;

  estado.errorMapaLocal = errorTimeout();
  assert.equal((await post(base, "/mapa-talento")).status, 504);
  reiniciar();
  estado.errorMapaLocal = new Error("falla local");
  assert.equal((await post(base, "/mapa-talento")).status, 502);
  reiniciar();

  const planilla = await post(base, "/planilla-inteligente");
  assert.equal(planilla.status, 200);
  assert.equal((await planilla.json()).perfiles[0].candidatoId, 3);

  process.env.PLANILLA_INTELIGENTE_USAR_IA = "true";
  assert.equal((await post(base, "/planilla-inteligente")).status, 200);
  delete process.env.PLANILLA_INTELIGENTE_USAR_IA;

  estado.errorPlanillaLocal = errorTimeout();
  assert.equal((await post(base, "/planilla-inteligente")).status, 504);
  reiniciar();

  const duplicados = await post(base, "/posibles-duplicados");
  assert.equal(duplicados.status, 200);
  const cuerpoDup = await duplicados.json();
  assert.equal(cuerpoDup.pares[0].candidatoA, 3);
  assert.equal(cuerpoDup.pares[0].candidatoB, 4);

  process.env.POSIBLES_DUPLICADOS_USAR_IA = "true";
  assert.equal((await post(base, "/posibles-duplicados")).status, 200);
  delete process.env.POSIBLES_DUPLICADOS_USAR_IA;

  estado.errorDuplicadosLocal = new Error("falla local");
  assert.equal((await post(base, "/posibles-duplicados")).status, 502);
});

test("recomendar-candidatos valida criterios e ID y mapea perfiles", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const cuerpo = { cargo: "Buzo", familia_cargo: "Operaciones", aspectos_indagar: "buceo", candidato_id: null };

  assert.equal((await post(base, "/recomendar-candidatos", { ...cuerpo, cargo: "" })).status, 400);
  assert.equal((await post(base, "/recomendar-candidatos", { ...cuerpo, familia_cargo: "y".repeat(101) })).status, 400);
  assert.equal((await post(base, "/recomendar-candidatos", { ...cuerpo, aspectos_indagar: "z".repeat(5001) })).status, 400);
  assert.equal((await post(base, "/recomendar-candidatos", { ...cuerpo, candidato_id: 0 })).status, 400);

  const ok = await post(base, "/recomendar-candidatos", cuerpo);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).perfiles[0].candidatoId, 3);

  estado.errorRecomendar = new Error("Ollama caído");
  assert.equal((await post(base, "/recomendar-candidatos", cuerpo)).status, 502);
});

test("limitar corta en 10 consultas por minuto por usuario", async (t) => {
  reiniciar();
  const base = await iniciarServidor(t);
  const estados = [];
  for (let i = 0; i < 11; i += 1) {
    estados.push((await post(base, "/aspectos-indagar", { cargo: "Buzo", familia_cargo: "Operaciones" }, 424242)).status);
  }
  assert.deepEqual(estados.slice(0, 10), Array(10).fill(200));
  assert.equal(estados[10], 429);
});
