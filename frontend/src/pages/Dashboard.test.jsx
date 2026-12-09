import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "./Dashboard";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));

const SOLICITUDES = [
  { id: 1, candidatoId: 10, cargo: "Buzo", fechaSolicitud: "2026-12-01", estado: "Pendiente" },
  { id: 2, candidatoId: 11, cargo: "Técnico", fechaSolicitud: "2026-12-02", estado: "En proceso" },
  { id: 3, candidatoId: 10, cargo: "Buzo", fechaSolicitud: "2026-12-03", estado: "Finalizada" },
  { id: 4, candidatoId: 11, cargo: "Técnico", fechaSolicitud: "2026-12-04", estado: "Finalizada" },
];

function montar({ permisos, usuario, solicitudes = SOLICITUDES, candidatos = [{ id: 10 }, { id: 11 }] }) {
  useData.mockReturnValue({
    candidatos,
    solicitudes,
    nombreCandidato: (id) => (id === 10 ? "Ana Soto" : "Luis Díaz"),
  });
  useAuth.mockReturnValue({ permisos, usuario });
  return render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  );
}

describe("Dashboard", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra saludo, métricas por estado, recientes y avance con permisos completos", () => {
    montar({
      permisos: { candidatos: true, crearSolicitud: true, solicitudes: true },
      usuario: { nombre: "Ana Admin" },
    });

    expect(screen.getByRole("heading", { name: /Hola, Ana/ })).toBeTruthy();
    expect(screen.getByText("Candidatos registrados")).toBeTruthy();
    expect(screen.getByText("Pendientes por revisar")).toBeTruthy();
    expect(screen.getByText("Evaluaciones en proceso")).toBeTruthy();
    expect(screen.getByText("Procesos finalizados")).toBeTruthy();
    expect(screen.getByText("50% de solicitudes finalizadas")).toBeTruthy();
    expect(screen.getByText("2 finalizadas")).toBeTruthy();
    expect(screen.getAllByText("Ana Soto").length).toBeGreaterThan(0);
    // Acciones rápidas recortadas a 3 (mapa queda fuera).
    expect(screen.getByText("Registrar candidato")).toBeTruthy();
    expect(screen.getByText("Revisar agenda")).toBeTruthy();
    expect(screen.queryByText("Explorar talento")).toBeNull();
    expect(screen.getByRole("link", { name: "Nueva solicitud" })).toBeTruthy();
  });

  it("sin permisos de candidatos la primera métrica es de solicitudes y no hay acciones rápidas", () => {
    montar({
      permisos: { candidatos: false, crearSolicitud: false, solicitudes: false },
      usuario: null,
      solicitudes: [],
      candidatos: [],
    });

    expect(screen.getByRole("heading", { name: /Hola\./ })).toBeTruthy();
    expect(screen.getByText("Solicitudes totales")).toBeTruthy();
    expect(screen.getByText("Aún no hay solicitudes registradas.")).toBeTruthy();
    expect(screen.getByText("0% de solicitudes finalizadas")).toBeTruthy();
    expect(screen.queryByText("Registrar candidato")).toBeNull();
  });
});
