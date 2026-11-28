const express = require("express");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { sanearTexto, excedeLargo, mensajeExcedeLargo } = require("../utils/texto");
const {
  sugerirAspectosIndagar,
  generarPreguntasEntrevista,
  agruparPerfilesProfesionales: agruparPerfilesProfesionalesConIA,
  detectarPosiblesDuplicados: detectarPosiblesDuplicadosConIA,
  buscarPerfilesParaCargo,
  analizarPerfilesParaPlanilla: analizarPerfilesParaPlanillaConIA,
  analizarCv,
} = require("../services/llm.jsx");
const { descargarArchivo, GoogleDriveError } = require("../services/googleDrive");
const { extraerTextoCv, CvExtractionError, MIME_PDF, MIME_DOCX } = require("../services/cvExtractor");
const pool = require("../db");
const { agruparPerfilesProfesionales } = require("../services/mapaTalento");
const { analizarPerfilesLocal, detectarPosiblesDuplicadosLocal } = require("../services/planillaLocal");

const router = express.Router();
router.use(authenticateToken);

const CREADORES = ["Administrador académico", "Analista de Reclutamiento"];
const MAX_CV = 10 * 1024 * 1024;
const MAX_CV_TEXTO = 24_000;
const TIPOS_CV_ANALIZABLES = new Set([MIME_PDF, MIME_DOCX]);

// Límite simple por usuario: 10 consultas por minuto (en memoria).
const usos = new Map();
function limitar(req, res, next) {
  const ahora = Date.now();
  const recientes = (usos.get(req.user.id) || []).filter((t) => ahora - t < 60_000);
  if (recientes.length >= 10) {
    return res.status(429).json({ error: "Demasiadas consultas. Espera un minuto." });
  }
  recientes.push(ahora);
  usos.set(req.user.id, recientes);
  next();
}

function esTiempoAgotado(error) {
  return error?.name === "TimeoutError" || error?.name === "AbortError";
}

router.post("/analizar-cv", requireRole(...CREADORES), limitar, async (req, res) => {
  const candidatoId = Number(req.body?.candidatoId);
  const archivoId = Number(req.body?.archivoId);
  if (!Number.isInteger(candidatoId) || candidatoId < 1) {
    return res.status(400).json({ error: "El ID del candidato no es válido." });
  }
  if (!Number.isInteger(archivoId) || archivoId < 1) {
    return res.status(400).json({ error: "El ID del CV no es válido." });
  }

  let archivo;
  try {
    const resultado = await pool.query(
      `SELECT id, candidato_id, drive_item_id, tipo_contenido, tamano_bytes, storage_provider
       FROM archivos_candidato
       WHERE id = $1 AND candidato_id = $2`,
      [archivoId, candidatoId]
    );
    archivo = resultado.rows[0];
  } catch (error) {
    console.error("Error consultando referencia del CV para análisis:", error);
    return res.status(500).json({ error: "No se pudo consultar el CV seleccionado." });
  }

  if (!archivo) return res.status(404).json({ error: "El CV no existe para este candidato." });
  if (archivo.storage_provider !== "google_drive") {
    return res.status(409).json({ error: "Solo se pueden analizar CV almacenados en Google Drive." });
  }
  if (!TIPOS_CV_ANALIZABLES.has(archivo.tipo_contenido)) {
    return res.status(415).json({
      error: "El análisis con IA admite PDF y DOCX. Convierte los archivos DOC a uno de esos formatos.",
    });
  }
  if (Number(archivo.tamano_bytes) > MAX_CV) {
    return res.status(413).json({ error: "El CV supera el máximo permitido de 10 MB." });
  }

  try {
    const contenido = await descargarArchivo(archivo.drive_item_id);
    if (contenido.length > MAX_CV) {
      return res.status(413).json({ error: "El CV supera el máximo permitido de 10 MB." });
    }

    const textoOriginal = await extraerTextoCv(contenido, archivo.tipo_contenido);
    const textoSeguro = textoOriginal
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[correo omitido]")
      .replace(
        /\b((?:tel[eé]fono|celular|m[oó]vil|fono)\s*[:.]?\s*)\+?[\d \t().-]{7,}\d/gi,
        "$1[teléfono omitido]"
      );
    const truncado = textoSeguro.length > MAX_CV_TEXTO;
    const sugerencias = await analizarCv(textoSeguro.slice(0, MAX_CV_TEXTO));
    return res.json({
      sugerencias,
      advertencia: truncado
        ? "Se analizó solo el inicio del CV por su extensión. Revisa el documento completo."
        : "",
    });
  } catch (error) {
    console.error("Error analizando CV:", error);
    if (error instanceof GoogleDriveError || error instanceof CvExtractionError) {
      return res.status(error.status).json({ error: error.message });
    }
    return res.status(esTiempoAgotado(error) ? 504 : 502).json({
      error: esTiempoAgotado(error)
        ? "La IA tardó demasiado en analizar el CV. Inténtalo nuevamente."
        : "No se pudo analizar el CV. Verifica que Ollama local esté activo.",
    });
  }
});

router.post("/aspectos-indagar", requireRole(...CREADORES), limitar, async (req, res) => {
  const cargo = sanearTexto(req.body.cargo, { campo: "el cargo", requerido: true });
  const familia = sanearTexto(req.body.familia_cargo, { campo: "la familia de cargo", requerido: true });
  if (cargo.error) return res.status(400).json({ error: cargo.error });
  if (familia.error) return res.status(400).json({ error: familia.error });
  if (excedeLargo(cargo.valor, 150, "el cargo")) {
    return res.status(400).json({ error: mensajeExcedeLargo("el cargo", 150) });
  }
  if (excedeLargo(familia.valor, 100, "la familia de cargo")) {
    return res.status(400).json({ error: mensajeExcedeLargo("la familia de cargo", 100) });
  }

  try {
    const sugerencia = await sugerirAspectosIndagar(cargo.valor, familia.valor);
    res.json({ sugerencia });
  } catch (error) {
    console.error("Error consultando IA:", error);
    res.status(502).json({ error: "No se pudo obtener la sugerencia de la IA." });
  }
});

router.post("/entrevista-candidatos/:id", requireRole(...CREADORES), limitar, async (req, res) => {
  const candidatoId = Number(req.params.id);
  if (!Number.isInteger(candidatoId) || candidatoId < 1) {
    return res.status(400).json({ error: "El ID del candidato no es válido." });
  }

  try {
    const resultado = await pool.query(
      `SELECT cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades
       FROM candidatos
       WHERE id = $1`,
      [candidatoId]
    );
    const candidato = resultado.rows[0];
    if (!candidato) return res.status(404).json({ error: "El candidato no existe." });
    if (!candidato.cargo_postulado || !candidato.familia_cargo) {
      return res.status(400).json({ error: "El candidato debe tener cargo y familia de cargo." });
    }

    const secciones = await generarPreguntasEntrevista(
      candidato.cargo_postulado,
      candidato.familia_cargo,
      candidato.perfil_profesional || "",
      candidato.educacion || "",
      candidato.habilidades || ""
    );
    res.json({ secciones });
  } catch (error) {
    console.error("Error generando guía de entrevista:", error);
    res.status(esTiempoAgotado(error) ? 504 : 502).json({
      error: esTiempoAgotado(error)
        ? "La IA tardó demasiado en preparar la entrevista. Inténtalo nuevamente."
        : "No se pudo preparar la guía de entrevista. Verifica que Ollama local esté activo.",
    });
  }
});

router.post("/mapa-talento", requireRole(...CREADORES), limitar, async (_req, res) => {
  try {
    const resultado = await pool.query(
      `SELECT id, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades
       FROM candidatos
       ORDER BY id`
    );
    const perfiles = resultado.rows.map((candidato, indice) => ({
      codigo: `P${indice + 1}`,
      id: candidato.id,
      cargo: candidato.cargo_postulado || "",
      familiaCargo: candidato.familia_cargo || "",
      perfilProfesional: candidato.perfil_profesional || "",
      educacion: candidato.educacion || "",
      habilidades: candidato.habilidades || "",
    }));
    const mapa = process.env.MAPA_TALENTO_USAR_IA === "true"
      ? await agruparPerfilesProfesionalesConIA(perfiles)
      : agruparPerfilesProfesionales(perfiles);
    const idPorCodigo = new Map(perfiles.map((perfil) => [perfil.codigo, perfil.id]));
    res.json({
      grupos: mapa.grupos.map((grupo) => ({
        nombre: grupo.nombre,
        descripcion: grupo.descripcion,
        habilidades: grupo.habilidades,
        candidatoIds: grupo.codigosPerfiles.map((codigo) => idPorCodigo.get(codigo)),
      })),
      sinDatos: mapa.sinDatos.map((codigo) => idPorCodigo.get(codigo)),
    });
  } catch (error) {
    console.error("Error generando mapa de talento:", error);
    res.status(esTiempoAgotado(error) ? 504 : 502).json({
      error: esTiempoAgotado(error)
        ? "El análisis superó el tiempo disponible. Inténtalo nuevamente; en equipos con CPU puede tardar unos minutos."
        : "No se pudo generar el mapa de talento. Verifica que Ollama esté activo.",
    });
  }
});

router.post("/planilla-inteligente", requireRole(...CREADORES), limitar, async (_req, res) => {
  try {
    const [resultadoCandidatos, resultadoCargos] = await Promise.all([
      pool.query(
        `SELECT id, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades
         FROM candidatos
         ORDER BY id`
      ),
      pool.query(
        `SELECT DISTINCT cargo
         FROM (
           SELECT cargo_postulado AS cargo FROM candidatos
           UNION
           SELECT cargo FROM solicitudes
         ) AS cargos
         WHERE NULLIF(BTRIM(cargo), '') IS NOT NULL
         ORDER BY cargo`
      ),
    ]);

    const perfiles = resultadoCandidatos.rows.map((candidato) => ({
      codigo: `C${candidato.id}`,
      id: candidato.id,
      cargo: candidato.cargo_postulado || "",
      familiaCargo: candidato.familia_cargo || "",
      perfilProfesional: candidato.perfil_profesional || "",
      educacion: candidato.educacion || "",
      habilidades: candidato.habilidades || "",
    }));
    const cargosDisponibles = resultadoCargos.rows.map((fila) => fila.cargo);
    const sugerencias = process.env.PLANILLA_INTELIGENTE_USAR_IA === "true"
      ? await analizarPerfilesParaPlanillaConIA(perfiles, cargosDisponibles)
      : analizarPerfilesLocal(perfiles, cargosDisponibles);
    const perfilPorCodigo = new Map(perfiles.map((perfil) => [perfil.codigo, perfil]));
    res.json({
      perfiles: sugerencias.map((sugerencia) => ({
        candidatoId: perfilPorCodigo.get(sugerencia.codigo).id,
        habilidades: sugerencia.habilidades,
        experiencia: sugerencia.experiencia,
        cargosRelacionados: sugerencia.cargosRelacionados,
        advertencias: sugerencia.advertencias,
      })),
    });
  } catch (error) {
    console.error("Error generando planilla inteligente de candidatos:", error);
    res.status(esTiempoAgotado(error) ? 504 : 502).json({
      error: esTiempoAgotado(error)
        ? "El análisis superó el tiempo disponible. Vuelve a intentarlo."
        : "No se pudo analizar la planilla. Revisa los perfiles y los datos registrados.",
    });
  }
});

router.post("/posibles-duplicados", requireRole(...CREADORES), limitar, async (_req, res) => {
  try {
    const resultado = await pool.query(
      `SELECT id, nombre, correo, telefono, cargo_postulado, familia_cargo,
              perfil_profesional, educacion, habilidades
       FROM candidatos
       ORDER BY id`
    );
    const perfiles = resultado.rows.map((candidato, indice) => ({
      codigo: `P${indice + 1}`,
      id: candidato.id,
      nombre: candidato.nombre || "",
      correo: candidato.correo || "",
      telefono: candidato.telefono || "",
      cargo: candidato.cargo_postulado || "",
      familiaCargo: candidato.familia_cargo || "",
      perfilProfesional: candidato.perfil_profesional || "",
      educacion: candidato.educacion || "",
      habilidades: candidato.habilidades || "",
    }));
    const pares = process.env.POSIBLES_DUPLICADOS_USAR_IA === "true"
      ? await detectarPosiblesDuplicadosConIA(perfiles)
      : detectarPosiblesDuplicadosLocal(perfiles);
    const perfilPorCodigo = new Map(perfiles.map((perfil) => [perfil.codigo, perfil]));
    res.json({
      pares: pares.map((par) => ({
        candidatoA: perfilPorCodigo.get(par.codigoA).id,
        candidatoB: perfilPorCodigo.get(par.codigoB).id,
        nivel: par.nivel,
        motivos: par.motivos,
      })),
    });
  } catch (error) {
    console.error("Error detectando posibles duplicados:", error);
    res.status(esTiempoAgotado(error) ? 504 : 502).json({
      error: esTiempoAgotado(error)
        ? "La revisión superó el tiempo disponible. Vuelve a intentarlo."
        : "No se pudieron revisar posibles duplicados.",
    });
  }
});

router.post("/recomendar-candidatos", requireRole(...CREADORES), limitar, async (req, res) => {
  const cargo = sanearTexto(req.body.cargo, { campo: "el cargo", requerido: true });
  const familia = sanearTexto(req.body.familia_cargo, { campo: "la familia de cargo", requerido: true });
  const aspectos = sanearTexto(req.body.aspectos_indagar, { campo: "los criterios", requerido: false });
  if (cargo.error) return res.status(400).json({ error: cargo.error });
  if (familia.error) return res.status(400).json({ error: familia.error });
  if (aspectos.error) return res.status(400).json({ error: aspectos.error });
  if (excedeLargo(cargo.valor, 150, "el cargo")) {
    return res.status(400).json({ error: mensajeExcedeLargo("el cargo", 150) });
  }
  if (excedeLargo(familia.valor, 100, "la familia de cargo")) {
    return res.status(400).json({ error: mensajeExcedeLargo("la familia de cargo", 100) });
  }
  if (excedeLargo(aspectos.valor, 5000, "los criterios")) {
    return res.status(400).json({ error: mensajeExcedeLargo("los criterios", 5000) });
  }

  const candidatoId = req.body.candidato_id === undefined || req.body.candidato_id === null || req.body.candidato_id === ""
    ? null
    : Number(req.body.candidato_id);
  if (candidatoId !== null && (!Number.isInteger(candidatoId) || candidatoId < 1)) {
    return res.status(400).json({ error: "El ID del candidato seleccionado no es válido." });
  }

  try {
    const resultado = await pool.query(
      `SELECT id, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades
       FROM candidatos
       WHERE ($1::integer IS NULL OR id <> $1)
       ORDER BY id`,
      [candidatoId]
    );
    const perfiles = resultado.rows.map((candidato, indice) => ({
      codigo: `P${indice + 1}`,
      id: candidato.id,
      cargo: candidato.cargo_postulado || "",
      familiaCargo: candidato.familia_cargo || "",
      perfilProfesional: candidato.perfil_profesional || "",
      educacion: candidato.educacion || "",
      habilidades: candidato.habilidades || "",
    }));
    const sugerencias = await buscarPerfilesParaCargo(
      cargo.valor,
      familia.valor,
      aspectos.valor || "",
      perfiles
    );
    const perfilPorCodigo = new Map(perfiles.map((perfil) => [perfil.codigo, perfil]));
    res.json({
      perfiles: sugerencias.map((sugerencia) => ({
        candidatoId: perfilPorCodigo.get(sugerencia.codigo).id,
        motivos: sugerencia.motivos,
      })),
    });
  } catch (error) {
    console.error("Error buscando perfiles similares al cargo:", error);
    res.status(502).json({
      error: "No se pudieron buscar perfiles similares. Verifica que Ollama esté activo.",
    });
  }
});

module.exports = router;
