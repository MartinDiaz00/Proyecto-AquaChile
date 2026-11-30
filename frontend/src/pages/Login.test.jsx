import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Login from "./Login";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));

const CUENTAS = [
  { id: 1, nombre: "Ana Administradora", email: "ana@aquachile.cl", rol: "Administrador académico" },
  { id: 2, nombre: "Pedro Evaluador", email: "pedro@aquachile.cl", rol: "Profesional Evaluador" },
];

describe("Login", () => {
  const iniciarSesion = vi.fn().mockResolvedValue({});

  beforeEach(() => {
    useAuth.mockReturnValue({ iniciarSesion, cuentasDisponibles: CUENTAS, cargandoCuentas: false });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("permite elegir una cuenta real e ingresar con su contraseña", () => {
    render(<MemoryRouter><Login /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText("Cuenta de acceso"), { target: { value: "ana@aquachile.cl" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "clave-segura" } });
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(iniciarSesion).toHaveBeenCalledWith("ana@aquachile.cl", "clave-segura", true);
    expect(screen.getByText("Administrador académico")).toBeTruthy();
  });

  it("mantiene el ingreso manual y permite no conservar la sesión", () => {
    render(<MemoryRouter><Login /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Ingreso manual" }));
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "manual@aquachile.cl" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "otra-clave" } });
    fireEvent.click(screen.getByLabelText("Mantener sesión iniciada"));
    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));

    expect(screen.getByLabelText("Contraseña").type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(iniciarSesion).toHaveBeenCalledWith("manual@aquachile.cl", "otra-clave", false);
  });
});
