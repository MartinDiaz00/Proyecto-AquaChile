import { describe, expect, it } from "vitest";
import {
  ESTADOS_POSTULACION,
  ESTADOS_SOLICITUD,
  estadoAnterior,
  estadoSiguiente,
} from "./estados";

describe("dominio de estados (frontend)", () => {
  it("expone los estados compartidos de solicitud y postulación", () => {
    expect(ESTADOS_SOLICITUD).toEqual(["Pendiente", "En proceso", "Finalizada"]);
    expect(ESTADOS_POSTULACION).toEqual(["Recibida", "En revisión", "Evaluando", "Descartada", "Contratada"]);
  });

  it("calcula el siguiente estado y respeta los extremos", () => {
    expect(estadoSiguiente(ESTADOS_SOLICITUD, "Pendiente")).toBe("En proceso");
    expect(estadoSiguiente(ESTADOS_SOLICITUD, "En proceso")).toBe("Finalizada");
    expect(estadoSiguiente(ESTADOS_SOLICITUD, "Finalizada")).toBeNull();
    expect(estadoSiguiente(ESTADOS_SOLICITUD, "Inexistente")).toBeNull();
    expect(estadoSiguiente(ESTADOS_POSTULACION, "Recibida")).toBe("En revisión");
  });

  it("calcula el estado anterior y respeta los extremos", () => {
    expect(estadoAnterior(ESTADOS_SOLICITUD, "Finalizada")).toBe("En proceso");
    expect(estadoAnterior(ESTADOS_SOLICITUD, "En proceso")).toBe("Pendiente");
    expect(estadoAnterior(ESTADOS_SOLICITUD, "Pendiente")).toBeNull();
    expect(estadoAnterior(ESTADOS_SOLICITUD, "Inexistente")).toBeNull();
    expect(estadoAnterior(ESTADOS_POSTULACION, "Contratada")).toBe("Descartada");
  });
});
