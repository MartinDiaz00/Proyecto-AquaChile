import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Calendar from "./Calendar";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const candidato = {
  id: 8,
  nombre: "Ana Soto",
  correo: "ana@example.com",
  cargoPostulado: "Técnica acuícola",
};

const respuesta = (datos) => ({
  ok: true,
  safeJson: vi.fn().mockResolvedValue(datos),
});

function fechaLocalFutura() {
  const fecha = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

describe("Calendar", () => {
  beforeEach(() => {
    useData.mockReturnValue({ candidatos: [candidato] });
    useAuth.mockReturnValue({ permisos: { crearSolicitud: true, evaluar: false } });
    useToast.mockReturnValue({ mostrarToast: vi.fn() });
    apiFetch.mockImplementation(async (_path, options = {}) => {
      if (options.method === "POST") {
        return respuesta({
          id: "evento-1",
          resumen: "Entrevista: Ana Soto",
          descripcion: "Cita de evaluación",
          ubicacion: "Sala 2",
          inicio: "2030-01-02T15:00:00.000Z",
          fin: "2030-01-02T16:00:00.000Z",
          candidatoId: "8",
          tipo: "Entrevista",
        });
      }
      return respuesta({ eventos: [] });
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("muestra la agenda y crea una cita vinculada al candidato", async () => {
    render(<Calendar />);
    expect(await screen.findByText("No hay citas de la aplicación en los próximos 90 días.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Fecha y hora"), {
      target: { value: fechaLocalFutura() },
    });
    fireEvent.change(screen.getByLabelText("Lugar o enlace (opcional)"), {
      target: { value: "Sala 2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Crear cita" }));

    expect(await screen.findByText("Entrevista: Ana Soto")).toBeTruthy();
    await waitFor(() => {
      const [ruta, opciones] = apiFetch.mock.calls.find(([, opciones]) => opciones?.method === "POST");
      const datos = JSON.parse(opciones.body);
      expect(ruta).toBe("/calendario/eventos");
      expect(datos.candidato_id).toBe(8);
      expect(datos.tipo).toBe("Entrevista");
      expect(datos.ubicacion).toBe("Sala 2");
    });
  });

  it("carga una cita en el formulario y permite cancelar la edición", async () => {
    apiFetch.mockResolvedValue(respuesta({
      eventos: [{
        id: "evento-2",
        resumen: "Entrevista: Ana Soto",
        descripcion: "Candidato: Ana Soto\nTipo de cita: Entrevista\nObservaciones: Llevar CV\nConfirmar documentos",
        ubicacion: "Sala 4",
        inicio: "2030-01-02T15:00:00.000Z",
        fin: "2030-01-02T16:30:00.000Z",
        candidatoId: "8",
        tipo: "Entrevista",
      }],
    }));

    render(<Calendar />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar" }));

    expect(screen.getByRole("heading", { name: "Editar cita" })).toBeTruthy();
    expect(screen.getByLabelText("Observaciones (opcional)").value).toBe("Llevar CV\nConfirmar documentos");
    expect(screen.getByLabelText("Duración").value).toBe("90");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar edición" }));
    expect(screen.getByRole("heading", { name: "Agendar cita" })).toBeTruthy();
  });

  it("guarda los cambios de una cita existente mediante PATCH", async () => {
    const cita = {
      id: "evento-4",
      resumen: "Entrevista: Ana Soto",
      descripcion: "Observaciones: Confirmar documentos",
      ubicacion: "Sala 1",
      inicio: "2030-01-02T15:00:00.000Z",
      fin: "2030-01-02T16:00:00.000Z",
      candidatoId: "8",
      tipo: "Entrevista",
    };
    apiFetch.mockImplementation(async (_path, options = {}) => {
      if (options.method === "PATCH") {
        const cambios = JSON.parse(options.body);
        const inicio = new Date(cambios.inicio);
        return respuesta({
          ...cita,
          resumen: `${cambios.tipo}: Ana Soto`,
          descripcion: `Observaciones: ${cambios.observaciones}`,
          inicio: inicio.toISOString(),
          fin: new Date(inicio.getTime() + cambios.duracion_minutos * 60_000).toISOString(),
          tipo: cambios.tipo,
        });
      }
      return respuesta({ eventos: [cita] });
    });

    render(<Calendar />);
    expect(await screen.findByText("Entrevista: Ana Soto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Tipo de cita"), {
      target: { value: "Evaluación psicolaboral" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Evaluación psicolaboral: Ana Soto")).toBeTruthy();
    await waitFor(() => {
      const [ruta, opciones] = apiFetch.mock.calls.find(([, llamada]) => llamada?.method === "PATCH");
      expect(ruta).toBe("/calendario/eventos/evento-4");
      expect(JSON.parse(opciones.body).tipo).toBe("Evaluación psicolaboral");
    });
  });

  it("muestra correctamente citas antiguas cuyo resumen contiene un objeto serializado", async () => {
    apiFetch.mockResolvedValue(respuesta({
      eventos: [{
        id: "evento-antiguo",
        resumen: "[object Object]: Ana Soto",
        descripcion: "",
        inicio: "2030-01-02T15:00:00.000Z",
        fin: "2030-01-02T16:00:00.000Z",
        candidatoId: "8",
        tipo: "Entrevista",
      }],
    }));

    render(<Calendar />);

    expect(await screen.findByText("Entrevista: Ana Soto")).toBeTruthy();
    expect(screen.queryByText("[object Object]: Ana Soto")).toBeNull();
  });

  it("muestra el enlace de Meet y los invitados guardados de una cita", async () => {
    apiFetch.mockResolvedValue(respuesta({
      eventos: [{
        id: "evento-meet",
        resumen: "Entrevista: Ana Soto",
        descripcion: "Con videollamada",
        inicio: "2030-01-02T15:00:00.000Z",
        fin: "2030-01-02T16:00:00.000Z",
        candidatoId: "8",
        tipo: "Entrevista",
        meetLink: "https://meet.google.com/abc-defg-hij",
        htmlLink: "https://calendar.google.com/evento-meet",
        invitados: ["ana@example.com"],
      }],
    }));

    render(<Calendar />);

    const enlaceMeet = await screen.findByRole("link", { name: "Unirse a la reunión de Meet" });
    expect(enlaceMeet.getAttribute("href")).toBe("https://meet.google.com/abc-defg-hij");
    expect(screen.getByText(/Invitados: ana@example\.com/)).toBeTruthy();
  });

  it("confirma antes de cancelar una cita y la elimina de la agenda", async () => {
    apiFetch.mockImplementation(async (_path, options = {}) => {
      if (options.method === "DELETE") return respuesta({ mensaje: "Cita cancelada." });
      return respuesta({
        eventos: [{
          id: "evento-3",
          resumen: "Evaluación psicolaboral: Ana Soto",
          descripcion: "Cita de evaluación",
          inicio: "2030-01-02T15:00:00.000Z",
          fin: "2030-01-02T16:00:00.000Z",
          candidatoId: "8",
          tipo: "Evaluación psicolaboral",
        }],
      });
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<Calendar />);
    expect(await screen.findByText("Evaluación psicolaboral: Ana Soto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
      "/calendario/eventos/evento-3",
      { method: "DELETE" },
    ));
    expect(window.confirm).toHaveBeenCalledWith("¿Seguro que deseas cancelar esta cita?");
    await waitFor(() => expect(screen.queryByText("Evaluación psicolaboral: Ana Soto")).toBeNull());
  });
});
