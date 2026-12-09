const { Resend } = require("resend");
const { crearHtmlConfirmacionContacto } = require("../templates/confirmacionContacto");

const apiKey = process.env.RESEND_API_KEY;
const cliente = apiKey ? new Resend(apiKey) : null;

function resendDisponible() {
  return Boolean(cliente && process.env.RESEND_TO_EMAIL);
}

/**
 * Envía un correo genérico y nunca lanza: devuelve { enviado, id } o
 * { enviado: false, error } para que el llamador decida registrar el fallo.
 */
async function enviarCorreo({ destinatario, asunto, texto, html } = {}) {
  if (!cliente) return { enviado: false, error: "Resend no está configurado." };
  if (!destinatario) return { enviado: false, error: "Falta el destinatario del correo." };
  try {
    const respuesta = await cliente.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev",
      to: destinatario,
      subject: asunto,
      text: texto,
      ...(html ? { html } : {}),
    });
    if (respuesta.error) return { enviado: false, error: respuesta.error.message || "Resend rechazó el envío." };
    if (!respuesta.data?.id) return { enviado: false, error: "Resend no devolvió un identificador." };
    return { enviado: true, id: respuesta.data.id };
  } catch (error) {
    return { enviado: false, error: error.message || "Error enviando correo con Resend." };
  }
}

async function enviarMensajeContacto({ nombre, correo, institucion, asunto, mensaje }) {
  if (!resendDisponible()) {
    throw new Error("Resend no está configurado en el backend.");
  }

  const from = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const [notificacionEquipo, confirmacionContacto] = await Promise.allSettled([
    cliente.emails.send({
      from,
      to: process.env.RESEND_TO_EMAIL,
      replyTo: correo,
      subject: `Contacto AquaChile: ${asunto}`,
      text: [
        `Nombre: ${nombre}`,
        `Correo: ${correo}`,
        `Institución: ${institucion || "No indicada"}`,
        "",
        "Mensaje:",
        mensaje,
      ].join("\n"),
    }),
    cliente.emails.send({
      from,
      to: correo,
      replyTo: process.env.RESEND_TO_EMAIL,
      subject: "Confirmación de recepción — AquaChile",
      text: [
        `Hola ${nombre},`,
        "",
        "Hemos recibido correctamente tu mensaje. El equipo de AquaChile podrá responderte a este correo si es necesario.",
        "",
        `Nombre: ${nombre}`,
        `Correo: ${correo}`,
        `Institución: ${institucion || "No indicada"}`,
        `Asunto: ${asunto}`,
        "",
        "Este es un mensaje automático de confirmación. No necesitas responderlo.",
      ].join("\n"),
      html: crearHtmlConfirmacionContacto({ nombre, correo, institucion, asunto }),
    }),
  ]);

  const describirResultado = (resultado, destino) => {
    if (resultado.status === "rejected") {
      return { enviado: false, error: resultado.reason?.message || `Falló la ${destino}.` };
    }
    if (resultado.value.error) {
      return { enviado: false, error: resultado.value.error.message || `Falló la ${destino}.` };
    }
    if (!resultado.value.data?.id) {
      return { enviado: false, error: `Resend no devolvió el identificador de la ${destino}.` };
    }
    return { enviado: true, id: resultado.value.data.id };
  };

  const resultado = {
    notificacionEquipo: describirResultado(notificacionEquipo, "notificación al equipo"),
    confirmacionContacto: describirResultado(confirmacionContacto, "confirmación al remitente"),
  };

  if (!resultado.notificacionEquipo.enviado && !resultado.confirmacionContacto.enviado) {
    const fallos = [resultado.notificacionEquipo, resultado.confirmacionContacto]
      .map((envio) => envio.error)
      .filter(Boolean);
    throw new Error(`No se pudo entregar ningún correo de Resend. ${fallos.join(" ")}`);
  }

  return resultado;
}

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[caracter]);
}

/** Notifica un avance, reversión o cierre. Nunca adjunta CV ni incluye datos del postulante. */
async function enviarNotificacionEstado({ entidadTipo, entidadId, estadoAnterior, estadoNuevo, tipo, motivo, destinatario, asuntoPersonalizado }) {
  const destino = destinatario || process.env.RESEND_TO_EMAIL;
  if (!cliente || !destino) {
    return { enviado: false, error: "Resend no está configurado." };
  }
  const etiqueta = entidadTipo === "solicitud" ? "Solicitud de evaluación" : "Postulación";
  const accion = tipo === "reversion" ? "reversión" : estadoNuevo === "Finalizada" ? "cierre" : "avance";
  const asunto = asuntoPersonalizado || `AquaChile · ${etiqueta} #${entidadId}: ${accion} a ${estadoNuevo}`;
  const texto = [
    `${etiqueta} #${entidadId}`,
    `Estado anterior: ${estadoAnterior || "sin estado"}`,
    `Estado nuevo: ${estadoNuevo}`,
    `Tipo: ${tipo}`,
    motivo ? `Motivo: ${motivo}` : "",
    "",
    "Este aviso no incluye datos personales ni archivos adjuntos.",
    "Ingresa a la aplicación web de AquaChile con tu cuenta autorizada para revisar el caso.",
  ].filter(Boolean).join("\n");
  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#183A46">
    <div style="max-width:560px;margin:24px auto;border:1px solid #d8e5e4;border-radius:8px;overflow:hidden">
      <div style="background:#0b2239;color:#fff;padding:20px 24px"><h1 style="font-size:18px;margin:0">AquaChile · Notificación del proceso</h1></div>
      <div style="padding:24px">
        <p><strong>${escaparHtml(etiqueta)} #${escaparHtml(entidadId)}</strong></p>
        <table style="width:100%;border-collapse:collapse">
          <tr><td style="padding:6px 0;color:#64747A">Estado anterior</td><td>${escaparHtml(estadoAnterior || "sin estado")}</td></tr>
          <tr><td style="padding:6px 0;color:#64747A">Estado nuevo</td><td><strong>${escaparHtml(estadoNuevo)}</strong></td></tr>
          <tr><td style="padding:6px 0;color:#64747A">Tipo</td><td>${escaparHtml(tipo)}</td></tr>
          ${motivo ? `<tr><td style="padding:6px 0;color:#64747A">Motivo</td><td>${escaparHtml(motivo)}</td></tr>` : ""}
        </table>
        <p style="margin-top:20px;color:#64747A;font-size:12px">Este aviso no incluye datos personales ni archivos adjuntos. Ingresa a la aplicación web de AquaChile con tu cuenta autorizada para revisar el caso.</p>
      </div>
    </div>
  </body></html>`;

  const resultado = await enviarCorreo({ destinatario: destino, asunto, texto, html });
  if (!resultado.enviado) {
    console.error("Error enviando notificación de estado con Resend:", resultado.error);
  }
  return { ...resultado, asunto };
}

module.exports = { resendDisponible, enviarCorreo, enviarMensajeContacto, enviarNotificacionEstado };
