import XLSXModule from "xlsx-js-style";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const XLSX = XLSXModule.default ?? XLSXModule;

export const TEMA_EXCEL = {
  azulProfundo: "0B2239",
  azulMarino: "12344E",
  turquesa: "128785",
  turquesaOscuro: "0C6F70",
  turquesaSuave: "E8F5F4",
  grisSuave: "F3F6F4",
  grisBorde: "D8E1DC",
  blanco: "FFFFFF",
  texto: "193247",
  textoSecundario: "647787",
  acento: "DF7B52",
  advertenciaFondo: "FFF3D9",
  advertenciaTexto: "8A5A13",
  errorFondo: "FDECEC",
  errorTexto: "9C342C",
  pendienteFondo: "FFF2CC",
  pendienteTexto: "7A5A12",
  procesoFondo: "EAF3F8",
  procesoTexto: "28627E",
  finalizadaFondo: "EAF7F0",
  finalizadaTexto: "21634E",
};

const FUENTE = "Calibri";
const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const BORDE = {
  top: { style: "thin", color: { rgb: TEMA_EXCEL.grisBorde } },
  bottom: { style: "thin", color: { rgb: TEMA_EXCEL.grisBorde } },
  left: { style: "thin", color: { rgb: TEMA_EXCEL.grisBorde } },
  right: { style: "thin", color: { rgb: TEMA_EXCEL.grisBorde } },
};

function estilo(fill = TEMA_EXCEL.blanco, color = TEMA_EXCEL.texto, extras = {}) {
  return {
    font: { name: FUENTE, sz: 10, color: { rgb: color } },
    fill: { patternType: "solid", fgColor: { rgb: fill } },
    border: BORDE,
    alignment: { vertical: "top", wrapText: true },
    ...extras,
  };
}

function limpiarTexto(valor) {
  return valor
    .replace(/\uFFFD/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function valorCelda(valor) {
  if (valor === null || valor === undefined) return { tipo: "s", valor: "", texto: "" };
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return { tipo: "s", valor: "", texto: "" };
    return { tipo: "n", valor, texto: String(valor) };
  }
  if (typeof valor === "boolean") return { tipo: "b", valor, texto: valor ? "Sí" : "No" };
  if (valor instanceof Date) {
    const texto = valor.toLocaleDateString("es-CL");
    return { tipo: "s", valor: texto, texto };
  }
  const textoOriginal = typeof valor === "string" ? valor : JSON.stringify(valor);
  const texto = limpiarTexto(textoOriginal ?? "");
  return { tipo: "s", valor: texto, texto };
}

function estiloPorEstado(valor) {
  const texto = String(valor || "").trim().toLocaleLowerCase("es");
  if (["pendiente", "requiere revisión", "por revisar"].includes(texto)) {
    return { fill: TEMA_EXCEL.pendienteFondo, color: TEMA_EXCEL.pendienteTexto };
  }
  if (["en proceso", "proceso", "en proceso de evaluación"].includes(texto)) {
    return { fill: TEMA_EXCEL.procesoFondo, color: TEMA_EXCEL.procesoTexto };
  }
  if (["finalizada", "finalizado", "revisado y confirmado", "verificado", "activo"].includes(texto)) {
    return { fill: TEMA_EXCEL.finalizadaFondo, color: TEMA_EXCEL.finalizadaTexto };
  }
  if (texto === "alta") return { fill: TEMA_EXCEL.errorFondo, color: TEMA_EXCEL.errorTexto };
  if (texto === "media" || texto.includes("advertencia") || texto.includes("requiere corrección")) {
    return { fill: TEMA_EXCEL.advertenciaFondo, color: TEMA_EXCEL.advertenciaTexto };
  }
  return null;
}

function celda(valor, estiloBase, opciones = {}) {
  const convertida = valorCelda(valor);
  const estado = opciones.colorEstado ? estiloPorEstado(convertida.valor) : null;
  const esNumero = convertida.tipo === "n";
  return {
    t: convertida.tipo,
    v: convertida.valor,
    s: {
      ...estiloBase,
      ...(esNumero ? { alignment: { ...estiloBase.alignment, horizontal: "right" } } : {}),
      ...(opciones.bold ? { font: { ...estiloBase.font, bold: true } } : {}),
      ...(opciones.z ? { numFmt: opciones.z } : {}),
      ...(estado ? { fill: { patternType: "solid", fgColor: { rgb: estado.fill } }, font: { ...estiloBase.font, bold: true, color: { rgb: estado.color } } } : {}),
    },
    ...(opciones.z ? { z: opciones.z } : {}),
  };
}

function longitudVisual(texto) {
  return Math.max(...String(texto || "").split("\n").map((linea) => linea.length), 0);
}

function columna(indice) {
  return XLSX.utils.encode_col(indice);
}

function tituloMerge(merges, r, cantidadColumnas) {
  merges.push({ s: { r, c: 0 }, e: { r, c: Math.max(cantidadColumnas - 1, 0) } });
}

function escribirFila(hoja, numeroFila, valores, estiloBase, opciones = {}) {
  valores.forEach((valor, indiceColumna) => {
    hoja[XLSX.utils.encode_cell({ r: numeroFila, c: indiceColumna })] = celda(valor, estiloBase, {
      colorEstado: opciones.colorEstado,
      bold: opciones.bold,
      z: opciones.numericColumns?.has(indiceColumna) ? "0" : undefined,
    });
  });
}

function aplicarAnchosYFilas(hoja, encabezados, filas, primeraFilaTabla, ultimaFilaTabla, filaPie, cantidadColumnas) {
  const anchos = encabezados.map((encabezado, indice) => {
    const valores = filas.map((fila) => valorCelda(fila[indice]).texto);
    const maximo = Math.max(longitudVisual(encabezado), ...valores.map(longitudVisual), 0);
    const minimo = /evidencia|motivo|observ|aspecto|advert|experien|habil|motivo|detalle/i.test(encabezado) ? 24 : 11;
    const maximoAncho = /evidencia|aspecto|observ|motivo|experien|advert/i.test(encabezado) ? 58 : 42;
    return { wch: Math.max(minimo, Math.min(maximoAncho, maximo + 3)), bestFit: true };
  });
  hoja["!cols"] = anchos;

  const alturas = [];
  alturas[0] = { hpt: 30 };
  if (primeraFilaTabla > 0) alturas[primeraFilaTabla - 1] = { hpt: 27 };
  filas.forEach((fila, indice) => {
    const lineas = fila.reduce((total, valor, columnaIndice) => {
      const texto = valorCelda(valor).texto;
      const ancho = anchos[columnaIndice]?.wch || 20;
      const renglones = texto.split("\n").reduce((suma, linea) => suma + Math.max(1, Math.ceil(linea.length / Math.max(8, ancho - 1))), 0);
      return Math.max(total, renglones);
    }, 1);
    alturas[primeraFilaTabla + 1 + indice] = { hpt: Math.max(23, Math.min(78, 13 * lineas + 10)), customHeight: true };
  });
  if (filaPie !== null && filaPie !== undefined) alturas[filaPie] = { hpt: 27 };
  hoja["!rows"] = alturas;

  const ultimaColumna = columna(Math.max(cantidadColumnas - 1, 0));
  const referenciaTabla = `A${primeraFilaTabla + 1}:${ultimaColumna}${Math.max(ultimaFilaTabla + 1, primeraFilaTabla + 1)}`;
  hoja["!ref"] = `A1:${ultimaColumna}${Math.max((filaPie ?? ultimaFilaTabla) + 1, primeraFilaTabla + 1)}`;
  hoja["!autofilter"] = { ref: referenciaTabla };
}

export function crearLibroProfesional() {
  const libro = XLSX.utils.book_new();
  libro.Props = {
    Title: "Reporte profesional AquaChile",
    Subject: "Gestión psicolaboral y selección",
    Author: "AquaChile",
    Company: "AquaChile",
    Category: "Reporte profesional",
    Keywords: "AquaChile, SGP Psicolaboral, profesional",
    Created: new Date(),
    LastModifiedBy: "Sistema de Gestión Psicolaboral",
  };
  libro.Workbook = { Views: [{ ShowGridLines: true, zoomScale: 85, activeTab: 0 }], CalcPr: { fullCalcOnLoad: true } };
  return libro;
}

export function agregarHojaProfesional(libro, nombre, opciones = {}) {
  const {
    title = nombre,
    subtitle = "SGP Psicolaboral · AquaChile",
    headers = [],
    rows = [],
    metadata = [],
    footnote,
    generatedLabel = `Generado el ${new Date().toLocaleString("es-CL")}`,
    freezeFirstColumn = true,
  } = opciones;
  const cantidadColumnas = Math.max(headers.length, ...rows.map((fila) => fila.length), 1);
  const encabezados = Array.from({ length: cantidadColumnas }, (_, indice) => headers[indice] || `Campo ${indice + 1}`);
  const hoja = {};
  const merges = [];
  let fila = 0;

  hoja.A1 = celda(title, estilo(TEMA_EXCEL.azulProfundo, TEMA_EXCEL.blanco, {
    font: { name: FUENTE, sz: 18, bold: true, color: { rgb: TEMA_EXCEL.blanco } },
    alignment: { vertical: "center", horizontal: "left", wrapText: false },
    border: {},
  }));
  tituloMerge(merges, 0, cantidadColumnas);
  fila += 1;

  if (subtitle) {
    hoja[XLSX.utils.encode_cell({ r: fila, c: 0 })] = celda(subtitle, estilo(TEMA_EXCEL.turquesaSuave, TEMA_EXCEL.azulMarino, {
      font: { name: FUENTE, sz: 11, bold: true, color: { rgb: TEMA_EXCEL.azulMarino } },
      border: {},
    }));
    tituloMerge(merges, fila, cantidadColumnas);
    fila += 1;
  }

  if (generatedLabel) {
    hoja[XLSX.utils.encode_cell({ r: fila, c: 0 })] = celda(generatedLabel, estilo(TEMA_EXCEL.blanco, TEMA_EXCEL.textoSecundario, {
      font: { name: FUENTE, sz: 9, italic: true, color: { rgb: TEMA_EXCEL.textoSecundario } },
      border: {},
    }));
    tituloMerge(merges, fila, cantidadColumnas);
    fila += 1;
  }

  metadata.forEach(([etiqueta, valor]) => {
    hoja[XLSX.utils.encode_cell({ r: fila, c: 0 })] = celda(etiqueta, estilo(TEMA_EXCEL.grisSuave, TEMA_EXCEL.azulMarino, {
      font: { name: FUENTE, sz: 9, bold: true, color: { rgb: TEMA_EXCEL.azulMarino } },
    }), { bold: true });
    if (cantidadColumnas > 1) {
      hoja[XLSX.utils.encode_cell({ r: fila, c: 1 })] = celda(valor, estilo(TEMA_EXCEL.blanco, TEMA_EXCEL.texto));
      if (cantidadColumnas > 2) {
        tituloMerge(merges, fila, cantidadColumnas);
        // La primera columna no se combina; se combinan solo las columnas de valor.
        merges.pop();
        merges.push({ s: { r: fila, c: 1 }, e: { r: fila, c: cantidadColumnas - 1 } });
      }
    }
    fila += 1;
  });

  const filaEncabezados = fila;
  escribirFila(hoja, filaEncabezados, encabezados, estilo(TEMA_EXCEL.azulProfundo, TEMA_EXCEL.blanco, {
    font: { name: FUENTE, sz: 10, bold: true, color: { rgb: TEMA_EXCEL.blanco } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
  }), { bold: true });
  fila += 1;

  const primeraFilaDatos = filaEncabezados + 1;
  const filasNormalizadas = rows.map((filaDatos) => Array.from({ length: cantidadColumnas }, (_, indice) => filaDatos[indice] ?? ""));
  const numericas = new Set(encabezados.map((_, indice) => indice).filter((indice) => {
    const valores = filasNormalizadas.map((filaDatos) => filaDatos[indice]);
    return valores.length > 0 && valores.some((valor) => typeof valor === "number") && valores.every((valor) => valor === "" || typeof valor === "number");
  }));
  const encabezadoEstado = encabezados.map((encabezado) => /estado|revisi|prioridad|nivel|advertencia/i.test(encabezado));

  filasNormalizadas.forEach((filaDatos, indiceFila) => {
    const numeroFila = primeraFilaDatos + indiceFila;
    const base = estilo(indiceFila % 2 === 0 ? TEMA_EXCEL.blanco : TEMA_EXCEL.grisSuave, TEMA_EXCEL.texto);
    filaDatos.forEach((valor, indiceColumna) => {
      hoja[XLSX.utils.encode_cell({ r: numeroFila, c: indiceColumna })] = celda(valor, base, {
        numeric: numericas.has(indiceColumna),
        colorEstado: encabezadoEstado[indiceColumna],
        z: numericas.has(indiceColumna) ? "0" : undefined,
        bold: indiceColumna === 0,
      });
    });
    fila = numeroFila + 1;
  });

  if (filasNormalizadas.length === 0) {
    const numeroFila = primeraFilaDatos;
    hoja[XLSX.utils.encode_cell({ r: numeroFila, c: 0 })] = celda("No hay registros en esta sección.", estilo(TEMA_EXCEL.grisSuave, TEMA_EXCEL.textoSecundario, {
      font: { name: FUENTE, sz: 10, italic: true, color: { rgb: TEMA_EXCEL.textoSecundario } },
    }));
    if (cantidadColumnas > 1) merges.push({ s: { r: numeroFila, c: 0 }, e: { r: numeroFila, c: cantidadColumnas - 1 } });
    fila = numeroFila + 1;
  }

  let filaPie = null;
  if (footnote) {
    filaPie = fila + 1;
    hoja[XLSX.utils.encode_cell({ r: filaPie, c: 0 })] = celda(footnote, estilo(TEMA_EXCEL.turquesaSuave, TEMA_EXCEL.azulMarino, {
      font: { name: FUENTE, sz: 9, italic: true, color: { rgb: TEMA_EXCEL.azulMarino } },
      border: {},
    }));
    merges.push({ s: { r: filaPie, c: 0 }, e: { r: filaPie, c: cantidadColumnas - 1 } });
    fila = filaPie + 1;
  }

  const ultimaFilaTabla = primeraFilaDatos + Math.max(filasNormalizadas.length, 1) - 1;
  aplicarAnchosYFilas(hoja, encabezados, filasNormalizadas.length ? filasNormalizadas : [Array(cantidadColumnas).fill("")], filaEncabezados, ultimaFilaTabla, filaPie, cantidadColumnas);
  hoja["!merges"] = merges;
  hoja["!margins"] = { left: 0.4, right: 0.4, top: 0.55, bottom: 0.55, header: 0.2, footer: 0.2 };
  const ySplit = filaEncabezados + 1;
  const xSplit = freezeFirstColumn ? 1 : 0;
  const activePane = xSplit ? "bottomRight" : "bottomLeft";
  const topLeftCell = `${columna(xSplit)}${ySplit + 1}`;
  hoja["!freeze"] = { xSplit, ySplit, topLeftCell, activePane, state: "frozen" };
  hoja["!pageSetup"] = { paperSize: 9, orientation: "landscape", fitToWidth: 1, fitToHeight: 0, fitToPage: true, horizontalCentered: true };

  XLSX.utils.book_append_sheet(libro, hoja, nombre.slice(0, 31));
  return hoja;
}

function insertarPane(xml, congelar) {
  if (!congelar) return xml;
  const xSplit = Math.max(Number(congelar.xSplit) || 0, 0);
  const ySplit = Math.max(Number(congelar.ySplit) || 0, 0);
  const activePane = congelar.activePane || (xSplit && ySplit ? "bottomRight" : xSplit ? "topRight" : "bottomLeft");
  const topLeftCell = congelar.topLeftCell || `${columna(xSplit)}${ySplit + 1}`;
  const pane = `<pane xSplit="${xSplit}" ySplit="${ySplit}" topLeftCell="${topLeftCell}" activePane="${activePane}" state="frozen"/>`
    + `<selection pane="${activePane}" activeCell="${topLeftCell}" sqref="${topLeftCell}"/>`;
  const reemplazado = xml.replace(/<sheetView\b([^>]*)\/>/, `<sheetView$1>${pane}</sheetView>`);
  if (reemplazado !== xml) return reemplazado;
  return xml.replace(/<sheetView\b([^>]*)>/, `<sheetView$1>${pane}`);
}

function insertarAjustePagina(xml) {
  let salida = xml.replace(/<pageSetup\b[^>]*\/>/g, "").replace(/<pageSetup\b[^>]*>[\s\S]*?<\/pageSetup>/g, "");
  if (!/<sheetPr\b/.test(salida)) {
    salida = salida.replace("<dimension", "<sheetPr><pageSetupPr fitToPage=\"1\"/></sheetPr><dimension");
  } else if (/<sheetPr\b[^>]*\/>/.test(salida)) {
    salida = salida.replace(/<sheetPr\b([^>]*)\/>/, "<sheetPr$1><pageSetupPr fitToPage=\"1\"/></sheetPr>");
  } else {
    salida = salida.replace(/<sheetPr\b([^>]*)>/, "<sheetPr$1><pageSetupPr fitToPage=\"1\"/>");
  }
  const pageSetup = '<pageSetup paperSize="9" scale="100" orientation="landscape" fitToWidth="1" fitToHeight="0"/>';
  if (!/<printOptions\b/.test(salida)) salida = salida.replace(/<pageMargins\b/, '<printOptions horizontalCentered="1"/><pageMargins');
  const insertarAntes = salida.search(/<headerFooter\b|<rowBreaks\b|<colBreaks\b|<ignoredErrors\b|<\/worksheet>/);
  const indice = insertarAntes < 0 ? salida.lastIndexOf("</worksheet>") : insertarAntes;
  return salida.slice(0, indice) + pageSetup + salida.slice(indice);
}

export function excelProfesionalABuffer(libro) {
  const congelaciones = libro.SheetNames.map((nombre) => libro.Sheets[nombre]["!freeze"] || null);
  const bytes = XLSX.write(libro, { type: "array", bookType: "xlsx", cellStyles: true, compression: true });
  const entradas = unzipSync(new Uint8Array(bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));

  libro.SheetNames.forEach((_, indice) => {
    const ruta = `xl/worksheets/sheet${indice + 1}.xml`;
    if (!entradas[ruta]) return;
    let xml = strFromU8(entradas[ruta]);
    xml = xml.replace(/<col\b(?![^>]*\bbestFit=)([^>]*)\/>/g, '<col$1 bestFit="1"/>');
    xml = insertarPane(xml, congelaciones[indice]);
    xml = insertarAjustePagina(xml);
    entradas[ruta] = strToU8(xml);
  });

  return zipSync(entradas, { level: 6 });
}

export function guardarExcelProfesional(libro, nombreArchivo) {
  const contenido = excelProfesionalABuffer(libro);
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return contenido;
  const blob = new Blob([contenido], { type: MIME_XLSX });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  enlace.style.display = "none";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return contenido;
}
