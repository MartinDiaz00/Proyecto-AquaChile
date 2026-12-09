const express = require("express");
const poolPorDefecto = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");

const ROLES_LECTORES = [
  "Administrador académico",
  "Analista de Reclutamiento",
  "Profesional Evaluador",
  "Jefatura o contraparte simulada",
];

function crearRouterNotificaciones(dependencias = {}) {
  const db = dependencias.pool || poolPorDefecto;
  const autenticar = dependencias.authenticateToken || authenticateToken;
  const autorizarRol = dependencias.requireRole || requireRole;
  const router = express.Router();

  router.use(autenticar);

  // Centro de notificaciones in-app: últimas notificaciones del proceso.
  router.get("/", autorizarRol(...ROLES_LECTORES), async (_req, res) => {
    try {
      const resultado = await db.query(
        `SELECT id, evento, destinatario, entidad_tipo, entidad_id, asunto, estado, leida_en, creado_en
         FROM notificaciones
         ORDER BY creado_en DESC, id DESC
         LIMIT 20`
      );
      return res.json(resultado.rows);
    } catch (error) {
      console.error("Error consultando notificaciones:", error);
      return res.status(500).json({ error: "No se pudieron consultar las notificaciones." });
    }
  });

  router.patch("/marcar-todas", autorizarRol(...ROLES_LECTORES), async (_req, res) => {
    try {
      const resultado = await db.query(
        "UPDATE notificaciones SET leida_en = NOW() WHERE leida_en IS NULL"
      );
      return res.json({ marcadas: resultado.rowCount ?? 0 });
    } catch (error) {
      console.error("Error marcando notificaciones como leídas:", error);
      return res.status(500).json({ error: "No se pudieron marcar las notificaciones como leídas." });
    }
  });

  router.patch("/:id/leida", autorizarRol(...ROLES_LECTORES), async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "ID de notificación inválido." });
    }
    try {
      const resultado = await db.query(
        "UPDATE notificaciones SET leida_en = NOW() WHERE id = $1 RETURNING id, leida_en",
        [id]
      );
      if (!resultado.rows[0]) return res.status(404).json({ error: "Notificación no encontrada." });
      return res.json(resultado.rows[0]);
    } catch (error) {
      console.error("Error marcando notificación como leída:", error);
      return res.status(500).json({ error: "No se pudo marcar la notificación como leída." });
    }
  });

  return router;
}

const router = crearRouterNotificaciones();
module.exports = router;
module.exports.crearRouterNotificaciones = crearRouterNotificaciones;
module.exports.ROLES_LECTORES = ROLES_LECTORES;
