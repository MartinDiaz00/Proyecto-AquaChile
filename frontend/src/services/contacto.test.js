import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enviarMensajeContacto } from "./contacto";
import { apiFetch } from "./api";

vi.mock("./api", () => ({ apiFetch: vi.fn() }));

describe("enviarMensajeContacto (servicio)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("envía el cuerpo como JSON y devuelve el resultado", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      safeJson: async () => ({ enviado: true }),
    });

    const resultado = await enviarMensajeContacto({ nombre: "Ana", mensaje: "Hola" });

    expect(resultado).toEqual({ enviado: true });
    const [ruta, opciones] = apiFetch.mock.calls[0];
    expect(ruta).toBe("/contacto/enviar");
    expect(JSON.parse(opciones.body)).toEqual({ nombre: "Ana", mensaje: "Hola" });
  });

  it("ante error usa error, luego mensaje, y por último el texto por defecto", async () => {
    apiFetch.mockResolvedValueOnce({ ok: false, safeJson: async () => ({ error: "falló Resend" }) });
    await expect(enviarMensajeContacto({})).rejects.toThrowError("falló Resend");

    apiFetch.mockResolvedValueOnce({ ok: false, safeJson: async () => ({ mensaje: "no autorizado" }) });
    await expect(enviarMensajeContacto({})).rejects.toThrowError("no autorizado");

    apiFetch.mockResolvedValueOnce({ ok: false, safeJson: async () => ({}) });
    await expect(enviarMensajeContacto({})).rejects.toThrowError("No se pudo enviar el mensaje.");
  });
});
