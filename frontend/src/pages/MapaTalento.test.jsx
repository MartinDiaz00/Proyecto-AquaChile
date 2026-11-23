import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MapaTalento from "./MapaTalento";
import { useData } from "../context/DataContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

describe("MapaTalento", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra los grupos devueltos por la IA con los candidatos del contexto", async () => {
    useData.mockReturnValue({
      candidatos: [
        {
          id: 1,
          nombre: "Ana",
          cargoPostulado: "Técnica",
          familiaCargo: "Operaciones",
          habilidades: "Mantenimiento, seguridad",
          perfilProfesional: "Experiencia en mantenimiento industrial",
        },
      ],
    });
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({
        grupos: [{
          nombre: "Operaciones técnicas",
          descripcion: "Experiencia profesional similar.",
          habilidades: ["Mantenimiento"],
          candidatoIds: [1],
        }],
        sinDatos: [],
      }),
    });

    render(<MapaTalento />);
    fireEvent.click(screen.getByRole("button", { name: "Generar mapa" }));

    expect(await screen.findByText("Operaciones técnicas")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getAllByText("Mantenimiento")).toHaveLength(2);
    expect(screen.getByText("seguridad")).toBeTruthy();
    expect(screen.getByText("Experiencia en mantenimiento industrial")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Mapa visual de similitud profesional" })).toBeTruthy();
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/ia/mapa-talento", { method: "POST" }));
  });

  it("normaliza visualmente nombres y descarta las etiquetas de prueba", async () => {
    useData.mockReturnValue({
      candidatos: [{
        id: 1,
        nombre: "jose",
        cargoPostulado: "Buzo",
        habilidades: "as, a, c, Buceo",
      }],
    });
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({
        grupos: [{
          nombre: "Operaciones",
          descripcion: "Perfiles técnicos.",
          habilidades: [],
          candidatoIds: [1],
        }],
        sinDatos: [],
      }),
    });

    render(<MapaTalento />);
    fireEvent.click(screen.getByRole("button", { name: "Generar mapa" }));

    const nombre = await screen.findByText("jose");
    expect(nombre.getAttribute("class")).toContain("mapa-talento-nodo__nombre");
    expect(screen.getByText("Buceo")).toBeTruthy();
    expect(screen.queryByText("as")).toBeNull();
    expect(screen.queryByText("a")).toBeNull();
    expect(screen.queryByText("c")).toBeNull();
  });
});
