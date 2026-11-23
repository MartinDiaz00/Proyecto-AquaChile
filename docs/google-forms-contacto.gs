function alEnviarContacto(e) {
  if (!e || !e.namedValues || !e.range) {
    throw new Error("Este proceso debe ejecutarse desde el activador de envío del formulario.");
  }

  const propiedades = PropertiesService.getScriptProperties();
  const url = propiedades.getProperty("CONTACT_WEBHOOK_URL");
  const secreto = propiedades.getProperty("CONTACT_WEBHOOK_SECRET");
  if (!url || !secreto) {
    throw new Error("Configura CONTACT_WEBHOOK_URL y CONTACT_WEBHOOK_SECRET en las propiedades del script.");
  }

  const hoja = e.range.getSheet();
  const valores = e.namedValues;
  const contenido = {
    form_response_id: `${hoja.getParent().getId()}:${hoja.getSheetId()}:${e.range.getRow()}`,
    nombre: obtenerRespuesta(valores, "Nombre"),
    correo: obtenerRespuesta(valores, "Correo electrónico"),
    institucion: obtenerRespuesta(valores, "Institución/empresa"),
    asunto: obtenerRespuesta(valores, "Asunto"),
    mensaje: obtenerRespuesta(valores, "Mensaje"),
  };

  const respuesta = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { "X-Contact-Webhook-Secret": secreto },
    payload: JSON.stringify(contenido),
    muteHttpExceptions: true,
  });
  const estado = respuesta.getResponseCode();
  if (estado !== 200 && estado !== 201) {
    throw new Error(`El backend rechazó la respuesta (HTTP ${estado}): ${respuesta.getContentText()}`);
  }
}

function obtenerRespuesta(valores, titulo) {
  const respuestas = valores[titulo];
  return respuestas && respuestas.length ? respuestas[0].trim() : "";
}

function crearActivadorContacto() {
  const hoja = SpreadsheetApp.getActive();
  if (!hoja) {
    throw new Error("Abre Apps Script desde la hoja de respuestas vinculada al formulario.");
  }

  const existe = ScriptApp.getProjectTriggers()
    .some((activador) => activador.getHandlerFunction() === "alEnviarContacto");
  if (!existe) {
    ScriptApp.newTrigger("alEnviarContacto")
      .forSpreadsheet(hoja)
      .onFormSubmit()
      .create();
  }
}
