import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import NuevaSolicitud from "./NuevaSolicitud";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const agregarSolicitud = vi.fn().mockResolvedValue({});
const mostrarToast = vi.fn();

function montar() {
  useData.mockReturnValue({
    candidatos: [{ id: 1, nombre: "Candidato actual" }],
    agregarSolicitud,
    guardando: false,
  });
  useToast.mockReturnValue({ mostrarToast });
  return render(
    <MemoryRouter>
      <NuevaSolicitud />
    </MemoryRouter>,
  );
}

describe("NuevaSolicitud (validación y apoyo IA)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra errores junto a cada campo obligatorio al enviar vacío", async () => {
    const { container } = montar();
    fireEvent.click(screen.getByRole("button", { name: "Crear solicitud" }));

    await waitFor(() => {
      expect(container.querySelector(".invalid-feedback")).toBeTruthy();
    });
    expect(screen.getAllByText(/Selecciona un candidato/).length).toBeGreaterThan(0);
    expect(screen.getByText("El cargo es obligatorio")).toBeTruthy();
    expect(screen.getByText("El responsable es obligatorio")).toBeTruthy();
    expect(agregarSolicitud).not.toHaveBeenCalled();
  });

  it("rechaza fecha límite anterior a la fecha de solicitud", async () => {
    const { container } = montar();
    fireEvent.change(container.querySelector('select[name="candidatoId"]'), { target: { value: "1" } });
    fireEvent.change(container.querySelector('select[name="origenCandidato"]'), { target: { value: "Externo" } });
    fireEvent.change(container.querySelector('input[name="cargo"]'), { target: { value: "Buzo" } });
    fireEvent.change(container.querySelector('input[name="familiaCargo"]'), { target: { value: "Operaciones" } });
    const fechaSolicitud = container.querySelector('input[name="fechaSolicitud"]');
    const fechaLimite = container.querySelector('input[name="fechaLimite"]');
    fireEvent.change(fechaSolicitud, { target: { value: "2026-12-10" } });
    fireEvent.change(fechaLimite, { target: { value: "2026-12-01" } });
    fireEvent.change(container.querySelector('input[name="responsable"]'), { target: { value: "Ana" } });

    fireEvent.click(screen.getByRole("button", { name: "Crear solicitud" }));

    await waitFor(() => {
      expect(screen.getByText(/La fecha límite no puede ser anterior/)).toBeTruthy();
    });
    expect(agregarSolicitud).not.toHaveBeenCalled();
  });

  it("genera aspectos con IA y maneja el error de la sugerencia", async () => {
    const { container } = montar();
    apiFetch.mockResolvedValueOnce({
      ok: true,
      safeJson: async () => ({ sugerencia: "Indagar en buceo seguro." }),
    });

    // Sin cargo/familia el botón está deshabilitado y no llama a la API.
    expect(screen.getByRole("button", { name: "Sugerir con IA" }).disabled).toBe(true);

    fireEvent.change(container.querySelector('input[name="cargo"]'), { target: { value: "Buzo" } });
    fireEvent.change(container.querySelector('input[name="familiaCargo"]'), { target: { value: "Operaciones" } });
    fireEvent.click(screen.getByRole("button", { name: "Sugerir con IA" }));

    await waitFor(() => {
      expect(container.querySelector('textarea[name="aspectosIndagar"]').value).toBe("Indagar en buceo seguro.");
    });

    apiFetch.mockResolvedValueOnce({
      ok: false,
      safeJson: async () => ({ error: "IA no disponible" }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Sugerir con IA" }));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/IA no disponible/), "error"));
  });

  it("muestra el error al buscar perfiles similares", async () => {
    const { container } = montar();
    apiFetch.mockResolvedValue({
      ok: false,
      safeJson: async () => ({ error: "Ollama no responde" }),
    });

    fireEvent.change(container.querySelector('input[name="cargo"]'), { target: { value: "Buzo" } });
    fireEvent.change(container.querySelector('input[name="familiaCargo"]'), { target: { value: "Operaciones" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar perfiles similares" }));

    expect(await screen.findByText("Ollama no responde")).toBeTruthy();
  });
});
