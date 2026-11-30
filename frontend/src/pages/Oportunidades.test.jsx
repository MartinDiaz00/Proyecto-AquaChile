import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Oportunidades from "./Oportunidades";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const OFERTAS = [
  { id: 1, cargo: "Mecánico industrial", categoria: "Operario Calificado", ubicacion: "Puerto Montt", modalidad: "Presencial", cupos: 2, descripcion: "Mantenimiento de planta", funciones: "Bombas" },
  { id: 2, cargo: "Analista de calidad", categoria: "Profesional A", ubicacion: "Remoto", modalidad: "Remota", cupos: 1, descripcion: "Control HACCP", funciones: "Auditorías" },
];

describe("Oportunidades", () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it("carga ofertas públicas y permite buscar y filtrar por categoría", async () => {
    const user = userEvent.setup();
    apiFetch.mockResolvedValue({ ok: true, safeJson: async () => OFERTAS });
    render(<MemoryRouter><Oportunidades /></MemoryRouter>);

    expect(await screen.findByText("Mecánico industrial")).toBeTruthy();
    expect(screen.getByText("Analista de calidad")).toBeTruthy();

    await user.type(screen.getByLabelText("Buscar por cargo, ubicación o descripción"), "HACCP");
    expect(screen.queryByText("Mecánico industrial")).toBeNull();
    expect(screen.getByText("Analista de calidad")).toBeTruthy();

    await user.clear(screen.getByLabelText("Buscar por cargo, ubicación o descripción"));
    await user.selectOptions(screen.getByLabelText("Categoría"), "Profesional A");
    expect(screen.queryByText("Mecánico industrial")).toBeNull();
    expect(screen.getByText("Analista de calidad")).toBeTruthy();
  });
});
