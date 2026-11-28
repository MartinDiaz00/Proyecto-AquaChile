import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataProvider, useData } from "./DataContext";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

function Resumen() {
  const { candidatos, solicitudes, cargando } = useData();
  return <div>{cargando ? "Cargando" : `${candidatos.length} candidatos; ${solicitudes.length} solicitudes`}</div>;
}

describe("DataProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("tokenSGP", "sesion-temporal");
    apiFetch.mockImplementation((ruta) => Promise.resolve({
      ok: true,
      safeJson: async () => ruta === "/candidatos"
        ? [{ id: 15, nombre: "Matías Fuentes", correo: "matias@example.com", cargo_postulado: "Técnico", familia_cargo: "Operaciones" }]
        : [{ id: 7, candidato_id: 15, cargo: "Técnico", familia_cargo: "Operaciones", estado: "Pendiente" }],
    }));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("carga candidatos y solicitudes con sesión en sessionStorage", async () => {
    render(<DataProvider><Resumen /></DataProvider>);

    expect(await screen.findByText("1 candidatos; 1 solicitudes")).toBeTruthy();
    expect(apiFetch).toHaveBeenCalledWith("/candidatos");
    expect(apiFetch).toHaveBeenCalledWith("/solicitudes");
  });
});
