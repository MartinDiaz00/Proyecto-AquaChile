const express = require("express");
const router = express.Router();
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { sanearTexto, excedeLargo, mensajeExcedeLargo, esFechaValida } = require("../utils/texto");
const { cambiarEstadoConHistorial, listarHistorial } = require("../services/historialEstados");
const { notificarEventoProceso } = require("../services/notificaciones");

const CREADORES = ["Administrador académico", "Analista de Reclutamiento"];
const GESTORES = ["Administrador académico", "Profesional Evaluador"];

// Largos según el esquema (neon/02_tablas_principales.sql).
const LARGOS = {
  cargo: 150,
  familia_cargo: 100,
  responsable: 150,
  origen_candidato: 50,
  unidad: 150,
  ceco: 100,
};

router.use(authenticateToken);

router.get("/", async (_req, res) => {
  try {
    const resultado = await pool.query("SELECT * FROM solicitudes ORDER BY id DESC");
    res.json(resultado.rows);
  } catch (error) {
    console.error("Error consultando solicitudes:", error);
    res.status(500).json({ error: "No se pudieron consultar las solicitudes." });
  }
});

router.post("/", requireRole(...CREADORES), async (req, res) => {
  const {
    candidato_id, fecha_solicitud, fecha_limite, evaluador_id, requiere_referencias, ceco,
    cv_adjunto, descriptor_adjunto, es_referido,
  } = req.body;

  const candidatoId = Number(candidato_id);
  if (!Number.isInteger(candidatoId) || candidatoId < 1) {
    return res.status(400).json({ error: "Candidato inválido." });
  }

  // Saneo de los textos (evita guardar tildes/Ñ corruptos o mojibake).
  const campos = [
    { nombre: "cargo", etiqueta: "el cargo", requerido: true, max: LARGOS.cargo },
    { nombre: "familia_cargo", etiqueta: "la familia de cargo", requerido: true, max: LARGOS.familia_cargo },
    { nombre: "responsable", etiqueta: "el responsable", requerido: true, max: LARGOS.responsable },
    { nombre: "origen_candidato", etiqueta: "el origen del candidato", requerido: false, max: LARGOS.origen_candidato },
    { nombre: "unidad", etiqueta: "la unidad", requerido: false, max: LARGOS.unidad },
    { nombre: "ceco", etiqueta: "el centro de costos", requerido: false, max: LARGOS.ceco },
    { nombre: "aspectos_indagar", etiqueta: "los aspectos a indagar", requerido: false, max: 5000 },
  ];

  const datos = {};
  for (const campo of campos) {
    const { valor, error } = sanearTexto(req.body[campo.nombre], {
      campo: campo.etiqueta,
      requerido: campo.requerido,
    });
    if (error) return res.status(400).json({ error });
    if (valor !== null && excedeLargo(valor, campo.max, campo.etiqueta)) {
      return res.status(400).json({ error: mensajeExcedeLargo(campo.etiqueta, campo.max) });
    }
    datos[campo.nombre] = valor;
  }

  if (!esFechaValida(fecha_solicitud)) {
    return res.status(400).json({ error: "La fecha de solicitud no es válida." });
  }
  const fechaLimite = fecha_limite === undefined || fecha_limite === null || fecha_limite === "" ? null : fecha_limite;
  if (fechaLimite !== null && !esFechaValida(fechaLimite)) {
    return res.status(400).json({ error: "La fecha límite no es válida." });
  }
  let evaluadorId = null;
  if (evaluador_id !== undefined && evaluador_id !== null && evaluador_id !== "") {
    evaluadorId = Number(evaluador_id);
    if (!Number.isInteger(evaluadorId) || evaluadorId < 1) {
      return res.status(400).json({ error: "El evaluador seleccionado no es válido." });
    }
  }

  try {
    const candidato = await pool.query("SELECT id FROM candidatos WHERE id = $1", [candidatoId]);
    if (!candidato.rows[0]) {
      return res.status(400).json({ error: "El candidato seleccionado no existe." });
    }

    let evaluador = null;
    if (evaluadorId) {
      const encontrado = await pool.query(
        "SELECT id, email FROM usuarios_sistema WHERE id = $1 AND activo IS TRUE",
        [evaluadorId]
      );
      evaluador = encontrado.rows[0] || null;
      if (!evaluador) {
        return res.status(400).json({ error: "El evaluador seleccionado no existe." });
      }
    }

    const resultado = await pool.query(
      `INSERT INTO solicitudes
         (candidato_id, cargo, familia_cargo, fecha_solicitud, estado, responsable, observaciones,
          origen_candidato, unidad, requiere_referencias, ceco, cv_adjunto, descriptor_adjunto, aspectos_indagar, es_referido,
          fecha_limite, evaluador_id)
       VALUES ($1, $2, $3, $4, 'Pendiente', $5, '', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING *`,
      [candidatoId, datos.cargo, datos.familia_cargo, fecha_solicitud,
       datos.responsable, datos.origen_candidato, datos.unidad,
       Boolean(requiere_referencias), datos.ceco, Boolean(cv_adjunto),
       Boolean(descriptor_adjunto), datos.aspectos_indagar, Boolean(es_referido),
       fechaLimite, evaluadorId]
    );
    const creada = resultado.rows[0];

    // Aviso de creación/asignación sin bloquear la respuesta HTTP.
    Promise.resolve()
      .then(() => notificarEventoProceso({
        db: pool,
        evento: evaluador ? "solicitud_asignada" : "solicitud_creada",
        destinatario: evaluador?.email || process.env.RESEND_TO_EMAIL,
        entidadTipo: "solicitud",
        entidadId: creada.id,
        asunto: `AquaChile · Solicitud de evaluación #${creada.id}`,
        titulo: evaluador ? "Solicitud asignada" : "Nueva solicitud de evaluación",
        descripcion: "Se registró una nueva solicitud de evaluación psicolaboral.",
        detalles: [
          { etiqueta: "Solicitud", valor: `#${creada.id}` },
          { etiqueta: "Cargo", valor: datos.cargo },
          { etiqueta: "Responsable", valor: datos.responsable },
          { etiqueta: "Fecha límite", valor: fechaLimite || "Sin fecha límite" },
        ],
      }))
      .catch((error) => console.error("No se pudo notificar la solicitud creada:", error.message));

    res.status(201).json(creada);
  } catch (error) {
    console.error("Error creando solicitud:", error);
    res.status(500).json({ error: "No se pudo guardar la solicitud." });
  }
});

router.get("/:id/historial", async (req, res) => {
  try {
    const historial = await listarHistorial({ db: pool, entidadTipo: "solicitud", entidadId: req.params.id });
    return res.json(historial);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error("Error consultando historial de estados:", error);
    return res.status(500).json({ error: "No se pudo consultar el historial." });
  }
});

router.patch("/:id/estado", requireRole(...GESTORES), async (req, res) => {
  const estadoNuevo = req.body?.estado_nuevo ?? req.body?.estado;
  const motivo = req.body?.motivo;
  try {
    const { registro, historial } = await cambiarEstadoConHistorial({
      db: pool,
      entidadTipo: "solicitud",
      entidadId: req.params.id,
      estadoNuevo,
      motivo,
      usuarioId: req.user?.id || null,
    });
    // Se mantiene el estado en la raíz para compatibilidad con la interfaz existente.
    return res.json({ ...registro, historial });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error("Error actualizando estado con historial:", error);
    return res.status(500).json({ error: "No se pudo actualizar el estado." });
  }
});

router.delete("/:id", requireRole(...CREADORES), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "ID de solicitud inválido." });
  }
  try {
    const encontrada = await pool.query("SELECT id, cargo FROM solicitudes WHERE id = $1", [id]);
    if (!encontrada.rows[0]) {
      return res.status(404).json({ error: "Solicitud no encontrada." });
    }
    const conEvaluacion = await pool.query(
      "SELECT id FROM evaluaciones WHERE solicitud_id = $1 LIMIT 1",
      [id]
    );
    if (conEvaluacion.rows[0]) {
      return res.status(409).json({
        error: "No se puede eliminar: la solicitud tiene una evaluación registrada. Elimínala desde la evaluación o ciérrala en su lugar.",
      });
    }
    await pool.query("DELETE FROM solicitudes WHERE id = $1", [id]);

    // Aviso al equipo sin bloquear la respuesta; el historial de estados se conserva como auditoría.
    Promise.resolve()
      .then(() => notificarEventoProceso({
        db: pool,
        evento: "solicitud_eliminada",
        destinatario: process.env.RESEND_TO_EMAIL,
        entidadTipo: "solicitud",
        entidadId: id,
        asunto: `Solicitud eliminada #${id} — AquaChile`,
        titulo: "Solicitud eliminada",
        descripcion: "Se eliminó una solicitud de evaluación que no tenía evaluación registrada.",
        detalles: [
          { etiqueta: "Solicitud", valor: `#${id}` },
          { etiqueta: "Cargo", valor: encontrada.rows[0].cargo || "" },
        ],
      }))
      .catch((error) => console.error("No se pudo notificar la eliminación de solicitud:", error.message));

    return res.json({ mensaje: "Solicitud eliminada correctamente.", id });
  } catch (error) {
    console.error("Error eliminando solicitud:", error);
    return res.status(500).json({ error: "No se pudo eliminar la solicitud." });
  }
});

module.exports = router;
