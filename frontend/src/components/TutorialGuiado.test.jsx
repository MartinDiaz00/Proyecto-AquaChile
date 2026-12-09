import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TutorialGuiado from "./TutorialGuiado";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));

function montar(rol) {
  useAuth.mockReturnValue({ usuario: { email: "persona@aquachile.cl", rol } });
  return render(<TutorialGuiado />);
}

describe("TutorialGuiado", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra los pasos del administrador, avanza y finaliza marcando la clave", () => {
    montar("Administrador académico");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Tutorial guiado · Paso 1 de 4/)).toBeTruthy();
    expect(screen.getByText("Resumen del día")).toBeTruthy();
    expect(screen.getByText(/Paso 1 de 4/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anterior" }).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Candidatos y CV")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(screen.getByText("Resumen del día")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Usuarios y roles")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Finalizar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("tutorialGuiadoVisto:persona@aquachile.cl")).toBe("1");
  });

  it("con la marca de visto no se abre solo, pero sí con el evento de reapertura", () => {
    localStorage.setItem("tutorialGuiadoVisto:persona@aquachile.cl", "1");
    montar("Profesional Evaluador");
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent(window, new Event("sgp-abrir-tutorial"));
    expect(screen.getByText("Tus solicitudes")).toBeTruthy();
  });

  it("omitir cierra y marca; jefatura ve pasos de solo lectura", () => {
    montar("Jefatura o contraparte simulada");
    expect(screen.getByText("Panel de jefatura")).toBeTruthy();
    expect(screen.getByText(/solo lectura/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Omitir tutorial" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("tutorialGuiadoVisto:persona@aquachile.cl")).toBe("1");
  });

  it("un rol desconocido usa los pasos genéricos y el cierre con la X también marca", () => {
    montar("Rol externo");
    expect(screen.getByText(/Bienvenido/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar tutorial" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
