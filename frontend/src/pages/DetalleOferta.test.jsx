import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DetalleOferta from "./DetalleOferta";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

function montar() {
  return render(
    <MemoryRouter initialEntries={["/oportunidades/9"]}>
      <Routes>
        <Route path="/oportunidades/:id" element={<DetalleOferta />} />
      </Routes>
    </MemoryRouter>,
  );
}

const OFERTA_BASE = {
  id: 9, cargo: "Buzo profesional", categoria: "Operaciones", ubicacion: "Puerto Montt",
  modalidad: "presencial", fecha_publicacion: "2026-12-01", cupos: 2,
  descripcion: "Descripción del cargo.", funciones: "Inspecciones submarinas.",
  requisitos: "Certificación vigente.", beneficios: "Seguro complementario.",
};

describe("DetalleOferta", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra el detalle completo con rango salarial y botón Postular", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({ ...OFERTA_BASE, sueldo_min: 900000, sueldo_max: 1200000 }),
    });
    montar();

    expect(await screen.findByRole("heading", { name: "Buzo profesional" })).toBeTruthy();
    expect(screen.getByText("Funciones principales")).toBeTruthy();
    expect(screen.getByText("Inspecciones submarinas.")).toBeTruthy();
    expect(screen.getByText("Seguro complementario.")).toBeTruthy();
    expect(screen.getByText(/900\.000/)).toBeTruthy();
    const postular = screen.getByRole("link", { name: /Postular a esta oferta/ });
    expect(postular.getAttribute("href")).toBe("/postular/9");
  });

  it("formatea sueldos parciales y ausentes, y beneficios no informados", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({ ...OFERTA_BASE, sueldo_min: 900000, sueldo_max: null, beneficios: "" }),
    });
    const { unmount } = montar();
    expect(await screen.findByText(/Desde \$900\.000/)).toBeTruthy();
    expect(screen.getByText("No informados")).toBeTruthy();
    unmount();

    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({ ...OFERTA_BASE, sueldo_min: null, sueldo_max: 1200000 }),
    });
    montar();
    expect(await screen.findByText(/Hasta \$1\.200\.000/)).toBeTruthy();
    cleanup();

    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({ ...OFERTA_BASE, sueldo_min: null, sueldo_max: null }),
    });
    montar();
    expect(await screen.findByText("A convenir")).toBeTruthy();
  });

  it("acepta la oferta envuelta en { oferta } y muestra error con enlace de vuelta", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({ oferta: OFERTA_BASE }),
    });
    const { unmount } = montar();
    expect(await screen.findByRole("heading", { name: "Buzo profesional" })).toBeTruthy();
    unmount();

    apiFetch.mockResolvedValue({
      ok: false,
      safeJson: async () => ({ error: "Oferta no encontrada." }),
    });
    montar();
    expect(await screen.findByText(/Oferta no encontrada/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver a oportunidades" })).toBeTruthy();
  });
});
