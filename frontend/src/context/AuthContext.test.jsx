import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

let contexto;
function Consumidor() {
  contexto = useAuth();
  return null;
}

const respuesta = (datos, { ok = true, status = 200 } = {}) => ({
  ok,
  status,
  safeJson: vi.fn().mockResolvedValue(datos),
});

const USUARIO = { id: 7, nombre: "Ana Admin", email: "ana@aquachile.cl", rol: "Jefatura o contraparte simulada" };

function montar() {
  return render(
    <AuthProvider>
      <Consumidor />
    </AuthProvider>,
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    contexto = null;
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("sin token solo carga el directorio de cuentas y tolera fallos del directorio", async () => {
    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/auth/cuentas") return respuesta([{ id: 1, email: "a@aquachile.cl", nombre: "A", rol: "Administrador académico" }]);
      return respuesta({});
    });
    montar();
    await waitFor(() => expect(contexto.cargandoCuentas).toBe(false));
    expect(contexto.usuario).toBeNull();
    expect(contexto.permisos).toEqual({});
    expect(contexto.cuentasDisponibles[0].email).toBe("a@aquachile.cl");

    cleanup();
    contexto = null;
    apiFetch.mockRejectedValue(new Error("sin servidor"));
    montar();
    await waitFor(() => expect(contexto.cargandoCuentas).toBe(false));
    expect(contexto.cuentasDisponibles).toEqual([]);
  });

  it("combina cuentas recientes del navegador con las del servidor, tolerando JSON inválido", async () => {
    localStorage.setItem("cuentasRecientesSGP", JSON.stringify([{ id: 9, email: "reciente@aquachile.cl", nombre: "Reciente" }]));
    apiFetch.mockResolvedValue(respuesta([{ id: 9, email: "reciente@aquachile.cl", nombre: "Servidor" }, { id: 1, email: "otro@aquachile.cl", nombre: "Otro" }]));
    montar();
    await waitFor(() => expect(contexto.cuentasDisponibles.length).toBe(2));
    expect(contexto.cuentasDisponibles.find((c) => c.id === 9).nombre).toBe("Reciente");

    cleanup();
    contexto = null;
    localStorage.setItem("cuentasRecientesSGP", "{json-roto");
    apiFetch.mockResolvedValue(respuesta([]));
    montar();
    await waitFor(() => expect(contexto.cargandoCuentas).toBe(false));
    expect(contexto.cuentasDisponibles).toEqual([]);
  });

  it("con token válido restaura la sesión y calcula permisos por rol", async () => {
    localStorage.setItem("tokenSGP", "token-bueno");
    localStorage.setItem("usuarioSGP", JSON.stringify({ id: 7, nombre: "Guardado" }));
    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/auth/me") return respuesta({ usuario: USUARIO });
      if (ruta === "/auth/cuentas") return respuesta([USUARIO]);
      return respuesta({});
    });
    montar();
    await waitFor(() => expect(contexto.cargando).toBe(false));
    expect(contexto.usuario.nombre).toBe("Ana Admin");
    expect(contexto.permisos.jefatura).toBe(true);
    expect(contexto.permisos.solicitudes).toBe(true);
    expect(JSON.parse(localStorage.getItem("usuarioSGP")).nombre).toBe("Ana Admin");
  });

  it("si la sesión guardada ya no es válida, limpia ambos almacenamientos", async () => {
    localStorage.setItem("tokenSGP", "token-vencido");
    sessionStorage.setItem("tokenSGP", "otro");
    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/auth/me") return respuesta({ mensaje: "La sesión venció." }, { ok: false, status: 401 });
      return respuesta([]);
    });
    montar();
    await waitFor(() => expect(contexto.cargando).toBe(false));
    expect(contexto.usuario).toBeNull();
    expect(localStorage.getItem("tokenSGP")).toBeNull();
    expect(sessionStorage.getItem("tokenSGP")).toBeNull();
  });

  it("iniciarSesion guarda en el destino según recordar y registra la cuenta reciente", async () => {
    apiFetch.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta === "/auth/login") {
        const cuerpo = JSON.parse(opciones.body);
        if (cuerpo.password !== "clave-buena") return respuesta({ mensaje: "Correo o contraseña incorrectos." }, { ok: false, status: 401 });
        return respuesta({ token: "token-nuevo", usuario: USUARIO });
      }
      return respuesta([]);
    });
    montar();
    await waitFor(() => expect(contexto.cargandoCuentas).toBe(false));

    await act(async () => { await contexto.iniciarSesion("ana@aquachile.cl", "clave-buena", true); });
    expect(localStorage.getItem("tokenSGP")).toBe("token-nuevo");
    expect(sessionStorage.getItem("tokenSGP")).toBeNull();
    expect(JSON.parse(localStorage.getItem("cuentasRecientesSGP"))[0].email).toBe("ana@aquachile.cl");
    expect(localStorage.getItem("ultimoCorreoSGP")).toBe("ana@aquachile.cl");
    expect(contexto.usuario.id).toBe(7);

    act(() => contexto.cerrarSesion());
    expect(localStorage.getItem("tokenSGP")).toBeNull();
    expect(contexto.usuario).toBeNull();

    await act(async () => { await contexto.iniciarSesion("ana@aquachile.cl", "clave-buena", false); });
    expect(sessionStorage.getItem("tokenSGP")).toBe("token-nuevo");
    expect(localStorage.getItem("tokenSGP")).toBeNull();

    await expect(contexto.iniciarSesion("ana@aquachile.cl", "mala")).rejects.toThrowError("Correo o contraseña incorrectos.");
  });

  it("el evento de sesión expirada cierra la sesión", async () => {
    apiFetch.mockResolvedValue(respuesta([]));
    montar();
    await waitFor(() => expect(contexto.cargandoCuentas).toBe(false));

    localStorage.setItem("tokenSGP", "x");
    act(() => { window.dispatchEvent(new Event("sgp-session-expired")); });
    expect(localStorage.getItem("tokenSGP")).toBeNull();
    expect(contexto.usuario).toBeNull();
  });
});
