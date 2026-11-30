const crypto = require("node:crypto");
const express = require("express");
const multer = require("multer");
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const {
  GoogleDriveError,
  subirArchivo,
  eliminarArchivo,
  descargarArchivo,
} = require("../services/googleDrive");
const { esCorreoValido, sanearTexto } = require("../utils/texto");

const ROLES_GESTION = ["Administrador académico", "Analista de Reclutamiento"];
const ESTADOS_POSTULACION = ["Recibida", "En revisión", "Evaluando", "Descartada", "Contratada"];
const MAX_CV_BYTES = 10 * 1024 * 1024;
const MIME_PDF = "application/pdf";
const MIME_DOC = "application/msword";
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const FORMATOS_CV = new Map([
  [MIME_PDF, "pdf"],
  [MIME_DOC, "doc"],
  [MIME_DOCX, "docx"],
]);
const FIRMA_DOC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const FIRMA_DOCX = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

function idEnteroValido(valor) {
  const id = Number(valor);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function idPostulacionValido(valor) {
  const id = String(valor || "").trim();
  if (/^[1-9]\d*$/.test(id)) return id;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return id;
  return null;
}

function contenidoCvValido(contenido, tipoContenido) {
  if (!Buffer.isBuffer(contenido) || contenido.length === 0) return false;
  if (tipoContenido === MIME_PDF) {
    return contenido.length >= 4 && contenido.subarray(0, 4).toString("ascii") === "%PDF";
  }
  if (tipoContenido === MIME_DOC) {
    return contenido.length >= FIRMA_DOC.length && contenido.subarray(0, FIRMA_DOC.length).equals(FIRMA_DOC);
  }
  if (tipoContenido === MIME_DOCX) {
    return contenido.length >= FIRMA_DOCX.length && contenido.subarray(0, FIRMA_DOCX.length).equals(FIRMA_DOCX);
  }
  return false;
}

function validarArchivoCv(archivo) {
  if (!archivo || !Buffer.isBuffer(archivo.buffer) || archivo.buffer.length === 0) {
    return { status: 400, error: "Selecciona un archivo CV en PDF, DOC o DOCX." };
  }
  if (archivo.buffer.length > MAX_CV_BYTES) {
    return { status: 413, error: "El CV no puede superar los 10 MB." };
  }

  const tipoContenido = String(archivo.mimetype || "").split(";")[0].trim().toLowerCase();
  const extension = FORMATOS_CV.get(tipoContenido);
  if (!extension) {
    return { status: 415, error: "El CV debe ser un archivo PDF, DOC o DOCX." };
  }
  const nombreOriginal = String(archivo.originalname || "").toLowerCase();
  if (!nombreOriginal.endsWith(`.${extension}`)) {
    return { status: 400, error: "La extensión del archivo no coincide con el formato del CV." };
  }
  if (!contenidoCvValido(archivo.buffer, tipoContenido)) {
    return { status: 415, error: "El contenido real del archivo no coincide con un CV PDF, DOC o DOCX válido." };
  }
  return { tipoContenido, extension, error: null };
}

function prepararPostulante(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { datos: null, error: "Los datos de la postulación no son válidos." };
  }
  const definiciones = [
    { nombre: "nombre", etiqueta: "el nombre", maximo: 150 },
    { nombre: "correo", etiqueta: "el correo", maximo: 255 },
    { nombre: "telefono", etiqueta: "el teléfono", maximo: 50, requerido: false },
  ];
  const datos = {};
  for (const definicion of definiciones) {
    const original = body[definicion.nombre];
    if (original !== undefined && original !== null && typeof original !== "string") {
      return { datos: null, error: `El campo ${definicion.etiqueta} debe ser texto.` };
    }
    const resultado = sanearTexto(original, {
      campo: definicion.etiqueta,
      requerido: definicion.requerido !== false,
    });
    if (resultado.error) return { datos: null, error: resultado.error };
    if (definicion.requerido !== false && !resultado.valor) return { datos: null, error: `Ingresa ${definicion.etiqueta}.` };
    if (resultado.valor.length > definicion.maximo) {
      return {
        datos: null,
        error: `Revisa ${definicion.etiqueta}: el máximo permitido es ${definicion.maximo} caracteres.`,
      };
    }
    datos[definicion.nombre] = resultado.valor || "";
  }
  if (!esCorreoValido(datos.correo)) {
    return { datos: null, error: "El correo no tiene un formato válido." };
  }
  datos.correo = datos.correo.toLowerCase();
  return { datos, error: null };
}

/** Limitador local por IP, sin persistencia ni dependencias externas. */
function crearLimitadorPostulaciones(opciones = {}) {
  const ventanaMs = opciones.ventanaMs || 10 * 60 * 1000;
  const maximo = opciones.maximo || 5;
  const ahora = opciones.ahora || Date.now;
  const enviosPorIp = new Map();

  return (req, res, next) => {
    const instante = ahora();
    const ip = req.ip || req.socket?.remoteAddress || "desconocida";
    const recientes = (enviosPorIp.get(ip) || []).filter((tiempo) => instante - tiempo < ventanaMs);
    if (recientes.length >= maximo) {
      const esperaSegundos = Math.max(1, Math.ceil((ventanaMs - (instante - recientes[0])) / 1000));
      res.set("Retry-After", String(esperaSegundos));
      return res.status(429).json({ error: "Has enviado varias postulaciones. Inténtalo nuevamente más tarde." });
    }
    recientes.push(instante);
    enviosPorIp.set(ip, recientes);

    if (enviosPorIp.size > 1000) {
      for (const [clave, tiempos] of enviosPorIp) {
        const vigentes = tiempos.filter((tiempo) => instante - tiempo < ventanaMs);
        if (vigentes.length) enviosPorIp.set(clave, vigentes);
        else enviosPorIp.delete(clave);
      }
    }
    return next();
  };
}

function esErrorDrive(error) {
  return error instanceof GoogleDriveError || error?.name === "GoogleDriveError";
}

function crearRouterPostulaciones(dependencias = {}) {
  const db = dependencias.pool || pool;
  const subir = dependencias.subirArchivo || subirArchivo;
  const eliminar = dependencias.eliminarArchivo || eliminarArchivo;
  const descargar = dependencias.descargarArchivo || descargarArchivo;
  const autenticar = dependencias.authenticateToken || authenticateToken;
  const autorizarRol = dependencias.requireRole || requireRole;
  const generarUuid = dependencias.randomUUID || crypto.randomUUID;
  const limitar = dependencias.limitador || crearLimitadorPostulaciones();
  const proteger = [autenticar, autorizarRol(...ROLES_GESTION)];
  const router = express.Router();
  const cargaCv = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_CV_BYTES,
      files: 1,
      fields: 3,
      parts: 4,
      fieldSize: 64 * 1024,
    },
  }).single("cv");

  function recibirCv(req, res, next) {
    cargaCv(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({ error: "El CV no puede superar los 10 MB." });
        }
        if (error.code === "LIMIT_UNEXPECTED_FILE") {
          return res.status(400).json({ error: "Envía un único CV en el campo llamado cv." });
        }
        return res.status(400).json({ error: "El formulario multipart de la postulación no es válido." });
      }
      console.error("Error procesando el CV multipart:", error);
      return res.status(400).json({ error: "No se pudo procesar el archivo CV." });
    });
  }

  router.post("/oferta/:id", limitar, recibirCv, async (req, res) => {
    const ofertaId = idEnteroValido(req.params.id);
    if (!ofertaId) return res.status(400).json({ error: "ID de oferta inválido." });

    const { datos, error } = prepararPostulante(req.body);
    if (error) return res.status(400).json({ error });
    const archivoValidado = validarArchivoCv(req.file);
    if (archivoValidado.error) {
      return res.status(archivoValidado.status).json({ error: archivoValidado.error });
    }

    let client;
    let transaccionActiva = false;
    let archivoSubido = null;
    try {
      client = await db.connect();
      await client.query("BEGIN");
      transaccionActiva = true;

      const oferta = await client.query(
        "SELECT id FROM ofertas WHERE id = $1 AND publicada = TRUE",
        [ofertaId]
      );
      if (!oferta.rows[0]) {
        await client.query("ROLLBACK");
        transaccionActiva = false;
        return res.status(404).json({ error: "La oferta no existe o no está publicada." });
      }

      const creada = await client.query(
        `INSERT INTO postulaciones (oferta_id, nombre, correo, telefono)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [ofertaId, datos.nombre, datos.correo, datos.telefono]
      );
      const postulacionId = creada.rows[0].id;
      const nombreArchivo = `CV_Postulacion_${postulacionId}_${generarUuid()}.${archivoValidado.extension}`;

      archivoSubido = await subir({
        carpeta: "cvs",
        nombre: nombreArchivo,
        tipoContenido: archivoValidado.tipoContenido,
        contenido: req.file.buffer,
        candidatoId: postulacionId,
        candidatoNombre: datos.nombre,
      });

      const actualizada = await client.query(
        `UPDATE postulaciones SET
           drive_item_id = $1,
           storage_provider = 'google_drive',
           nombre_archivo = $2,
           web_url = $3,
           tipo_contenido = $4,
           tamano_bytes = $5,
           actualizado_en = NOW()
         WHERE id = $6
         RETURNING id, oferta_id, nombre, correo, telefono, estado, creado_en, actualizado_en`,
        [
          archivoSubido.id,
          archivoSubido.name || nombreArchivo,
          archivoSubido.webUrl,
          archivoValidado.tipoContenido,
          req.file.buffer.length,
          postulacionId,
        ]
      );
      if (!actualizada.rows[0]) {
        throw new Error("La postulación desapareció antes de guardar los metadatos del CV.");
      }

      await client.query("COMMIT");
      transaccionActiva = false;
      return res.status(201).json(actualizada.rows[0]);
    } catch (errorGuardar) {
      if (client && transaccionActiva) {
        try {
          await client.query("ROLLBACK");
        } catch (errorRollback) {
          console.error("No se pudo revertir la postulación incompleta:", errorRollback);
        }
      }
      if (archivoSubido?.id) {
        try {
          await eliminar(archivoSubido.id);
        } catch (errorLimpieza) {
          console.error("No se pudo limpiar el CV huérfano de Google Drive:", errorLimpieza);
        }
      }

      if (errorGuardar.code === "23505") {
        return res.status(409).json({ error: "Ya existe una postulación con este correo para la oferta." });
      }
      if (esErrorDrive(errorGuardar)) {
        return res.status(errorGuardar.status || 502).json({ error: errorGuardar.message });
      }
      console.error("Error creando postulación y guardando su CV:", errorGuardar);
      return res.status(500).json({ error: "No se pudo registrar la postulación. No se dejó un CV incompleto." });
    } finally {
      client?.release();
    }
  });

  router.use(...proteger);

  router.get("/", async (_req, res) => {
    try {
      const resultado = await db.query(
        `SELECT p.*, o.cargo, o.categoria
         FROM postulaciones p
         JOIN ofertas o ON o.id = p.oferta_id
         ORDER BY p.creado_en DESC, p.id DESC`
      );
      return res.json(resultado.rows);
    } catch (error) {
      console.error("Error consultando postulaciones:", error);
      return res.status(500).json({ error: "No se pudieron consultar las postulaciones." });
    }
  });

  router.get("/:id/cv", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    try {
      const resultado = await db.query(
        `SELECT id, drive_item_id, storage_provider, nombre_archivo, tipo_contenido, tamano_bytes
         FROM postulaciones WHERE id = $1`,
        [id]
      );
      const postulacion = resultado.rows[0];
      if (!postulacion) return res.status(404).json({ error: "Postulación no encontrada." });
      if (!postulacion.drive_item_id || postulacion.storage_provider !== "google_drive") {
        return res.status(409).json({ error: "El CV privado no está disponible en Google Drive." });
      }

      const contenido = await descargar(postulacion.drive_item_id);
      const buffer = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido);
      const extension = postulacion.nombre_archivo?.split(".").pop() || "pdf";
      const nombre = String(postulacion.nombre_archivo || `CV_Postulacion_${id}.${extension}`)
        .replace(/[\r\n"\\/]/g, "_");
      res.attachment(nombre);
      res.set("Content-Type", postulacion.tipo_contenido || "application/octet-stream");
      res.set("Content-Length", String(buffer.length));
      return res.send(buffer);
    } catch (error) {
      if (esErrorDrive(error)) return res.status(error.status || 502).json({ error: error.message });
      console.error("Error descargando CV privado:", error);
      return res.status(500).json({ error: "No se pudo descargar el CV privado." });
    }
  });

  router.get("/:id", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    try {
      const resultado = await db.query(
        `SELECT p.*, o.cargo, o.categoria
         FROM postulaciones p
         JOIN ofertas o ON o.id = p.oferta_id
         WHERE p.id = $1`,
        [id]
      );
      if (!resultado.rows[0]) return res.status(404).json({ error: "Postulación no encontrada." });
      return res.json(resultado.rows[0]);
    } catch (error) {
      console.error("Error consultando postulación:", error);
      return res.status(500).json({ error: "No se pudo consultar la postulación." });
    }
  });

  router.patch("/:id/estado", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    if (!req.body || !ESTADOS_POSTULACION.includes(req.body.estado)) {
      return res.status(400).json({
        error: `El estado debe ser uno de: ${ESTADOS_POSTULACION.join(", ")}.`,
      });
    }
    try {
      const resultado = await db.query(
        `UPDATE postulaciones SET estado = $1, actualizado_en = NOW()
         WHERE id = $2 RETURNING *`,
        [req.body.estado, id]
      );
      if (!resultado.rows[0]) return res.status(404).json({ error: "Postulación no encontrada." });
      return res.json(resultado.rows[0]);
    } catch (error) {
      if (error.code === "23514") return res.status(400).json({ error: "El estado de postulación no es válido." });
      console.error("Error actualizando estado de postulación:", error);
      return res.status(500).json({ error: "No se pudo actualizar el estado de la postulación." });
    }
  });

  return router;
}

const router = crearRouterPostulaciones();
module.exports = router;
module.exports.crearRouterPostulaciones = crearRouterPostulaciones;
module.exports.crearLimitadorPostulaciones = crearLimitadorPostulaciones;
module.exports.prepararPostulante = prepararPostulante;
module.exports.validarArchivoCv = validarArchivoCv;
module.exports.contenidoCvValido = contenidoCvValido;
module.exports.ESTADOS_POSTULACION = ESTADOS_POSTULACION;
module.exports.MAX_CV_BYTES = MAX_CV_BYTES;
module.exports.MIME_CV = { MIME_PDF, MIME_DOC, MIME_DOCX };
module.exports.ROLES_GESTION = ROLES_GESTION;
