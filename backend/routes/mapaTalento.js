const express = require("express");
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");

const ROLES_CREADORES = ["Administrador académico", "Analista de Reclutamiento"];
const ROLES_LECTORES = [...ROLES_CREADORES, "Jefatura o contraparte simulada"];
const MAX_RESULTADO = 1_000_000;

function idValido(valor) {
  const id = Number(valor);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validarAnalisis(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Envía los parámetros y el resultado del análisis." };
  }
  const parametros = body.parametros ?? body.parametros_usados ?? {};
  const resultado = body.resultado;
  if (!parametros || typeof parametros !== "object" || Array.isArray(parametros)) {
    return { error: "Los parámetros usados deben ser un objeto JSON." };
  }
  if (!resultado || typeof resultado !== "object" || Array.isArray(resultado)) {
    return { error: "El resultado del análisis debe ser un objeto JSON." };
  }
  if (!Array.isArray(resultado.grupos) || !Array.isArray(resultado.sinDatos)) {
    return { error: "El resultado debe incluir grupos y sinDatos como listas." };
  }
  if (JSON.stringify({ parametros, resultado }).length > MAX_RESULTADO) {
    return { error: "El análisis supera el tamaño máximo permitido." };
  }
  return { parametros, resultado };
}

function crearRouterMapaTalento({
  pool: db = pool,
  autenticar = authenticateToken,
  autorizar = requireRole,
} = {}) {
  const router = express.Router();
  router.use(autenticar);

  router.get("/", autorizar(...ROLES_LECTORES), async (_req, res) => {
    try {
      const resultado = await db.query(
        `SELECT id, parametros_usados, creado_por, creado_en,
                COALESCE(jsonb_array_length(resultado->'grupos'), 0) AS grupos,
                COALESCE(jsonb_array_length(resultado->'sinDatos'), 0) AS sin_datos
         FROM mapa_talento_analisis
         ORDER BY creado_en DESC, id DESC
         LIMIT 30`
      );
      return res.json(resultado.rows);
    } catch (error) {
      console.error("Error listando análisis de mapa de talento:", error);
      return res.status(500).json({ error: "No se pudo consultar el historial del mapa." });
    }
  });

  router.get("/:id", autorizar(...ROLES_LECTORES), async (req, res) => {
    const id = idValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de análisis inválido." });
    try {
      const resultado = await db.query(
        `SELECT id, parametros_usados, resultado, creado_por, creado_en
         FROM mapa_talento_analisis WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (!resultado.rows[0]) return res.status(404).json({ error: "Análisis no encontrado." });
      return res.json(resultado.rows[0]);
    } catch (error) {
      console.error("Error consultando análisis de mapa de talento:", error);
      return res.status(500).json({ error: "No se pudo consultar el análisis." });
    }
  });

  router.post("/", autorizar(...ROLES_CREADORES), async (req, res) => {
    const { parametros, resultado, error } = validarAnalisis(req.body);
    if (error) return res.status(400).json({ error });
    try {
      const guardado = await db.query(
        `INSERT INTO mapa_talento_analisis (parametros_usados, resultado, creado_por)
         VALUES ($1::jsonb, $2::jsonb, $3)
         RETURNING id, parametros_usados, resultado, creado_por, creado_en`,
        [JSON.stringify(parametros), JSON.stringify(resultado), req.user?.id || null]
      );
      return res.status(201).json(guardado.rows[0]);
    } catch (errorGuardar) {
      console.error("Error guardando análisis de mapa de talento:", errorGuardar);
      return res.status(500).json({ error: "No se pudo guardar el análisis del mapa." });
    }
  });

  return router;
}

const router = crearRouterMapaTalento();
module.exports = router;
module.exports.crearRouterMapaTalento = crearRouterMapaTalento;
module.exports.validarAnalisis = validarAnalisis;
module.exports.ROLES_CREADORES = ROLES_CREADORES;
module.exports.ROLES_LECTORES = ROLES_LECTORES;
