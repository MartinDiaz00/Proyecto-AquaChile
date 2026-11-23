const {
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TextRun,
} = require("docx");

const COLORES = {
  tinta: "183A46",
  acento: "008C84",
  texto: "27343A",
  secundario: "64747A",
};

function crearTituloSeccion(texto) {
  return new Paragraph({
    children: [
      new TextRun({
        text: texto.toLocaleUpperCase("es"),
        bold: true,
        color: COLORES.acento,
        size: 20,
      }),
    ],
    spacing: { before: 240, after: 100 },
    border: {
      bottom: {
        style: BorderStyle.SINGLE,
        size: 6,
        color: "D8E5E4",
        space: 4,
      },
    },
    keepNext: true,
  });
}

function crearParrafos(texto) {
  return String(texto || "")
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter(Boolean)
    .map((linea) => new Paragraph({
      children: [new TextRun({ text: linea, color: COLORES.texto })],
      spacing: { after: 80, line: 280 },
    }));
}

function crearListaHabilidades(texto) {
  const habilidades = String(texto || "")
    .split(/[\r\n,;•]+/)
    .map((habilidad) => habilidad.trim())
    .filter(Boolean);

  return habilidades.map((habilidad) => new Paragraph({
    children: [new TextRun({ text: habilidad, color: COLORES.texto })],
    bullet: { indent: 360 },
    hanging: 180,
    spacing: { after: 50, line: 260 },
  }));
}

function crearDatoPostulacion(etiqueta, valor) {
  if (!valor) return null;
  return new Paragraph({
    children: [
      new TextRun({ text: `${etiqueta}: `, bold: true, color: COLORES.tinta }),
      new TextRun({ text: String(valor), color: COLORES.texto }),
    ],
    spacing: { after: 70 },
  });
}

async function crearCvDocx(candidato) {
  const contacto = [
    candidato.correo,
    candidato.telefono,
  ].filter(Boolean);
  const postulacion = [
    crearDatoPostulacion("Cargo", candidato.cargo_postulado),
    crearDatoPostulacion("Familia", candidato.familia_cargo),
  ].filter(Boolean);
  const contenido = [
    new Paragraph({
      children: [
        new TextRun({
          text: String(candidato.nombre || "Candidato"),
          bold: true,
          font: "Arial",
          size: 44,
          color: COLORES.tinta,
        }),
      ],
      spacing: { after: 50 },
    }),
    ...(candidato.cargo_postulado
      ? [new Paragraph({
          children: [
            new TextRun({
              text: String(candidato.cargo_postulado).toLocaleUpperCase("es"),
              bold: true,
              size: 22,
              color: COLORES.acento,
            }),
          ],
          spacing: { after: 100 },
        })]
      : []),
    ...(contacto.length
      ? [new Paragraph({
          children: [
            new TextRun({
              text: contacto.join("  ·  "),
              size: 19,
              color: COLORES.secundario,
            }),
          ],
          spacing: { after: 140 },
          border: {
            bottom: {
              style: BorderStyle.SINGLE,
              size: 16,
              color: COLORES.acento,
              space: 8,
            },
          },
        })]
      : []),
  ];

  if (candidato.perfil_profesional) {
    contenido.push(
      crearTituloSeccion("Perfil profesional"),
      ...crearParrafos(candidato.perfil_profesional)
    );
  }
  if (candidato.educacion) {
    contenido.push(
      crearTituloSeccion("Educación y certificaciones"),
      ...crearParrafos(candidato.educacion)
    );
  }
  if (candidato.habilidades) {
    contenido.push(
      crearTituloSeccion("Habilidades"),
      ...crearListaHabilidades(candidato.habilidades)
    );
  }
  if (postulacion.length) {
    contenido.push(crearTituloSeccion("Postulación"), ...postulacion);
  }

  const documento = new Document({
    creator: "SGP Psicolaboral",
    title: `CV - ${candidato.nombre || "Candidato"}`,
    styles: {
      default: {
        document: {
          run: { font: "Arial", size: 21, color: COLORES.texto },
          paragraph: { spacing: { after: 80, line: 280 } },
        },
      },
    },
    sections: [{
      properties: {
        page: {
          margin: { top: 1080, right: 1150, bottom: 1080, left: 1150 },
        },
      },
      children: contenido,
    }],
  });

  return Packer.toBuffer(documento);
}

module.exports = { crearCvDocx };
