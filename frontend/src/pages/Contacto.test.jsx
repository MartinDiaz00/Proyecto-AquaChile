import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Contacto from "./Contacto";
import { useToast } from "../context/ToastContext";
import { enviarMensajeContacto } from "../services/contacto";

vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/contacto", () => ({ enviarMensajeContacto: vi.fn() }));

describe("Contacto", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("envía el formulario al backend y limpia los campos al tener éxito", async () => {
    const mostrarToast = vi.fn();
    useToast.mockReturnValue({ mostrarToast });
    enviarMensajeContacto.mockResolvedValue({
      enviado: true,
      notificacionEquipo: { enviado: true },
      confirmacionContacto: { enviado: true },
    });

    const { container } = render(<Contacto />);
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana Soto" } });
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.com" } });
    fireEvent.change(screen.getByLabelText("Asunto"), { target: { value: "Consulta" } });
    fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Hola" } });
    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(enviarMensajeContacto).toHaveBeenCalledWith({
      nombre: "Ana Soto",
      correo: "ana@example.com",
      institucion: "",
      asunto: "Consulta",
      mensaje: "Hola",
    }));
    expect(mostrarToast).toHaveBeenCalledWith(
      "Tu mensaje fue enviado al equipo y recibiste una confirmación por correo.",
      "success",
    );
    expect(screen.getByLabelText("Nombre").value).toBe("");
  });

  it("explica cuando llegó la confirmación pero falló el aviso al equipo", async () => {
    const mostrarToast = vi.fn();
    useToast.mockReturnValue({ mostrarToast });
    enviarMensajeContacto.mockResolvedValue({
      enviado: true,
      notificacionEquipo: { enviado: false },
      confirmacionContacto: { enviado: true },
    });

    const { container } = render(<Contacto />);
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana Soto" } });
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.com" } });
    fireEvent.change(screen.getByLabelText("Asunto"), { target: { value: "Consulta" } });
    fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Hola" } });
    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(
      "Recibiste la confirmación, pero el equipo no recibió tu mensaje. No lo reenvíes aún; contacta al administrador para revisar Resend.",
      "error",
    ));
    expect(screen.getByLabelText("Nombre").value).toBe("Ana Soto");
  });

  it("indica si se notificó al equipo pero falló la confirmación", async () => {
    const mostrarToast = vi.fn();
    useToast.mockReturnValue({ mostrarToast });
    enviarMensajeContacto.mockResolvedValue({
      enviado: true,
      notificacionEquipo: { enviado: true },
      confirmacionContacto: { enviado: false },
    });

    const { container } = render(<Contacto />);
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana Soto" } });
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.com" } });
    fireEvent.change(screen.getByLabelText("Asunto"), { target: { value: "Consulta" } });
    fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Hola" } });
    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(
      "Tu mensaje se envió correctamente al equipo. No se pudo enviar la confirmación a la dirección indicada.",
      "success",
    ));
    expect(screen.getByLabelText("Nombre").value).toBe("");
  });
});
