import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DetalleSolicitud from "./DetalleSolicitud";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const SOLICITUD = {
  id: 4, candidatoId: 3, cargo: "Buzo profesional", familiaCargo: "Operaciones",
  fechaSolicitud: "2026-12-01", estado: "En proceso", responsable: "Ana",
  origenCandidato: "Externo", unidad: "Planta Puerto Montt", ceco: "CC-10",
  requiereReferencias: true, cvAdjunto: true, descriptorAdjunto: false,
  esReferido: false, aspectosIndagar: "Seguridad en buceo",
};
const CANDIDATO = { id: 3, nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1111 1111" };
const HISTORIAL = [
  { id: 1, estado_anterior: null, estado_nuevo: "Pendiente", tipo: "avance", motivo: "", usuario_nombre: "Admin", creado_en: "2026-12-01T10:00:00Z" },
  { id: 2, estado_anterior: "En proceso", estado_nuevo: "Pendiente", tipo: "reversion", motivo: "Error de carga", usuario_nombre: null, creado_en: "2026-12-02T10:00:00Z" },
];

const guardarEvaluacion = vi.fn().mockResolvedValue({});
const cargarEvaluacion = vi.fn().mockResolvedValue({});
const mostrarToast = vi.fn();

function montar({ solicitud = SOLICITUD, evaluacion = null, evaluar = true } = {}) {
  useData.mockReturnValue({
    obtenerSolicitud: () => solicitud ?? undefined,
    obtenerEvaluacion: () => evaluacion,
    cargarEvaluacion,
    guardarEvaluacion,
    candidatos: [CANDIDATO],
    guardando: false,
  });
  useAuth.mockReturnValue({ permisos: { evaluar } });
  useToast.mockReturnValue({ mostrarToast });
  return render(
    <MemoryRouter initialEntries={["/solicitudes/4"]}>
      <Routes>
        <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("DetalleSolicitud", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("si no existe la solicitud muestra el aviso con enlace de vuelta", async () => {
    apiFetch.mockResolvedValue({ ok: true, safeJson: async () => [] });
    montar({ solicitud: null });
    expect(await screen.findByText(/No se encontró la solicitud #4/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver a Solicitudes" })).toBeTruthy();
  });

  it("muestra datos, historial con reversión y el formulario sincronizado con la evaluación", async () => {
    apiFetch.mockResolvedValue({ ok: true, safeJson: async () => HISTORIAL });
    const evaluacion = {
      fechaEvaluacion: "2026-12-05", resultado: "Recomendado con observaciones", observaciones: "Bien en seguridad",
    };
    const { container } = montar({ evaluacion });

    expect(await screen.findByText(/Pendiente → En proceso|Inicio → Pendiente/)).toBeTruthy();
    expect(screen.getByText(/Motivo: Error de carga/)).toBeTruthy();
    expect(screen.getByText(/Esta solicitud ya tiene una evaluación registrada/)).toBeTruthy();
    expect(screen.getByText("Seguridad en buceo")).toBeTruthy();
    expect(screen.getByText("Planta Puerto Montt")).toBeTruthy();

    await waitFor(() => {
      expect(container.querySelector('input[name="fechaEvaluacion"]').value).toBe("2026-12-05");
    });
    expect(container.querySelector('select[name="resultado"]').value).toBe("Recomendado con observaciones");
    expect(screen.getByRole("button", { name: /Actualizar evaluación/ })).toBeTruthy();
  });

  it("sin permiso de evaluar muestra la evaluación en solo lectura (o el aviso de consulta)", async () => {
    apiFetch.mockResolvedValue({ ok: true, safeJson: async () => HISTORIAL });
    const evaluacion = { fechaEvaluacion: "2026-12-05", resultado: "No recomendado", observaciones: "Observaciones" };
    const { unmount } = montar({ evaluacion, evaluar: false });

    expect(await screen.findByText("No recomendado")).toBeTruthy();
    expect(screen.queryByText("Guardar evaluación")).toBeNull();
    expect(screen.queryByText("Actualizar evaluación")).toBeNull();
    unmount();

    apiFetch.mockResolvedValue({ ok: true, safeJson: async () => [] });
    montar({ evaluacion: null, evaluar: false });
    expect(await screen.findByText(/Tu rol tiene acceso de consulta/)).toBeTruthy();
    expect(screen.getByText("Aún no hay cambios de estado registrados.")).toBeTruthy();
  });

  it("valida el formulario, guarda con éxito y muestra el error si el guardado falla", async () => {
    apiFetch.mockResolvedValue({ ok: true, safeJson: async () => HISTORIAL });
    const { container } = montar({ evaluar: true });

    fireEvent.click(screen.getByRole("button", { name: /Guardar evaluación/ }));
    expect(await screen.findByText("La fecha es obligatoria")).toBeTruthy();
    expect(container.querySelectorAll(".invalid-feedback").length).toBe(2);
    expect(guardarEvaluacion).not.toHaveBeenCalled();

    fireEvent.change(container.querySelector('input[name="fechaEvaluacion"]'), { target: { value: "2026-12-06" } });
    fireEvent.change(container.querySelector('select[name="resultado"]'), { target: { value: "Recomendado" } });
    fireEvent.change(container.querySelector('textarea[name="observaciones"]'), { target: { value: "Sin observaciones" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar evaluación/ }));

    await waitFor(() => expect(guardarEvaluacion).toHaveBeenCalledWith("4", expect.objectContaining({ resultado: "Recomendado" })));
    expect(await screen.findByText("Evaluación guardada correctamente.")).toBeTruthy();
    expect(mostrarToast).toHaveBeenCalledWith("Evaluación guardada correctamente");

    guardarEvaluacion.mockRejectedValueOnce(new Error("falló la BD"));
    fireEvent.click(screen.getByRole("button", { name: /Guardar evaluación/ }));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/Error al guardar evaluación: falló la BD/), "error"));
  });

  it("si el historial falla muestra la advertencia sin romper el detalle", async () => {
    apiFetch.mockResolvedValue({ ok: false, safeJson: async () => ({ error: "historial no disponible" }) });
    montar({ evaluar: false });
    expect(await screen.findByText("historial no disponible")).toBeTruthy();
    expect(screen.getByText("Ana Soto")).toBeTruthy();
  });
});
