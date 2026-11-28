import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardarExcelProfesional } from "../utils/excel";
import PlanillaInteligente from "./PlanillaInteligente";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));
vi.mock("../utils/excel", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, guardarExcelProfesional: vi.fn() };
});

const candidato = {
  id: 8,
  nombre: "Ana Soto",
  correo: "ana@example.com",
  telefono: "123",
  cargoPostulado: "Técnica acuícola",
  familiaCargo: "Operaciones",
};

const respuesta = (datos) => ({
  ok: true,
  safeJson: vi.fn().mockResolvedValue(datos),
});

describe("PlanillaInteligente", () => {
  beforeEach(() => {
    localStorage.clear();
    useData.mockReturnValue({ candidatos: [candidato] });
    useToast.mockReturnValue({ mostrarToast: vi.fn() });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra evidencia y duplicados, guarda la revisión y exporta el estado a Excel", async () => {
    apiFetch
      .mockResolvedValueOnce(respuesta({
        perfiles: [{
          candidatoId: 8,
          habilidades: [{ nombre: "Seguridad", evidencia: "Capacitación en seguridad" }],
          experiencia: [{ descripcion: "Trabajo en planta", evidencia: "Experiencia en planta" }],
          cargosRelacionados: [{
            cargo: "Supervisora",
            motivo: "Experiencia relacionada.",
            evidencia: "Experiencia en planta",
          }],
          advertencias: [],
        }],
      }))
      .mockResolvedValueOnce(respuesta({
        pares: [{
          candidatoA: 8,
          candidatoB: 9,
          nivel: "media",
          motivos: ["Nombre parecido"],
        }],
      }));

    const { container } = render(<PlanillaInteligente />);
    fireEvent.click(screen.getByRole("button", { name: "Generar planilla" }));

    expect(await screen.findByText("Seguridad")).toBeTruthy();
    expect(container.querySelector(".planilla-habilidad").getAttribute("title"))
      .toBe("Evidencia: “Capacitación en seguridad”");
    expect(container.querySelector(".planilla-candidato-card")).toBeTruthy();
    expect(container.querySelector(".planilla-duplicado--media")).toBeTruthy();
    expect(screen.getByText("Supervisora")).toBeTruthy();
    fireEvent.click(screen.getByText(/Posible duplicado · Prioridad media · con Candidato/));
    expect(screen.getByText("Nombre parecido")).toBeTruthy();
    expect(screen.getByText(/Sugerencia: revisa el nombre completo/)).toBeTruthy();
    expect(screen.getByText("Requiere revisión")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Revisión humana"), {
      target: { value: "confirmado" },
    });
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem("planilla-inteligente-estados-v1"))[8]).toBe("confirmado");
    });
    expect(screen.getByText("Verificado")).toBeTruthy();

    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Descargar Excel" }));
    expect(guardarExcelProfesional).toHaveBeenCalledOnce();
    const libro = guardarExcelProfesional.mock.calls[0][0];
    expect(libro.SheetNames).toEqual(["Resumen", "Planilla inteligente", "Evidencias", "Posibles duplicados"]);
    expect(Object.values(libro.Sheets["Planilla inteligente"]).some((celda) => celda?.v === "Revisado y confirmado")).toBe(true);
  });

  it("muestra la tarjeta con sus tres bloques y omite la alerta cuando no hay duplicados", async () => {
    apiFetch
      .mockResolvedValueOnce(respuesta({
        perfiles: [{ candidatoId: 8, habilidades: [], experiencia: [], cargosRelacionados: [], advertencias: [] }],
      }))
      .mockResolvedValueOnce(respuesta({ pares: [] }));

    const { container } = render(<PlanillaInteligente />);
    expect(container.querySelector(".planilla-inteligente").classList.contains("mt-4")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Generar planilla" }));

    expect(await screen.findByRole("heading", { name: "Habilidades sugeridas" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Experiencia sugerida" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cargos relacionados" })).toBeTruthy();
    expect(screen.getAllByText("Sin sugerencias")).toHaveLength(3);
    expect(container.querySelector(".planilla-duplicado")).toBeNull();
  });
});
