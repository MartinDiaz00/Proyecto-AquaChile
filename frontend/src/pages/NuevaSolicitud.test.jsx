import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import NuevaSolicitud from "./NuevaSolicitud";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

describe("NuevaSolicitud", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra perfiles relacionados sin cambiar el candidato seleccionado", async () => {
    useData.mockReturnValue({
      candidatos: [
        { id: 1, nombre: "Candidato actual" },
        { id: 2, nombre: "Perfil sugerido", cargoPostulado: "Técnico", familiaCargo: "Operaciones" },
      ],
      agregarSolicitud: vi.fn(),
      guardando: false,
    });
    useToast.mockReturnValue({ mostrarToast: vi.fn() });
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({
        perfiles: [{ candidatoId: 2, motivos: ["Experiencia en mantenimiento."] }],
      }),
    });

    const { container } = render(
      <MemoryRouter>
        <NuevaSolicitud />
      </MemoryRouter>,
    );
    fireEvent.change(container.querySelector('input[name="cargo"]'), { target: { value: "Mecánico" } });
    fireEvent.change(container.querySelector('input[name="familiaCargo"]'), { target: { value: "Operaciones" } });
    fireEvent.change(container.querySelector('select[name="candidatoId"]'), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar perfiles similares" }));

    expect(await screen.findByText("Perfil sugerido")).toBeTruthy();
    expect(screen.getByText("Experiencia en mantenimiento.")).toBeTruthy();
    expect(container.querySelector('select[name="candidatoId"]').value).toBe("1");
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
      "/ia/recomendar-candidatos",
      expect.objectContaining({ method: "POST" }),
    ));
    const body = JSON.parse(apiFetch.mock.calls[0][1].body);
    expect(body.candidato_id).toBe("1");
    expect(body.cargo).toBe("Mecánico");
  });
});
