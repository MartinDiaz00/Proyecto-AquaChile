import { apiFetch } from "./api";

export async function enviarMensajeContacto(datos) {
  const response = await apiFetch("/contacto/enviar", {
    method: "POST",
    body: JSON.stringify(datos),
  });
  const resultado = await response.safeJson();
  if (!response.ok) {
    throw new Error(resultado.error || resultado.mensaje || "No se pudo enviar el mensaje.");
  }
  return resultado;
}
