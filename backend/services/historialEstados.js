const { evaluarTransicion } = require("../domain/estados");
const { notificarEstadoConRegistro } = require("./notificaciones");

const ENTIDADES = Object.freeze({
  solicitud: { tabla: "solicitudes", actualizadoEn: false },
  postulacion: { tabla: "postulaciones", actualizadoEn: true },
});

function errorEstado(status, mensaje) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

/**
 * Cambia estado y registra historial en una sola transacción con bloqueo FOR UPDATE.
 * La notificación se lanza después del COMMIT y nunca bloquea la respuesta HTTP.
 */
async function cambiarEstadoConHistorial({
  db,
  entidadTipo,
  entidadId,
  estadoNuevo,
  motivo = "",
  usuarioId = null,
  correoPersona = null,
  notificar = null,
}) {
  const entidad = ENTIDADES[entidadTipo];
  if (!entidad) throw errorEstado(400, "Tipo de entidad inválido.");
  const id = idEntidadValido(entidadTipo, entidadId);
  if (id === null) throw errorEstado(400, "ID inválido.");

  const cliente = await db.connect();
  let transaccion = false;
  try {
    await cliente.query("BEGIN");
    transaccion = true;
    const actual = await cliente.query(
      `SELECT id, estado FROM ${entidad.tabla} WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!actual.rows[0]) throw errorEstado(404, "Registro no encontrado.");

    const validacion = evaluarTransicion(entidadTipo, actual.rows[0].estado, estadoNuevo, motivo);
    if (!validacion.valida) throw errorEstado(validacion.status || 422, validacion.error);

    const actualizado = await cliente.query(
      `UPDATE ${entidad.tabla}
       SET estado = $1${entidad.actualizadoEn ? ", actualizado_en = NOW()" : ""}
       WHERE id = $2 RETURNING *`,
      [validacion.estadoNuevo, id]
    );
    const historial = await cliente.query(
      `INSERT INTO historial_estados
         (entidad_tipo, entidad_id, estado_anterior, estado_nuevo, tipo, motivo, usuario_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, entidad_tipo, entidad_id, estado_anterior, estado_nuevo, tipo, motivo, usuario_id, creado_en`,
      [
        entidadTipo,
        id,
        actual.rows[0].estado,
        validacion.estadoNuevo,
        validacion.tipo,
        String(motivo || "").trim(),
        usuarioId,
      ]
    );
    await cliente.query("COMMIT");
    transaccion = false;

    // Envío asíncrono: un fallo de Resend no revierte el estado ya confirmado.
    const notificador = notificar || ((evento) => notificarEstadoConRegistro({ db, ...evento }));
    Promise.resolve()
      .then(() => notificador({
        entidadTipo,
        entidadId: id,
        estadoAnterior: actual.rows[0].estado,
        estadoNuevo: validacion.estadoNuevo,
        tipo: validacion.tipo,
        motivo: String(motivo || "").trim(),
        correoPersona,
      }))
      .catch((error) => console.error("No se pudo notificar el cambio de estado:", error.message));

    return { registro: actualizado.rows[0], historial: historial.rows[0] };
  } catch (error) {
    if (transaccion) {
      try { await cliente.query("ROLLBACK"); } catch (errorRollback) {
        console.error("No se pudo revertir el cambio de estado:", errorRollback.message);
      }
    }
    throw error;
  } finally {
    cliente.release();
  }
}

function idEntidadValido(entidadTipo, entidadId) {
  const texto = String(entidadId ?? "").trim();
  if (/^[1-9]\d*$/.test(texto)) {
    const numero = Number(texto);
    return Number.isSafeInteger(numero) ? numero : null;
  }
  if (entidadTipo === "postulacion" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(texto)) {
    return texto;
  }
  return null;
}

async function listarHistorial({ db, entidadTipo, entidadId }) {
  if (!ENTIDADES[entidadTipo]) throw errorEstado(400, "Tipo de entidad inválido.");
  const id = idEntidadValido(entidadTipo, entidadId);
  if (id === null) throw errorEstado(400, "ID inválido.");
  const resultado = await db.query(
    `SELECT h.id, h.entidad_tipo, h.entidad_id, h.estado_anterior, h.estado_nuevo,
            h.tipo, h.motivo, h.usuario_id, h.creado_en, u.nombre AS usuario_nombre
     FROM historial_estados h
     LEFT JOIN usuarios_sistema u ON u.id = h.usuario_id
     WHERE h.entidad_tipo = $1 AND h.entidad_id = $2
     ORDER BY h.creado_en ASC, h.id ASC`,
    [entidadTipo, id]
  );
  return resultado.rows;
}

module.exports = { ENTIDADES, cambiarEstadoConHistorial, listarHistorial, errorEstado, idEntidadValido };
