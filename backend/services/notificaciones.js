const { enviarCorreo, enviarNotificacionEstado } = require("./resend");

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[caracter]);
}

async function registrarNotificacion(db, { evento, destinatario, entidadTipo, entidadId, asunto, resultado }) {
  if (!db || typeof db.query !== "function") return;
  const estado = resultado?.enviado ? "enviada" : "fallida";
  try {
    await db.query(
      `INSERT INTO notificaciones
         (evento, destinatario, entidad_tipo, entidad_id, asunto, estado, proveedor_id, error)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        evento,
        destinatario || null,
        entidadTipo || null,
        entidadId ?? null,
        asunto || null,
        estado,
        resultado?.id || null,
        resultado?.enviado ? null : String(resultado?.error || "No se pudo enviar la notificación.").slice(0, 2000),
      ]
    );
  } catch (error) {
    // La trazabilidad nunca debe romper el flujo principal (p. ej. migración pendiente).
    console.error("No se pudo registrar la notificación:", error.message);
  }
}

/**
 * Envía un correo del proceso y deja registro en `notificaciones`.
 * Nunca lanza: si Resend no está configurado, el intento se registra como fallido.
 */
async function notificarEventoProceso({
  db = null,
  enviar = enviarCorreo,
  evento,
  destinatario,
  entidadTipo = null,
  entidadId = null,
  asunto,
  titulo,
  descripcion,
  detalles = [],
}) {
  const lineas = [titulo || asunto, "", descripcion || ""].filter(Boolean);
  for (const detalle of detalles) {
    if (detalle?.valor) lineas.push(`${detalle.etiqueta}: ${detalle.valor}`);
  }
  lineas.push("", "Este mensaje no incluye archivos adjuntos ni datos sensibles.", "Ingresa a la aplicación web de AquaChile con tu cuenta autorizada para revisar el caso.");
  const texto = lineas.filter((linea) => linea !== "").join("\n");

  const filasDetalles = detalles
    .filter((detalle) => detalle?.valor)
    .map((detalle) => `<tr><td style="padding:6px 0;color:#64747A">${escaparHtml(detalle.etiqueta)}</td><td>${escaparHtml(detalle.valor)}</td></tr>`)
    .join("");

  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#183A46">
    <div style="max-width:560px;margin:24px auto;border:1px solid #d8e5e4;border-radius:8px;overflow:hidden">
      <div style="background:#0b2239;color:#fff;padding:20px 24px"><h1 style="font-size:18px;margin:0">${escaparHtml(titulo || "AquaChile")}</h1></div>
      <div style="padding:24px">
        ${descripcion ? `<p>${escaparHtml(descripcion)}</p>` : ""}
        ${filasDetalles ? `<table style="width:100%;border-collapse:collapse">${filasDetalles}</table>` : ""}
        <p style="margin-top:20px;color:#64747A;font-size:12px">Este mensaje no incluye archivos adjuntos ni datos sensibles. Ingresa a la aplicación web de AquaChile con tu cuenta autorizada para revisar el caso.</p>
      </div>
    </div>
  </body></html>`;

  let resultado;
  try {
    resultado = destinatario
      ? await enviar({ destinatario, asunto, texto, html })
      : { enviado: false, error: "Falta el destinatario de la notificación." };
  } catch (error) {
    resultado = { enviado: false, error: error.message || "Error enviando notificación." };
  }
  await registrarNotificacion(db, { evento, destinatario, entidadTipo, entidadId, asunto, resultado });
  return resultado;
}

/**
 * Notifica un cambio de estado al equipo y, cuando se entrega el correo de la
 * persona, también a ella. Cada envío queda registrado. Nunca lanza.
 */
async function notificarEstadoConRegistro({
  db = null,
  enviarEstado = enviarNotificacionEstado,
  entidadTipo,
  entidadId,
  estadoAnterior,
  estadoNuevo,
  tipo,
  motivo,
  correoPersona = null,
}) {
  const correoEquipo = process.env.RESEND_TO_EMAIL || null;
  const accion = tipo === "reversion" ? "reversión" : estadoNuevo === "Finalizada" || estadoNuevo === "Contratada" ? "cierre" : "avance";
  const evento = tipo === "reversion" ? "estado_revertido" : "estado_actualizado";
  const datos = { entidadTipo, entidadId, estadoAnterior, estadoNuevo, tipo, motivo };

  const resultados = [];
  try {
    const resultadoEquipo = await enviarEstado({ ...datos, destinatario: correoEquipo });
    resultados.push(resultadoEquipo);
    await registrarNotificacion(db, {
      evento,
      destinatario: correoEquipo,
      entidadTipo,
      entidadId,
      asunto: resultadoEquipo?.asunto,
      resultado: resultadoEquipo,
    });
  } catch (error) {
    resultados.push({ enviado: false, error: error.message });
  }

  if (correoPersona) {
    try {
      const asuntoPersonalizado = entidadTipo === "postulacion"
        ? `Actualización de tu postulación: ${estadoNuevo} · AquaChile`
        : undefined;
      const resultadoPersona = await enviarEstado({ ...datos, destinatario: correoPersona, asuntoPersonalizado });
      resultados.push(resultadoPersona);
      await registrarNotificacion(db, {
        evento: `${evento}_persona`,
        destinatario: correoPersona,
        entidadTipo,
        entidadId,
        asunto: resultadoPersona?.asunto,
        resultado: resultadoPersona,
      });
    } catch (error) {
      resultados.push({ enviado: false, error: error.message });
    }
  }
  return resultados;
}

module.exports = { notificarEventoProceso, notificarEstadoConRegistro, registrarNotificacion };
