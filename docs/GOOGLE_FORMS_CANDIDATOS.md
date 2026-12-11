# Formulario de Google Forms → candidatos (webhook)

El formulario público de Google Forms sigue siendo la vía de captura; esta
ruta crea el candidato automáticamente y avisa al equipo por correo
(`notificaciones`: evento `candidato_registrado`, sin bloquear la respuesta).

## Endpoint

```text
POST https://aqua-chile.onrender.com/api/google-form/candidatos
Header: x-webhook-token: <mismo valor que GOOGLE_FORM_TOKEN en Render>
Content-Type: application/json
```

Cuerpo JSON esperado (claves exactas):

```json
{
  "nombre": "Nombre y apellido",
  "correo": "persona@example.com",
  "telefono": "+56 9 1234 5678",
  "rut": "12345678-5",
  "cargo_postulado": "Buzo profesional",
  "familia_cargo": "Operario Calificado",
  "perfil_profesional": "Resumen de experiencia y funciones realizadas…",
  "educacion": "Estudios y certificaciones…",
  "habilidades": "Habilidades principales…"
}
```

Para que el candidato llegue **completo** (así aparece sin tener que editarlo
a mano), agrega al formulario de Google tres preguntas de respuesta larga con
estos títulos exactos: **«Perfil profesional»**, **«Educación y
certificaciones»** y **«Habilidades»**, además de las de nombre, correo,
teléfono, cargo y familia. El RUT es opcional. El script las reconoce por el
título de cada pregunta y las envía con el mismo formato de arriba.

- `familia_cargo` debe ser uno de: Profesional A, Profesional B,
  Operario Calificado, Supervisor B, Jefatura.
- El teléfono chileno se acepta con o sin `+` inicial y con espacios
  (`+56 9 1234 5678`, `56912345678` o `9 1234 5678`); se normaliza a `+56…`.
- Si el correo ya existe, responde `200 { estado: "duplicado" }` y no crea otro.

## Script de Apps Script (pegar en el formulario)

En el editor de Apps Script del formulario, agrega un activador
**Al responder el formulario** (`onFormSubmit`) con este código. El token se
guarda en *Propiedades del script* como `GOOGLE_FORM_TOKEN` (el mismo valor
que la variable `GOOGLE_FORM_TOKEN` del servicio backend en Render) y nunca en
el código versionado.

```javascript
function onFormSubmit(e) {
  const respuestas = e.response.getItemResponses();
  const porTitulo = {};
  for (const item of respuestas) {
    porTitulo[item.getItem().getTitle().toLowerCase()] = String(item.getResponse() || "");
  }
  const buscar = (...claves) => {
    for (const titulo of Object.keys(porTitulo)) {
      if (claves.some((c) => titulo.includes(c))) return porTitulo[titulo].trim();
    }
    return "";
  };

  const payload = {
    nombre: buscar("nombre"),
    correo: buscar("correo", "email", "e-mail"),
    telefono: buscar("teléfono", "telefono", "celular", "fono"),
    rut: buscar("rut"),
    cargo_postulado: buscar("cargo"),
    familia_cargo: buscar("familia"),
    perfil_profesional: buscar("perfil"),
    educacion: buscar("educación", "educacion", "estudios"),
    habilidades: buscar("habilidades"),
  };

  UrlFetchApp.fetch("https://aqua-chile.onrender.com/api/google-form/candidatos", {
    method: "post",
    contentType: "application/json",
    headers: { "x-webhook-token": PropertiesService.getScriptProperties().getProperty("GOOGLE_FORM_TOKEN") },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
}
```

## Checklist si un envío no aparece en Candidatos

1. En el editor de Apps Script: *Ejecuciones* — revisa si la última ejecución
   terminó con error (el código no muestra el token ni el cuerpo).
2. Confirma que `GOOGLE_FORM_TOKEN` en Render (servicio backend) sea el mismo
   valor guardado en las propiedades del script; si difiere, la API responde 401.
3. Confirma que las preguntas del formulario se reconozcan por título
   (deben contener nombre, correo, teléfono, cargo y familia) y que la familia
   use exactamente uno de los valores permitidos.
4. La página **Candidatos** se actualiza sola al volver a la pestaña
   (recarga silenciosa al enfocar la ventana) o con el botón **Actualizar**.
