const express = require("express");
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { crearCvDocx } = require("../services/cvDocument");
const { crearCvPdf, crearListadoPdf, crearInformeEvaluacionPdf } = require("../services/documentos");

const LECTORES = [
  "Administrador académico",
  "Analista de Reclutamiento",
  "Profesional Evaluador",
  "Jefatura o contraparte simulada",
];
const MIME_PDF = "application/pdf";
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function idValido(valor) {
  const id = Number(valor);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function nombreSeguro(valor, respaldo) {
  return String(valor || respaldo).replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
}

function crearRouterDocumentos({ pool: db = pool, autenticar = authenticateToken, autorizar = requireRole } = {}) {
  const router = express.Router();
  router.use(autenticar);

  router.get("/candidatos/:id/cv", autorizar(...LECTORES), async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de candidato inválido." });
    const formato = String(req.query.formato || "pdf").toLowerCase();
    if (!["pdf", "docx"].includes(formato)) {
      return res.status(400).json({ error: "El formato debe ser pdf (por defecto) o docx (editable)." });
    }
    try {
      const resultado = await db.query(
        `SELECT id, nombre, correo, telefono, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades
         FROM candidatos WHERE id = $1`,
        [id]
      );
      const candidato = resultado.rows[0];
      if (!candidato) return res.status(404).json({ error: "Candidato no encontrado." });
      const nombre = nombreSeguro(`CV_${candidato.nombre || "Candidato"}_${id}`, "CV_candidato");
      if (formato === "docx") {
        const contenido = await crearCvDocx(candidato);
        res.set({ "Content-Type": MIME_DOCX, "Content-Disposition": `attachment; filename="${nombre}.docx"`, "Cache-Control": "private, no-store" });
        return res.send(contenido);
      }
      const contenido = await crearCvPdf(candidato);
      res.set({ "Content-Type": MIME_PDF, "Content-Disposition": `attachment; filename="${nombre}.pdf"`, "Cache-Control": "private, no-store" });
      return res.send(contenido);
    } catch (error) {
      console.error("Error generando CV PDF/DOCX:", error);
      return res.status(500).json({ error: "No se pudo generar el CV." });
    }
  });

  router.get("/solicitudes", autorizar(...LECTORES), async (req, res) => {
    if (req.query.formato && String(req.query.formato).toLowerCase() !== "pdf") {
      return res.status(400).json({ error: "El listado PDF es el formato por defecto. Para Excel editable usa la exportación XLSX del frontend." });
    }
    try {
      const resultado = await db.query(
        `SELECT s.id, c.nombre AS candidato, s.cargo, s.estado, s.fecha_solicitud
         FROM solicitudes s JOIN candidatos c ON c.id = s.candidato_id
         ORDER BY s.id DESC LIMIT 500`
      );
      const contenido = await crearListadoPdf({
        titulo: "Listado de solicitudes de evaluación",
        subtitulo: `${resultado.rows.length} registros · Solo lectura`,
        columnas: ["ID", "Candidato", "Cargo", "Estado", "Fecha"],
        filas: resultado.rows.map((fila) => [fila.id, fila.candidato, fila.cargo, fila.estado, fila.fecha_solicitud]),
      });
      res.set({ "Content-Type": MIME_PDF, "Content-Disposition": 'attachment; filename="Solicitudes_AquaChile.pdf"', "Cache-Control": "private, no-store" });
      return res.send(contenido);
    } catch (error) {
      console.error("Error generando listado PDF:", error);
      return res.status(500).json({ error: "No se pudo generar el listado PDF." });
    }
  });

  router.get("/solicitudes/:id/evaluacion", autorizar(...LECTORES), async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de solicitud inválido." });
    try {
      const solicitudResult = await db.query(
        `SELECT s.*, c.nombre AS candidato_nombre FROM solicitudes s JOIN candidatos c ON c.id = s.candidato_id WHERE s.id = $1`,
        [id]
      );
      const solicitud = solicitudResult.rows[0];
      if (!solicitud) return res.status(404).json({ error: "Solicitud no encontrada." });
      const evaluacionResult = await db.query("SELECT * FROM evaluaciones WHERE solicitud_id = $1", [id]);
      const evaluacion = evaluacionResult.rows[0];
      if (!evaluacion) return res.status(404).json({ error: "La solicitud no tiene evaluación registrada." });
      const contenido = await crearInformeEvaluacionPdf({ solicitud, candidato: { nombre: solicitud.candidato_nombre }, evaluacion });
      res.set({ "Content-Type": MIME_PDF, "Content-Disposition": `attachment; filename="Informe_Evaluacion_${id}.pdf"`, "Cache-Control": "private, no-store" });
      return res.send(contenido);
    } catch (error) {
      console.error("Error generando informe de evaluación PDF:", error);
      return res.status(500).json({ error: "No se pudo generar el informe de evaluación." });
    }
  });

  return router;
}

const router = crearRouterDocumentos();
module.exports = router;
module.exports.crearRouterDocumentos = crearRouterDocumentos;
module.exports.LECTORES = LECTORES;
module.exports.MIME_PDF = MIME_PDF;
module.exports.MIME_DOCX = MIME_DOCX;
