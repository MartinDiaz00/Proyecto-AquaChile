const express = require("express");
const poolPorDefecto = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");

const ROL_JEFATURA = "Jefatura o contraparte simulada";

function crearRouterJefatura(dependencias = {}) {
  const db = dependencias.pool || poolPorDefecto;
  const autenticar = dependencias.authenticateToken || authenticateToken;
  const autorizarRol = dependencias.requireRole || requireRole;
  const router = express.Router();

  router.use(autenticar);
  router.use(requireSoloJefatura(autorizarRol));

  router.get("/resumen", async (req, res) => {
    const responsable = String(req.query.responsable || "").trim();
    const evaluadorIdCrudo = req.query.evaluador_id;
    let evaluadorId = null;
    if (evaluadorIdCrudo !== undefined && evaluadorIdCrudo !== "") {
      evaluadorId = Number(evaluadorIdCrudo);
      if (!Number.isInteger(evaluadorId) || evaluadorId < 1) {
        return res.status(400).json({ error: "El evaluador del filtro no es válido." });
      }
    }

    const condiciones = [];
    const parametros = [];
    if (responsable) {
      parametros.push(`%${responsable}%`);
      condiciones.push(`s.responsable ILIKE $${parametros.length}`);
    }
    if (evaluadorId) {
      parametros.push(evaluadorId);
      condiciones.push(`s.evaluador_id = $${parametros.length}`);
    }
    const filtro = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";

    try {
      const [resumenSolicitudes, carga, atrasadas, postulacionesPorEstado, ofertasFilas, evaluacionesPorResultado, proximasCitas] = await Promise.all([
        db.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE s.estado = 'Pendiente')::int AS pendientes,
             COUNT(*) FILTER (WHERE s.estado = 'En proceso')::int AS en_proceso,
             COUNT(*) FILTER (WHERE s.estado = 'Finalizada')::int AS finalizadas,
             COUNT(*) FILTER (WHERE s.estado <> 'Finalizada' AND s.fecha_limite < CURRENT_DATE)::int AS atrasadas,
             COUNT(*) FILTER (WHERE s.estado <> 'Finalizada' AND s.fecha_limite >= CURRENT_DATE AND s.fecha_limite <= CURRENT_DATE + INTERVAL '7 days')::int AS proximas_a_vencer,
             COUNT(*) FILTER (WHERE s.estado <> 'Finalizada' AND s.fecha_limite IS NULL)::int AS sin_fecha_limite
           FROM solicitudes s
           ${filtro}`,
          parametros
        ),
        db.query(
          `SELECT
             COALESCE(u.nombre, s.responsable) AS responsable,
             s.evaluador_id,
             u.email AS evaluador_correo,
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE s.estado = 'Pendiente')::int AS pendientes,
             COUNT(*) FILTER (WHERE s.estado = 'En proceso')::int AS en_proceso,
             COUNT(*) FILTER (WHERE s.estado = 'Finalizada')::int AS finalizadas,
             COUNT(*) FILTER (WHERE s.estado <> 'Finalizada' AND s.fecha_limite < CURRENT_DATE)::int AS atrasadas
           FROM solicitudes s
           LEFT JOIN usuarios_sistema u ON u.id = s.evaluador_id
           ${filtro}
           GROUP BY COALESCE(u.nombre, s.responsable), s.evaluador_id, u.email
           ORDER BY atrasadas DESC, total DESC`,
          parametros
        ),
        db.query(
          `SELECT s.id, c.nombre AS candidato_nombre, s.cargo, s.estado, s.responsable,
                  s.fecha_solicitud, s.fecha_limite, s.evaluador_id
           FROM solicitudes s
           JOIN candidatos c ON c.id = s.candidato_id
           ${condiciones.length ? `WHERE ${condiciones.join(" AND ")} AND` : "WHERE"}
             s.estado <> 'Finalizada' AND s.fecha_limite < CURRENT_DATE
           ORDER BY s.fecha_limite ASC, s.id ASC
           LIMIT 50`,
          parametros
        ),
        db.query("SELECT estado, COUNT(*)::int AS total FROM postulaciones GROUP BY estado ORDER BY total DESC"),
        db.query(
          `SELECT COALESCE(estado, CASE WHEN publicada THEN 'publicada' ELSE 'borrador' END) AS estado,
                  COUNT(*)::int AS total
           FROM ofertas GROUP BY 1 ORDER BY total DESC`
        ),
        db.query("SELECT resultado, COUNT(*)::int AS total FROM evaluaciones GROUP BY resultado ORDER BY total DESC"),
        db.query(
          `SELECT COUNT(*)::int AS total
           FROM eventos_calendario
           WHERE estado <> 'cancelada' AND inicio >= NOW() AND inicio <= NOW() + INTERVAL '7 days'`
        ),
      ]);

      const porEstado = {};
      for (const fila of postulacionesPorEstado.rows) porEstado[fila.estado] = fila.total;

      const ofertasPorEstado = {};
      for (const fila of ofertasFilas.rows) ofertasPorEstado[fila.estado] = fila.total;

      const evaluaciones = {};
      for (const fila of evaluacionesPorResultado.rows) evaluaciones[fila.resultado] = fila.total;

      return res.json({
        generadoEn: new Date().toISOString(),
        filtros: { responsable: responsable || null, evaluadorId },
        solicitudes: {
          total: resumenSolicitudes.rows[0]?.total || 0,
          pendientes: resumenSolicitudes.rows[0]?.pendientes || 0,
          enProceso: resumenSolicitudes.rows[0]?.en_proceso || 0,
          finalizadas: resumenSolicitudes.rows[0]?.finalizadas || 0,
          atrasadas: resumenSolicitudes.rows[0]?.atrasadas || 0,
          proximasAVencer: resumenSolicitudes.rows[0]?.proximas_a_vencer || 0,
          sinFechaLimite: resumenSolicitudes.rows[0]?.sin_fecha_limite || 0,
        },
        cargaPorResponsable: carga.rows,
        solicitudesAtrasadas: atrasadas.rows,
        postulaciones: { total: postulacionesPorEstado.rows.reduce((suma, fila) => suma + fila.total, 0), porEstado },
        ofertas: { total: ofertasFilas.rows.reduce((suma, fila) => suma + fila.total, 0), porEstado: ofertasPorEstado },
        evaluaciones: { total: evaluacionesPorResultado.rows.reduce((suma, fila) => suma + fila.total, 0), porResultado: evaluaciones },
        proximasCitas7Dias: proximasCitas.rows[0]?.total || 0,
      });
    } catch (error) {
      console.error("Error consultando resumen de jefatura:", error);
      return res.status(500).json({ error: "No se pudo consultar el panel de jefatura." });
    }
  });

  return router;
}

function requireSoloJefatura(autorizarRol) {
  return autorizarRol(ROL_JEFATURA);
}

const router = crearRouterJefatura();
module.exports = router;
module.exports.crearRouterJefatura = crearRouterJefatura;
module.exports.ROL_JEFATURA = ROL_JEFATURA;
