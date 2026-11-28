import { describe, expect, it } from "vitest";
import XLSXModule from "xlsx-js-style";
import { agregarHojaProfesional, crearLibroProfesional, excelProfesionalABuffer } from "./excel";

const XLSX = XLSXModule.default ?? XLSXModule;

describe("excel profesional", () => {
  it("genera un XLSX válido con estilos, datos UTF-8, tablas, filtros y ajuste adaptativo", () => {
    const libro = crearLibroProfesional();
    agregarHojaProfesional(libro, "Datos", {
      title: "Reporte profesional AquaChile",
      headers: ["Nº", "Candidato", "Estado", "Observaciones"],
      rows: [
        [1, "Matías Fuentes", "Finalizada", "Texto largo\ncon ajuste"],
        [2, "Carolina Pérez", "Pendiente", ""],
      ],
      metadata: [["Registros", 2]],
      footnote: "Revisión humana obligatoria.",
    });

    const hoja = libro.Sheets.Datos;
    const celdas = Object.values(hoja).filter((celda) => celda && typeof celda === "object");
    const encabezado = celdas.find((celda) => celda.v === "Nº");
    expect(celdas.some((celda) => celda.v === "Matías Fuentes")).toBe(true);
    expect(celdas.some((celda) => celda.v === "Carolina Pérez")).toBe(true);
    expect(encabezado.s.fill.fgColor.rgb).toBe("0B2239");
    expect(encabezado.s.font.color.rgb).toBe("FFFFFF");
    expect(encabezado.s.font.bold).toBe(true);
    expect(encabezado.s.alignment.wrapText).toBe(true);
    expect(hoja["!freeze"].state).toBe("frozen");
    expect(hoja["!freeze"].xSplit).toBe(1);
    expect(hoja["!autofilter"].ref).toBeTruthy();
    expect(hoja["!margins"]).toBeTruthy();
    expect(hoja["!pageSetup"].fitToWidth).toBe(1);
    expect(hoja["!pageSetup"].fitToHeight).toBe(0);
    expect(hoja["!pageSetup"].orientation).toBe("landscape");
    expect(hoja["!pageSetup"].fitToPage).toBe(true);
    expect(hoja["!cols"].some((columna) => columna.bestFit)).toBe(true);
    expect(hoja["!merges"].length).toBeGreaterThan(0);

    const bytes = excelProfesionalABuffer(libro);
    expect(bytes.length).toBeGreaterThan(100);
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
    expect(() => XLSX.read(bytes, { type: "array", cellStyles: true })).not.toThrow();
  });
});
