// Prueba manual de envío real con Resend (Fase 2).
// No enviar sin autorización: requiere DESTINATARIO_PRUEBA_EMAIL en backend/.env
// (un correo de prueba autorizado por el equipo; nunca credenciales en el chat).
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { enviarCorreo } = require("../services/resend");

async function main() {
  const destinatario = String(process.env.DESTINATARIO_PRUEBA_EMAIL || "").trim();
  if (!destinatario) {
    console.log("FALTA_DESTINATARIO: define DESTINATARIO_PRUEBA_EMAIL en backend/.env con un correo de prueba autorizado y vuelve a ejecutar: node scripts/prueba-resend.js");
    process.exitCode = 2;
    return;
  }

  const resultado = await enviarCorreo({
    destinatario,
    asunto: "SGP Psicolaboral AquaChile · Correo de prueba (Resend)",
    texto: "Este es un correo de prueba del backend (scripts/prueba-resend.js). Si lo recibiste, la integración con Resend está operativa.",
    html: "<!doctype html><html lang=\"es\"><body style=\"font-family:Arial,sans-serif;color:#183A46\"><h1>Correo de prueba — SGP Psicolaboral AquaChile</h1><p>Si recibiste este mensaje, la integración con Resend está operativa.</p></body></html>",
  });

  if (resultado.enviado) {
    console.log(`RESEND_OK destinatario=${destinatario} id=${resultado.id}`);
    return;
  }
  console.log(`RESEND_FALLIDO: ${resultado.error}`);
  console.log("Revisa RESEND_API_KEY, RESEND_FROM_EMAIL (dominio verificado) y RESEND_TO_EMAIL en backend/.env.");
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(`RESEND_ERROR_INESPERADO: ${error.message}`);
  process.exitCode = 1;
});
