function escaparHtml(valor) {
  return String(valor || "").replace(/[&<>"']/g, (caracter) => {
    const entidades = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entidades[caracter];
  });
}

function crearHtmlConfirmacionContacto({ nombre, correo, institucion, asunto }) {
  const campos = [
    ["Nombre", nombre],
    ["Correo", correo],
    ["Institución", institucion || "No indicada"],
    ["Asunto", asunto],
  ];
  const filas = campos.map(([etiqueta, valor]) => `
    <tr>
      <th align="left" style="padding:12px 10px;border-bottom:1px solid #e2e8f0;color:#334155;font-size:14px;">
        ${escaparHtml(etiqueta)}
      </th>
      <td style="padding:12px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:14px;">
        ${escaparHtml(valor)}
      </td>
    </tr>
  `).join("");

  return `
    <div style="margin:0;padding:32px 16px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#334155;">
      <div style="max-width:560px;margin:0 auto;padding:32px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
        <h1 style="margin:0 0 24px;color:#0a2239;font-size:24px;">AquaChile — Confirmación de contacto</h1>
        <p style="margin:0 0 16px;font-size:15px;">Hola ${escaparHtml(nombre)},</p>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.6;">
          Hemos recibido correctamente tu mensaje. El equipo de AquaChile podrá responderte a este correo si es necesario.
        </p>
        <table role="presentation" style="width:100%;border-collapse:collapse;">
          <tbody>${filas}</tbody>
        </table>
        <p style="margin:24px 0 0;color:#64748b;font-size:13px;">
          Este es un mensaje automático de confirmación. No necesitas responderlo.
        </p>
      </div>
    </div>
  `;
}

module.exports = { crearHtmlConfirmacionContacto };
