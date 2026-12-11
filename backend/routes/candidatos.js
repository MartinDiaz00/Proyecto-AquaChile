const express = require("express");
const router = express.Router();
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { sanearTexto, excedeLargo, mensajeExcedeLargo, esCorreoValido } = require("../utils/texto");
const { eliminarArchivo, GoogleDriveError } = require("../services/googleDrive");
const { normalizarRut, esTelefonoChileValido } = require("../utils/validaciones");

const EDITORES = ["Administrador académico", "Analista de Reclutamiento"];
const LECTORES_EXPEDIENTE = [...EDITORES, "Profesional Evaluador", "Jefatura o contraparte simulada"];

// Largos según neon/02_tablas_principales.sql y neon/05_datos_cv_candidatos.sql.
const LARGOS = {
  nombre: 150,
  correo: 255,
  telefono: 50,
  rut: 12,
  cargo_postulado: 150,
  familia_cargo: 100,
  perfil_profesional: 2000,
  educacion: 4000,
  habilidades: 3000,
};

/**
 * Sanea y valida los datos de un candidato.
 * @returns {{ datos: object, error: string|null }}
 */
function prepararCandidato(body) {
  const campos = [
    { nombre: "nombre", etiqueta: "el nombre", requerido: true, max: LARGOS.nombre },
    { nombre: "correo", etiqueta: "el correo", requerido: true, max: LARGOS.correo },
    { nombre: "telefono", etiqueta: "el teléfono", requerido: false, max: LARGOS.telefono },
    { nombre: "rut", etiqueta: "el RUT", requerido: false, max: LARGOS.rut },
    { nombre: "cargo_postulado", etiqueta: "el cargo", requerido: true, max: LARGOS.cargo_postulado },
    { nombre: "familia_cargo", etiqueta: "la familia de cargo", requerido: true, max: LARGOS.familia_cargo },
    { nombre: "perfil_profesional", etiqueta: "el perfil profesional", requerido: false, max: LARGOS.perfil_profesional },
    { nombre: "educacion", etiqueta: "la educación", requerido: false, max: LARGOS.educacion },
    { nombre: "habilidades", etiqueta: "las habilidades", requerido: false, max: LARGOS.habilidades },
  ];

  const datos = {};
  for (const campo of campos) {
    const { valor, error } = sanearTexto(body[campo.nombre], {
      campo: campo.etiqueta,
      requerido: campo.requerido,
    });
    if (error) return { datos: null, error };
    if (valor !== null && excedeLargo(valor, campo.max, campo.etiqueta)) {
      return { datos: null, error: mensajeExcedeLargo(campo.etiqueta, campo.max) };
    }
    datos[campo.nombre] = valor;
  }

  datos.perfil_profesional = datos.perfil_profesional || "";
  datos.educacion = datos.educacion || "";
  datos.habilidades = datos.habilidades || "";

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

  return { datos, error: null };
}

router.use(authenticateToken);

// Perfil 360: reúne postulaciones, solicitudes, agenda, evaluación,
// documentos, historial y notificaciones asociados a un candidato.
router.get("/:id/expediente", requireRole(...LECTORES_EXPEDIENTE), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "ID inválido." });
  }
  try {
    const encontrado = await pool.query("SELECT * FROM candidatos WHERE id = $1", [id]);
    const candidato = encontrado.rows[0];
    if (!candidato) {
      return res.status(404).json({ error: "Candidato no encontrado." });
    }
    const correo = String(candidato.correo || "").trim().toLowerCase();

    const postulaciones = await pool.query(
      `SELECT p.id, p.codigo, p.carpeta_nombre, p.estado, p.nombre, p.correo, p.telefono,
              p.candidato_id, p.oferta_id, p.creado_en, p.actualizado_en,
              o.cargo AS oferta_cargo, o.categoria AS oferta_categoria
       FROM postulaciones p
       JOIN ofertas o ON o.id = p.oferta_id
       WHERE p.candidato_id = $1 OR ($2 <> '' AND LOWER(BTRIM(p.correo)) = $2)
       ORDER BY p.creado_en DESC, p.id DESC`,
      [id, correo]
    );
    const solicitudes = await pool.query(
      "SELECT * FROM solicitudes WHERE candidato_id = $1 ORDER BY fecha_solicitud DESC, id DESC",
      [id]
    );
    const eventos = await pool.query(
      "SELECT * FROM eventos_calendario WHERE candidato_id = $1 ORDER BY inicio DESC",
      [id]
    );
    const evaluaciones = await pool.query(
      `SELECT e.*
       FROM evaluaciones e
       JOIN solicitudes s ON s.id = e.solicitud_id
       WHERE s.candidato_id = $1
       ORDER BY e.fecha_evaluacion DESC`,
      [id]
    );
    const documentosCandidato = await pool.query(
      `SELECT id, candidato_id, drive_item_id, nombre_archivo, web_url, tipo_contenido,
              tamano_bytes, storage_provider, creado_en
       FROM archivos_candidato
       WHERE candidato_id = $1
       ORDER BY creado_en DESC, id DESC`,
      [id]
    );
    const documentosPostulacion = await pool.query(
      `SELECT d.id, d.postulacion_id, d.tipo, d.nombre_archivo, d.tipo_contenido, d.tamano_bytes, d.creado_en, p.codigo
       FROM documentos_postulacion d
       JOIN postulaciones p ON p.id = d.postulacion_id
       WHERE p.candidato_id = $1 OR ($2 <> '' AND LOWER(BTRIM(p.correo)) = $2)
       ORDER BY d.creado_en DESC, d.id DESC`,
      [id, correo]
    );
    const historial = await pool.query(
      `SELECT h.id, h.entidad_tipo, h.entidad_id, h.estado_anterior, h.estado_nuevo, h.tipo,
              h.motivo, h.usuario_id, u.nombre AS usuario_nombre, h.creado_en
       FROM historial_estados h
       LEFT JOIN usuarios_sistema u ON u.id = h.usuario_id
       WHERE (h.entidad_tipo = 'solicitud' AND h.entidad_id IN (SELECT id::text FROM solicitudes WHERE candidato_id = $1))
          OR (h.entidad_tipo = 'postulacion' AND h.entidad_id IN (
                SELECT p2.id::text FROM postulaciones p2
                WHERE p2.candidato_id = $1 OR ($2 <> '' AND LOWER(BTRIM(p2.correo)) = $2)))
       ORDER BY h.creado_en DESC, h.id DESC`,
      [id, correo]
    );
    const notificaciones = await pool.query(
      `SELECT id, evento, destinatario, entidad_tipo, entidad_id, asunto, estado, leida_en, creado_en
       FROM notificaciones
       WHERE ($3 <> '' AND LOWER(destinatario) = $3)
          OR (entidad_tipo = 'solicitud' AND entidad_id IN (SELECT id::text FROM solicitudes WHERE candidato_id = $1))
          OR (entidad_tipo = 'postulacion' AND entidad_id IN (
                SELECT p3.id::text FROM postulaciones p3
                WHERE p3.candidato_id = $1 OR ($2 <> '' AND LOWER(BTRIM(p3.correo)) = $2)))
       ORDER BY creado_en DESC, id DESC
       LIMIT 50`,
      [id, correo, correo]
    );

    return res.json({
      candidato,
      postulaciones: postulaciones.rows,
      solicitudes: solicitudes.rows,
      eventos: eventos.rows,
      evaluaciones: evaluaciones.rows,
      documentos: {
        candidato: documentosCandidato.rows,
        postulacion: documentosPostulacion.rows,
      },
      historial: historial.rows,
      notificaciones: notificaciones.rows,
    });
  } catch (error) {
    console.error("Error consultando expediente del candidato:", error);
    return res.status(500).json({ error: "No se pudo cargar el expediente del candidato." });
  }
});

router.get("/", async (_req, res) => {
  try {
    const resultado = await pool.query("SELECT * FROM candidatos ORDER BY id");
    res.json(resultado.rows);
  } catch (error) {
    console.error("Error consultando candidatos:", error);
    res.status(500).json({ error: "No se pudieron consultar los candidatos." });
  }
});

router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "ID inválido." });
  }
  try {
    const resultado = await pool.query("SELECT * FROM candidatos WHERE id = $1", [id]);
    if (!resultado.rows[0]) {
      return res.status(404).json({ error: "Candidato no encontrado." });
    }
    res.json(resultado.rows[0]);
  } catch (error) {
    console.error("Error consultando candidato:", error);
    res.status(500).json({ error: "No se pudo consultar el candidato." });
  }
});

router.post("/", requireRole(...EDITORES), async (req, res) => {
  const { datos, error } = prepararCandidato(req.body);
  if (error) return res.status(400).json({ error });

  try {
    const resultado = await pool.query(
      `INSERT INTO candidatos
         (nombre, correo, email, telefono, rut, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades)
       VALUES ($1, $2, $2, $3, $9, $4, $5, $6, $7, $8) RETURNING *`,
      [
        datos.nombre,
        datos.correo,
        datos.telefono,
        datos.cargo_postulado,
        datos.familia_cargo,
        datos.perfil_profesional,
        datos.educacion,
        datos.habilidades,
        datos.rut || null,
      ]
    );
    res.status(201).json(resultado.rows[0]);
  } catch (error) {
    console.error("Error creando candidato:", error);
    res.status(500).json({ error: "No se pudo guardar el candidato." });
  }
});

router.put("/:id", requireRole(...EDITORES), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "ID inválido." });

  const { datos, error } = prepararCandidato(req.body);
  if (error) return res.status(400).json({ error });

  try {
    const existe = await pool.query("SELECT id FROM candidatos WHERE id = $1", [id]);
    if (!existe.rows[0]) {
      return res.status(404).json({ error: "Candidato no encontrado." });
    }

    // Intentar actualizar con actualizado_en (si la columna existe)
    try {
      const resultado = await pool.query(
        `UPDATE candidatos
         SET nombre = $1, correo = $2, email = $2, telefono = $3, rut = $10, cargo_postulado = $4, familia_cargo = $5,
             perfil_profesional = $6, educacion = $7, habilidades = $8,
             actualizado_en = NOW()
         WHERE id = $9 RETURNING *`,
        [
          datos.nombre,
          datos.correo,
          datos.telefono,
          datos.cargo_postulado,
          datos.familia_cargo,
          datos.perfil_profesional,
          datos.educacion,
          datos.habilidades,
          id,
          datos.rut || null,
        ]
      );
      res.json(resultado.rows[0]);
    } catch (updateError) {
      // Si falla por columna actualizado_en inexistente, reintentar sin ella
      if (updateError.code === "42703" || updateError.message.includes("actualizado_en")) {
        const resultado = await pool.query(
          `UPDATE candidatos
           SET nombre = $1, correo = $2, email = $2, telefono = $3, rut = $10, cargo_postulado = $4, familia_cargo = $5,
               perfil_profesional = $6, educacion = $7, habilidades = $8
           WHERE id = $9 RETURNING *`,
          [
            datos.nombre,
            datos.correo,
            datos.telefono,
            datos.cargo_postulado,
            datos.familia_cargo,
            datos.perfil_profesional,
            datos.educacion,
            datos.habilidades,
            id,
            datos.rut || null,
          ]
        );
        res.json(resultado.rows[0]);
      } else {
        throw updateError;
      }
    }
  } catch (error) {
    console.error("Error actualizando candidato:", error);
    res.status(500).json({ error: "No se pudo actualizar el candidato. Verifica que la tabla candidatos exista en Neon." });
  }
});

router.delete("/:id", requireRole("Administrador académico"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "ID inválido." });

  try {
    const existe = await pool.query("SELECT id FROM candidatos WHERE id = $1", [id]);
    if (!existe.rows[0]) {
      return res.status(404).json({ error: "Candidato no encontrado." });
    }

    // Verificar que no tenga solicitudes asociadas
    const solicitudes = await pool.query("SELECT id FROM solicitudes WHERE candidato_id = $1 LIMIT 1", [id]);
    if (solicitudes.rows.length > 0) {
      return res.status(400).json({
        error: "No se puede eliminar: el candidato tiene solicitudes de evaluación asociadas. Primero elimina esas solicitudes o edita al candidato en su lugar."
      });
    }

    const archivos = await pool.query(
      "SELECT id, drive_item_id, storage_provider FROM archivos_candidato WHERE candidato_id = $1",
      [id]
    );
    const archivosLegados = archivos.rows.filter((archivo) => archivo.storage_provider !== "google_drive");
    if (archivosLegados.length > 0) {
      return res.status(409).json({
        error: "El candidato tiene CV antiguos en OneDrive. Elimínalos allí y quita sus referencias desde la aplicación antes de borrar al candidato.",
      });
    }
    for (const archivo of archivos.rows) {
      await eliminarArchivo(archivo.drive_item_id);
    }

    // Las postulaciones son registros independientes: se desvinculan del
    // candidato (la FK es ON DELETE RESTRICT) en vez de bloquear el borrado.
    await pool.query("UPDATE postulaciones SET candidato_id = NULL WHERE candidato_id = $1", [id]);

    await pool.query("DELETE FROM candidatos WHERE id = $1", [id]);
    res.json({ mensaje: "Candidato eliminado correctamente.", id });
  } catch (error) {
    console.error("Error eliminando candidato:", error);
    if (error instanceof GoogleDriveError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.code === "23503") {
      return res.status(409).json({
        error: "No se puede eliminar: el candidato tiene registros asociados en otras secciones. Revísalos antes de borrarlo.",
      });
    }
    res.status(500).json({ error: "No se pudo eliminar el candidato." });
  }
});

module.exports = router;
