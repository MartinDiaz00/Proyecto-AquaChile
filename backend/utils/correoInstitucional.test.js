const assert = require("node:assert/strict");
const { test } = require("node:test");
const { dominioInstitucional, esCorreoInstitucional, esCuentaDemoPermitida, puedeCrearCuentaInterna } = require("./correoInstitucional");

test("solo acepta el dominio interno configurado o la cuenta demo explícita", (t) => {
  const previoDominio = process.env.INTERNAL_EMAIL_DOMAIN;
  const previoDemo = process.env.DEMO_EMAIL;
  t.after(() => {
    if (previoDominio === undefined) delete process.env.INTERNAL_EMAIL_DOMAIN; else process.env.INTERNAL_EMAIL_DOMAIN = previoDominio;
    if (previoDemo === undefined) delete process.env.DEMO_EMAIL; else process.env.DEMO_EMAIL = previoDemo;
  });
  process.env.INTERNAL_EMAIL_DOMAIN = "aquachile.cl";
  delete process.env.DEMO_EMAIL;
  assert.equal(dominioInstitucional(), "aquachile.cl");
  assert.equal(esCorreoInstitucional("Analista@AquaChile.CL"), true);
  assert.equal(esCorreoInstitucional("persona@example.com"), false);
  assert.equal(puedeCrearCuentaInterna("persona@example.com"), false);
  process.env.DEMO_EMAIL = "demo@example.com";
  assert.equal(esCuentaDemoPermitida("DEMO@example.com"), true);
  assert.equal(puedeCrearCuentaInterna("demo@example.com"), true);
  assert.equal(esCuentaDemoPermitida("otra@example.com"), false);
});
