import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import OfertasAdmin from "./OfertasAdmin";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

const respuesta = (datos, ok = true) => ({
  ok,
  safeJson: vi.fn().mockResolvedValue(datos),
  blob: vi.fn().mockResolvedValue(new Blob(["contenido"], { type: "application/pdf" })),
});

let ofertas;
let postulaciones;
let carpeta;
let llamadas;

function montar() {
  ofertas = [
    {
      id: 1, cargo: "Buzo profesional", categoria: "Operaciones", ubicacion: "Puerto Montt",
      modalidad: "presencial", fecha_publicacion: "2026-12-01", cupos: 2,
      descripcion: "Desc", funciones: "Func", requisitos: "Req", beneficios: "",
      sueldo_min: null, sueldo_max: null, publicada: true, estado: "publicada",
    },
    {
      id: 2, cargo: "Técnico de mantención", categoria: "Mantenimiento", ubicacion: "Calbuco",
      modalidad: "hibrida", fecha_publicacion: "2026-12-02", cupos: 1,
      descripcion: "Desc 2", funciones: "Func 2", requisitos: "Req 2", beneficios: "",
      sueldo_min: null, sueldo_max: null, publicada: false, estado: "borrador",
    },
    {
      id: 3, cargo: "Operario calificado", categoria: "Operaciones", ubicacion: "Castrol",
      modalidad: "presencial", fecha_publicacion: "2026-11-01", cupos: 3,
      descripcion: "Desc 3", funciones: "Func 3", requisitos: "Req 3", beneficios: "",
      sueldo_min: null, sueldo_max: null, publicada: false, estado: "cerrada",
    },
  ];
  postulaciones = [
    {
      id: 9, oferta_id: 1, nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1111 1111",
      estado: "Recibida", codigo: "POST-000009", cargo: "Buzo profesional",
      nombre_archivo: "CV_Postulacion_9.pdf",
    },
  ];
  carpeta = {
    codigo: "POST-000009",
    carpeta_nombre: "Ana Soto (POST-000009)",
    postulacion: { id: 9, nombre: "Ana Soto", correo: "ana@example.com" },
    documentos: [
      { id: null, tipo: "cv", nombre_archivo: "CV_Postulacion_9.pdf", descargar_url: "/postulaciones/9/cv" },
      { id: 5, tipo: "informe_psicolaboral", nombre_archivo: "informe_9.pdf", descargar_url: "/postulaciones/9/documentos/5/descargar" },
    ],
  };
  llamadas = [];

  apiFetch.mockImplementation(async (ruta, opciones = {}) => {
    const metodo = opciones.method || "GET";
    llamadas.push({ ruta, metodo, opciones });
    if (ruta === "/ofertas" && metodo === "GET") return respuesta(ofertas);
    if (ruta === "/postulaciones" && metodo === "GET") return respuesta(postulaciones);
    if (ruta === "/ofertas" && metodo === "POST") {
      const cuerpo = JSON.parse(opciones.body);
      const nueva = { id: 99, ...cuerpo, fecha_publicacion: cuerpo.fecha_publicacion };
      ofertas = [nueva, ...ofertas];
      return respuesta(nueva);
    }
    if (ruta.startsWith("/ofertas/") && metodo === "PUT") {
      const id = Number(ruta.split("/")[2]);
      const cuerpo = JSON.parse(opciones.body);
      ofertas = ofertas.map((o) => (o.id === id ? { ...o, ...cuerpo } : o));
      return respuesta(ofertas.find((o) => o.id === id));
    }
    if (ruta.includes("/publicacion") && metodo === "PATCH") {
      const id = Number(ruta.split("/")[2]);
      const cuerpo = JSON.parse(opciones.body);
      ofertas = ofertas.map((o) => (o.id === id ? { ...o, estado: cuerpo.estado, publicada: cuerpo.estado === "publicada" } : o));
      return respuesta(ofertas.find((o) => o.id === id));
    }
    if (ruta.includes("/estado") && metodo === "PATCH") {
      const id = Number(ruta.split("/")[2]);
      const cuerpo = JSON.parse(opciones.body);
      postulaciones = postulaciones.map((p) => (p.id === id ? { ...p, estado: cuerpo.estado } : p));
      return respuesta(postulaciones[0]);
    }
    if (ruta === "/postulaciones/9/carpeta") return respuesta(carpeta);
    if (ruta === "/postulaciones/9/documentos" && metodo === "POST") {
      carpeta = {
        ...carpeta,
        documentos: [
          ...carpeta.documentos,
          { id: 6, tipo: "transcripcion", nombre_archivo: "transcripcion_9.txt", descargar_url: "/postulaciones/9/documentos/6/descargar" },
        ],
      };
      return respuesta({ id: 6, tipo: "transcripcion" });
    }
    if (ruta.startsWith("/postulaciones/9/")) return respuesta({});
    return respuesta({});
  });

  return render(
    <MemoryRouter>
      <OfertasAdmin />
    </MemoryRouter>,
  );
}

async function esperarListas() {
  expect(await screen.findByText("Buzo profesional")).toBeTruthy();
  expect(screen.getByText("Técnico de mantención")).toBeTruthy();
}

describe("OfertasAdmin", () => {
  beforeEach(() => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("muestra los cuatro estados de oferta y permite publicar/despublicar/cerrar/reabrir", async () => {
    montar();
    await esperarListas();

    expect(screen.getByText("Publicada")).toBeTruthy();
    expect(screen.getByText("Borrador")).toBeTruthy();
    expect(screen.getByText("Cerrada")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Abrir portal público/ })).toBeTruthy();

    // Publicar la que está en borrador.
    const fila = screen.getByText("Técnico de mantención").closest("tr");
    fireEvent.click(fila.querySelectorAll("button")[1]);
    await waitFor(() => {
      expect(llamadas.some((l) => l.ruta === "/ofertas/2/publicacion" && l.metodo === "PATCH")).toBe(true);
    });
    expect(await screen.findByText(/Oferta marcada como publicada/)).toBeTruthy();

    // Despublicar la publicada y cerrar una en borrador.
    const filaPublicada = screen.getByText("Buzo profesional").closest("tr");
    const botonDespublicar = [...filaPublicada.querySelectorAll("button")].find((b) => b.textContent.includes("Despublicar"));
    fireEvent.click(botonDespublicar);
    await waitFor(() => expect(screen.getByText(/Oferta marcada como despublicada/)).toBeTruthy());

    const filaTecnico = screen.getByText("Técnico de mantención").closest("tr");
    const botonCerrar = [...filaTecnico.querySelectorAll("button")].find((b) => b.textContent.includes("Cerrar"));
    fireEvent.click(botonCerrar);
    await waitFor(() => expect(screen.getByText(/Oferta marcada como cerrada/)).toBeTruthy());

    const patchReabrir = screen.getByText("Operario calificado").closest("tr");
    const botonReabrir = [...patchReabrir.querySelectorAll("button")].find((b) => b.textContent.includes("Reabrir"));
    fireEvent.click(botonReabrir);
    await waitFor(() => expect(screen.getByText(/Oferta marcada como borrador/)).toBeTruthy());
  });

  it("crea una oferta nueva desde el formulario y la muestra al recargar", async () => {
    const { container } = montar();
    await esperarListas();

    fireEvent.click(screen.getByRole("button", { name: /Nueva oferta/ }));
    fireEvent.change(screen.getByLabelText(/Cargo \*/), { target: { value: "Supervisor de planta" } });
    fireEvent.change(screen.getByLabelText(/Ubicación \*/), { target: { value: "Puerto Montt" } });
    fireEvent.change(container.querySelector('input[name="descripcion"]') || container.querySelector('textarea[name="descripcion"]'), { target: { value: "Descripción del cargo" } });
    fireEvent.change(container.querySelector('textarea[name="funciones"]'), { target: { value: "Supervisar turnos" } });
    fireEvent.change(container.querySelector('textarea[name="requisitos"]'), { target: { value: "Experiencia" } });
    fireEvent.change(screen.getByLabelText("Estado de la oferta"), { target: { value: "borrador" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear oferta" }));

    expect(await screen.findByText("Oferta creada correctamente.")).toBeTruthy();
    const creacion = llamadas.find((l) => l.ruta === "/ofertas" && l.metodo === "POST");
    expect(JSON.parse(creacion.opciones.body)).toMatchObject({ cargo: "Supervisor de planta", estado: "borrador", publicada: false });
    expect(await screen.findByText("Supervisor de planta")).toBeTruthy();
  });

  it("edita una oferta existente precargando el formulario", async () => {
    const { container } = montar();
    await esperarListas();

    const fila = screen.getByText("Buzo profesional").closest("tr");
    fireEvent.click([...fila.querySelectorAll("button")].find((b) => b.textContent.includes("Editar")));

    expect(await screen.findByRole("heading", { name: "Editar oferta" })).toBeTruthy();
    expect(container.querySelector('input[name="cargo"]').value).toBe("Buzo profesional");
    expect(screen.getByLabelText("Estado de la oferta").value).toBe("publicada");

    fireEvent.change(container.querySelector('input[name="cargo"]'), { target: { value: "Buzo senior" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Oferta actualizada correctamente.")).toBeTruthy();
    expect(await screen.findByText("Buzo senior")).toBeTruthy();
  });

  it("en postulaciones cambia el estado, descarga el CV y abre la carpeta privada", async () => {
    montar();
    await esperarListas();

    fireEvent.click(screen.getByRole("tab", { name: /Postulaciones \(1\)/ }));
    expect(await screen.findByText("POST-000009")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Estado de Ana Soto"), { target: { value: "En revisión" } });
    await waitFor(() => {
      expect(llamadas.some((l) => l.ruta === "/postulaciones/9/estado" && l.metodo === "PATCH")).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: /Descargar CV/ }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta === "/postulaciones/9/cv")).toBe(true));

    fireEvent.click(screen.getByRole("button", { name: /carpeta/i }));
    expect(await screen.findByText(/Carpeta privada · POST-000009/)).toBeTruthy();
    expect(screen.getAllByText("Informe psicolaboral").length).toBeGreaterThan(0);
    expect(screen.getByText("CV_Postulacion_9.pdf")).toBeTruthy();
  });

  it("sube la transcripción a la carpeta y la lista tras guardar", async () => {
    const { container } = montar();
    await esperarListas();

    fireEvent.click(screen.getByRole("tab", { name: /Postulaciones \(1\)/ }));
    fireEvent.click(await screen.findByRole("button", { name: /carpeta/i }));
    expect(await screen.findByText(/Carpeta privada/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Tipo de documento"), { target: { value: "transcripcion" } });
    const archivo = new File(["texto de la entrevista"], "entrevista.txt", { type: "text/plain" });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [archivo] } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar en carpeta" }));

    expect(await screen.findByText("Documento guardado en la carpeta privada de la postulación.")).toBeTruthy();
    const subida = llamadas.find((l) => l.ruta === "/postulaciones/9/documentos" && l.metodo === "POST");
    expect(subida).toBeTruthy();
    expect(subida.opciones.body).toBeInstanceOf(FormData);
    expect(await screen.findByText("transcripcion_9.txt")).toBeTruthy();
  });

  it("descarga un documento desde la carpeta y puede cerrarla", async () => {
    montar();
    await esperarListas();

    fireEvent.click(screen.getByRole("tab", { name: /Postulaciones \(1\)/ }));
    fireEvent.click(await screen.findByRole("button", { name: /carpeta/i }));
    await screen.findByText(/Carpeta privada/);

    const filaInforme = screen.getByText("informe_9.pdf").closest("li");
    fireEvent.click(filaInforme.querySelector("button"));
    await waitFor(() => expect(llamadas.some((l) => l.ruta.includes("/documentos/5/descargar"))).toBe(true));

    fireEvent.click(screen.getByRole("button", { name: "Cerrar carpeta" }));
    await waitFor(() => expect(screen.queryByText(/Carpeta privada/)).toBeNull());
  });
});
