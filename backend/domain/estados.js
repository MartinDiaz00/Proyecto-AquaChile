const definiciones = require("../../shared/estados.json");

const TIPOS = Object.freeze(Object.keys(definiciones));

function definicion(tipo) {
  const valor = definiciones[tipo];
  if (!valor) throw new Error(`Tipo de entidad de estado desconocido: ${tipo}`);
  return valor;
}

/**
 * Valida un cambio de estado y determina si es avance o reversión.
 * No modifica la base: la ruta debe ejecutar el cambio y el historial en una transacción.
 * @returns {{valida:boolean,status?:number,tipo?:'avance'|'reversion',error?:string,estadoNuevo?:string}}
 */
function evaluarTransicion(tipo, estadoAnterior, estadoNuevo, motivo) {
  const { estados, permitirSaltoAvance } = definicion(tipo);
  const nuevo = String(estadoNuevo || "").trim();
  const anterior = String(estadoAnterior || "").trim();
  if (!estados.includes(nuevo)) {
    return { valida: false, status: 422, error: `El estado debe ser uno de: ${estados.join(", ")}.` };
  }
  if (nuevo === anterior) {
    return { valida: false, status: 422, error: "El nuevo estado debe ser distinto del actual." };
  }
  const indiceAnterior = estados.indexOf(anterior);
  const indiceNuevo = estados.indexOf(nuevo);
  if (indiceAnterior === -1) {
    return { valida: false, status: 422, error: "El estado actual no es válido; revisa el registro." };
  }

  const esAvance = indiceNuevo > indiceAnterior;
  if (esAvance && !permitirSaltoAvance && indiceNuevo !== indiceAnterior + 1) {
    return { valida: false, status: 422, error: `Avanza en orden: de ${anterior} solo puedes pasar a ${estados[indiceAnterior + 1]}.` };
  }
  if (!esAvance && !String(motivo || "").trim()) {
    return { valida: false, status: 422, error: "Indica el motivo para volver a un estado anterior." };
  }
  return { valida: true, tipo: esAvance ? "avance" : "reversion", estadoNuevo: nuevo };
}

function estados(tipo) {
  return [...definicion(tipo).estados];
}

function estadoSiguiente(tipo, estadoActual) {
  const lista = estados(tipo);
  const indice = lista.indexOf(estadoActual);
  return indice >= 0 && indice < lista.length - 1 ? lista[indice + 1] : null;
}

function estadoAnterior(tipo, estadoActual) {
  const lista = estados(tipo);
  const indice = lista.indexOf(estadoActual);
  return indice > 0 ? lista[indice - 1] : null;
}

module.exports = { TIPOS, estados, definicion, evaluarTransicion, estadoSiguiente, estadoAnterior };
