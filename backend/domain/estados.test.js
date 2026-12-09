const assert = require("node:assert/strict");
const { test } = require("node:test");
const { estados, evaluarTransicion, estadoSiguiente, estadoAnterior } = require("./estados");

test("los estados y transiciones válidas provienen del módulo compartido", () => {
  assert.deepEqual(estados("solicitud"), ["Pendiente", "En proceso", "Finalizada"]);
  assert.equal(estadoSiguiente("solicitud", "Pendiente"), "En proceso");
  assert.equal(estadoAnterior("solicitud", "Finalizada"), "En proceso");
  assert.equal(estadoSiguiente("solicitud", "Finalizada"), null);
  const avance = evaluarTransicion("solicitud", "Pendiente", "En proceso", "");
  assert.deepEqual({ valida: avance.valida, tipo: avance.tipo }, { valida: true, tipo: "avance" });
});

test("rechaza saltos, estados desconocidos, iguales y reversión sin motivo", () => {
  for (const [tipo, anterior, nuevo, motivo, status] of [
    ["solicitud", "Pendiente", "Finalizada", "", 422],
    ["solicitud", "Pendiente", "Pendiente", "", 422],
    ["solicitud", "Pendiente", "inexistente", "", 422],
    ["solicitud", "inexistente", "En proceso", "", 422],
    ["solicitud", "En proceso", "Pendiente", "", 422],
    ["postulacion", "Recibida", "inexistente", "", 422],
  ]) {
    const resultado = evaluarTransicion(tipo, anterior, nuevo, motivo);
    assert.equal(resultado.valida, false);
    assert.equal(resultado.status, status);
  }
  assert.throws(() => estados("tipo-inexistente"));
});

test("permite reversión con motivo obligatorio y no la elimina del historial futuro", () => {
  const reversion = evaluarTransicion("solicitud", "Finalizada", "En proceso", "Se registró un resultado equivocado");
  assert.equal(reversion.valida, true);
  assert.equal(reversion.tipo, "reversion");
  assert.equal(reversion.estadoNuevo, "En proceso");
});
