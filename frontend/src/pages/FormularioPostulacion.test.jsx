import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import FormularioPostulacion from "./FormularioPostulacion";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

describe("FormularioPostulacion", () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it("valida datos y envía nombre, contacto y CV en FormData", async () => {
    const user = userEvent.setup();
    apiFetch
      .mockResolvedValueOnce({ ok: true, safeJson: async () => ({ id: 5, cargo: "Mecánico", ubicacion: "Planta", modalidad: "Presencial" }) })
      .mockResolvedValueOnce({ ok: true, safeJson: async () => ({ id: 99, mensaje: "Creada" }) });

    render(<MemoryRouter initialEntries={["/postular/5"]}><Routes><Route path="/postular/:id" element={<FormularioPostulacion />} /></Routes></MemoryRouter>);
    await screen.findByText("Postulación a Mecánico");

    await user.type(screen.getByLabelText("Nombre completo *"), "Postulante de Prueba");
    await user.type(screen.getByLabelText("Correo electrónico *"), "postulante@example.com");
    await user.type(screen.getByLabelText("Teléfono (opcional)"), "+56 9 0000 0000");
    const archivo = new File(["%PDF-1.4"], "cv-prueba.pdf", { type: "application/pdf" });
    await user.upload(screen.getByLabelText("Currículum en PDF, DOC o DOCX *"), archivo);
    await user.click(screen.getByRole("button", { name: "Enviar postulación y CV" }));

    expect(await screen.findByText("¡Postulación enviada correctamente!")).toBeTruthy();
    const segundaLlamada = apiFetch.mock.calls[1];
    expect(segundaLlamada[0]).toBe("/postulaciones/oferta/5");
    expect(segundaLlamada[1].method).toBe("POST");
    expect(segundaLlamada[1].body).toBeInstanceOf(FormData);
    expect(segundaLlamada[1].body.get("nombre")).toBe("Postulante de Prueba");
    expect(segundaLlamada[1].body.get("cv")).toBe(archivo);
  });
});
