const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  digitoVerificadorRut,
  normalizarRut,
  esRutValido,
  normalizarTelefonoChile,
  esTelefonoChileValido,
} = require("./validaciones");

test("RUT: calcula el dígito verificador por módulo 11", () => {
  assert.equal(digitoVerificadorRut("11111111"), "1");
  assert.equal(digitoVerificadorRut("12345678"), "5");
  assert.equal(digitoVerificadorRut("6000000"), "K");
  assert.equal(digitoVerificadorRut("11111117"), "0");
});

test("RUT: normaliza formatos con puntos/guión y rechaza dígitos incorrectos", () => {
  assert.equal(normalizarRut("12.345.678-5"), "12345678-5");
  assert.equal(normalizarRut("12345678-5"), "12345678-5");
  assert.equal(normalizarRut("123456785"), "12345678-5");
  assert.equal(normalizarRut(" 6.000.000-k "), "6000000-K");
  assert.equal(normalizarRut("11.111.111-1"), "11111111-1");

  assert.equal(normalizarRut("12345678-9"), null);
  assert.equal(normalizarRut("123456-5"), null);
  assert.equal(normalizarRut("abcdefgh-5"), null);
  assert.equal(normalizarRut(""), null);
  assert.equal(normalizarRut(null), null);
  assert.equal(esRutValido("11111111-1"), true);
  assert.equal(esRutValido("11111111-2"), false);
});

test("teléfono +56: normaliza móvil y fijo, con y sin código de país", () => {
  assert.equal(normalizarTelefonoChile("+56 9 1234 5678"), "+56912345678");
  assert.equal(normalizarTelefonoChile("+56912345678"), "+56912345678");
  assert.equal(normalizarTelefonoChile("9 1234 5678"), "+56912345678");
  assert.equal(normalizarTelefonoChile("+56 2 1234 5678"), "+56212345678");
  assert.equal(normalizarTelefonoChile("+56 (9) 1234-5678"), "+56912345678");
  // Formatos típicos de Google Forms: sin "+" inicial o con apóstrofo de planilla.
  assert.equal(normalizarTelefonoChile("56912345678"), "+56912345678");
  assert.equal(normalizarTelefonoChile("56 9 1234 5678"), "+56912345678");
  assert.equal(normalizarTelefonoChile("'56912345678"), "+56912345678");

  assert.equal(normalizarTelefonoChile("12345678"), null);
  assert.equal(normalizarTelefonoChile("+56 1 1234 5678"), null);
  assert.equal(normalizarTelefonoChile("+56 9 123 456"), null);
  assert.equal(normalizarTelefonoChile(""), null);
  assert.equal(normalizarTelefonoChile(null), null);
  assert.equal(esTelefonoChileValido("+56 9 8765 4321"), true);
  assert.equal(esTelefonoChileValido("teléfono"), false);
});
