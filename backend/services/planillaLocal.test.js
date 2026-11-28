const assert = require("node:assert/strict");
const { test } = require("node:test");
const { analizarPerfilesLocal, detectarPosiblesDuplicadosLocal } = require("./planillaLocal");

test("extrae habilidades y experiencia literales y limita cargos a la lista registrada", () => {
  const [resultado] = analizarPerfilesLocal([{
    codigo: "C1",
    cargo: "Técnico de mantenimiento industrial",
    familiaCargo: "Operaciones",
    perfilProfesional: "Experiencia en mantención de bombas. Ha implementado mantenimiento preventivo.",
    educacion: "Técnico acuícola",
    habilidades: "Mantenimiento preventivo, seguridad, Excel avanzado",
    nombre: "Ana Soto",
    correo: "ana@example.com",
  }], ["Técnico de mantenimiento", "Abogado", "Operaria de planta"]);

  assert.deepEqual(resultado.habilidades, [
    { nombre: "Mantenimiento preventivo", evidencia: "Mantenimiento preventivo" },
    { nombre: "seguridad", evidencia: "seguridad" },
    { nombre: "Excel avanzado", evidencia: "Excel avanzado" },
  ]);
  assert.equal(resultado.experiencia.length, 2);
  assert.equal(resultado.experiencia[0].evidencia, "Experiencia en mantención de bombas.");
  assert.equal(resultado.cargosRelacionados.length, 1);
  assert.equal(resultado.cargosRelacionados[0].cargo, "Técnico de mantenimiento");
  assert.ok(!resultado.cargosRelacionados.some((cargo) => cargo.cargo === "Abogado"));
  assert.deepEqual(resultado.advertencias, []);
});

test("no inventa sugerencias ni oculta perfiles incompletos", () => {
  const [resultado] = analizarPerfilesLocal([{
    codigo: "C1",
    cargo: "Ayudante",
    familiaCargo: "",
    perfilProfesional: "",
    educacion: "",
    habilidades: "",
  }], ["Abogado"]);

  assert.deepEqual(resultado.habilidades, []);
  assert.deepEqual(resultado.experiencia, []);
  assert.deepEqual(resultado.cargosRelacionados, []);
  assert.deepEqual(resultado.advertencias, ["No hay datos profesionales suficientes para generar sugerencias."]);
});

test("detecta duplicados solo por nombre, correo o teléfono y no por similitud profesional", () => {
  const perfiles = [
    { codigo: "P1", nombre: "José Pérez", correo: "jose@example.com", telefono: "+56 9 1234 5678", perfilProfesional: "Mantenimiento industrial", habilidades: "Bombas" },
    { codigo: "P2", nombre: "Jose Perez", correo: "otro@example.com", telefono: "999", perfilProfesional: "Calidad", habilidades: "HACCP" },
    { codigo: "P3", nombre: "Persona distinta", correo: "JOSE@example.com", telefono: "888", perfilProfesional: "Logística", habilidades: "Inventarios" },
    { codigo: "P4", nombre: "Profesional similar", correo: "similar@example.com", telefono: "777", perfilProfesional: "Mantenimiento industrial", habilidades: "Bombas" },
  ];

  const pares = detectarPosiblesDuplicadosLocal(perfiles);
  assert.equal(pares.length, 2);
  assert.ok(pares.some((par) => par.codigoA === "P1" && par.codigoB === "P2" && par.nivel === "media" && par.motivos.includes("Nombre completo igual")));
  assert.ok(pares.some((par) => par.codigoA === "P1" && par.codigoB === "P3" && par.nivel === "alta" && par.motivos.includes("Correo igual")));
  assert.ok(!pares.some((par) => par.codigoB === "P4" || par.codigoA === "P4"));
});
