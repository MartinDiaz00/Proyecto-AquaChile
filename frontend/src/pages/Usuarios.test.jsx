import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Usuarios from "./Usuarios";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/api";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const respuesta = (datos, ok = true) => ({ ok, safeJson: vi.fn().mockResolvedValue(datos) });

const LISTA = [
  { id: 1, nombre: "Admin Actual", email: "admin@aquachile.cl", rol: "Administrador académico", activo: true },
  { id: 2, nombre: "Analista Uno", email: "analista@aquachile.cl", rol: "Analista de Reclutamiento", activo: true },
  { id: 3, nombre: "Evaluadora Dos", email: "evaluadora@aquachile.cl", rol: "Profesional Evaluador", activo: false },
];

function montar({conPermiso = true} = {}) {
  useAuth.mockReturnValue({
    usuario: { id: 1, nombre: "Admin Actual" },
    permisos: { usuarios: conPermiso },
  });
  return render(<Usuarios />);
}

describe("Usuarios", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("sin permiso muestra el aviso y no consulta usuarios", async () => {
    montar({ conPermiso: false });
    expect(screen.getByText(/No tienes permiso para administrar usuarios/)).toBeTruthy();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("carga la lista marcando la cuenta propia y maneja el error de carga", async () => {
    apiFetch.mockResolvedValue(respuesta(LISTA));
    montar();
    expect(await screen.findByText("Analista Uno")).toBeTruthy();
    expect(screen.getByText("Tú")).toBeTruthy();
    expect(screen.getAllByText("Activo").length).toBeGreaterThan(0);
    expect(screen.getByText("Inactivo")).toBeTruthy();

    cleanup();
    vi.clearAllMocks();
    useAuth.mockReturnValue({ usuario: { id: 1 }, permisos: { usuarios: true } });
    apiFetch.mockResolvedValue(respuesta({ mensaje: "Sin conexión a la BD" }, false));
    render(<Usuarios />);
    expect(await screen.findByText("Sin conexión a la BD")).toBeTruthy();
    expect(screen.getByText("No hay usuarios registrados.")).toBeTruthy();
  });

  it("crea un usuario, limpia el formulario y recarga; el error se muestra junto al formulario", async () => {
    let creaciones = 0;
    apiFetch.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta === "/auth/usuarios" && opciones.method === "POST") {
        creaciones += 1;
        if (creaciones === 1) return respuesta({ usuario: { nombre: "Nueva Persona" } });
        return respuesta({ mensaje: "El correo interno debe pertenecer a @aquachile.cl." }, false);
      }
      return respuesta(LISTA);
    });
    const { container } = montar();
    await screen.findByText("Analista Uno");

    fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Nueva Persona" } });
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "nueva@aquachile.cl" } });
    fireEvent.change(screen.getByLabelText("Contraseña inicial"), { target: { value: "clave-larga-123" } });
    fireEvent.change(screen.getByLabelText("Rol"), { target: { value: "Profesional Evaluador" } });
    fireEvent.click(screen.getByRole("button", { name: /Crear usuario/ }));

    expect(await screen.findByText("Usuario Nueva Persona creado correctamente.")).toBeTruthy();
    expect(container.querySelector('input[name="password"], #usuario-password').value).toBe("");

    fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Otra Persona" } });
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "otra@gmail.com" } });
    fireEvent.change(screen.getByLabelText("Contraseña inicial"), { target: { value: "clave-larga-123" } });
    fireEvent.click(screen.getByRole("button", { name: /Crear usuario/ }));

    expect(await screen.findByText(/El correo interno debe pertenecer/)).toBeTruthy();
  });

  it("activa y desactiva cuentas con confirmación; cancelar no llama a la API", async () => {
    let ultimoPatch = null;
    apiFetch.mockImplementation(async (ruta, opciones = {}) => {
      if (opciones.method === "PATCH") {
        ultimoPatch = { ruta, cuerpo: JSON.parse(opciones.body) };
        return respuesta({ id: 2, activo: ultimoPatch.cuerpo.activo });
      }
      return respuesta(LISTA);
    });
    montar();
    await screen.findByText("Analista Uno");

    // Cancelar la confirmación no debe llamar al PATCH.
    fireEvent.click(screen.getByRole("button", { name: /Desactivar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Cancelar/ }));
    expect(ultimoPatch).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Desactivar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar desactivación/ }));
    expect(await screen.findByText("Cuenta analista@aquachile.cl desactivada.")).toBeTruthy();
    expect(ultimoPatch.cuerpo).toEqual({ activo: false });

    fireEvent.click(screen.getByRole("button", { name: /Activar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar activación/ }));
    expect(await screen.findByText(/activada\./)).toBeTruthy();
    expect(ultimoPatch.cuerpo).toEqual({ activo: true });
  });

  it("un error al cambiar el estado se muestra y cierra la confirmación", async () => {
    apiFetch.mockImplementation(async (ruta, opciones = {}) => {
      if (opciones.method === "PATCH") return respuesta({ mensaje: "No puedes desactivar tu propia cuenta." }, false);
      return respuesta(LISTA);
    });
    montar();
    await screen.findByText("Analista Uno");

    fireEvent.click(screen.getByRole("button", { name: /Desactivar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar desactivación/ }));

    expect(await screen.findByText("No puedes desactivar tu propia cuenta.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: /Confirmar desactivación/ })).toBeNull());
  });
});
