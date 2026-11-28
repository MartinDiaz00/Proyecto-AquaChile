import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Navbar from "./Navbar";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

describe("Navbar", () => {
  afterEach(cleanup);

  beforeEach(() => {
    useAuth.mockReturnValue({
      usuario: { nombre: "Ana", rol: "Administradora" },
      cerrarSesion: vi.fn(),
      permisos: { candidatos: true, solicitudes: true, usuarios: true },
    });
  });

  it("muestra la navegación y sus enlaces principales", () => {
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );

    expect(screen.getByRole("navigation")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Contacto" })).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Mapa de talento" })[0].classList.contains("text-nowrap")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Abrir menú" }));

    expect(screen.getAllByRole("link", { name: "Contacto" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Planilla inteligente" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Agenda" })).toHaveLength(2);
  });

  it("marca Dashboard como activo en la ruta principal", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Navbar />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole("link", { name: "Dashboard" })[0].getAttribute("aria-current")).toBe("page");

    fireEvent.click(screen.getByRole("button", { name: "Abrir menú" }));
    const enlacesDashboard = screen.getAllByRole("link", { name: "Dashboard" });
    expect(enlacesDashboard).toHaveLength(2);
    expect(enlacesDashboard.every((enlace) => enlace.getAttribute("aria-current") === "page")).toBe(true);
  });
});
