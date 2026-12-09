const express = require("express");
const pool = require("../db");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { esFechaValida, sanearTexto } = require("../utils/texto");

const ROLES_EDICION = ["Administrador académico", "Analista de Reclutamiento"];
const MODALIDADES = ["presencial", "hibrida", "remota"];
const ESTADOS_OFERTA = ["borrador", "publicada", "despublicada", "cerrada"];
const MAX_SUELDO = 999999999999.99;
const COLUMNAS_OFERTA = `
  id, cargo, categoria, ubicacion, modalidad, fecha_publicacion, cupos,
  descripcion, funciones, requisitos, beneficios, sueldo_min, sueldo_max,
  publicada, estado, creado_en, actualizado_en
`;
const CAMPOS_TEXTO = [
  { nombre: "cargo", etiqueta: "el cargo", maximo: 150 },
  { nombre: "categoria", etiqueta: "la categoría", maximo: 100 },
  { nombre: "ubicacion", etiqueta: "la ubicación", maximo: 200 },
  { nombre: "descripcion", etiqueta: "la descripción", maximo: 10000 },
  { nombre: "funciones", etiqueta: "las funciones", maximo: 10000 },
  { nombre: "requisitos", etiqueta: "los requisitos", maximo: 10000 },
  { nombre: "beneficios", etiqueta: "los beneficios", maximo: 10000, requerido: false },
];

function idEnteroValido(valor) {
  const id = Number(valor);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function prepararNumeroNullable(valor, campo) {
  if (valor === undefined || valor === null || valor === "") return { valor: null, error: null };
  if (typeof valor === "boolean" || typeof valor === "object") {
    return { valor: null, error: `El campo ${campo} debe ser un número o estar vacío.` };
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 0 || numero > MAX_SUELDO) {
    return { valor: null, error: `El campo ${campo} debe ser un número entre 0 y ${MAX_SUELDO}.` };
  }
  return { valor: numero, error: null };
}

/** Sanea y valida una oferta completa para crear o reemplazar. */
function prepararOferta(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { datos: null, error: "Envía los datos de la oferta en formato JSON." };
  }

  const datos = {};
  for (const campo of CAMPOS_TEXTO) {
    const valorOriginal = body[campo.nombre];
    if (valorOriginal !== undefined && valorOriginal !== null && typeof valorOriginal !== "string") {
      return { datos: null, error: `El campo ${campo.etiqueta} debe ser texto.` };
    }
    const requerido = campo.requerido !== false;
    const resultado = sanearTexto(valorOriginal, {
      campo: campo.etiqueta,
      requerido,
    });
    if (resultado.error) return { datos: null, error: resultado.error };
    if (requerido && !resultado.valor) return { datos: null, error: `Ingresa ${campo.etiqueta}.` };
    if (resultado.valor && resultado.valor.length > campo.maximo) {
      return {
        datos: null,
        error: `Revisa ${campo.etiqueta}: el máximo permitido es ${campo.maximo} caracteres.`,
      };
    }
    datos[campo.nombre] = resultado.valor || "";
  }

  if (body.modalidad !== undefined && body.modalidad !== null && typeof body.modalidad !== "string") {
    return { datos: null, error: "La modalidad debe ser presencial, hibrida o remota." };
  }
  const modalidadResultado = sanearTexto(body.modalidad, {
    campo: "la modalidad",
    requerido: true,
  });
  if (modalidadResultado.error) return { datos: null, error: modalidadResultado.error };
  const modalidad = String(modalidadResultado.valor || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!MODALIDADES.includes(modalidad)) {
    return { datos: null, error: "La modalidad debe ser presencial, hibrida o remota." };
  }
  datos.modalidad = modalidad;

  if (typeof body.fecha_publicacion !== "string" || !esFechaValida(body.fecha_publicacion)) {
    return { datos: null, error: "La fecha de publicación debe tener formato YYYY-MM-DD y ser una fecha válida." };
  }
  datos.fecha_publicacion = body.fecha_publicacion;

  const cuposOriginales = body.cupos;
  if (
    cuposOriginales === undefined || cuposOriginales === null || cuposOriginales === "" ||
    typeof cuposOriginales === "boolean" || typeof cuposOriginales === "object"
  ) {
    return { datos: null, error: "Los cupos deben ser un número entero mayor o igual a 1." };
  }
  const cupos = Number(cuposOriginales);
  if (!Number.isInteger(cupos) || cupos < 1 || cupos > 2147483647) {
    return { datos: null, error: "Los cupos deben ser un número entero mayor o igual a 1." };
  }
  datos.cupos = cupos;

  const sueldoMin = prepararNumeroNullable(body.sueldo_min, "sueldo_min");
  if (sueldoMin.error) return { datos: null, error: sueldoMin.error };
  const sueldoMax = prepararNumeroNullable(body.sueldo_max, "sueldo_max");
  if (sueldoMax.error) return { datos: null, error: sueldoMax.error };
  if (sueldoMin.valor !== null && sueldoMax.valor !== null && sueldoMax.valor < sueldoMin.valor) {
    return { datos: null, error: "El sueldo máximo no puede ser menor que el sueldo mínimo." };
  }
  datos.sueldo_min = sueldoMin.valor;
  datos.sueldo_max = sueldoMax.valor;

  if (body.publicada !== undefined && typeof body.publicada !== "boolean") {
    return { datos: null, error: "El campo publicada debe ser verdadero o falso." };
  }
  datos.publicada = body.publicada ?? false;

  if (body.estado !== undefined && body.estado !== null && body.estado !== "") {
    if (typeof body.estado !== "string") {
      return { datos: null, error: "El estado de la oferta debe ser borrador, publicada, despublicada o cerrada." };
    }
    const estado = body.estado.trim().toLowerCase();
    if (!ESTADOS_OFERTA.includes(estado)) {
      return { datos: null, error: "El estado de la oferta debe ser borrador, publicada, despublicada o cerrada." };
    }
    datos.estado = estado;
    datos.publicada = estado === "publicada";
  } else {
    datos.estado = datos.publicada ? "publicada" : "borrador";
  }

  return { datos, error: null };
}

function valoresOferta(datos) {
  return [
    datos.cargo,
    datos.categoria,
    datos.ubicacion,
    datos.modalidad,
    datos.fecha_publicacion,
    datos.cupos,
    datos.descripcion,
    datos.funciones,
    datos.requisitos,
    datos.beneficios,
    datos.sueldo_min,
    datos.sueldo_max,
    datos.publicada,
    datos.estado,
  ];
}

function responderErrorEscritura(res, error, accion) {
  if (error.code === "23505") {
    return res.status(409).json({ error: "Ya existe una oferta con esos datos." });
  }
  if (["23502", "23514", "22001", "22003"].includes(error.code)) {
    return res.status(400).json({ error: "Los datos de la oferta no cumplen las restricciones de la base de datos." });
  }
  console.error(`Error ${accion} oferta:`, error);
  return res.status(500).json({ error: `No se pudo ${accion} la oferta.` });
}

function crearRouterOfertas(dependencias = {}) {
  const db = dependencias.pool || pool;
  const autenticar = dependencias.authenticateToken || authenticateToken;
  const autorizarRol = dependencias.requireRole || requireRole;
  const proteger = [autenticar, autorizarRol(...ROLES_EDICION)];
  const router = express.Router();

  router.get("/publicas", async (req, res) => {
    const { busqueda = "", categoria = "" } = req.query;
    if (typeof busqueda !== "string" || typeof categoria !== "string") {
      return res.status(400).json({ error: "Los filtros de búsqueda y categoría deben ser texto." });
    }
    const textoBusqueda = busqueda.trim();
    const categoriaFiltro = categoria.trim();
    if (textoBusqueda.length > 200 || categoriaFiltro.length > 100) {
      return res.status(400).json({ error: "Uno de los filtros supera el largo permitido." });
    }

    const condiciones = ["publicada = TRUE"];
    const parametros = [];
    if (textoBusqueda) {
      parametros.push(`%${textoBusqueda}%`);
      const parametro = `$${parametros.length}`;
      condiciones.push(`(
        cargo ILIKE ${parametro} OR ubicacion ILIKE ${parametro} OR
        descripcion ILIKE ${parametro} OR funciones ILIKE ${parametro} OR
        requisitos ILIKE ${parametro}
      )`);
    }
    if (categoriaFiltro) {
      parametros.push(categoriaFiltro);
      condiciones.push(`categoria = $${parametros.length}`);
    }

    try {
      const resultado = await db.query(
        `SELECT ${COLUMNAS_OFERTA} FROM ofertas
         WHERE ${condiciones.join(" AND ")}
         ORDER BY fecha_publicacion DESC, id DESC`,
        parametros
      );
      return res.json(resultado.rows);
    } catch (error) {
      console.error("Error consultando ofertas públicas:", error);
      return res.status(500).json({ error: "No se pudieron consultar las ofertas públicas." });
    }
  });

  router.get("/publicas/:id", async (req, res) => {
    const id = idEnteroValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de oferta inválido." });
    try {
      const resultado = await db.query(
        `SELECT ${COLUMNAS_OFERTA} FROM ofertas WHERE id = $1 AND publicada = TRUE`,
        [id]
      );
      if (!resultado.rows[0]) {
        return res.status(404).json({ error: "Oferta pública no encontrada." });
      }
      return res.json(resultado.rows[0]);
    } catch (error) {
      console.error("Error consultando oferta pública:", error);
      return res.status(500).json({ error: "No se pudo consultar la oferta pública." });
    }
  });

  router.get("/", ...proteger, async (_req, res) => {
    try {
      const resultado = await db.query(
        `SELECT ${COLUMNAS_OFERTA} FROM ofertas ORDER BY fecha_publicacion DESC, id DESC`
      );
      return res.json(resultado.rows);
    } catch (error) {
      console.error("Error consultando ofertas:", error);
      return res.status(500).json({ error: "No se pudieron consultar las ofertas." });
    }
  });

  router.post("/", ...proteger, async (req, res) => {
    const { datos, error } = prepararOferta(req.body);
    if (error) return res.status(400).json({ error });
    try {
      const resultado = await db.query(
        `INSERT INTO ofertas (
           cargo, categoria, ubicacion, modalidad, fecha_publicacion, cupos,
           descripcion, funciones, requisitos, beneficios, sueldo_min, sueldo_max, publicada, estado
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING ${COLUMNAS_OFERTA}`,
        valoresOferta(datos)
      );
      return res.status(201).json(resultado.rows[0]);
    } catch (errorGuardar) {
      return responderErrorEscritura(res, errorGuardar, "crear");
    }
  });

  router.get("/:id", ...proteger, async (req, res) => {
    const id = idEnteroValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de oferta inválido." });
    try {
      const resultado = await db.query(`SELECT ${COLUMNAS_OFERTA} FROM ofertas WHERE id = $1`, [id]);
      if (!resultado.rows[0]) return res.status(404).json({ error: "Oferta no encontrada." });
      return res.json(resultado.rows[0]);
    } catch (error) {
      console.error("Error consultando oferta:", error);
      return res.status(500).json({ error: "No se pudo consultar la oferta." });
    }
  });

  router.put("/:id", ...proteger, async (req, res) => {
    const id = idEnteroValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de oferta inválido." });
    const { datos, error } = prepararOferta(req.body);
    if (error) return res.status(400).json({ error });
    try {
      const resultado = await db.query(
        `UPDATE ofertas SET
           cargo = $1, categoria = $2, ubicacion = $3, modalidad = $4,
           fecha_publicacion = $5, cupos = $6, descripcion = $7, funciones = $8,
           requisitos = $9, beneficios = $10, sueldo_min = $11, sueldo_max = $12,
           publicada = $13, estado = $14, actualizado_en = NOW()
         WHERE id = $15 RETURNING ${COLUMNAS_OFERTA}`,
        [...valoresOferta(datos), id]
      );
      if (!resultado.rows[0]) return res.status(404).json({ error: "Oferta no encontrada." });
      return res.json(resultado.rows[0]);
    } catch (errorActualizar) {
      return responderErrorEscritura(res, errorActualizar, "actualizar");
    }
  });

  router.patch("/:id/publicacion", ...proteger, async (req, res) => {
    const id = idEnteroValido(req.params.id);
    if (!id) return res.status(400).json({ error: "ID de oferta inválido." });
    const estadoCrudo = req.body?.estado;
    const tieneEstado = estadoCrudo !== undefined && estadoCrudo !== null && estadoCrudo !== "";
    if (tieneEstado) {
      if (typeof estadoCrudo !== "string" || !ESTADOS_OFERTA.includes(estadoCrudo.trim().toLowerCase())) {
        return res.status(400).json({ error: "El estado debe ser borrador, publicada, despublicada o cerrada." });
      }
    } else if (!req.body || typeof req.body.publicada !== "boolean") {
      return res.status(400).json({ error: "Envía publicada (booleano) o un estado válido." });
    }
    try {
      const resultado = tieneEstado
        ? await db.query(
            `UPDATE ofertas SET estado = $1::varchar, publicada = ($1::varchar = 'publicada'), actualizado_en = NOW()
             WHERE id = $2 RETURNING ${COLUMNAS_OFERTA}`,
            [estadoCrudo.trim().toLowerCase(), id]
          )
        : await db.query(
            `UPDATE ofertas SET publicada = $1,
               estado = CASE WHEN $1 THEN 'publicada' ELSE 'despublicada' END,
               actualizado_en = NOW()
             WHERE id = $2 RETURNING ${COLUMNAS_OFERTA}`,
            [req.body.publicada, id]
          );
      if (!resultado.rows[0]) return res.status(404).json({ error: "Oferta no encontrada." });
      return res.json(resultado.rows[0]);
    } catch (error) {
      return responderErrorEscritura(res, error, "cambiar la publicación de");
    }
  });

  return router;
}

const router = crearRouterOfertas();
module.exports = router;
module.exports.crearRouterOfertas = crearRouterOfertas;
module.exports.prepararOferta = prepararOferta;
module.exports.MODALIDADES = MODALIDADES;
module.exports.ESTADOS_OFERTA = ESTADOS_OFERTA;
module.exports.ROLES_EDICION = ROLES_EDICION;
