import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AppLayout from "./AppLayout";
import PublicLayout from "./PublicLayout";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const cerrarSesion = vi.fn();

describe("layouts y StatusBadge", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("AppLayout muestra el enlace de salto, la navegación y el contenido de la ruta", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => [
        {
          id: 4, evento: "candidato_registrado", entidad_tipo: "candidato", entidad_id: "30",
          asunto: "Nuevo candidato registrado: Usuario Testing 12 Diciembre — Jefatura",
          destinatario: "equipo@aquachile.cl", estado: "enviada", leida_en: null, creado_en: "2026-12-08T11:00:00Z",
        },
        {
          id: 3, evento: "postulacion_recibida_equipo", asunto: "Nueva persona postulante a Buzo · POST-000009",
          destinatario: "equipo@aquachile.cl", estado: "enviada", creado_en: "2026-12-08T10:00:00Z",
        },
      ],
    });
    useAuth.mockReturnValue({
      usuario: { id: 1, nombre: "Ana Admin", rol: "Administrador académico" },
      cerrarSesion,
      permisos: { candidatos: true, solicitudes: true, ofertas: true, usuarios: true, jefatura: true },
    });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<p>Contenido interno</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Saltar al contenido")).toBeTruthy();
    expect(screen.getByText("Contenido interno")).toBeTruthy();
    expect(screen.getByLabelText("Navegación principal")).toBeTruthy();

    // Barra superior: tutorial y centro de notificaciones con el aviso de postulación.
    fireEvent.click(screen.getByRole("button", { name: "Ver notificaciones del proceso" }));
    expect(await screen.findByText("Nueva persona postulante")).toBeTruthy();
    expect(screen.getByText(/Nueva persona postulante a Buzo/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Cerrar sesión/i }));
    expect(cerrarSesion).toHaveBeenCalled();

    // El aviso de candidato nuevo tiene título propio y su clic navega a su expediente.
    expect(screen.getByText("Nuevo candidato registrado")).toBeTruthy();
    fireEvent.click(screen.getByText(/Nuevo candidato registrado: Usuario Testing/));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/notificaciones/4/leida", expect.objectContaining({ method: "PATCH" })));
    await waitFor(() => expect(screen.queryByText(/Nuevo candidato registrado: Usuario Testing/)).toBeNull());
  });

  it("PublicLayout muestra marca, navegación pública, contenido y pie", () => {
    render(
      <MemoryRouter initialEntries={["/oportunidades"]}>
        <PublicLayout>
          <p>Ofertas públicas</p>
        </PublicLayout>
      </MemoryRouter>,
    );

    expect(screen.getByLabelText("AquaChile, oportunidades laborales")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Oportunidades" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Acceso interno/ })).toBeTruthy();
    expect(screen.getByText("Ofertas públicas")).toBeTruthy();
    expect(screen.getByText(/© 2026 AquaChile/)).toBeTruthy();
  });

  it("StatusBadge aplica la clase e icono de cada estado y el genérico", () => {
    const { container, rerender } = render(<StatusBadge estado="Pendiente" />);
    expect(container.querySelector(".badge-estado--pendiente")).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();

    rerender(<StatusBadge estado="En proceso" />);
    expect(container.querySelector(".badge-estado--proceso")).toBeTruthy();

    rerender(<StatusBadge estado="Finalizada" />);
    expect(container.querySelector(".badge-estado--finalizada")).toBeTruthy();

    rerender(<StatusBadge estado="Cerrada" />);
    expect(container.querySelector(".badge-estado--otro")).toBeTruthy();
    expect(screen.getByText("Cerrada")).toBeTruthy();
  });
});
