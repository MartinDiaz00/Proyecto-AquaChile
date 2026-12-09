const PDFDocument = require("pdfkit");

const COLOR = { tinta: "#183A46", acento: "#008C84", secundario: "#64747A", borde: "#D8E5E4" };

function crearPdf(personalizar) {
  return new Promise((resolve, reject) => {
    const documento = new PDFDocument({ size: "A4", margin: 50, info: { Author: "AquaChile", Creator: "Aplicación web SGP Psicolaboral" } });
    const partes = [];
    documento.on("data", (parte) => partes.push(Buffer.from(parte)));
    documento.on("end", () => resolve(Buffer.concat(partes)));
    documento.on("error", reject);
    personalizar(documento);
    documento.end();
  });
}

function encabezado(documento, titulo, subtitulo) {
  documento.fillColor(COLOR.tinta).font("Helvetica-Bold").fontSize(20).text("AQUACHILE", { continued: true });
  documento.fillColor(COLOR.acento).font("Helvetica").fontSize(10).text("  ·  Gestión psicolaboral");
  documento.moveDown(0.8);
  documento.fillColor(COLOR.tinta).font("Helvetica-Bold").fontSize(16).text(titulo);
  if (subtitulo) documento.fillColor(COLOR.secundario).font("Helvetica").fontSize(9).text(subtitulo);
  documento.moveDown(0.5);
  documento.strokeColor(COLOR.acento).lineWidth(1.2).moveTo(50, documento.y).lineTo(545, documento.y).stroke();
  documento.moveDown(0.8);
}

function seccion(documento, titulo, texto) {
  if (!String(texto || "").trim()) return;
  documento.fillColor(COLOR.acento).font("Helvetica-Bold").fontSize(10).text(String(titulo).toUpperCase());
  documento.fillColor(COLOR.tinta).font("Helvetica").fontSize(9.5).text(String(texto), { lineGap: 2 });
  documento.moveDown(0.7);
}

function pie(documento, nota) {
  documento.fillColor(COLOR.secundario).font("Helvetica").fontSize(7.5)
    .text(nota || `Generado el ${new Date().toLocaleString("es-CL")} · Documento de demostración académica`, 50, documento.page.height - 65, { width: 495 });
}

async function crearCvPdf(candidato) {
  return crearPdf((documento) => {
    encabezado(documento, String(candidato.nombre || "Candidato"), [candidato.correo, candidato.telefono].filter(Boolean).join(" · "));
    seccion(documento, "Cargo postulado", candidato.cargo_postulado);
    seccion(documento, "Familia de cargo", candidato.familia_cargo);
    seccion(documento, "Perfil profesional", candidato.perfil_profesional);
    seccion(documento, "Educación y certificaciones", candidato.educacion);
    seccion(documento, "Habilidades", candidato.habilidades);
    pie(documento, "CV generado desde los antecedentes registrados. Datos de demostración, no de personas reales.");
  });
}

async function crearListadoPdf({ titulo, subtitulo, columnas, filas }) {
  return crearPdf((documento) => {
    encabezado(documento, titulo, subtitulo);
    const ancho = 495 / columnas.length;
    documento.fillColor(COLOR.acento).font("Helvetica-Bold").fontSize(8);
    columnas.forEach((columna, indice) => documento.text(String(columna), 50 + indice * ancho, documento.y, { width: ancho - 4, continued: indice < columnas.length - 1 }));
    documento.moveDown(0.4);
    documento.strokeColor(COLOR.borde).moveTo(50, documento.y).lineTo(545, documento.y).stroke();
    documento.moveDown(0.4);
    documento.fillColor(COLOR.tinta).font("Helvetica").fontSize(8);
    filas.forEach((fila, indiceFila) => {
      const y = documento.y;
      let alto = 0;
      fila.forEach((valor, indice) => {
        const texto = String(valor ?? "—").slice(0, 120);
        documento.text(texto, 50 + indice * ancho, y, { width: ancho - 4, height: 30, ellipsis: true });
        alto = Math.max(alto, documento.heightOfString(texto, { width: ancho - 4, height: 30 }));
      });
      documento.y = y + Math.max(14, alto) + 4;
      if (documento.y > documento.page.height - 90 && indiceFila < filas.length - 1) {
        documento.addPage();
        documento.fillColor(COLOR.tinta).font("Helvetica").fontSize(8);
      }
    });
    pie(documento);
  });
}

async function crearInformeEvaluacionPdf({ solicitud, candidato, evaluacion }) {
  return crearPdf((documento) => {
    encabezado(documento, `Informe de evaluación · Solicitud #${solicitud.id}`, `Candidato: ${candidato?.nombre || "No informado"}`);
    seccion(documento, "Cargo", solicitud.cargo);
    seccion(documento, "Familia de cargo", solicitud.familia_cargo);
    seccion(documento, "Responsable", solicitud.responsable);
    seccion(documento, "Fecha de evaluación", evaluacion.fecha_evaluacion);
    seccion(documento, "Resultado", evaluacion.resultado);
    seccion(documento, "Observaciones profesionales", evaluacion.observaciones);
    pie(documento, "Informe académico de demostración. La decisión final requiere revisión humana.");
  });
}

module.exports = { crearCvPdf, crearListadoPdf, crearInformeEvaluacionPdf };
