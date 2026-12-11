const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  agruparPerfilesProfesionales,
  detectarPosiblesDuplicados,
  buscarPerfilesParaCargo,
  analizarPerfilesParaPlanilla,
  analizarCv,
  generarPreguntasEntrevista,
  sugerirAspectosIndagar,
  extraerCvLocal,
} = require("./llm.jsx");

const perfiles = [
  {
    codigo: "P1",
    cargo: "Técnico de mantenimiento",
    familiaCargo: "Operaciones",
    perfilProfesional: "Experiencia en mantenimiento industrial",
    educacion: "Técnico industrial",
    habilidades: "Mecánica, seguridad",
  },
  {
    codigo: "P2",
    cargo: "Analista",
    familiaCargo: "Administración",
    perfilProfesional: "",
    educacion: "",
    habilidades: "",
  },
];

test("agrupa los perfiles con datos y separa los que no tienen información profesional", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.messages[1].content.includes("P1"), true);
    assert.equal(body.messages[1].content.includes("P2"), false);
    assert.equal(body.stream, false);
    assert.equal(body.options.num_predict, 1000);
    assert.equal(body.options.temperature, 0);
    assert.equal(typeof body.format, "object");
    assert.deepEqual(body.format.properties.grupos.items.properties.codigosPerfiles.items.enum, ["P1"]);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          grupos: [{
            nombre: "Mantenimiento industrial",
            descripcion: "Perfiles con experiencia técnica en mantenimiento.",
            habilidades: ["Mecánica"],
            codigosPerfiles: ["P1"],
          }],
        }),
      },
    }));
  });

  const mapa = await agruparPerfilesProfesionales(perfiles);
  assert.deepEqual(mapa.grupos[0].codigosPerfiles, ["P1"]);
  assert.deepEqual(mapa.sinDatos, ["P2"]);
});

test("limita el texto de cada perfil para no agotar el contexto del mapa", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    const entrada = JSON.parse(body.messages[1].content.split(":\n")[1]);
    assert.equal(entrada[0].perfilProfesional.length, 450);
    assert.equal(entrada[0].educacion.length, 220);
    assert.equal(entrada[0].habilidades.length, 350);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          grupos: [{ nombre: "Grupo", descripcion: "Descripción", habilidades: [], codigosPerfiles: ["P1"] }],
        }),
      },
    }));
  });

  await agruparPerfilesProfesionales([{
    ...perfiles[0],
    perfilProfesional: "a".repeat(900),
    educacion: "b".repeat(500),
    habilidades: "c".repeat(700),
  }]);
});

test("rechaza grupos si la IA omite o duplica perfiles", async (t) => {
  t.mock.method(global, "fetch", async () => new Response(JSON.stringify({
    message: {
      content: JSON.stringify({
        grupos: [{
          nombre: "Grupo",
          descripcion: "Descripción",
          habilidades: [],
          codigosPerfiles: ["P1", "P1"],
        }],
      }),
    },
  })));

  await assert.rejects(agruparPerfilesProfesionales(perfiles.slice(0, 1)), /duplicados o desconocidos/);
});

test("devuelve posibles duplicados y normaliza el orden de cada par", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    const textoEntrada = body.messages[1].content;
    assert.match(textoEntrada, /ana@example\.com/);
    assert.match(textoEntrada, /P1/);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          pares: [{
            codigoA: "P2",
            codigoB: "P1",
            nivel: "alta",
            motivos: ["Correo igual"],
          }],
        }),
      },
    }));
  });

  const resultado = await detectarPosiblesDuplicados([
    { ...perfiles[0], nombre: "Ana", correo: "ana@example.com", telefono: "+56911111111" },
    { ...perfiles[0], codigo: "P2", nombre: "Ana Soto", correo: "ANA@example.com", telefono: "+56911111111" },
  ]);
  assert.deepEqual(resultado, [{
    codigoA: "P1",
    codigoB: "P2",
    nivel: "alta",
    motivos: ["Correo igual"],
  }]);
});

test("rechaza referencias a candidatos desconocidos en los duplicados", async (t) => {
  t.mock.method(global, "fetch", async () => new Response(JSON.stringify({
    message: {
      content: JSON.stringify({
        pares: [{
          codigoA: "P1",
          codigoB: "P3",
          nivel: "media",
          motivos: ["Perfiles similares"],
        }],
      }),
    },
  })));

  await assert.rejects(
    detectarPosiblesDuplicados(perfiles.slice(0, 1).concat({ ...perfiles[0], codigo: "P2" })),
    /par de posibles duplicados inválido/
  );
});

test("descarta alertas basadas solo en similitud profesional", async (t) => {
  t.mock.method(global, "fetch", async () => new Response(JSON.stringify({
    message: {
      content: JSON.stringify({
        pares: [{
          codigoA: "P1",
          codigoB: "P2",
          nivel: "alta",
          motivos: ["Misma familia de cargo", "Habilidades similares"],
        }],
      }),
    },
  })));

  const resultado = await detectarPosiblesDuplicados([
    {
      ...perfiles[0],
      codigo: "P1",
      nombre: "Camila Soto",
      correo: "camila@example.com",
      telefono: "111",
      cargo: "Profesional B",
      familiaCargo: "Mantenimiento",
    },
    {
      ...perfiles[0],
      codigo: "P2",
      nombre: "Diego Muñoz",
      correo: "diego@example.com",
      telefono: "222",
      cargo: "Profesional B",
      familiaCargo: "Mantenimiento",
    },
  ]);

  assert.deepEqual(resultado, []);
});

test("genera una guía estructurada de entrevista sin datos identificatorios", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.messages[1].content, /Cargo: Técnico de mantenimiento/);
    assert.doesNotMatch(body.messages[1].content, /Ana Soto|ana@example\.com/);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          secciones: [{
            tema: "Experiencia técnica",
            preguntas: ["¿Qué mantenimiento preventivo ha realizado?"],
          }],
        }),
      },
    }));
  });

  const resultado = await generarPreguntasEntrevista(
    "Técnico de mantenimiento",
    "Operaciones",
    "Experiencia en mantenimiento industrial",
    "Técnico industrial",
    "Mecánica, seguridad"
  );

  assert.deepEqual(resultado, [{
    tema: "Experiencia técnica",
    preguntas: ["¿Qué mantenimiento preventivo ha realizado?"],
  }]);
});

test("detecta el mismo teléfono aunque Ollama no devuelva el par", async (t) => {
  t.mock.method(global, "fetch", async () => new Response(JSON.stringify({
    message: { content: JSON.stringify({ pares: [] }) },
  })));

  const resultado = await detectarPosiblesDuplicados([
    { ...perfiles[0], codigo: "P1", nombre: "Juan Perez", telefono: "+56 9 1234 5678" },
    { ...perfiles[1], codigo: "P2", nombre: "Jose", telefono: "56912345678" },
  ]);

  assert.deepEqual(resultado, [{
    codigoA: "P1",
    codigoB: "P2",
    nivel: "alta",
    motivos: ["Teléfono igual"],
  }]);
});

test("detecta el mismo nombre completo aunque el cargo sea diferente", async (t) => {
  t.mock.method(global, "fetch", async () => new Response(JSON.stringify({
    message: { content: JSON.stringify({ pares: [] }) },
  })));

  const resultado = await detectarPosiblesDuplicados([
    { ...perfiles[0], codigo: "P1", nombre: "Juan Perez", cargo: "Buzo" },
    { ...perfiles[1], codigo: "P2", nombre: "Juan Perez", cargo: "Analista" },
  ]);

  assert.deepEqual(resultado, [{
    codigoA: "P1",
    codigoB: "P2",
    nivel: "media",
    motivos: ["Nombre completo igual"],
  }]);
});

test("busca perfiles por criterios laborales sin enviar datos identificatorios", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    const entrada = body.messages[1].content;
    assert.match(entrada, /Técnico de mantenimiento/);
    assert.match(entrada, /Mecánica, seguridad/);
    assert.doesNotMatch(entrada, /nombre|correo|telefono|Ana Soto/i);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          perfiles: [{ codigo: "P1", motivos: ["Experiencia en mantenimiento industrial."] }],
        }),
      },
    }));
  });

  const resultado = await buscarPerfilesParaCargo(
    "Mecánico",
    "Operaciones",
    "Mantenimiento preventivo",
    [{
      ...perfiles[0],
      codigo: "P1",
      nombre: "Ana Soto",
      correo: "ana@example.com",
      telefono: "+56911111111",
    }]
  );
  assert.deepEqual(resultado, [{
    codigo: "P1",
    motivos: ["Experiencia en mantenimiento industrial."],
  }]);
});

test("rechaza perfiles sugeridos fuera de la lista proporcionada", async (t) => {
  t.mock.method(global, "fetch", async () => new Response(JSON.stringify({
    message: {
      content: JSON.stringify({
        perfiles: [{ codigo: "P9", motivos: ["Coincidencia"] }],
      }),
    },
  })));

  await assert.rejects(
    buscarPerfilesParaCargo("Mecánico", "Operaciones", "", [perfiles[0]]),
    /perfiles desconocidos o repetidos/
  );
});

test("genera sugerencias con citas verificables y limita los cargos a la lista disponible", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    const entrada = body.messages[1].content;
    assert.match(entrada, /Experiencia en mantención de bombas/);
    assert.doesNotMatch(entrada, /Ana Soto|ana@example\.com|teléfono/i);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          perfiles: [{
            codigo: "C1",
            habilidades: [
              { nombre: "Mantenimiento preventivo", evidencia: "Mantenimiento preventivo" },
              { nombre: "Excel", evidencia: "Excel avanzado" },
            ],
            experiencia: [{
              descripcion: "Mantención de bombas",
              evidencia: "mantención de bombas",
            }],
            cargosRelacionados: [
              {
                cargo: "Técnico de mantenimiento",
                motivo: "La experiencia menciona mantención de equipos.",
                evidencia: "mantención de bombas",
              },
              {
                cargo: "Abogado",
                motivo: "Coincidencia no disponible.",
                evidencia: "mantención de bombas",
              },
            ],
          }],
        }),
      },
    }));
  });

  const [resultado] = await analizarPerfilesParaPlanilla(
    [{
      codigo: "C1",
      cargo: "Operaria de planta",
      familiaCargo: "Operaciones",
      perfilProfesional: "Experiencia en mantención de bombas",
      educacion: "Técnico acuícola",
      habilidades: "Mantenimiento preventivo, seguridad",
      nombre: "Ana Soto",
      correo: "ana@example.com",
    }],
    ["Técnico de mantenimiento", "Operaria de planta"]
  );

  assert.deepEqual(resultado.habilidades, [{
    nombre: "Mantenimiento preventivo",
    evidencia: "Mantenimiento preventivo",
  }]);
  assert.equal(resultado.experiencia.length, 1);
  assert.equal(resultado.cargosRelacionados.length, 1);
  assert.equal(resultado.cargosRelacionados[0].cargo, "Técnico de mantenimiento");
  assert.equal(resultado.advertencias.length, 1);
});

test("serializa consultas para no ejecutar inferencias concurrentes en Ollama", async (t) => {
  let consultasActivas = 0;
  let maximoConsultasActivas = 0;
  t.mock.method(global, "fetch", async () => {
    consultasActivas += 1;
    maximoConsultasActivas = Math.max(maximoConsultasActivas, consultasActivas);
    await new Promise((resolve) => setTimeout(resolve, 10));
    consultasActivas -= 1;
    return new Response(JSON.stringify({ message: { content: "ok" } }));
  });

  await Promise.all([
    require("./llm.jsx").preguntar("sistema", "consulta 1"),
    require("./llm.jsx").preguntar("sistema", "consulta 2"),
  ]);
  assert.equal(maximoConsultasActivas, 1);
});

test("analiza un CV y conserva solo citas encontradas en el texto fuente", async (t) => {
  t.mock.method(global, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.messages[0].content, /no inventes/i);
    assert.match(body.messages[1].content, /Técnico en acuicultura/);
    assert.equal(body.stream, false);
    return new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          perfilProfesional: {
            texto: "Formación técnica en acuicultura",
            evidencias: ["Técnico en acuicultura"],
          },
          educacion: {
            texto: "Técnico en acuicultura",
            evidencias: ["Técnico en acuicultura"],
          },
          habilidades: {
            texto: "Excel avanzado",
            evidencias: ["excel avanzado", "Experiencia inventada"],
          },
        }),
      },
    }));
  });

  const resultado = await analizarCv(
    "Técnico en acuicultura. Manejo de Excel avanzado."
  );
  assert.deepEqual(resultado.perfilProfesional, {
    texto: "Formación técnica en acuicultura",
    evidencias: ["Técnico en acuicultura"],
  });
  assert.deepEqual(resultado.habilidades, {
    texto: "Excel avanzado",
    evidencias: ["Excel avanzado"],
  });
});

test("fallback local: extrae campos literales del CV sin IA", () => {
  const resultado = extraerCvLocal(
    "Tecnico en acuicultura con experiencia en buceo comercial. Manejo de Excel avanzado y capacidad de trabajo en equipo. Disponibilidad inmediata para turnos rotativos."
  );
  assert.match(resultado.educacion.texto, /Tecnico en acuicultura/);
  assert.match(resultado.habilidades.texto, /Manejo de Excel/);
  assert.ok(resultado.educacion.evidencias.length > 0);
  assert.ok(resultado.perfilProfesional.texto.length > 0);
});

test("fallback local: si Ollama no responde, analizarCv usa la extracci�n determinista", async (t) => {
  t.mock.method(global, "fetch", async () => { throw new Error("Ollama ca�do"); });
  const resultado = await analizarCv("Tecnico industrial con experiencia en mantencion de bombas. Manejo de Excel avanzado.");
  assert.match(resultado.educacion.evidencias.join(" "), /Tecnico industrial/);
  assert.match(resultado.habilidades.texto, /Manejo de Excel/);
});

test("fallback local: con IA_FALLBACK_LOCAL=false se propaga el error de Ollama", async (t) => {
  const previo = process.env.IA_FALLBACK_LOCAL;
  process.env.IA_FALLBACK_LOCAL = "false";
  t.after(() => {
    if (previo === undefined) delete process.env.IA_FALLBACK_LOCAL;
    else process.env.IA_FALLBACK_LOCAL = previo;
  });
  t.mock.method(global, "fetch", async () => { throw new Error("Ollama ca�do"); });
  await assert.rejects(
    () => analizarCv("Tecnico industrial con experiencia en mantencion."),
    /Ollama ca�do/,
  );
  await assert.rejects(
    () => sugerirAspectosIndagar("Buzo", "Operaciones"),
    /Ollama ca�do/,
  );
});

test("fallback local: aspectos y gu�a de entrevista deterministas si Ollama no responde", async (t) => {
  t.mock.method(global, "fetch", async () => { throw new Error("Ollama ca�do"); });

  const aspectos = await sugerirAspectosIndagar("Buzo profesional", "Operaciones");
  assert.match(aspectos, /Buzo profesional/);
  assert.match(aspectos, /revisi.n humana/);

  const guia = await generarPreguntasEntrevista("Buzo profesional", "Operaciones", "", "", "");
  assert.equal(guia[0].tema, "Experiencia relacionada");
  assert.match(guia[0].preguntas[0], /Buzo profesional/);
  assert.ok(guia.length >= 3);
});

test("fallback de guia: las preguntas cambian segun el perfil, la educacion y las habilidades", async (t) => {
  t.mock.method(global, "fetch", async () => { throw new Error("Ollama caido"); });

  const guiaBuzo = await generarPreguntasEntrevista(
    "Buzo profesional",
    "Operaciones",
    "Buzo comercial con experiencia en mantencion submarina en centros de cultivo.",
    "Tecnico en acuicultura. Curso de buceo comercial.",
    "buceo comercial, mantencion de redes, seguridad operacional"
  );
  const textoBuzo = JSON.stringify(guiaBuzo);
  assert.match(textoBuzo, /buceo comercial/);
  assert.match(textoBuzo, /mantencion submarina/);
  assert.match(textoBuzo, /Tecnico en acuicultura/);
  assert.match(textoBuzo, /seguridad en el agua/);

  const guiaAnalista = await generarPreguntasEntrevista(
    "Analista de datos",
    "Profesional A",
    "Analista con experiencia en reportes y SQL para operaciones.",
    "Ingenieria en informatica.",
    "SQL, Excel avanzado, Power BI"
  );
  const textoAnalista = JSON.stringify(guiaAnalista);
  assert.match(textoAnalista, /SQL/);
  assert.match(textoAnalista, /Power BI/);
  assert.notEqual(textoBuzo, textoAnalista);
});
