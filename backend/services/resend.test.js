const assert = require("node:assert/strict");
const { test } = require("node:test");

test("envía mensajes con el remitente y destinatario configurados en el backend", async (t) => {
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_TO_EMAIL = "destino@example.com";
  process.env.RESEND_FROM_EMAIL = "AquaChile <contacto@example.com>";

  const sdkPath = require.resolve("resend");
  const solicitudes = [];
  let simularFalloConfirmacion = false;
  let simularFalloNotificacion = false;
  require.cache[sdkPath] = {
    id: sdkPath,
    filename: sdkPath,
    loaded: true,
    exports: {
      Resend: class {
        constructor(apiKey) {
          assert.equal(apiKey, "test-key");
          this.emails = {
            send: async (datos) => {
              solicitudes.push(datos);
              if (simularFalloConfirmacion && datos.to === "ana@example.com") {
                return { data: null, error: { message: "buzón rechazado" } };
              }
              if (simularFalloNotificacion && datos.to === "destino@example.com") {
                return { data: null, error: { message: "destinatario de prueba no autorizado" } };
              }
              return { data: { id: `email-${solicitudes.length}` }, error: null };
            },
          };
        }
      },
    },
  };
  t.after(() => {
    delete require.cache[sdkPath];
    delete require.cache[require.resolve("./resend")];
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_TO_EMAIL;
    delete process.env.RESEND_FROM_EMAIL;
  });

  const { enviarMensajeContacto } = require("./resend");
  const resultado = await enviarMensajeContacto({
    nombre: "Ana",
    correo: "ana@example.com",
    institucion: "Duoc UC",
    asunto: "Consulta",
    mensaje: "Hola",
  });

  assert.deepEqual(resultado, {
    notificacionEquipo: { enviado: true, id: "email-1" },
    confirmacionContacto: { enviado: true, id: "email-2" },
  });
  const [notificacion, confirmacion] = solicitudes;
  assert.equal(notificacion.from, "AquaChile <contacto@example.com>");
  assert.equal(notificacion.to, "destino@example.com");
  assert.equal(notificacion.replyTo, "ana@example.com");
  assert.match(notificacion.text, /Institución: Duoc UC/);
  assert.equal(confirmacion.to, "ana@example.com");
  assert.equal(confirmacion.replyTo, "destino@example.com");
  assert.equal(confirmacion.subject, "Confirmación de recepción — AquaChile");
  assert.match(confirmacion.html, /Ana/);
  assert.match(confirmacion.html, /Duoc UC/);
  assert.match(confirmacion.html, /Consulta/);
  assert.equal("html" in notificacion, false);

  simularFalloConfirmacion = true;
  const parcialConfirmacion = await enviarMensajeContacto({
    nombre: "<Ana>",
    correo: "ana@example.com",
    institucion: "Duoc UC",
    asunto: "<script>alert(1)</script>",
    mensaje: "Hola",
  });
  assert.deepEqual(parcialConfirmacion, {
    notificacionEquipo: { enviado: true, id: "email-3" },
    confirmacionContacto: { enviado: false, error: "buzón rechazado" },
  });
  assert.match(solicitudes[3].html, /&lt;Ana&gt;/);
  assert.match(solicitudes[3].html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(solicitudes[3].html, /<script>/);

  simularFalloConfirmacion = false;
  simularFalloNotificacion = true;
  const parcialEquipo = await enviarMensajeContacto({
    nombre: "Ana",
    correo: "ana@example.com",
    institucion: "Duoc UC",
    asunto: "Consulta",
    mensaje: "Hola",
  });
  assert.equal(parcialEquipo.notificacionEquipo.enviado, false);
  assert.equal(parcialEquipo.confirmacionContacto.enviado, true);

  simularFalloConfirmacion = true;
  await assert.rejects(
    enviarMensajeContacto({
      nombre: "Ana",
      correo: "ana@example.com",
      institucion: "Duoc UC",
      asunto: "Consulta",
      mensaje: "Hola",
    }),
    /No se pudo entregar ningún correo de Resend/
  );
});
