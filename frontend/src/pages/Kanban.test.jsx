import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Kanban from "./Kanban";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));

const avanzarEstado = vi.fn().mockResolvedValue({});
const mostrarToast = vi.fn();

describe("Kanban", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    useData.mockReturnValue({
      solicitudes: [
        {
          id: 7, candidatoId: 3, cargo: "Buzo", fechaSolicitud: "2026-11-16",
          fechaLimite: "2020-01-01", estado: "Pendiente", responsable: "Ana",
        },
        {
          id: 8, candidatoId: 3, cargo: "Técnico", fechaSolicitud: "2026-11-20",
          fechaLimite: null, estado: "Finalizada", responsable: "Ana",
        },
      ],
      avanzarEstado,
      revertirEstado: vi.fn(),
      nombreCandidato: () => "Jose Perez",
      cargando: false,
    });
    useAuth.mockReturnValue({ permisos: { avanzar: true } });
    useToast.mockReturnValue({ mostrarToast });
  });

  it("agrupa por estado, marca atrasadas y avanza con motivo", async () => {
    render(<Kanban />);

    expect(screen.getByRole("heading", { name: "Tablero de solicitudes" })).toBeTruthy();
    expect(screen.getAllByText(/Jose Perez/).length).toBeGreaterThan(0);
    expect(screen.getByText("Atrasada")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Avanzar estado de la solicitud 7" }));
    fireEvent.change(screen.getByLabelText(/Motivo del cambio/), {
      target: { value: "Documentos revisados" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));

    expect(avanzarEstado).toHaveBeenCalledWith(7, "Documentos revisados");
  });
});
