const assert = require("node:assert/strict");
const { test } = require("node:test");
const { agruparPerfilesProfesionales } = require("./mapaTalento");

function perfil(codigo, cargo, habilidades, perfilProfesional = "Experiencia registrada") {
  return {
    codigo,
    cargo,
    familiaCargo: "Operaciones",
    perfilProfesional,
    educacion: "Formación registrada",
    habilidades,
    nombre: "Calidad, nombre que no debe influir en la clasificación",
    correo: "calidad@example.com",
  };
}

test("agrupa por área profesional y separa perfiles sin datos sin llamar a Ollama", async (t) => {
  t.mock.method(global, "fetch", async () => {
    throw new Error("El mapa rápido no debe realizar solicitudes externas");
  });

  const resultado = agruparPerfilesProfesionales([
    perfil("P1", "Supervisora de Operaciones Acuícolas", "Gestión de biomasa, Bioseguridad acuícola"),
    perfil("P2", "Técnico de Cultivo y Monitoreo", "Monitoreo de oxígeno, Alimentación de peces"),
    perfil("P3", "Analista de Calidad y Bioseguridad", "HACCP, Trazabilidad"),
    { codigo: "P4", cargo: "Ayudante", familiaCargo: "", perfilProfesional: "", educacion: "", habilidades: "" },
  ]);

  assert.equal(resultado.grupos.length, 2);
  const operaciones = resultado.grupos.find((grupo) => grupo.nombre.includes("Operaciones"));
  const calidad = resultado.grupos.find((grupo) => grupo.nombre.includes("Calidad"));
  assert.deepEqual(operaciones.codigosPerfiles, ["P1", "P2"]);
  assert.deepEqual(calidad.codigosPerfiles, ["P3"]);
  assert.deepEqual(resultado.sinDatos, ["P4"]);
});

test("clasifica mantenimiento, logística y personas usando el cargo y las habilidades", () => {
  const resultado = agruparPerfilesProfesionales([
    perfil("P1", "Mecánico de Mantenimiento Industrial", "Bombas, Sistemas hidráulicos"),
    perfil("P2", "Coordinador de Logística y Abastecimiento", "WMS, Inventarios"),
    perfil("P3", "Analista de Reclutamiento y Selección", "Onboarding, Entrevistas por competencias"),
  ]);

  assert.equal(resultado.grupos.length, 3);
  assert.deepEqual(resultado.grupos.map((grupo) => grupo.codigosPerfiles[0]).sort(), ["P1", "P2", "P3"]);
  assert.equal(resultado.sinDatos.length, 0);
});

test("usa habilidades reales del grupo y no depende del largo de los antecedentes", () => {
  const resultado = agruparPerfilesProfesionales([
    perfil("P1", "Mecánico industrial", "Bombas, Motores", "x".repeat(10000)),
    perfil("P2", "Técnico de mantenimiento", "Bombas, Soldadura", "y".repeat(10000)),
  ]);

  assert.equal(resultado.grupos.length, 1);
  assert.equal(resultado.grupos[0].habilidades[0], "Bombas");
  assert.deepEqual(resultado.grupos[0].codigosPerfiles, ["P1", "P2"]);
});
