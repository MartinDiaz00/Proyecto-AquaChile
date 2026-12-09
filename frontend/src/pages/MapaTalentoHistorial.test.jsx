import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MapaTalento from "./MapaTalento";
import { useData } from "../context/DataContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const CANDIDATOS = [
  { id: 1, nombre: "Ana Soto", cargoPostulado: "Buzo", familiaCargo: "Operaciones", habilidades: "Buceo, Seguridad", perfilProfesional: "Exp buceo", educacion: "Técnico" },
  { id: 2, nombre: "Luis Díaz", cargoPostulado: "Técnico", familiaCargo: "Mantenimiento", habilidades: "Bombas", perfilProfesional: "Exp bombas", educacion: "Técnico" },
];

const respuesta = (datos, ok = true) => ({ ok, safeJson: vi.fn().mockResolvedValue(datos) });

describe("MapaTalento (persistencia e historial)", () => {
  beforeEach(() => {
    useData.mockReturnValue({ candidatos: CANDIDATOS });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("recupera el último análisis guardado y permite volver a uno anterior", async () => {
    const detalle9 = {
      id: 9,
      resultado: {
        grupos: [{ nombre: "Grupo guardado", descripcion: "Desc", habilidades: ["Buceo"], candidatoIds: [1] }],
        sinDatos: [2],
      },
    };
    const detalle7 = {
      id: 7,
      resultado: {
        grupos: [{ nombre: "Grupo antiguo", descripcion: "Desc antigua", habilidades: ["Bombas"], candidatoIds: [2] }],
        sinDatos: [],
      },
    };
    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/mapa-talento") {
        return respuesta([
          { id: 9, creado_en: "2026-12-02T10:00:00Z", grupos: 1 },
          { id: 7, creado_en: "2026-12-01T10:00:00Z", grupos: 1 },
        ]);
      }
      if (ruta === "/mapa-talento/9") return respuesta(detalle9);
      if (ruta === "/mapa-talento/7") return respuesta(detalle7);
      return respuesta({});
    });

    render(<MapaTalento />);

    expect(await screen.findByText("Grupo guardado")).toBeTruthy();
    expect(screen.getByText(/Mostrando el análisis guardado #9/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Seleccionar análisis guardado"), { target: { value: "7" } });

    expect(await screen.findByText("Grupo antiguo")).toBeTruthy();
    expect(screen.getByText(/Mostrando el análisis guardado #7/)).toBeTruthy();
  });

  it("al generar guarda el análisis y recarga el historial; un fallo de IA se muestra", async () => {
    let guardados = 0;
    apiFetch.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta === "/mapa-talento" && opciones.method === "POST") {
        guardados += 1;
        return respuesta({ id: 12 });
      }
      if (ruta === "/mapa-talento") return respuesta(guardados ? [{ id: 12, creado_en: "2026-12-08T10:00:00Z", grupos: 1 }] : []);
      if (ruta === "/mapa-talento/12") {
        return respuesta({
          id: 12,
          resultado: {
            grupos: [{ nombre: "Grupo nuevo", descripcion: "Desc", habilidades: ["Buceo"], candidatoIds: [1] }],
            sinDatos: [],
          },
        });
      }
      if (ruta === "/ia/mapa-talento") {
        return respuesta({
          grupos: [{ nombre: "Grupo nuevo", descripcion: "Desc", habilidades: ["Buceo"], candidatoIds: [1] }],
          sinDatos: [],
        });
      }
      return respuesta({});
    });

    render(<MapaTalento />);
    fireEvent.click(screen.getByRole("button", { name: "Generar mapa" }));

    expect(await screen.findByText("Grupo nuevo")).toBeTruthy();
    await waitFor(() => expect(guardados).toBe(1));

    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/ia/mapa-talento") return respuesta({ error: "IA no disponible" }, false);
      return respuesta([]);
    });
    fireEvent.click(screen.getByRole("button", { name: /Actualizar mapa/ }));
    expect(await screen.findByText("IA no disponible")).toBeTruthy();
  });

  it("tolera que el historial no esté disponible y aun así genera el mapa", async () => {
    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/mapa-talento") throw new Error("historial caído");
      if (ruta === "/ia/mapa-talento") {
        return respuesta({
          grupos: [{ nombre: "Grupo sin historial", descripcion: "Desc", habilidades: ["Bombas"], candidatoIds: [2] }],
          sinDatos: [],
        });
      }
      return respuesta({});
    });

    render(<MapaTalento />);
    fireEvent.click(screen.getByRole("button", { name: "Generar mapa" }));

    expect(await screen.findByText("Grupo sin historial")).toBeTruthy();
    expect(screen.getByLabelText("Seleccionar análisis guardado").disabled).toBe(true);
  });
});
