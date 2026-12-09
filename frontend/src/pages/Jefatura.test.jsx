import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Jefatura from "./Jefatura";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const resumen = {
  solicitudes: { total: 10, pendientes: 4, enProceso: 3, finalizadas: 3, atrasadas: 2, proximasAVencer: 1, sinFechaLimite: 0 },
  cargaPorResponsable: [
    { responsable: "María Evaluadora", evaluador_id: 3, total: 6, pendientes: 2, en_proceso: 2, finalizadas: 2, atrasadas: 2 },
  ],
  solicitudesAtrasadas: [
    { id: 8, candidato_nombre: "Camila Soto", cargo: "Buzo", estado: "En proceso", responsable: "María", fecha_limite: "2026-11-01" },
  ],
  postulaciones: { total: 7, porEstado: { Recibida: 5, Evaluando: 2 } },
  ofertas: { total: 4, porEstado: { publicada: 3, borrador: 1 } },
  evaluaciones: { total: 4, porResultado: { Recomendado: 4 } },
  proximasCitas7Dias: 2,
};

describe("Jefatura", () => {
  beforeEach(() => {
    apiFetch.mockImplementation(async () => ({
      ok: true,
      safeJson: vi.fn().mockResolvedValue(resumen),
    }));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra indicadores, carga y atrasos y filtra por responsable", async () => {
    render(<Jefatura />);

    expect(await screen.findByText("Panel de jefatura")).toBeTruthy();
    expect(await screen.findByText("Camila Soto")).toBeTruthy();
    expect(screen.getAllByText("10").length).toBeGreaterThan(0);
    expect(screen.getByText("María Evaluadora")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filtrar por responsable o evaluador"), {
      target: { value: "María" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar filtro" }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith("/jefatura/resumen?responsable=Mar%C3%ADa");
    });
  });
});
