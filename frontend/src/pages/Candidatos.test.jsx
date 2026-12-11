import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Candidatos from "./Candidatos";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const agregarCandidato = vi.fn().mockResolvedValue({});
const editarCandidato = vi.fn().mockResolvedValue({});
const eliminarCandidato = vi.fn().mockResolvedValue({});
const mostrarToast = vi.fn();

const ANA = {
  id: 1, nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1111 1111",
  cargoPostulado: "Buzo", familiaCargo: "Operaciones",
  perfilProfesional: "Perfil de Ana", educacion: "Técnico", habilidades: "Buceo",
};
const LUIS = {
  id: 2, nombre: "Luis Díaz", correo: "luis@example.com", telefono: "",
  cargoPostulado: "Técnico de mantención", familiaCargo: "Mantenimiento",
  perfilProfesional: "", educacion: "", habilidades: "",
};
const ARCHIVOS = [
  { id: 10, candidato_id: 1, nombre_archivo: "CV_Ana.pdf", web_url: "https://drive.example/cv", storage_provider: "google_drive", tipo_contenido: "application/pdf" },
  { id: 11, candidato_id: 2, nombre_archivo: "CV_Luis.doc", web_url: "https://onedrive.example/cv", storage_provider: "onedrive", tipo_contenido: "application/msword" },
];

const respuesta = (datos, ok = true) => ({ ok, safeJson: vi.fn().mockResolvedValue(datos) });

function montar({ candidatos = [ANA, LUIS], conPermiso = true, fallarCargaCv = false } = {}) {
  useData.mockReturnValue({
    candidatos,
    agregarCandidato,
    editarCandidato,
    eliminarCandidato,
    guardando: false,
  });
  useAuth.mockReturnValue({ permisos: { candidatos: conPermiso } });
  useToast.mockReturnValue({ mostrarToast });

  apiFetch.mockImplementation(async (ruta, opciones = {}) => {
    const metodo = opciones.method || "GET";
    if (ruta === "/archivos/cvs") {
      return fallarCargaCv ? respuesta({ error: "falló la carga de CV" }, false) : respuesta(ARCHIVOS);
    }
    if (ruta === "/ia/posibles-duplicados") {
      return respuesta({ pares: [{ candidatoA: 1, candidatoB: 2, nivel: "alta", motivos: ["mismo correo"] }] });
    }
    if (ruta.startsWith("/ia/entrevista-candidatos/")) {
      return respuesta({ secciones: [{ tema: "Experiencia", preguntas: ["¿Cuéntanos tu experiencia en buceo?"] }] });
    }
    if (ruta === "/ia/analizar-cv") {
      return respuesta({
        sugerencias: {
          perfilProfesional: { texto: "Perfil IA", evidencias: ["cita del perfil"] },
          educacion: { texto: "", evidencias: [] },
          habilidades: { texto: "Habilidades IA", evidencias: [] },
        },
        advertencia: "",
      });
    }
    if (ruta === "/archivos/candidatos/1/cv" && metodo === "POST") {
      return respuesta({ id: 20, candidato_id: 1, nombre_archivo: "CV_nuevo.pdf", web_url: "https://drive.example/nuevo", storage_provider: "google_drive", tipo_contenido: "application/pdf" });
    }
    if (ruta === "/archivos/candidatos/1/generar-cv") {
      return respuesta({ id: 21, candidato_id: 1, nombre_archivo: "CV_Ana.docx", drive_item_id: "gen-1", storage_provider: "google_drive", tipo_contenido: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    }
    if (ruta === "/archivos/reportes/candidatos") {
      return respuesta({ nombre: "Candidatos_AquaChile_2026-12-08.xlsx" });
    }
    if (metodo === "DELETE") return respuesta({ mensaje: "eliminado" });
    return respuesta({});
  });

  return render(
    <MemoryRouter>
      <Candidatos />
    </MemoryRouter>,
  );
}

const tarjetaDe = (nombre) => screen.getByText(nombre).closest(".candidato-card");
const botonEnTarjeta = (nombre, texto) => [...tarjetaDe(nombre).querySelectorAll("button")].find((b) => b.textContent.includes(texto));

describe("Candidatos", () => {
  beforeEach(() => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("lista tarjetas, filtra por búsqueda y muestra el estado vacío", async () => {
    const { container } = montar();
    expect(await screen.findByText("Ana Soto")).toBeTruthy();
    // Por defecto solo se ven perfiles completos: Luis (incompleto) queda oculto.
    expect(screen.getByText("Completo")).toBeTruthy();
    expect(screen.queryByText("Luis Díaz")).toBeNull();
    expect(screen.getByText(/1 de 2 candidatos/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Solo perfiles completos"));
    expect(screen.getByText("Luis Díaz")).toBeTruthy();
    expect(screen.getByText(/Incompleto · faltan/)).toBeTruthy();
    expect(screen.getByText(/2 de 2 candidatos/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Buscar candidatos"), { target: { value: "luis" } });
    expect(screen.queryByText("Ana Soto")).toBeNull();
    expect(screen.getByText(/1 de 2 candidatos/)).toBeTruthy();
    expect(container.querySelector(".candidato-card__avatar").textContent).toContain("L");

    fireEvent.change(screen.getByLabelText("Buscar candidatos"), { target: { value: "zzz" } });
    expect(screen.getByText("Ningún candidato coincide con la búsqueda.")).toBeTruthy();
  });

  it("sin lista inicial muestra el estado vacío invitando a crear", () => {
    montar({ candidatos: [] });
    expect(screen.getByText("Aún no hay candidatos registrados.")).toBeTruthy();
  });

  it("sin permiso de candidatos no hay acciones ni carga de CV", async () => {
    montar({ conPermiso: false });
    expect(await screen.findByText("Ana Soto")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Nuevo candidato/ })).toBeNull();
    expect(screen.queryByLabelText("Editar candidato Ana Soto")).toBeNull();
    expect(apiFetch).not.toHaveBeenCalledWith("/archivos/cvs");
  });

  it("un fallo al cargar los CV se avisa con toast", async () => {
    montar({ fallarCargaCv: true });
    expect(await screen.findByText("Ana Soto")).toBeTruthy();
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("falló la carga de CV", "error"));
  });

  it("crea un candidato válido y muestra errores de validación al enviar vacío", async () => {
    const { container } = montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(screen.getByRole("button", { name: /Nuevo candidato/ }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar candidato" }));
    await waitFor(() => expect(container.querySelectorAll(".invalid-feedback").length).toBeGreaterThanOrEqual(4));
    expect(agregarCandidato).not.toHaveBeenCalled();

    fireEvent.change(container.querySelector('input[name="nombre"]'), { target: { value: "Nuevo Uno" } });
    fireEvent.change(container.querySelector('input[name="correo"]'), { target: { value: "nuevo@example.com" } });
    fireEvent.change(container.querySelector('input[name="telefono"]'), { target: { value: "+56 9 3333 3333" } });
    fireEvent.change(container.querySelector('input[name="cargoPostulado"]'), { target: { value: "Buzo" } });
    fireEvent.change(container.querySelector('select[name="familiaCargo"]'), { target: { value: "Profesional A" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar candidato" }));

    await waitFor(() => expect(agregarCandidato).toHaveBeenCalled());
    expect(agregarCandidato.mock.calls[0][0]).toMatchObject({ nombre: "Nuevo Uno", correo: "nuevo@example.com", familiaCargo: "Profesional A" });
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("Candidato creado correctamente", "success"));
  });

  it("si guardar falla muestra el detalle del error", async () => {
    agregarCandidato.mockRejectedValueOnce(new Error("correo duplicado"));
    const { container } = montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(screen.getByRole("button", { name: /Nuevo candidato/ }));
    fireEvent.change(container.querySelector('input[name="nombre"]'), { target: { value: "Nuevo Uno" } });
    fireEvent.change(container.querySelector('input[name="correo"]'), { target: { value: "nuevo@example.com" } });
    fireEvent.change(container.querySelector('input[name="cargoPostulado"]'), { target: { value: "Buzo" } });
    fireEvent.change(container.querySelector('select[name="familiaCargo"]'), { target: { value: "Profesional A" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar candidato" }));

    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("Error al guardar: correo duplicado", "error"));
  });

  it("edita un candidato precargando el formulario y puede cancelar", async () => {
    const { container } = montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(screen.getByLabelText("Editar candidato Ana Soto"));
    expect(await screen.findByText("Editando candidato")).toBeTruthy();
    expect(container.querySelector('input[name="nombre"]').value).toBe("Ana Soto");

    fireEvent.change(container.querySelector('input[name="nombre"]'), { target: { value: "Ana María Soto" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(editarCandidato).toHaveBeenCalledWith(1, expect.objectContaining({ nombre: "Ana María Soto" })));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("Candidato actualizado correctamente", "success"));

    fireEvent.click(screen.getByLabelText("Solo perfiles completos"));
    fireEvent.click(screen.getByLabelText("Editar candidato Luis Díaz"));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByText("Editando candidato")).toBeNull());
  });

  it("eliminar pide confirmación y solo borra si se acepta", async () => {
    montar();
    await screen.findByText("Ana Soto");

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByLabelText("Eliminar candidato Ana Soto"));
    expect(eliminarCandidato).not.toHaveBeenCalled();

    window.confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByLabelText("Eliminar candidato Ana Soto"));
    await waitFor(() => expect(eliminarCandidato).toHaveBeenCalledWith(1));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("Candidato eliminado correctamente", "success"));
  });

  it("sube un CV válido, rechaza tipo inválido y archivos sobre 10 MB", async () => {
    const { container } = montar();
    await screen.findByText("Ana Soto");
    fireEvent.click(screen.getByLabelText("Solo perfiles completos"));
    const inputs = container.querySelectorAll('input[type="file"]');
    expect(inputs.length).toBe(2);

    // Tipo no permitido.
    fireEvent.change(inputs[0], { target: { files: [new File(["x"], "cv.txt", { type: "text/plain" })] } });
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("El CV debe ser un archivo PDF, DOC o DOCX.", "error"));

    // Tamaño excedido.
    const grande = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "grande.pdf", { type: "application/pdf" });
    fireEvent.change(inputs[0], { target: { files: [grande] } });
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("El CV no puede superar los 10 MB.", "error"));

    // Válido.
    const valido = new File(["%PDF-1.7"], "cv.pdf", { type: "application/pdf" });
    fireEvent.change(inputs[0], { target: { files: [valido] } });
    expect(await screen.findByText("CV_nuevo.pdf")).toBeTruthy();
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("CV guardado en Google Drive.", "success"));
  });

  it("genera el CV Word solo con datos y confirmación; sin datos avisa", async () => {
    montar();
    await screen.findByText("Ana Soto");

    // Luis no tiene perfil/educación/habilidades (y está oculto por el filtro de completos).
    fireEvent.click(screen.getByLabelText("Solo perfiles completos"));
    fireEvent.click(botonEnTarjeta("Luis Díaz", "Generar CV Word"));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/Completa el perfil/), "error"));

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(botonEnTarjeta("Ana Soto", "Generar CV Word"));
    expect(apiFetch).not.toHaveBeenCalledWith("/archivos/candidatos/1/generar-cv", expect.anything());

    fireEvent.click(botonEnTarjeta("Ana Soto", "Generar CV Word"));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/archivos/candidatos/1/generar-cv", expect.objectContaining({ method: "POST" })));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/CV Word generado/), "success"));
  });

  it("analiza el CV con IA, muestra citas y lleva las propuestas al formulario tras confirmar", async () => {
    const { container } = montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(botonEnTarjeta("Ana Soto", "Analizar con IA"));
    expect(await screen.findByText(/Propuestas de IA con citas/)).toBeTruthy();
    expect(screen.getByText(/cita del perfil/)).toBeTruthy();

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Revisar en el formulario" }));
    expect(screen.queryByText("Editando candidato")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Revisar en el formulario" }));
    expect(await screen.findByText("Editando candidato")).toBeTruthy();
    expect(container.querySelector('textarea[name="perfilProfesional"]').value).toBe("Perfil IA");
    expect(container.querySelector('textarea[name="habilidades"]').value).toBe("Habilidades IA");
  });

  it("elimina el CV de Drive y la referencia legada de OneDrive", async () => {
    montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(screen.getByTitle("Eliminar CV de Google Drive"));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/archivos/cvs/10", expect.objectContaining({ method: "DELETE" })));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("CV eliminado de Google Drive.", "success"));

    fireEvent.click(screen.getByLabelText("Solo perfiles completos"));
    fireEvent.click(screen.getByTitle("Quitar referencia después de eliminarlo de OneDrive"));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/archivos/cvs/11/referencia", expect.objectContaining({ method: "DELETE" })));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("Referencia antigua eliminada.", "success"));
  });

  it("revisa duplicados, muestra el par y permite cerrar el panel", async () => {
    montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(screen.getByRole("button", { name: /Revisar duplicados/ }));
    expect(await screen.findByRole("heading", { name: "Posibles candidatos duplicados" })).toBeTruthy();
    expect(screen.getByText("Similitud alta")).toBeTruthy();
    expect(screen.getByText("mismo correo")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar resultados" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Posibles candidatos duplicados" })).toBeNull());
  });

  it("genera la guía de entrevista y permite cerrarla", async () => {
    montar();
    await screen.findByText("Ana Soto");

    fireEvent.click(botonEnTarjeta("Ana Soto", "Generar entrevista con IA"));
    expect(await screen.findByText("Guía de entrevista")).toBeTruthy();
    expect(screen.getByText("¿Cuéntanos tu experiencia en buceo?")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar guía de entrevista" }));
    await waitFor(() => expect(screen.queryByText("Guía de entrevista")).toBeNull());
  });

  it("guarda el Excel de candidatos en Drive solo tras confirmar", async () => {
    montar();
    await screen.findByText("Ana Soto");

    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: /Guardar Excel en Drive/ }));
    expect(apiFetch).not.toHaveBeenCalledWith("/archivos/reportes/candidatos", expect.anything());

    fireEvent.click(screen.getByRole("button", { name: /Guardar Excel en Drive/ }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/archivos/reportes/candidatos", expect.objectContaining({ method: "POST" })));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/Reporte .* guardado en Google Drive/), "success"));
  });
});
