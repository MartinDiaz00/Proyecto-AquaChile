const mammoth = require("mammoth");
const { PDFParse } = require("pdf-parse");

const MIME_PDF = "application/pdf";
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

class CvExtractionError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.name = "CvExtractionError";
    this.status = status;
  }
}

async function extraerTextoCv(contenido, tipoContenido) {
  if (!Buffer.isBuffer(contenido) || contenido.length === 0) {
    throw new CvExtractionError("El CV está vacío o no se pudo descargar.");
  }

  let texto;
  if (tipoContenido === MIME_PDF) {
    if (contenido.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new CvExtractionError("El contenido del archivo no corresponde a un PDF válido.");
    }

    const parser = new PDFParse({ data: contenido });
    try {
      const resultado = await parser.getText();
      texto = resultado.text;
    } catch {
      throw new CvExtractionError(
        "No se pudo leer el PDF. Verifica que no esté dañado o protegido con contraseña."
      );
    } finally {
      await parser.destroy();
    }
  } else if (tipoContenido === MIME_DOCX) {
    if (!contenido.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
      throw new CvExtractionError("El contenido del archivo no corresponde a un DOCX válido.");
    }
    try {
      const resultado = await mammoth.extractRawText({ buffer: contenido });
      texto = resultado.value;
    } catch {
      throw new CvExtractionError("No se pudo leer el documento DOCX.");
    }
  } else {
    throw new CvExtractionError(
      "El análisis con IA admite PDF y DOCX. Convierte los archivos DOC a uno de esos formatos.",
      415
    );
  }

  const textoLimpio = String(texto || "").replace(/\u0000/g, "").trim();
  if (!textoLimpio) {
    throw new CvExtractionError(
      "No se encontró texto seleccionable en el CV. Si es un PDF escaneado, primero aplica OCR."
    );
  }

  return textoLimpio;
}

module.exports = { CvExtractionError, extraerTextoCv, MIME_PDF, MIME_DOCX };
