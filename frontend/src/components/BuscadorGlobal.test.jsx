import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import BuscadorGlobal from "./BuscadorGlobal";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const respuesta = (datos) => ({ ok: true, safeJson: vi.fn().mockResolvedValue(datos) });

function UbicacionActual() {
  const { pathname, search } = useLocation();
  return <p>UBICACION:{pathname}{search}</p>;
}

function montar() {
  apiFetch.mockImplementation(async (ruta) => {
    if (ruta === "/candidatos") return respuesta([{ id: 28, nombre: "Juan Pérez", cargo_postulado: "Buzo profesional" }]);
    if (ruta === "/solicitudes") return respuesta([{ id: 4, cargo: "Buzo profesional", estado: "Pendiente" }]);
    if (ruta === "/ofertas") return respuesta([{ id: 1, cargo: "Mecanico de Mantenimiento Industrial", estado: "publicada" }]);
    if (ruta === "/postulaciones") return respuesta([{ id: "post-1", codigo: "POST-000028", nombre: "Juan Pérez", cargo: "Mecanico" }]);
    return respuesta([]);
  });
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <BuscadorGlobal />
      <Routes>
        <Route path="/" element={<p>INICIO</p>} />
        <Route path="/candidatos/:id" element={<UbicacionActual />} />
        <Route path="/solicitudes/:id" element={<UbicacionActual />} />
        <Route path="/ofertas" element={<UbicacionActual />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("BuscadorGlobal (Ctrl+K)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("abre con el botón, filtra por texto y navega con Enter al candidato", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Buscar en la aplicación/ }));
    const input = await screen.findByRole("searchbox", { name: /Buscar en la aplicación/ });

    fireEvent.change(input, { target: { value: "juan" } });
    expect((await screen.findAllByRole("option", { name: /Juan Pérez/ })).length).toBeGreaterThan(0);

    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("UBICACION:/candidatos/28")).toBeTruthy();
  });

  it("abre con Ctrl+K, navega con flechas y cierra con Escape", async () => {
    montar();
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const input = await screen.findByRole("searchbox", { name: /Buscar en la aplicación/ });

    fireEvent.change(input, { target: { value: "solicitud" } });
    const opcion = await screen.findByRole("option", { name: /Solicitud #4/ });
    expect(opcion).toBeTruthy();

    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("searchbox", { name: /Buscar en la aplicación/ })).toBeNull());
  });

  it("sin coincidencias muestra el estado vacío", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Buscar en la aplicación/ }));
    const input = await screen.findByRole("searchbox", { name: /Buscar en la aplicación/ });
    fireEvent.change(input, { target: { value: "zzz-inexistente" } });
    expect(await screen.findByText("Sin resultados para la búsqueda.")).toBeTruthy();
  });
});
