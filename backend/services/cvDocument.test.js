const assert = require("node:assert/strict");
const { test } = require("node:test");
const mammoth = require("mammoth");
const { crearCvDocx } = require("./cvDocument");

test("genera un CV Word con encabezado y secciones sin omitir los datos ingresados", async () => {
  const contenido = await crearCvDocx({
    nombre: "Ana Soto",
    correo: "ana@example.com",
    telefono: "+56 9 1234 5678",
    cargo_postulado: "Técnico de mantenimiento",
    familia_cargo: "Operaciones",
    perfil_profesional: "Experiencia en mantenimiento industrial",
    educacion: "Técnico industrial",
    habilidades: "Mecánica, seguridad",
  });
  const resultado = await mammoth.extractRawText({ buffer: contenido });

  assert.equal(contenido.subarray(0, 2).toString("ascii"), "PK");
  assert.match(resultado.value, /Ana Soto/);
  assert.match(resultado.value, /Técnico de mantenimiento/);
  assert.match(resultado.value, /Perfil profesional/i);
  assert.match(resultado.value, /Experiencia en mantenimiento industrial/);
  assert.match(resultado.value, /Educación y certificaciones/i);
  assert.match(resultado.value, /Habilidades/i);
  assert.match(resultado.value, /Seguridad/i);
  assert.match(resultado.value, /Postulación/i);
});

test("omite secciones vacías en lugar de incluir texto de relleno", async () => {
  const contenido = await crearCvDocx({
    nombre: "Carlos Pérez",
    correo: "carlos@example.com",
    cargo_postulado: "Operario",
    familia_cargo: "Operaciones",
    perfil_profesional: " ",
    educacion: "",
    habilidades: "",
  });
  const resultado = await mammoth.extractRawText({ buffer: contenido });

  assert.doesNotMatch(resultado.value, /Información no ingresada/);
  assert.doesNotMatch(resultado.value, /Educación y certificaciones/i);
  assert.match(resultado.value, /Operario/);
});
