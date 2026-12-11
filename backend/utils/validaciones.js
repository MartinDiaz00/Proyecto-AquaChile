// Validaciones chilenas compartidas por el backend (RUT y teléfono +56).
// Espejo de frontend/src/utils/validaciones.js: mantener ambas copias en sintonía.

function digitoVerificadorRut(cuerpo) {
  let suma = 0;
  let factor = 2;
  for (let i = String(cuerpo).length - 1; i >= 0; i -= 1) {
    suma += Number(String(cuerpo)[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

/**
 * Normaliza un RUT chileno a "12345678-5" o devuelve null si el formato
 * o el dígito verificador no son válidos. Acepta puntos y guión opcionales.
 */
function normalizarRut(valor) {
  if (valor === null || valor === undefined) return null;
  const limpio = String(valor).replace(/[\s.]/g, "").toUpperCase();
  const coincidencia = limpio.match(/^(\d{7,8})-?([\dK])$/);
  if (!coincidencia) return null;
  const [, cuerpo, verificador] = coincidencia;
  if (digitoVerificadorRut(cuerpo) !== verificador) return null;
  return `${cuerpo}-${verificador}`;
}

function esRutValido(valor) {
  return normalizarRut(valor) !== null;
}

/**
 * Normaliza un teléfono chileno a "+56XXXXXXXXX" (compacto) o devuelve null.
 * Acepta móvil (9 partiendo en 9), fijo de Santiago (2 + 8 dígitos) y fijo
 * regional (8 dígitos tras el +56), con espacios opcionales; también acepta
 * el móvil sin código de país.
 */
function normalizarTelefonoChile(valor) {
  if (valor === null || valor === undefined) return null;
  // Google Forms / Apps Script a veces entrega el número sin el "+" inicial
  // (o con apóstrofo de Excel/Sheets); se acepta 56… y se normaliza a +56….
  const limpio = String(valor).replace(/[\s()-]/g, "").replace(/^'/, "");
  if (/^\+569\d{8}$/.test(limpio)) return limpio;
  if (/^\+562\d{8}$/.test(limpio)) return limpio;
  if (/^\+56\d{8}$/.test(limpio)) return limpio;
  if (/^569\d{8}$/.test(limpio)) return `+${limpio}`;
  if (/^562\d{8}$/.test(limpio)) return `+${limpio}`;
  if (/^56\d{8}$/.test(limpio)) return `+${limpio}`;
  if (/^9\d{8}$/.test(limpio)) return `+56${limpio}`;
  return null;
}

function esTelefonoChileValido(valor) {
  return normalizarTelefonoChile(valor) !== null;
}

module.exports = {
  digitoVerificadorRut,
  normalizarRut,
  esRutValido,
  normalizarTelefonoChile,
  esTelefonoChileValido,
};
