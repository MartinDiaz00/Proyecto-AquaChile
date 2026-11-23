import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Solicitudes from "./Solicitudes";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));

describe("Solicitudes", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    useData.mockReturnValue({
      solicitudes: [{
        id: 7,
        candidatoId: 3,
        cargo: "Buzo",
        familiaCargo: "Operaciones",
        fechaSolicitud: "2026-11-16",
        estado: "Pendiente",
        responsable: "Ana",
        aspectosIndagar: "Equipos de buceo\nEntorno marino\nSeguridad operacional",
      }],
      avanzarEstado: vi.fn(),
      nombreCandidato: () => "Jose Perez",
      cargando: false,
    });
    useAuth.mockReturnValue({
      permisos: { candidatos: true, avanzar: true, crearSolicitud: true },
    });
    useToast.mockReturnValue({ mostrarToast: vi.fn() });
  });

  it("muestra el estado pendiente con estilo legible y resume aspectos en la tabla", () => {
    const { container } = render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    expect(container.querySelector(".badge-estado--pendiente")).toBeTruthy();
    expect(container.querySelector(".solicitudes-aspectos-resumen")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Fecha solicitud" }).classList.contains("text-nowrap")).toBe(true);
  });

  it("abre el detalle completo de aspectos desde Ver y permite cerrarlo con Escape", () => {
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ver" }));

    expect(screen.getByRole("dialog").textContent).toContain("Seguridad operacional");
    expect(screen.getByRole("link", { name: "Abrir ficha completa" }).getAttribute("href")).toBe("/solicitudes/7");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
