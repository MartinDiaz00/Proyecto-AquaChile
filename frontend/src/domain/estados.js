import definiciones from "../../../shared/estados.json";

export const ESTADOS_SOLICITUD = definiciones.solicitud.estados;
export const ESTADOS_POSTULACION = definiciones.postulacion.estados;

export function estadoSiguiente(estados, estadoActual) {
  const indice = estados.indexOf(estadoActual);
  return indice >= 0 && indice < estados.length - 1 ? estados[indice + 1] : null;
}

export function estadoAnterior(estados, estadoActual) {
  const indice = estados.indexOf(estadoActual);
  return indice > 0 ? estados[indice - 1] : null;
}
