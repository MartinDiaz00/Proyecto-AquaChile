function dominioInstitucional() {
  return String(process.env.INTERNAL_EMAIL_DOMAIN || "aquachile.cl").trim().toLowerCase().replace(/^@/, "");
}

function normalizarCorreo(valor) {
  return String(valor || "").trim().toLowerCase();
}

function esCorreoInstitucional(valor) {
  const correo = normalizarCorreo(valor);
  return correo.endsWith(`@${dominioInstitucional()}`);
}

/**
 * Las cuentas de demostración se autorizan solo si coinciden exactamente con DEMO_EMAIL.
 * Nunca se escribe esa credencial en código, seeds, tests ni documentación.
 */
function esCuentaDemoPermitida(valor) {
  const demo = normalizarCorreo(process.env.DEMO_EMAIL);
  return Boolean(demo) && normalizarCorreo(valor) === demo;
}

function puedeCrearCuentaInterna(valor) {
  return esCorreoInstitucional(valor) || esCuentaDemoPermitida(valor);
}

module.exports = { dominioInstitucional, esCorreoInstitucional, esCuentaDemoPermitida, puedeCrearCuentaInterna };
