const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Readable } = require("node:stream");

test("sube, descarga y elimina archivos con Drive simulado; valida configuración", async (t) => {
  const googleapisPath = require.resolve("googleapis");
  const servicePath = require.resolve("./googleDrive");
  const googleapisOriginal = require.cache[googleapisPath];
  const serviceOriginal = require.cache[servicePath];
  const variables = ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REFRESH_TOKEN", "GOOGLE_DRIVE_FOLDER_AQUACHILE_ID", "GOOGLE_DRIVE_FOLDER_REPORTES_ID"];
  const valores = Object.fromEntries(variables.map((v) => [v, process.env[v]]));
  for (const v of variables) process.env[v] = `test-${v}`;
  process.env.GOOGLE_DRIVE_FOLDER_AQUACHILE_ID = "carpeta-aquachile";
  process.env.GOOGLE_DRIVE_FOLDER_REPORTES_ID = "carpeta-reportes";

  const estado = {
    carpetaExiste: true,
    archivoExiste: true,
    fallarRed: false,
    fallarConCodigo: null,
    llamadas: [],
  };

  const errorHttp = (codigo, mensaje) => { const e = new Error(mensaje); e.code = codigo; e.response = { data: { error: { message: mensaje } } }; return e; };

  require.cache[googleapisPath] = {
    id: googleapisPath, filename: googleapisPath, loaded: true,
    exports: {
      google: {
        auth: {
          OAuth2: class {
            setCredentials(credenciales) {
              assert.equal(credenciales.refresh_token, "test-GOOGLE_OAUTH_REFRESH_TOKEN");
            }
          },
        },
        drive({ version }) {
          assert.equal(version, "v3");
          return {
            files: {
              list: async (opciones) => {
                estado.llamadas.push({ operacion: "list", opciones });
                if (estado.fallarRed) throw new Error("sin conexión");
                if (estado.fallarConCodigo) throw errorHttp(estado.fallarConCodigo, "cuota excedida");
                if (opciones.q.includes("google-apps.folder")) {
                  return { data: { files: estado.carpetaExiste ? [{ id: "carpeta-candidato" }] : [] } };
                }
                return { data: { files: estado.archivoExiste ? [{ id: "archivo-1", name: "cv.pdf", webViewLink: "https://drive.example/cv", size: "12" }] : [] } };
              },
              create: async (opciones) => {
                estado.llamadas.push({ operacion: "create", opciones });
                if (opciones.requestBody.mimeType === "application/vnd.google-apps.folder") {
                  return { data: { id: "carpeta-nueva" } };
                }
                return { data: { id: "archivo-nuevo", name: opciones.requestBody.name, webViewLink: "https://drive.example/nuevo", size: "12" } };
              },
              update: async (opciones) => {
                estado.llamadas.push({ operacion: "update", opciones });
                return { data: { id: opciones.fileId, name: "cv.pdf", webViewLink: "https://drive.example/cv", size: "12" } };
              },
              delete: async (opciones) => {
                estado.llamadas.push({ operacion: "delete", opciones });
                if (estado.fallarConCodigo === 404) throw errorHttp(404, "no encontrado");
                return {};
              },
              get: async () => {
                estado.llamadas.push({ operacion: "get" });
                if (estado.fallarConCodigo) throw errorHttp(estado.fallarConCodigo, "sin permiso");
                return { data: Readable.from([Buffer.from("hola "), Buffer.from("drive")]) };
              },
            },
          };
        },
      },
    },
  };
  delete require.cache[servicePath];
  t.after(() => {
    if (googleapisOriginal) require.cache[googleapisPath] = googleapisOriginal; else delete require.cache[googleapisPath];
    if (serviceOriginal) require.cache[servicePath] = serviceOriginal; else delete require.cache[servicePath];
    for (const v of variables) {
      if (valores[v] === undefined) delete process.env[v]; else process.env[v] = valores[v];
    }
  });

  const { GoogleDriveError, subirArchivo, descargarArchivo, eliminarArchivo } = require("./googleDrive");
  const base = { nombre: "cv.pdf", tipoContenido: "application/pdf", contenido: Buffer.from("pdf"), candidatoId: 3, candidatoNombre: "Ana Soto" };

  // 1) Carpeta y archivo existentes: actualiza en su lugar.
  estado.llamadas = [];
  const actualizado = await subirArchivo({ ...base, carpeta: "cvs" });
  assert.equal(actualizado.id, "archivo-1");
  assert.equal(estado.llamadas.filter((l) => l.operacion === "update").length, 1);

  // 2) Carpeta y archivo nuevos: crea carpeta por candidato y luego el archivo.
  estado.carpetaExiste = false;
  estado.archivoExiste = false;
  estado.llamadas = [];
  const creado = await subirArchivo({ ...base, carpeta: "cvs" });
  assert.equal(creado.id, "archivo-nuevo");
  const crearCarpeta = estado.llamadas.find((l) => l.operacion === "create" && l.opciones.requestBody.mimeType.includes("folder"));
  assert.equal(crearCarpeta.opciones.requestBody.name, "Ana Soto (ID 3)");
  const crearArchivo = estado.llamadas.find((l) => l.operacion === "create" && !l.opciones.requestBody.mimeType?.includes("folder"));
  assert.deepEqual(crearArchivo.opciones.requestBody.parents, ["carpeta-nueva"]);

  // 3) Reportes van directo a la carpeta de reportes.
  estado.llamadas = [];
  await subirArchivo({ carpeta: "reportes", nombre: "Solicitudes_2026-12-08.xlsx", tipoContenido: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", contenido: Buffer.from("xlsx") });
  const crearReporte = estado.llamadas.find((l) => l.operacion === "create");
  assert.deepEqual(crearReporte.opciones.requestBody.parents, ["carpeta-reportes"]);

  // 4) Carpeta destino inválida.
  await assert.rejects(() => subirArchivo({ ...base, carpeta: "inexistente" }), { name: "GoogleDriveError", status: 500 });

  // 5) Error de red sin código HTTP: 503; error HTTP: 502 con el mensaje de Google.
  estado.fallarRed = true;
  await assert.rejects(
    () => subirArchivo({ ...base, carpeta: "cvs" }),
    (error) => error instanceof GoogleDriveError && error.status === 503 && /No se pudo conectar/.test(error.message),
  );
  estado.fallarRed = false;
  estado.fallarConCodigo = 403;
  await assert.rejects(
    () => subirArchivo({ ...base, carpeta: "cvs" }),
    (error) => error instanceof GoogleDriveError && error.status === 502 && /cuota excedida/.test(error.message),
  );
  estado.fallarConCodigo = null;

  // 6) Descarga por streaming y eliminación (404 al eliminar se tolera).
  const contenido = await descargarArchivo("archivo-1");
  assert.equal(contenido.toString(), "hola drive");

  await eliminarArchivo("archivo-1");
  estado.fallarConCodigo = 404;
  await eliminarArchivo("archivo-ya-inexistente");

  estado.fallarConCodigo = 403;
  await assert.rejects(() => descargarArchivo("archivo-1"), { name: "GoogleDriveError", status: 502 });

  // 7) Sin configuración: error 503 antes de tocar Drive.
  delete process.env.GOOGLE_OAUTH_REFRESH_TOKEN;
  await assert.rejects(
    () => subirArchivo({ ...base, carpeta: "cvs" }),
    (error) => error instanceof GoogleDriveError && error.status === 503 && /GOOGLE_OAUTH_REFRESH_TOKEN/.test(error.message),
  );
});
