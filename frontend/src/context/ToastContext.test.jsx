import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./ToastContext";

function Consumidor() {
  const { mostrarToast } = useToast();
  return (
    <div>
      <button type="button" onClick={() => mostrarToast("Guardado correctamente")}>exito</button>
      <button type="button" onClick={() => mostrarToast("Algo falló", "error")}>error</button>
      <button type="button" onClick={() => mostrarToast("Dato informativo", "info")}>info</button>
      <button type="button" onClick={() => mostrarToast("Advertencia", "warning")}>warning</button>
    </div>
  );
}

describe("ToastContext", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("muestra toasts por tipo con su icono/color y los elimina a los 4 segundos", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Consumidor />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "exito" }));
    expect(screen.getByText("Guardado correctamente")).toBeTruthy();
    expect(document.querySelector(".bg-success")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "error" }));
    expect(screen.getByText("Algo falló")).toBeTruthy();
    expect(document.querySelector(".bg-danger")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "info" }));
    expect(screen.getByText("Dato informativo")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "warning" }));
    const advertencia = screen.getByText("Advertencia");
    expect(advertencia).toBeTruthy();
    expect(advertencia.closest(".toast-item").className).toContain("text-dark");

    act(() => { vi.advanceTimersByTime(4100); });
    expect(screen.queryByText("Guardado correctamente")).toBeNull();
    expect(screen.queryByText("Advertencia")).toBeNull();
  });
});
