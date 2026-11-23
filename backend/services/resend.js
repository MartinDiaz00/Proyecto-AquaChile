const { Resend } = require("resend");
const { crearHtmlConfirmacionContacto } = require("../templates/confirmacionContacto");

const apiKey = process.env.RESEND_API_KEY;
const cliente = apiKey ? new Resend(apiKey) : null;

function resendDisponible() {
  return Boolean(cliente && process.env.RESEND_TO_EMAIL);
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

module.exports = { resendDisponible, enviarMensajeContacto };
