const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Document, Paragraph, Packer } = require("docx");
const {
  CvExtractionError,
  extraerTextoCv,
  MIME_PDF,
  MIME_DOCX,
} = require("./cvExtractor");

function crearPdf(texto) {
  const contenidoTexto = `BT /F1 14 Tf 50 750 Td (${texto}) Tj ET`;
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(contenidoTexto)} >>\nstream\n${contenidoTexto}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let documento = "%PDF-1.4\n";
  const offsets = [0];
  for (const [indice, objeto] of objetos.entries()) {
    offsets.push(Buffer.byteLength(documento, "ascii"));
    documento += `${indice + 1} 0 obj\n${objeto}\nendobj\n`;
  }
  const inicioXref = Buffer.byteLength(documento, "ascii");
  documento += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  documento += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  documento += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF`;
  return Buffer.from(documento, "ascii");
}

test("extrae texto seleccionable de un PDF", async () => {
  const texto = await extraerTextoCv(crearPdf("Technical profile"), MIME_PDF);
  assert.match(texto, /Technical profile/);
});

test("extrae texto de un archivo DOCX", async () => {
  const documento = new Document({
    sections: [{
      children: [new Paragraph({ text: "Técnico en acuicultura" })],
    }],
  });
  const contenido = await Packer.toBuffer(documento);

  const texto = await extraerTextoCv(contenido, MIME_DOCX);
  assert.match(texto, /Técnico en acuicultura/);
});

test("rechaza archivos DOC antiguos con una indicación de conversión", async () => {
  await assert.rejects(
    extraerTextoCv(Buffer.from("contenido"), "application/msword"),
    (error) => error instanceof CvExtractionError &&
      error.status === 415 &&
      error.message.includes("Convierte los archivos DOC")
  );
});

test("rechaza archivos PDF cuyo contenido no corresponde al formato declarado", async () => {
  await assert.rejects(
    extraerTextoCv(Buffer.from("no es un PDF"), MIME_PDF),
    (error) => error instanceof CvExtractionError &&
      error.message.includes("PDF válido")
  );
});
