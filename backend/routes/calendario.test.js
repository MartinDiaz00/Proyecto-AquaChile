const assert = require("node:assert/strict");
const { test } = require("node:test");

test("crea el resumen de la cita con el tipo de texto y el nombre del candidato", async (t) => {
  const dependencias = {
    db: require.resolve("../db"),
    auth: require.resolve("../middleware/authMiddleware"),
    calendar: require.resolve("../services/googleCalendar"),
    notificaciones: require.resolve("../services/notificaciones"),
    route: require.resolve("./calendario"),
  };
  const avisos = [];
  const cacheOriginal = Object.fromEntries(
    Object.entries(dependencias).map(([nombre, ruta]) => [nombre, require.cache[ruta]])
  );
  let datosEvento;

  require.cache[dependencias.db] = {
    id: dependencias.db,
    filename: dependencias.db,
    loaded: true,
    exports: {
      query: async () => ({ rows: [{ nombre: "Camila Soto", cargo_postulado: "Buzo" }] }),
    },
  };
  require.cache[dependencias.auth] = {
    id: dependencias.auth,
    filename: dependencias.auth,
    loaded: true,
    exports: {
      authenticateToken: (_req, _res, next) => next(),
      requireRole: () => (_req, _res, next) => next(),
    },
  };
  require.cache[dependencias.calendar] = {
    id: dependencias.calendar,
    filename: dependencias.calendar,
    loaded: true,
    exports: {
      GoogleCalendarError: class GoogleCalendarError extends Error {},
      listarEventos: async () => [],
      crearEvento: async (datos) => {
        datosEvento = datos;
        return { id: "evento-1", resumen: datos.resumen };
      },
      actualizarEvento: async () => ({}),
      eliminarEvento: async () => ({}),
    },
  };
  require.cache[dependencias.notificaciones] = {
    id: dependencias.notificaciones,
    filename: dependencias.notificaciones,
    loaded: true,
    exports: {
      notificarEventoProceso: async (datos) => { avisos.push(datos); return { enviado: true, id: "email-test" }; },
    },
  };
  delete require.cache[dependencias.route];

  t.after(() => {
    for (const [nombre, ruta] of Object.entries(dependencias)) {
      if (cacheOriginal[nombre]) require.cache[ruta] = cacheOriginal[nombre];
      else delete require.cache[ruta];
    }
  });

  const router = require("./calendario");
  const rutaPost = router.stack.find((capa) => capa.route?.path === "/eventos" && capa.route.methods.post);
  const controlador = rutaPost.route.stack[rutaPost.route.stack.length - 1].handle;
  const respuesta = {
    codigo: 200,
    cuerpo: null,
    status(codigo) {
      this.codigo = codigo;
      return this;
    },
    json(cuerpo) {
      this.cuerpo = cuerpo;
      return this;
    },
  };

  await controlador({
    body: {
      candidato_id: 8,
      tipo: "Entrevista",
      inicio: "2030-01-02T15:00:00.000Z",
      duracion_minutos: 60,
      ubicacion: "Sala 2",
      observaciones: "",
      con_meet: true,
      invitados_prueba: ["Ana@Example.com", "ana@example.com"],
    },
  }, respuesta);

  assert.equal(respuesta.codigo, 201);
  assert.equal(datosEvento.resumen, "Entrevista: Camila Soto");
  assert.equal(datosEvento.tipo, "Entrevista");
  assert.equal(datosEvento.conMeet, true);
  assert.deepEqual(datosEvento.invitados, ["ana@example.com"]);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].destinatario, "ana@example.com");
  assert.equal(avisos[0].evento, "reunion_agendada");
  assert.match(avisos[0].asunto, /Reunión agendada/);
  assert.ok(avisos[0].detalles.some((d) => d.etiqueta === "Enlace de Meet"));

  let crearLlamado = false;
  const respuestaInvalida = {
    codigo: 200,
    status(codigo) { this.codigo = codigo; return this; },
    json(cuerpo) { this.cuerpo = cuerpo; return this; },
  };
  await controlador({
    body: {
      candidato_id: 8,
      tipo: "Entrevista",
      inicio: "2030-01-02T15:00:00.000Z",
      duracion_minutos: 60,
      con_meet: true,
      invitados_prueba: ["no-es-correo"],
    },
  }, respuestaInvalida);
  assert.equal(respuestaInvalida.codigo, 400);
  assert.match(respuestaInvalida.cuerpo.error, /invitado/i);
  assert.equal(crearLlamado, false);
});
