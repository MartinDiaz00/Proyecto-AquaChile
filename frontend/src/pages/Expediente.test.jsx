import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Expediente from "./Expediente";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";

vi.mock("../context/DataContext", () => ({ useData: vi.fn() }));
vi.mock("../context/ToastContext", () => ({ useToast: vi.fn() }));
vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const editarCandidato = vi.fn().mockResolvedValue({});
const mostrarToast = vi.fn();

const respuesta = (datos, ok = true) => ({
  ok,
  safeJson: vi.fn().mockResolvedValue(datos),
  blob: vi.fn().mockResolvedValue(new Blob(["pdf"], { type: "application/pdf" })),
});

let payload;
const llamadas = [];

function montar() {
  payload = {
    candidato: {
      id: 28, nombre: "Juan Pérez", correo: "juanito@gmail.com", telefono: "+56 9 8765 4321",
      rut: "11111111-1", cargo_postulado: "Buzo profesional", familia_cargo: "Operario Calificado",
      perfil_profesional: "Perfil actual", educacion: "Técnico en acuicultura", habilidades: "Buceo",
    },
    postulaciones: [{
      id: "post-1", codigo: "POST-000028", candidato_id: null, estado: "Evaluando",
      oferta_cargo: "Mecanico de Mantenimiento Industrial", carpeta_nombre: "Juan Pérez (POST-000028)",
      nombre_archivo: "CV_Juan.pdf", creado_en: "2026-12-08T10:00:00Z",
    }],
    solicitudes: [{ id: 4, cargo: "Buzo profesional", estado: "En proceso", fecha_limite: "2026-12-20", fecha_solicitud: "2026-12-01" }],
    eventos: [{
      id: "ev-1", resumen: "Entrevista: Juan Pérez", tipo: "Entrevista",
      inicio: "2026-12-11T15:00:00Z", fin: "2026-12-11T15:45:00Z",
      meet_link: "https://meet.google.com/wzh-cmsu-ixd", html_link: "https://calendar.google.com/ev-1",
    }],
    evaluaciones: [{ id: 9, resultado: "Recomendado", observaciones: "Buen desempeño", fecha_evaluacion: "2026-12-05" }],
    documentos: {
      candidato: [{ id: 16, nombre_archivo: "CV_Juan.pdf", tipo_contenido: "application/pdf", web_url: "https://drive.example/cv", creado_en: "2026-12-08T09:00:00Z" }],
      postulacion: [{ id: 5, postulacion_id: "post-1", tipo: "informe_psicolaboral", nombre_archivo: "informe.pdf", creado_en: "2026-12-08T11:00:00Z" }],
    },
    historial: [{
      id: 1, entidad_tipo: "postulacion", estado_anterior: "Recibida", estado_nuevo: "Evaluando",
      tipo: "avance", motivo: "Cumple requisitos", usuario_nombre: "Admin", creado_en: "2026-12-08T12:00:00Z",
    }],
    notificaciones: [{ id: 3, evento: "postulacion_recibida_equipo", asunto: "Nueva persona postulante a Mecanico", destinatario: "equipo@aquachile.cl", estado: "enviada", creado_en: "2026-12-08T10:05:00Z" }],
  };
  llamadas.length = 0;

  useData.mockReturnValue({ editarCandidato });
  useToast.mockReturnValue({ mostrarToast });

  apiFetch.mockImplementation(async (ruta, opciones = {}) => {
    llamadas.push({ ruta, metodo: opciones.method || "GET", opciones });
    if (ruta.includes("/expediente")) return respuesta(payload);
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
    if (ruta.startsWith("/ia/entrevista-candidatos/")) {
      return respuesta({ secciones: [{ tema: "Experiencia", preguntas: ["¿Cuéntanos tu experiencia en buceo?"] }] });
    }
    if (ruta === "/postulaciones/post-1/candidato") {
      payload = { ...payload, postulaciones: [{ ...payload.postulaciones[0], candidato_id: 28 }] };
      return respuesta({ id: "post-1", candidato_id: 28 });
    }
    return respuesta({});
  });

  return render(
    <MemoryRouter initialEntries={["/candidatos/28"]}>
      <Routes>
        <Route path="/candidatos/:id" element={<Expediente />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Expediente (Perfil 360)", () => {
  beforeEach(() => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("muestra el resumen, la actividad reciente y permite vincular la postulación", async () => {
    montar();
    expect(await screen.findByRole("heading", { name: "Juan Pérez" })).toBeTruthy();
    expect(screen.getAllByText(/POST-000028/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Postulación recibida/)).toBeTruthy();
    expect(screen.getByText(/11111111-1/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Vincular a este candidato" }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === "/postulaciones/post-1/candidato" && l.metodo === "PATCH")).toBe(true));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Vincular a este candidato" })).toBeNull());
  });

  it("la IA propone con citas y solo aplica los campos aceptados", async () => {
    montar();
    await screen.findByRole("heading", { name: "Juan Pérez" });

    fireEvent.click(screen.getByRole("tab", { name: "IA" }));
    fireEvent.click(screen.getByRole("button", { name: /Analizar CV/ }));

    expect(await screen.findByText(/cita del perfil/)).toBeTruthy();
    const aplicar = screen.getByRole("button", { name: /Aplicar 0 sugerencia/ });
    expect(aplicar.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText("Aceptar sugerencia de Perfil profesional"));
    expect(screen.getByRole("button", { name: /Aplicar 1 sugerencia/ }).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Aplicar 1 sugerencia/ }));

    await waitFor(() => expect(editarCandidato).toHaveBeenCalled());
    expect(editarCandidato.mock.calls[0][1]).toMatchObject({ perfilProfesional: "Perfil IA", habilidades: "Buceo" });

    fireEvent.click(screen.getByRole("button", { name: /Generar guía con IA/ }));
    expect(await screen.findByText("¿Cuéntanos tu experiencia en buceo?")).toBeTruthy();
  });

  it("documentos, agenda e historial muestran los enlaces y datos reales del expediente", async () => {
    montar();
    await screen.findByRole("heading", { name: "Juan Pérez" });

    fireEvent.click(screen.getByRole("tab", { name: "Documentos" }));
    expect((await screen.findAllByText("CV_Juan.pdf")).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Abrir en Drive" }).getAttribute("href")).toBe("https://drive.example/cv");
    fireEvent.click(screen.getByRole("button", { name: "Descargar" }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta.includes("/documentos/5/descargar"))).toBe(true));

    fireEvent.click(screen.getByRole("tab", { name: "Agenda" }));
    const meet = await screen.findByRole("link", { name: "Unirse a la reunión de Meet" });
    expect(meet.getAttribute("href")).toBe("https://meet.google.com/wzh-cmsu-ixd");

    fireEvent.click(screen.getByRole("tab", { name: "Historial" }));
    expect(await screen.findByText(/Motivo: Cumple requisitos/)).toBeTruthy();
    expect(screen.getByText(/Nueva persona postulante a Mecanico/)).toBeTruthy();
  });
});
