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
const { esTelefonoChileValido, normalizarRut } = require("../utils/validaciones");
const ESTADOS_POSTULACION = require("../domain/estados").estados("postulacion");
const { cambiarEstadoConHistorial, listarHistorial } = require("../services/historialEstados");
const { notificarEventoProceso } = require("../services/notificaciones");

const TIPOS_DOCUMENTO = ["informe_psicolaboral", "transcripcion", "otro"];
const MIME_TXT = "text/plain";

const ROLES_GESTION = ["Administrador académico", "Analista de Reclutamiento"];
const MAX_CV_BYTES = 10 * 1024 * 1024;
const MIME_PDF = "application/pdf";
const MIME_DOC = "application/msword";
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const FORMATOS_CV = new Map([
  [MIME_PDF, "pdf"],
  [MIME_DOC, "doc"],
  [MIME_DOCX, "docx"],
]);
const EXTENSIONES_DOCUMENTO = new Map([
  [MIME_PDF, "pdf"],
  [MIME_DOC, "doc"],
  [MIME_DOCX, "docx"],
  [MIME_TXT, "txt"],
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

function validarDocumentoCarpeta(archivo) {
  if (!archivo || !Buffer.isBuffer(archivo.buffer) || archivo.buffer.length === 0) {
    return { status: 400, error: "Selecciona un documento válido (PDF, DOC, DOCX o TXT)." };
  }
  if (archivo.buffer.length > MAX_CV_BYTES) {
    return { status: 413, error: "El documento no puede superar los 10 MB." };
  }
  const tipoContenido = String(archivo.mimetype || "").split(";")[0].trim().toLowerCase();
  const extension = EXTENSIONES_DOCUMENTO.get(tipoContenido);
  if (!extension) {
    return { status: 415, error: "El documento debe ser PDF, DOC, DOCX o TXT." };
  }
  const nombreOriginal = String(archivo.originalname || "").toLowerCase();
  if (!nombreOriginal.endsWith(`.${extension}`)) {
    return { status: 400, error: "La extensión del archivo no coincide con su formato." };
  }
  if (tipoContenido === MIME_TXT) {
    if (archivo.buffer.includes(0)) {
      return { status: 415, error: "El contenido real del archivo no coincide con un TXT válido." };
    }
  } else if (!contenidoCvValido(archivo.buffer, tipoContenido)) {
    return { status: 415, error: "El contenido real del archivo no coincide con su formato declarado." };
  }
  return { tipoContenido, extension, error: null };
}

function codigoPostulacion(id) {
  const texto = String(id);
  if (/^\d+$/.test(texto)) return `POST-${texto.padStart(6, "0")}`;
  return `POST-${texto.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

const EXPRESION_CODIGO_SQL = `(CASE WHEN id::text ~ '^[0-9]+$' THEN 'POST-' || lpad(id::text, 6, '0') ELSE 'POST-' || upper(substr(replace(id::text, '-', ''), 1, 12)) END)`;

function prepararPostulante(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { datos: null, error: "Los datos de la postulación no son válidos." };
  }
  const definiciones = [
    { nombre: "nombre", etiqueta: "el nombre", maximo: 150 },
    { nombre: "correo", etiqueta: "el correo", maximo: 255 },
    { nombre: "telefono", etiqueta: "el teléfono", maximo: 50, requerido: false },
    { nombre: "rut", etiqueta: "el RUT", maximo: 12, requerido: false },
    { nombre: "perfil_profesional", etiqueta: "el perfil profesional", maximo: 2000, requerido: false },
    { nombre: "educacion", etiqueta: "la educación", maximo: 4000, requerido: false },
    { nombre: "habilidades", etiqueta: "las habilidades", maximo: 3000, requerido: false },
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
    if (resultado.valor && resultado.valor.length > definicion.maximo) {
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
  if (datos.telefono && !esTelefonoChileValido(datos.telefono)) {
    return { datos: null, error: "El teléfono debe tener formato +56 (ej: +56 9 1234 5678)." };
  }
  if (datos.rut) {
    const rutNormalizado = normalizarRut(datos.rut);
    if (!rutNormalizado) {
      return { datos: null, error: "El RUT no tiene un formato válido (ej: 12345678-5)." };
    }
    datos.rut = rutNormalizado;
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
  const notificar = dependencias.notificar || ((datos) => notificarEventoProceso({ db, ...datos }));
  const notificarEstado = dependencias.notificarEstado || null;
  const limitar = dependencias.limitador || crearLimitadorPostulaciones();
  const proteger = [autenticar, autorizarRol(...ROLES_GESTION)];
  const router = express.Router();
  const cargaCv = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_CV_BYTES,
      files: 1,
      fields: 10,
      parts: 12,
      fieldSize: 64 * 1024,
    },
  }).single("cv");

  const cargaDocumento = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_CV_BYTES,
      files: 1,
      fields: 1,
      parts: 2,
      fieldSize: 64 * 1024,
    },
  }).single("archivo");

  function recibirDocumento(req, res, next) {
    cargaDocumento(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "El documento no puede superar los 10 MB." });
        if (error.code === "LIMIT_UNEXPECTED_FILE") return res.status(400).json({ error: "Envía un único documento en el campo llamado archivo." });
        return res.status(400).json({ error: "El formulario multipart del documento no es válido." });
      }
      console.error("Error procesando el documento multipart:", error);
      return res.status(400).json({ error: "No se pudo procesar el documento." });
    });
  }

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
        "SELECT id, cargo, categoria FROM ofertas WHERE id = $1 AND publicada = TRUE",
        [ofertaId]
      );
      const cargoOferta = oferta.rows[0]?.cargo || "la oferta seleccionada";
      const categoriaOferta = oferta.rows[0]?.categoria || "";
      if (!oferta.rows[0]) {
        await client.query("ROLLBACK");
        transaccionActiva = false;
        return res.status(404).json({ error: "La oferta no existe o no está publicada." });
      }

      // Perfil completo desde la postulación: se busca el candidato por correo
      // y, si no existe, se crea con los datos profesionales entregados y el
      // cargo/categoría de la oferta. Si ya existía, solo se completan los
      // campos profesionales que estaban vacíos.
      let candidatoId = null;
      const candidatoExistente = await client.query(
        "SELECT id FROM candidatos WHERE LOWER(BTRIM(correo)) = $1 ORDER BY id LIMIT 1",
        [datos.correo]
      );
      if (candidatoExistente.rows[0]) {
        candidatoId = candidatoExistente.rows[0].id;
        if (datos.perfil_profesional || datos.educacion || datos.habilidades) {
          await client.query(
            `UPDATE candidatos SET
               perfil_profesional = CASE WHEN BTRIM(COALESCE(perfil_profesional, '')) = '' THEN $2 ELSE perfil_profesional END,
               educacion = CASE WHEN BTRIM(COALESCE(educacion, '')) = '' THEN $3 ELSE educacion END,
               habilidades = CASE WHEN BTRIM(COALESCE(habilidades, '')) = '' THEN $4 ELSE habilidades END
             WHERE id = $1`,
            [candidatoId, datos.perfil_profesional, datos.educacion, datos.habilidades]
          );
        }
      } else {
        const creadoCandidato = await client.query(
          `INSERT INTO candidatos
             (nombre, correo, email, telefono, rut, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades)
           VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [
            datos.nombre, datos.correo, datos.telefono, datos.rut || null,
            cargoOferta, categoriaOferta, datos.perfil_profesional, datos.educacion, datos.habilidades,
          ]
        );
        candidatoId = creadoCandidato.rows[0].id;
      }

      const creada = await client.query(
        `INSERT INTO postulaciones (oferta_id, nombre, correo, telefono, candidato_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [ofertaId, datos.nombre, datos.correo, datos.telefono, candidatoId]
      );
      const postulacionId = creada.rows[0].id;
      const codigo = codigoPostulacion(postulacionId);
      const carpetaNombre = `${datos.nombre} (${codigo})`;
      const nombreArchivo = `CV_Postulacion_${postulacionId}_${generarUuid()}.${archivoValidado.extension}`;

      archivoSubido = await subir({
        carpeta: "cvs",
        nombre: nombreArchivo,
        tipoContenido: archivoValidado.tipoContenido,
        contenido: req.file.buffer,
        candidatoId: postulacionId,
        candidatoNombre: carpetaNombre,
      });

      const actualizada = await client.query(
        `UPDATE postulaciones SET
           drive_item_id = $1,
           storage_provider = 'google_drive',
           nombre_archivo = $2,
           web_url = $3,
           tipo_contenido = $4,
           tamano_bytes = $5,
           codigo = ${EXPRESION_CODIGO_SQL},
           carpeta_nombre = nombre || ' (' || ${EXPRESION_CODIGO_SQL} || ')',
           actualizado_en = NOW()
         WHERE id = $6
         RETURNING id, oferta_id, nombre, correo, telefono, candidato_id, estado, codigo, carpeta_nombre, creado_en, actualizado_en`,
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

      const respuestaPostulacion = {
        ...actualizada.rows[0],
        candidato_id: actualizada.rows[0].candidato_id ?? candidatoId,
        codigo: actualizada.rows[0].codigo || codigo,
        carpeta_nombre: actualizada.rows[0].carpeta_nombre || carpetaNombre,
      };

      // Confirmación al postulante y aviso al equipo, sin bloquear la respuesta.
      Promise.resolve()
        .then(async () => {
          await notificar({
            evento: "postulacion_recibida",
            destinatario: datos.correo,
            entidadTipo: "postulacion",
            entidadId: postulacionId,
            asunto: `Postulación recibida ${codigo} — ${cargoOferta} · AquaChile`,
            titulo: "¡Postulación recibida!",
            descripcion: `Recibimos tu postulación al cargo de ${cargoOferta}. Tu CV quedó almacenado de forma privada y será revisado por el equipo de reclutamiento. Te avisaremos cualquier actualización de tu proceso.`,
            detalles: [
              { etiqueta: "Código de postulación", valor: codigo },
              { etiqueta: "Cargo al que postulaste", valor: cargoOferta },
              { etiqueta: "Postulación", valor: `#${postulacionId}` },
            ],
          });
          await notificar({
            evento: "postulacion_recibida_equipo",
            destinatario: process.env.RESEND_TO_EMAIL,
            entidadTipo: "postulacion",
            entidadId: postulacionId,
            asunto: `Nueva persona postulante a ${cargoOferta} · ${codigo}`,
            titulo: "Nueva persona postulante",
            descripcion: `Una persona se postuló al cargo de ${cargoOferta}. Su CV quedó en la carpeta privada ${codigo} para revisión del equipo.`,
            detalles: [
              { etiqueta: "Código", valor: codigo },
              { etiqueta: "Postulación", valor: `#${postulacionId}` },
              { etiqueta: "Cargo", valor: cargoOferta },
            ],
          });
        })
        .catch((errorNotificacion) => console.error("No se pudo notificar la postulación recibida:", errorNotificacion.message));

      return res.status(201).json(respuestaPostulacion);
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

  router.patch("/:id/candidato", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    const candidatoCrudo = req.body?.candidato_id;
    let candidatoId = null;
    if (candidatoCrudo !== undefined && candidatoCrudo !== null && candidatoCrudo !== "") {
      candidatoId = Number(candidatoCrudo);
      if (!Number.isInteger(candidatoId) || candidatoId < 1) {
        return res.status(400).json({ error: "El candidato seleccionado no es válido." });
      }
    }
    try {
      const encontrada = await db.query("SELECT id FROM postulaciones WHERE id = $1", [id]);
      if (!encontrada.rows[0]) return res.status(404).json({ error: "Postulación no encontrada." });
      if (candidatoId) {
        const candidato = await db.query("SELECT id FROM candidatos WHERE id = $1", [candidatoId]);
        if (!candidato.rows[0]) {
          return res.status(400).json({ error: "El candidato seleccionado no existe." });
        }
      }
      const actualizada = await db.query(
        "UPDATE postulaciones SET candidato_id = $1, actualizado_en = NOW() WHERE id = $2 RETURNING id, codigo, candidato_id",
        [candidatoId, id]
      );
      return res.json(actualizada.rows[0]);
    } catch (error) {
      console.error("Error vinculando postulación con candidato:", error);
      return res.status(500).json({ error: "No se pudo vincular la postulación con el candidato." });
    }
  });

  router.get("/:id/carpeta", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    try {
      const resultado = await db.query(
        `SELECT p.id, p.codigo, p.carpeta_nombre, p.nombre, p.correo, p.telefono, p.estado,
                p.oferta_id, p.nombre_archivo, p.tipo_contenido, p.tamano_bytes, p.creado_en,
                o.cargo, o.categoria
         FROM postulaciones p
         JOIN ofertas o ON o.id = p.oferta_id
         WHERE p.id = $1`,
        [id]
      );
      const postulacion = resultado.rows[0];
      if (!postulacion) return res.status(404).json({ error: "Postulación no encontrada." });

      const documentosResultado = await db.query(
        `SELECT id, tipo, nombre_archivo, tipo_contenido, tamano_bytes, creado_en
         FROM documentos_postulacion
         WHERE postulacion_id = $1
         ORDER BY creado_en DESC, id DESC`,
        [id]
      );

      const documentos = [];
      if (postulacion.nombre_archivo) {
        documentos.push({
          id: null,
          tipo: "cv",
          nombre_archivo: postulacion.nombre_archivo,
          tipo_contenido: postulacion.tipo_contenido,
          tamano_bytes: postulacion.tamano_bytes,
          creado_en: postulacion.creado_en,
          descargar_url: `/postulaciones/${id}/cv`,
        });
      }
      for (const documento of documentosResultado.rows) {
        documentos.push({ ...documento, descargar_url: `/postulaciones/${id}/documentos/${documento.id}/descargar` });
      }

      return res.json({
        postulacion,
        codigo: postulacion.codigo || codigoPostulacion(postulacion.id),
        carpeta_nombre: postulacion.carpeta_nombre || `${postulacion.nombre} (${postulacion.codigo || codigoPostulacion(postulacion.id)})`,
        documentos,
      });
    } catch (error) {
      console.error("Error consultando carpeta de postulación:", error);
      return res.status(500).json({ error: "No se pudo consultar la carpeta de la postulación." });
    }
  });

  router.post("/:id/documentos", recibirDocumento, async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    const tipo = String(req.body?.tipo || "").trim().toLowerCase();
    if (!TIPOS_DOCUMENTO.includes(tipo)) {
      return res.status(400).json({ error: "El tipo de documento debe ser informe_psicolaboral, transcripcion u otro." });
    }
    const archivoValidado = validarDocumentoCarpeta(req.file);
    if (archivoValidado.error) {
      return res.status(archivoValidado.status).json({ error: archivoValidado.error });
    }

    let archivoSubido = null;
    try {
      const resultado = await db.query(
        "SELECT id, nombre, codigo, carpeta_nombre FROM postulaciones WHERE id = $1",
        [id]
      );
      const postulacion = resultado.rows[0];
      if (!postulacion) return res.status(404).json({ error: "Postulación no encontrada." });

      const codigo = postulacion.codigo || codigoPostulacion(postulacion.id);
      const carpetaNombre = postulacion.carpeta_nombre || `${postulacion.nombre} (${codigo})`;
      const nombreArchivo = `${tipo}_${postulacion.id}_${generarUuid()}.${archivoValidado.extension}`;

      archivoSubido = await subir({
        carpeta: "cvs",
        nombre: nombreArchivo,
        tipoContenido: archivoValidado.tipoContenido,
        contenido: req.file.buffer,
        candidatoId: postulacion.id,
        candidatoNombre: carpetaNombre,
      });

      const guardado = await db.query(
        `INSERT INTO documentos_postulacion
           (postulacion_id, tipo, drive_item_id, nombre_archivo, web_url, tipo_contenido, tamano_bytes, storage_provider, subido_por)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'google_drive', $8)
         RETURNING id, postulacion_id, tipo, nombre_archivo, tipo_contenido, tamano_bytes, creado_en`,
        [postulacion.id, tipo, archivoSubido.id, archivoSubido.name || nombreArchivo, archivoSubido.webUrl, archivoValidado.tipoContenido, req.file.buffer.length, req.user?.id || null]
      );
      return res.status(201).json(guardado.rows[0]);
    } catch (error) {
      if (archivoSubido?.id) {
        try { await eliminar(archivoSubido.id); } catch (errorLimpieza) {
          console.error("No se pudo limpiar el documento huérfano de Drive:", errorLimpieza.message);
        }
      }
      if (esErrorDrive(error)) return res.status(error.status || 502).json({ error: error.message });
      console.error("Error guardando documento de carpeta:", error);
      return res.status(500).json({ error: "No se pudo guardar el documento en la carpeta privada." });
    }
  });

  router.get("/:id/documentos/:documentoId/descargar", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    const documentoId = Number(req.params.documentoId);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    if (!Number.isInteger(documentoId) || documentoId < 1) return res.status(400).json({ error: "ID de documento inválido." });
    try {
      const resultado = await db.query(
        `SELECT d.drive_item_id, d.nombre_archivo, d.tipo_contenido
         FROM documentos_postulacion d
         JOIN postulaciones p ON p.id = d.postulacion_id
         WHERE d.id = $1 AND d.postulacion_id = $2`,
        [documentoId, id]
      );
      const documento = resultado.rows[0];
      if (!documento) return res.status(404).json({ error: "Documento no encontrado en esta carpeta." });
      const contenido = await descargar(documento.drive_item_id);
      const buffer = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido);
      const nombre = String(documento.nombre_archivo || `documento_${documentoId}`).replace(/[\r\n"\\/]/g, "_");
      res.attachment(nombre);
      res.set("Content-Type", documento.tipo_contenido || "application/octet-stream");
      res.set("Content-Length", String(buffer.length));
      return res.send(buffer);
    } catch (error) {
      if (esErrorDrive(error)) return res.status(error.status || 502).json({ error: error.message });
      console.error("Error descargando documento de carpeta:", error);
      return res.status(500).json({ error: "No se pudo descargar el documento." });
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

  router.get("/:id/historial", async (req, res) => {
    try {
      const historial = await listarHistorial({ db, entidadTipo: "postulacion", entidadId: req.params.id });
      return res.json(historial);
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      console.error("Error consultando historial de postulación:", error);
      return res.status(500).json({ error: "No se pudo consultar el historial." });
    }
  });

  router.patch("/:id/estado", async (req, res) => {
    const id = idPostulacionValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de postulación inválido." });
    const estadoNuevo = req.body?.estado_nuevo ?? req.body?.estado;
    let correoPersona = null;
    try {
      const encontrada = await db.query("SELECT correo FROM postulaciones WHERE id = $1", [id]);
      correoPersona = encontrada.rows[0]?.correo || null;
    } catch (_errorCorreo) {
      correoPersona = null;
    }
    try {
      const { registro, historial } = await cambiarEstadoConHistorial({
        db,
        entidadTipo: "postulacion",
        entidadId: id,
        estadoNuevo,
        motivo: req.body?.motivo,
        usuarioId: req.user?.id || null,
        correoPersona,
        ...(notificarEstado ? { notificar: notificarEstado } : {}),
      });
      return res.json({ ...registro, historial });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      if (error.code === "23514") return res.status(422).json({ error: "El estado de postulación no es válido." });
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
module.exports.validarDocumentoCarpeta = validarDocumentoCarpeta;
module.exports.codigoPostulacion = codigoPostulacion;
module.exports.TIPOS_DOCUMENTO = TIPOS_DOCUMENTO;
module.exports.contenidoCvValido = contenidoCvValido;
module.exports.ESTADOS_POSTULACION = ESTADOS_POSTULACION;
module.exports.MAX_CV_BYTES = MAX_CV_BYTES;
module.exports.MIME_CV = { MIME_PDF, MIME_DOC, MIME_DOCX };
module.exports.ROLES_GESTION = ROLES_GESTION;
