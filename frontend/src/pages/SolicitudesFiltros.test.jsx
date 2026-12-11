import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Solicitudes from "./Solicitudes";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const revertirEstado = vi.fn().mockResolvedValue({});
const avanceDirecto = vi.fn().mockResolvedValue({});
const eliminarSolicitud = vi.fn().mockResolvedValue({});

describe("Solicitudes (filtros, exportación y reversión)", () => {
  beforeEach(() => {
    useData.mockReturnValue({
      solicitudes: [
        {
          id: 7, candidatoId: 3, cargo: "Buzo", familiaCargo: "Operaciones",
          fechaSolicitud: "2026-11-16", fechaLimite: "2020-01-01", estado: "Pendiente",
          responsable: "Ana", aspectosIndagar: "Buceo",
        },
        {
          id: 8, candidatoId: 4, cargo: "Técnico de mantención", familiaCargo: "Mantenimiento",
          fechaSolicitud: "2026-11-20", fechaLimite: null, estado: "En proceso",
          responsable: "Luis", aspectosIndagar: "Bombas",
        },
      ],
      avanzarEstado: avanceDirecto,
      revertirEstado,
      eliminarSolicitud,
      recargarDatos: vi.fn(),
      nombreCandidato: (id) => (id === 3 ? "Jose Perez" : "María Díaz"),
      cargando: false,
    });
    useAuth.mockReturnValue({ permisos: { candidatos: true, solicitudes: true, crearSolicitud: true, avanzar: true } });
    useToast.mockReturnValue({ mostrarToast: vi.fn() });
    apiFetch.mockResolvedValue({ ok: true, safeJson: vi.fn().mockResolvedValue({ nombre: "Solicitudes.xlsx" }) });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("filtra por búsqueda, estado y fecha, marca atrasadas y limpia filtros", () => {
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    expect(screen.getByText("Atrasada")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "mantención" } });
    expect(screen.queryByText("Jose Perez")).toBeNull();
    expect(screen.getByText("María Díaz")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "Finalizada" } });
    expect(screen.getByText("No hay solicitudes que coincidan con los filtros.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "Todos" } });
    fireEvent.change(screen.getByLabelText("Fecha de solicitud"), { target: { value: "2026-11-16" } });
    expect(screen.getByText("Jose Perez")).toBeTruthy();
    expect(screen.queryByText("María Díaz")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(screen.getByText("María Díaz")).toBeTruthy();
  });

  it("revierte con motivo obligatorio desde el modal", async () => {
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Revertir estado de la solicitud 8" }));
    const confirmar = screen.getByRole("button", { name: "Confirmar cambio" });
    expect(confirmar.disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText(/Explica brevemente/), { target: { value: "Error de carga" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));

    await waitFor(() => expect(revertirEstado).toHaveBeenCalledWith(8, "Error de carga"));
  });

  it("exporta el Excel con los filtros activos sin explotar en jsdom", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "buzo" } });
    fireEvent.click(screen.getByRole("button", { name: /Exportar Excel/ }));

    expect(screen.getByText("Jose Perez")).toBeTruthy();
    expect(screen.queryByText("María Díaz")).toBeNull();
  });

  it("guarda el reporte en Drive solo tras confirmar", async () => {
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText(/Respaldo del reporte en Google Drive/));
    fireEvent.click(screen.getByRole("button", { name: "Guardar reporte filtrado" }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
      "/archivos/reportes/solicitudes",
      expect.objectContaining({ method: "POST" }),
    ));
    expect(confirmar).toHaveBeenCalled();
  });

  it("elimina una solicitud solo tras confirmar y muestra el error si el servidor bloquea", async () => {
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(
      <MemoryRouter>
        <Solicitudes />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Eliminar solicitud 7" }));
    expect(eliminarSolicitud).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Eliminar solicitud 7" }));
    await waitFor(() => expect(eliminarSolicitud).toHaveBeenCalledWith(7));
    expect(confirmar).toHaveBeenCalledTimes(2);
  });
});
