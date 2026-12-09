import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { useAuth } from "./context/AuthContext";
import { useData } from "./context/DataContext";
import { apiFetch } from "./services/api";

vi.mock("./context/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: vi.fn(),
}));
vi.mock("./context/DataContext", () => ({
  DataProvider: ({ children }) => children,
  useData: vi.fn(),
}));
vi.mock("./services/api", () => ({ apiFetch: vi.fn() }));

const limpiarError = vi.fn();
const cerrarSesion = vi.fn();

function montar({ ruta = "/", usuario = null, cargandoAuth = false, permisos = {}, cargandoData = false, errorData = null } = {}) {
  useAuth.mockReturnValue({
    usuario,
    cargando: cargandoAuth,
    permisos: {
      candidatos: true, solicitudes: true, crearSolicitud: true, avanzar: true,
      evaluar: true, usuarios: true, ofertas: true, jefatura: true,
      ...permisos,
    },
    cuentasDisponibles: [],
    cargandoCuentas: false,
    iniciarSesion: vi.fn(),
    cerrarSesion,
  });
  useData.mockReturnValue({
    cargando: cargandoData,
    error: errorData,
    limpiarError,
    candidatos: [],
    solicitudes: [],
    nombreCandidato: () => "—",
  });
  apiFetch.mockImplementation(async (rutaApi) => ({
    ok: true,
    safeJson: async () => (rutaApi.startsWith("/ofertas/publicas") ? [] : {}),
  }));
  window.history.pushState({}, "", ruta);
  return render(<App />);
}

describe("App (enrutamiento global)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("mientras restaura la sesión muestra la pantalla de carga", () => {
    montar({ cargandoAuth: true });
    expect(screen.getByText("Cargando SGP Psicolaboral...")).toBeTruthy();
  });

  it("sin sesión muestra el login en rutas privadas", async () => {
    montar({ ruta: "/" });
    expect((await screen.findAllByText(/Iniciar sesión|Ingresar|Correo/i)).length).toBeGreaterThan(0);
    expect(document.querySelector(".login-shell, .login-page, form")).toBeTruthy();
  });

  it("el portal público se muestra sin sesión con su layout", async () => {
    montar({ ruta: "/oportunidades" });
    expect((await screen.findAllByText(/Oportunidades|ofertas/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /Acceso interno/ })).toBeTruthy();
    expect(screen.getByText(/© 2026 AquaChile/)).toBeTruthy();
  });

  it("con sesión muestra el dashboard dentro del layout privado y la carga de datos", () => {
    montar({ ruta: "/", usuario: { id: 1, nombre: "Ana Admin", rol: "Administrador académico" } });
    expect(screen.getByText(/Hola, Ana/)).toBeTruthy();
    expect(screen.getByText("Saltar al contenido")).toBeTruthy();
  });

  it("mientras cargan los datos muestra la pantalla de carga global", () => {
    montar({ ruta: "/", usuario: { id: 1, nombre: "Ana", rol: "Administrador académico" }, cargandoData: true });
    expect(screen.getByText("Cargando SGP Psicolaboral...")).toBeTruthy();
  });

  it("un error global de datos se muestra y se puede cerrar", () => {
    montar({ ruta: "/", usuario: { id: 1, nombre: "Ana", rol: "Administrador académico" }, errorData: "Error de prueba global" });
    expect(screen.getByText("Error de prueba global")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(limpiarError).toHaveBeenCalled();
  });

  it("una ruta privada sin permiso redirige al inicio", async () => {
    montar({
      ruta: "/jefatura",
      usuario: { id: 1, nombre: "Ana", rol: "Analista de Reclutamiento" },
      permisos: { jefatura: false },
    });
    expect(await screen.findByText(/Hola, Ana/)).toBeTruthy();
  });

  it("una ruta desconocida con sesión muestra la página 404 interna", async () => {
    montar({ ruta: "/ruta-que-no-existe", usuario: { id: 1, nombre: "Ana", rol: "Administrador académico" } });
    expect(await screen.findByText("No encontramos esta página")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Volver al Dashboard/ })).toBeTruthy();
  });
});
