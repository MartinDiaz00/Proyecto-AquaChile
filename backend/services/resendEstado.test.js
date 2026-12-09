const assert = require("node:assert/strict");
const { test } = require("node:test");

test("enviarCorreo y enviarNotificacionEstado cubren éxito, rechazos y fallos del SDK", async (t) => {
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_TO_EMAIL = "equipo@example.com";
  process.env.RESEND_FROM_EMAIL = "AquaChile <contacto@example.com>";

  const sdkPath = require.resolve("resend");
  const servicePath = require.resolve("./resend");
  const sdkOriginal = require.cache[sdkPath];
  const serviceOriginal = require.cache[servicePath];
  const enviados = [];
  const modo = { actual: "ok" };

  require.cache[sdkPath] = {
    id: sdkPath, filename: sdkPath, loaded: true,
    exports: {
      Resend: class {
        constructor(apiKey) {
          assert.equal(apiKey, "test-key");
          this.emails = {
            send: async (datos) => {
              enviados.push(datos);
              if (modo.actual === "error-respuesta") return { data: null, error: { message: "buzón rechazado" } };
              if (modo.actual === "error-respuesta-sin-mensaje") return { data: null, error: {} };
              if (modo.actual === "sin-id") return { data: {}, error: null };
              if (modo.actual === "throw") throw new Error("red caída");
              return { data: { id: `email-${enviados.length}` }, error: null };
            },
          };
        }
      },
    },
  };
  delete require.cache[servicePath];
  t.after(() => {
    if (sdkOriginal) require.cache[sdkPath] = sdkOriginal; else delete require.cache[sdkPath];
    if (serviceOriginal) require.cache[servicePath] = serviceOriginal; else delete require.cache[servicePath];
  });

  const { enviarCorreo, enviarNotificacionEstado } = require("./resend");

  const ok = await enviarCorreo({ destinatario: "persona@example.com", asunto: "Hola", texto: "Texto", html: "<p>Hola</p>" });
  assert.deepEqual(ok, { enviado: true, id: "email-1" });
  assert.equal(enviados[0].from, "AquaChile <contacto@example.com>");
  assert.equal(enviados[0].subject, "Hola");

  const sinTextoHtml = await enviarCorreo({ destinatario: "persona@example.com", asunto: "Hola", texto: "Solo texto" });
  assert.equal(sinTextoHtml.enviado, true);
  assert.equal("html" in enviados[1], false);

  const sinDestino = await enviarCorreo({ asunto: "Hola", texto: "Texto" });
  assert.equal(sinDestino.enviado, false);
  assert.match(sinDestino.error, /destinatario/i);
  assert.equal(enviados.length, 2);

  modo.actual = "error-respuesta";
  const rechazado = await enviarCorreo({ destinatario: "persona@example.com", asunto: "Hola", texto: "Texto" });
  assert.deepEqual(rechazado, { enviado: false, error: "buzón rechazado" });

  modo.actual = "error-respuesta-sin-mensaje";
  assert.equal((await enviarCorreo({ destinatario: "persona@example.com", asunto: "Hola", texto: "Texto" })).enviado, false);

  modo.actual = "sin-id";
  assert.match((await enviarCorreo({ destinatario: "persona@example.com", asunto: "Hola", texto: "Texto" })).error, /identificador/);

  modo.actual = "throw";
  const lanzado = await enviarCorreo({ destinatario: "persona@example.com", asunto: "Hola", texto: "Texto" });
  assert.equal(lanzado.enviado, false);
  assert.match(lanzado.error, /red caída/);
  modo.actual = "ok";

  const notificacion = await enviarNotificacionEstado({
    entidadTipo: "postulacion",
    entidadId: 42,
    estadoAnterior: "Recibida",
    estadoNuevo: "En revisión",
    tipo: "avance",
    motivo: "<script>motivo</script>",
    destinatario: "persona@example.com",
  });
  assert.equal(notificacion.enviado, true);
  const correoEstado = enviados[enviados.length - 1];
  assert.equal(correoEstado.to, "persona@example.com");
  assert.match(correoEstado.subject, /avance a En revisión/);
  assert.match(correoEstado.html, /&lt;script&gt;/);
  assert.match(correoEstado.text, /Motivo:/);

  const cierre = await enviarNotificacionEstado({
    entidadTipo: "solicitud",
    entidadId: 7,
    estadoAnterior: "En proceso",
    estadoNuevo: "Finalizada",
    tipo: "avance",
  });
  assert.equal(cierre.enviado, true);
  assert.equal(enviados[enviados.length - 1].to, "equipo@example.com");
  assert.match(enviados[enviados.length - 1].subject, /cierre a Finalizada/);

  const sinEstadoPrevio = await enviarNotificacionEstado({
    entidadTipo: "solicitud",
    entidadId: 7,
    estadoNuevo: "Pendiente",
    tipo: "reversion",
    motivo: "Corrección",
    destinatario: "equipo@example.com",
  });
  assert.equal(sinEstadoPrevio.enviado, true);
  assert.match(enviados[enviados.length - 1].text, /sin estado/);
  assert.match(enviados[enviados.length - 1].subject, /reversión/);

  const guardado = process.env.RESEND_TO_EMAIL;
  delete process.env.RESEND_TO_EMAIL;
  const omitido = await enviarNotificacionEstado({
    entidadTipo: "solicitud", entidadId: 7, estadoNuevo: "En proceso", tipo: "avance",
  });
  assert.equal(omitido.enviado, false);
  assert.match(omitido.error, /no está configurado/);
  process.env.RESEND_TO_EMAIL = guardado;
});
