const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const {
  crearRouterPostulaciones,
  crearLimitadorPostulaciones,
  contenidoCvValido,
  ESTADOS_POSTULACION,
  MAX_CV_BYTES,
  MIME_CV,
} = require("./postulaciones");

const PDF_VALIDO = Buffer.from("%PDF-1.7\ncontenido de prueba\n%%EOF");
const DOC_VALIDO = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);
const DOCX_VALIDO = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);

function crearPool(handler = async () => ({ rows: [] })) {
  const consultas = [];
  let conexiones = 0;
  let liberaciones = 0;
  const query = async (sql, parametros = []) => {
    consultas.push({ sql, parametros });
    return handler(sql, parametros);
  };
  const client = {
    query,
    release() {
      liberaciones += 1;
    },
  };
  return {
    pool: {
      query,
      async connect() {
        conexiones += 1;
        return client;
      },
    },
    consultas,
    conexiones: () => conexiones,
    liberaciones: () => liberaciones,
  };
}

async function iniciarServidor(t, pool, dependencias = {}) {
  const rolesSolicitados = [];
  const app = express();
  app.use(express.json());
  app.use("/api/postulaciones", crearRouterPostulaciones({
    pool,
    subirArchivo: dependencias.subirArchivo || (async () => {
      throw new Error("No se esperaba una subida a Drive en esta prueba.");
    }),
    eliminarArchivo: dependencias.eliminarArchivo || (async () => {}),
    descargarArchivo: dependencias.descargarArchivo || (async () => {
      throw new Error("No se esperaba una descarga de Drive en esta prueba.");
    }),
    randomUUID: dependencias.randomUUID || (() => "uuid-de-prueba"),
    notificar: dependencias.notificar || (async () => ({ enviado: false, error: "omitido en pruebas" })),
    notificarEstado: dependencias.notificarEstado || (async () => {}),
    limitador: dependencias.limitador || ((_req, _res, next) => next()),
    authenticateToken: (req, _res, next) => {
      req.user = { id: 1, rol: "Administrador académico" };
      next();
    },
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
    baseUrl: `http://127.0.0.1:${server.address().port}/api/postulaciones`,
    rolesSolicitados,
  };
}

function formularioValido(opciones = {}) {
  const form = new FormData();
  form.append("nombre", opciones.nombre || "Camila Soto");
  form.append("correo", opciones.correo || "Camila@Example.com");
  form.append("telefono", opciones.telefono || "+56 9 1234 5678");
  const contenido = opciones.contenido || PDF_VALIDO;
  const tipo = opciones.tipo || MIME_CV.MIME_PDF;
  const nombreArchivo = opciones.nombreArchivo || "cv.pdf";
  form.append("cv", new Blob([contenido], { type: tipo }), nombreArchivo);
  return form;
}

function handlerFlujoExitoso(sql, parametros) {
  if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
  if (sql.includes("FROM ofertas")) return { rows: [{ id: parametros[0], cargo: "Buzo profesional", categoria: "Operaciones" }] };
  if (sql.includes("SELECT id FROM candidatos")) return { rows: [{ id: 28 }] };
  if (sql.includes("INSERT INTO candidatos")) return { rows: [{ id: 28 }] };
  if (sql.includes("INSERT INTO postulaciones")) return { rows: [{ id: 42 }] };
  if (sql.includes("UPDATE postulaciones")) {
    return {
      rows: [{
        id: 42,
        oferta_id: 7,
        nombre: "Camila Soto",
        correo: "camila@example.com",
        telefono: "+56 9 1234 5678",
        estado: "Recibida",
      }],
    };
  }
  throw new Error(`Consulta inesperada: ${sql}`);
}

test("valida las firmas reales PDF, DOC OLE y DOCX ZIP", () => {
  assert.equal(contenidoCvValido(PDF_VALIDO, MIME_CV.MIME_PDF), true);
  assert.equal(contenidoCvValido(DOC_VALIDO, MIME_CV.MIME_DOC), true);
  assert.equal(contenidoCvValido(DOCX_VALIDO, MIME_CV.MIME_DOCX), true);
  assert.equal(contenidoCvValido(Buffer.from("no es pdf"), MIME_CV.MIME_PDF), false);
  assert.equal(contenidoCvValido(PDF_VALIDO, MIME_CV.MIME_DOC), false);
  assert.equal(contenidoCvValido(Buffer.alloc(0), MIME_CV.MIME_DOCX), false);
});

test("POST público crea la postulación, sube a cvs y guarda todos los metadatos", async (t) => {
  const fake = crearPool(handlerFlujoExitoso);
  let datosSubida;
  const notificaciones = [];
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async (datos) => {
      datosSubida = datos;
      return { id: "drive-123", name: datos.nombre, webUrl: "https://drive.example/cv" };
    },
    notificar: async (datos) => { notificaciones.push(datos); return { enviado: true, id: `email-${notificaciones.length}` }; },
  });
  const response = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido(),
  });
  assert.equal(response.status, 201);
  const cuerpo = await response.json();
  assert.equal(cuerpo.id, 42);
  assert.equal(cuerpo.correo, "camila@example.com");
  assert.equal(cuerpo.drive_item_id, undefined);
  assert.equal(cuerpo.web_url, undefined);

  assert.equal(cuerpo.codigo, "POST-000042");
  assert.equal(cuerpo.carpeta_nombre, "Camila Soto (POST-000042)");
  assert.equal(datosSubida.carpeta, "cvs");
  assert.equal(datosSubida.candidatoId, 42);
  assert.equal(datosSubida.candidatoNombre, "Camila Soto (POST-000042)");
  assert.equal(datosSubida.nombre, "CV_Postulacion_42_uuid-de-prueba.pdf");
  assert.equal(datosSubida.tipoContenido, MIME_CV.MIME_PDF);
  assert.ok(datosSubida.contenido.equals(PDF_VALIDO));
  assert.deepEqual(fake.consultas.map(({ sql }) => sql), [
    "BEGIN",
    "SELECT id, cargo, categoria FROM ofertas WHERE id = $1 AND publicada = TRUE",
    fake.consultas[2].sql,
    `INSERT INTO postulaciones (oferta_id, nombre, correo, telefono, candidato_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    fake.consultas[4].sql,
    "COMMIT",
  ]);
  assert.match(fake.consultas[2].sql, /SELECT id FROM candidatos/);
  const insercion = fake.consultas.find(({ sql }) => sql.includes("INSERT INTO postulaciones"));
  assert.deepEqual(insercion.parametros, [7, "Camila Soto", "camila@example.com", "+56 9 1234 5678", 28]);
  assert.equal(cuerpo.candidato_id, 28);
  const actualizacion = fake.consultas.find(({ sql }) => sql.includes("UPDATE postulaciones"));
  assert.equal(actualizacion.parametros[0], "drive-123");
  assert.equal(actualizacion.parametros[2], "https://drive.example/cv");
  assert.match(actualizacion.sql, /storage_provider = 'google_drive'/);
  assert.equal(actualizacion.parametros[4], PDF_VALIDO.length);
  assert.equal(actualizacion.parametros[5], 42);
  assert.equal(fake.liberaciones(), 1);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(notificaciones.length, 2);
  assert.equal(notificaciones[0].evento, "postulacion_recibida");
  assert.equal(notificaciones[0].destinatario, "camila@example.com");
  assert.match(notificaciones[0].asunto, /Buzo profesional/);
  assert.equal(notificaciones[1].evento, "postulacion_recibida_equipo");
  assert.match(notificaciones[1].asunto, /Nueva persona postulante a Buzo profesional/);
});

test("POST rechaza correo y contenido falso antes de abrir transacciones", async (t) => {
  const fake = crearPool();
  const servidor = await iniciarServidor(t, fake.pool);
  const correoInvalido = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido({ correo: "no-es-un-correo" }),
  });
  assert.equal(correoInvalido.status, 400);
  assert.match((await correoInvalido.json()).error, /correo/i);

  const contenidoFalso = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido({ contenido: Buffer.from("texto que simula ser PDF") }),
  });
  assert.equal(contenidoFalso.status, 415);
  assert.match((await contenidoFalso.json()).error, /contenido real/i);
  assert.equal(fake.conexiones(), 0);
  assert.equal(fake.consultas.length, 0);
});

test("multer rechaza archivos sobre 10 MB con respuesta 413 en español", async (t) => {
  const fake = crearPool();
  const servidor = await iniciarServidor(t, fake.pool);
  const demasiadoGrande = Buffer.alloc(MAX_CV_BYTES + 1, 0x20);
  PDF_VALIDO.copy(demasiadoGrande, 0);
  const response = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido({ contenido: demasiadoGrande }),
  });
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /10 MB/i);
  assert.equal(fake.conexiones(), 0);
});

test("una oferta inexistente o no publicada devuelve 404 y revierte sin subir CV", async (t) => {
  let subidas = 0;
  const fake = crearPool(async (sql) => {
    if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("FROM ofertas")) return { rows: [] };
    throw new Error(`Consulta inesperada: ${sql}`);
  });
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async () => {
      subidas += 1;
    },
  });
  const response = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido(),
  });
  assert.equal(response.status, 404);
  assert.equal(subidas, 0);
  assert.ok(fake.consultas.some(({ sql }) => sql === "ROLLBACK"));
  assert.ok(!fake.consultas.some(({ sql }) => sql.includes("INSERT INTO postulaciones")));
  assert.equal(fake.liberaciones(), 1);
});

test("un fallo de Drive revierte la postulación y no deja registro incompleto", async (t) => {
  const fake = crearPool(handlerFlujoExitoso);
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async () => {
      const error = new Error("Google Drive no está disponible.");
      error.name = "GoogleDriveError";
      error.status = 503;
      throw error;
    },
  });
  const response = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido(),
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Drive no está disponible/);
  assert.ok(fake.consultas.some(({ sql }) => sql === "ROLLBACK"));
  assert.ok(!fake.consultas.some(({ sql }) => sql === "COMMIT"));
  assert.ok(!fake.consultas.some(({ sql }) => sql.includes("UPDATE postulaciones")));
  assert.equal(fake.liberaciones(), 1);
});

test("si falla la base después de subir, revierte y elimina el archivo huérfano", async (t) => {
  const eliminados = [];
  const fake = crearPool(async (sql, parametros) => {
    if (sql.includes("UPDATE postulaciones")) throw new Error("Fallo simulado de PostgreSQL");
    return handlerFlujoExitoso(sql, parametros);
  });
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async (datos) => ({
      id: "drive-a-limpiar",
      name: datos.nombre,
      webUrl: "https://drive.example/temporal",
    }),
    eliminarArchivo: async (id) => {
      eliminados.push(id);
    },
  });
  const response = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido(),
  });
  assert.equal(response.status, 500);
  assert.deepEqual(eliminados, ["drive-a-limpiar"]);
  assert.ok(fake.consultas.some(({ sql }) => sql === "ROLLBACK"));
  assert.ok(!fake.consultas.some(({ sql }) => sql === "COMMIT"));
  assert.equal(fake.liberaciones(), 1);
});

test("una postulación duplicada devuelve 409 antes de llamar a Drive", async (t) => {
  let subidas = 0;
  const fake = crearPool(async (sql, parametros) => {
    if (sql.includes("INSERT INTO postulaciones")) {
      const error = new Error("correo duplicado");
      error.code = "23505";
      throw error;
    }
    return handlerFlujoExitoso(sql, parametros);
  });
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async () => {
      subidas += 1;
    },
  });
  const response = await fetch(`${servidor.baseUrl}/oferta/7`, {
    method: "POST",
    body: formularioValido(),
  });
  assert.equal(response.status, 409);
  assert.equal(subidas, 0);
  assert.ok(fake.consultas.some(({ sql }) => sql === "ROLLBACK"));
});

test("GET protegidos hacen JOIN con oferta e incluyen cargo y categoría", async (t) => {
  const fake = crearPool(async (sql, parametros) => {
    assert.match(sql, /JOIN ofertas o ON o.id = p.oferta_id/);
    if (sql.includes("WHERE p.id = $1")) {
      return { rows: [{ id: parametros[0], cargo: "Buzo", categoria: "Operaciones" }] };
    }
    return { rows: [{ id: "42", cargo: "Buzo", categoria: "Operaciones" }] };
  });
  const servidor = await iniciarServidor(t, fake.pool);
  const lista = await fetch(servidor.baseUrl + "/");
  assert.equal(lista.status, 200);
  assert.deepEqual(await lista.json(), [{ id: "42", cargo: "Buzo", categoria: "Operaciones" }]);

  const detalle = await fetch(`${servidor.baseUrl}/42`);
  assert.equal(detalle.status, 200);
  assert.deepEqual(await detalle.json(), { id: "42", cargo: "Buzo", categoria: "Operaciones" });
  assert.deepEqual(fake.consultas[1].parametros, ["42"]);
  assert.ok(servidor.rolesSolicitados.length > 0);
  assert.deepEqual(servidor.rolesSolicitados[0], [
    "Administrador académico",
    "Analista de Reclutamiento",
  ]);
});

test("GET CV privado descarga bytes con Content-Type y nombre de adjunto", async (t) => {
  let descargado;
  const fake = crearPool(async (sql, parametros) => {
    assert.match(sql, /FROM postulaciones WHERE id = \$1/);
    return {
      rows: [{
        id: parametros[0],
        drive_item_id: "drive-privado",
        storage_provider: "google_drive",
        nombre_archivo: "CV_Postulacion_42.pdf",
        tipo_contenido: MIME_CV.MIME_PDF,
        tamano_bytes: PDF_VALIDO.length,
      }],
    };
  });
  const servidor = await iniciarServidor(t, fake.pool, {
    descargarArchivo: async (id) => {
      descargado = id;
      return PDF_VALIDO;
    },
  });
  const response = await fetch(`${servidor.baseUrl}/42/cv`);
  assert.equal(response.status, 200);
  assert.equal(descargado, "drive-privado");
  assert.equal(response.headers.get("content-type"), MIME_CV.MIME_PDF);
  assert.match(response.headers.get("content-disposition"), /attachment/);
  assert.match(response.headers.get("content-disposition"), /CV_Postulacion_42.pdf/);
  assert.equal(Number(response.headers.get("content-length")), PDF_VALIDO.length);
  assert.ok(Buffer.from(await response.arrayBuffer()).equals(PDF_VALIDO));
});

test("PATCH valida transiciones, actualiza con historial y devuelve 404/422", async (t) => {
  const fake = crearPool(async (sql, parametros = []) => {
    if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
    if (sql.startsWith("SELECT id, estado FROM postulaciones")) {
      return { rows: Number(parametros[0]) === 99 ? [] : [{ id: Number(parametros[0]), estado: "Recibida" }] };
    }
    if (sql.startsWith("UPDATE postulaciones")) {
      return { rows: [{ id: Number(parametros[1]), estado: parametros[0] }] };
    }
    if (sql.startsWith("INSERT INTO historial_estados")) {
      return { rows: [{ id: 1, entidad_tipo: parametros[0], entidad_id: parametros[1], estado_anterior: parametros[2], estado_nuevo: parametros[3], tipo: parametros[4], motivo: parametros[5], usuario_id: parametros[6] }] };
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  });
  const servidor = await iniciarServidor(t, fake.pool);
  const invalido = await fetch(`${servidor.baseUrl}/42/estado`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado: "Inventado" }),
  });
  assert.equal(invalido.status, 422);
  assert.match((await invalido.json()).error, /Recibida/);

  const actualizado = await fetch(`${servidor.baseUrl}/42/estado`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado: ESTADOS_POSTULACION[2] }),
  });
  assert.equal(actualizado.status, 200);
  const cuerpo = await actualizado.json();
  assert.equal(cuerpo.id, 42);
  assert.equal(cuerpo.estado, "Evaluando");
  assert.equal(cuerpo.historial.tipo, "avance");

  const ausente = await fetch(`${servidor.baseUrl}/99/estado`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ estado: "Descartada" }),
  });
  assert.equal(ausente.status, 404);
});

test("carpeta de postulación: lista CV, guarda informe en Drive y descarga autorizada", async (t) => {
  let datosSubida;
  const fake = crearPool(async (sql) => {
    if (sql.includes("INSERT INTO documentos_postulacion")) {
      return { rows: [{ id: 5, postulacion_id: 42, tipo: "informe_psicolaboral", nombre_archivo: "informe_42_uuid-de-prueba.pdf", tipo_contenido: "application/pdf", tamano_bytes: PDF_VALIDO.length }] };
    }
    if (sql.includes("FROM documentos_postulacion d")) {
      return { rows: [{ drive_item_id: "doc-5", nombre_archivo: "informe_42_uuid-de-prueba.pdf", tipo_contenido: "application/pdf" }] };
    }
    if (sql.includes("FROM documentos_postulacion")) {
      return { rows: [{ id: 5, tipo: "informe_psicolaboral", nombre_archivo: "informe_42_uuid-de-prueba.pdf", tipo_contenido: "application/pdf", tamano_bytes: PDF_VALIDO.length }] };
    }
    if (sql.includes("JOIN ofertas")) {
      return { rows: [{ id: 42, codigo: "POST-000042", carpeta_nombre: "Camila Soto (POST-000042)", nombre: "Camila Soto", correo: "camila@example.com", telefono: "", estado: "Recibida", oferta_id: 7, nombre_archivo: "CV_Postulacion_42_uuid-de-prueba.pdf", tipo_contenido: "application/pdf", tamano_bytes: PDF_VALIDO.length, creado_en: "2026-12-01T00:00:00.000Z", cargo: "Buzo profesional", categoria: "Operaciones" }] };
    }
    if (sql.includes("SELECT id, nombre, codigo")) {
      return { rows: [{ id: 42, nombre: "Camila Soto", codigo: "POST-000042", carpeta_nombre: "Camila Soto (POST-000042)" }] };
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  });
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async (datos) => { datosSubida = datos; return { id: "doc-5", name: datos.nombre, webUrl: "https://drive.example/informe" }; },
    descargarArchivo: async () => PDF_VALIDO,
  });

  const carpeta = await fetch(`${servidor.baseUrl}/42/carpeta`);
  assert.equal(carpeta.status, 200);
  const cuerpoCarpeta = await carpeta.json();
  assert.equal(cuerpoCarpeta.codigo, "POST-000042");
  assert.equal(cuerpoCarpeta.documentos.length, 2);
  assert.equal(cuerpoCarpeta.documentos[0].tipo, "cv");
  assert.equal(cuerpoCarpeta.documentos[1].descargar_url, "/postulaciones/42/documentos/5/descargar");

  const formulario = new FormData();
  formulario.append("tipo", "informe_psicolaboral");
  formulario.append("archivo", new Blob([PDF_VALIDO], { type: MIME_CV.MIME_PDF }), "informe.pdf");
  const subida = await fetch(`${servidor.baseUrl}/42/documentos`, { method: "POST", body: formulario });
  assert.equal(subida.status, 201);
  assert.equal(datosSubida.candidatoNombre, "Camila Soto (POST-000042)");
  assert.equal(datosSubida.nombre, "informe_psicolaboral_42_uuid-de-prueba.pdf");

  const descarga = await fetch(`${servidor.baseUrl}/42/documentos/5/descargar`);
  assert.equal(descarga.status, 200);
  assert.match(descarga.headers.get("content-type"), /application\/pdf/);
});

test("el limitador básico por IP responde 429 sin tocar PostgreSQL", async (t) => {
  const fake = crearPool();
  const servidor = await iniciarServidor(t, fake.pool, {
    limitador: crearLimitadorPostulaciones({ maximo: 2, ventanaMs: 60000 }),
  });
  const estados = [];
  for (let indice = 0; indice < 3; indice += 1) {
    const response = await fetch(`${servidor.baseUrl}/oferta/id-invalido`, { method: "POST" });
    estados.push(response.status);
    if (indice === 2) {
      assert.match((await response.json()).error, /más tarde/i);
      assert.ok(Number(response.headers.get("retry-after")) >= 1);
    }
  }
  assert.deepEqual(estados, [400, 400, 429]);
  assert.equal(fake.conexiones(), 0);
});

test("PATCH candidato vincula y desvincula la postulacion con un candidato", async (t) => {
  const fake = crearPool(async (sql, parametros) => {
    if (sql.includes("SELECT id FROM postulaciones")) {
      return { rows: String(parametros[0]) === "99" ? [] : [{ id: parametros[0] }] };
    }
    if (sql.includes("SELECT id FROM candidatos")) {
      return { rows: Number(parametros[0]) === 28 ? [{ id: 28 }] : [] };
    }
    if (sql.includes("UPDATE postulaciones SET candidato_id")) {
      return { rows: [{ id: parametros[1], codigo: "POST-1", candidato_id: parametros[0] }] };
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  });
  const servidor = await iniciarServidor(t, fake.pool);
  const patch = (ruta, cuerpo) => fetch(`${servidor.baseUrl}${ruta}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
  });

  assert.equal((await patch("/abc/candidato", { candidato_id: 28 })).status, 400);
  assert.equal((await patch("/42/candidato", { candidato_id: "x" })).status, 400);
  assert.equal((await patch("/99/candidato", { candidato_id: 28 })).status, 404);
  assert.equal((await patch("/42/candidato", { candidato_id: 999 })).status, 400);

  const vinculado = await patch("/42/candidato", { candidato_id: 28 });
  assert.equal(vinculado.status, 200);
  assert.deepEqual(await vinculado.json(), { id: "42", codigo: "POST-1", candidato_id: 28 });

  const desvinculado = await patch("/42/candidato", { candidato_id: null });
  assert.equal(desvinculado.status, 200);
  assert.equal((await desvinculado.json()).candidato_id, null);
});

test("postulacion con datos profesionales crea el candidato vinculado en la misma transaccion", async (t) => {
  let insercionCandidato = null;
  const fake = crearPool(async (sql, parametros) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("FROM ofertas")) return { rows: [{ id: parametros[0], cargo: "Buzo profesional", categoria: "Operaciones" }] };
    if (sql.includes("SELECT id FROM candidatos")) return { rows: [] };
    if (sql.includes("INSERT INTO candidatos")) {
      insercionCandidato = parametros;
      return { rows: [{ id: 31 }] };
    }
    if (sql.includes("INSERT INTO postulaciones")) return { rows: [{ id: 42 }] };
    if (sql.includes("UPDATE postulaciones")) {
      return { rows: [{ id: 42, oferta_id: 7, nombre: "Camila Soto", correo: "camila@example.com", telefono: "+56 9 1234 5678", candidato_id: 31, estado: "Recibida" }] };
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  });
  const servidor = await iniciarServidor(t, fake.pool, {
    subirArchivo: async (datos) => ({ id: "drive-1", name: datos.nombre, webUrl: "https://drive.example/cv" }),
  });

  const form = new FormData();
  form.append("nombre", "Camila Soto");
  form.append("correo", "camila@example.com");
  form.append("telefono", "+56 9 1234 5678");
  form.append("rut", "11.111.111-1");
  form.append("perfil_profesional", "Buzo comercial con experiencia en centros de cultivo.");
  form.append("educacion", "Tecnico en acuicultura.");
  form.append("habilidades", "Buceo comercial, seguridad operacional.");
  form.append("cv", new Blob([PDF_VALIDO], { type: MIME_CV.MIME_PDF }), "cv.pdf");

  const response = await fetch(`${servidor.baseUrl}/oferta/7`, { method: "POST", body: form });
  assert.equal(response.status, 201);
  const cuerpo = await response.json();
  assert.equal(cuerpo.candidato_id, 31);
  assert.ok(insercionCandidato);
  assert.equal(insercionCandidato[3], "11111111-1");
  assert.match(insercionCandidato[6], /Buzo comercial/);
  assert.equal(insercionCandidato[5], "Operaciones");
});
