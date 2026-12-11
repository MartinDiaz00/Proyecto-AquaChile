import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataProvider, useData } from "./DataContext";
import { apiFetch } from "../services/api";

vi.mock("../services/api", () => ({ apiFetch: vi.fn() }));

let contexto;
function Consumidor() {
  contexto = useData();
  return null;
}

const respuesta = (datos, { ok = true, status = 200 } = {}) => ({
  ok,
  status,
  safeJson: vi.fn().mockResolvedValue(datos),
});

const FILA_CANDIDATO = {
  id: 3, nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1111 1111",
  cargo_postulado: "Buzo", familia_cargo: "Operaciones",
  perfil_profesional: "Perfil", educacion: "Técnico", habilidades: "Buceo",
};
const FILA_SOLICITUD = {
  id: 4, candidato_id: 3, cargo: "Buzo", familia_cargo: "Operaciones",
  fecha_solicitud: "2026-12-01", fecha_limite: "2026-12-20", evaluador_id: 9,
  estado: "Pendiente", responsable: "Ana", observaciones: "",
  origen_candidato: null, unidad: null, requiere_referencias: false, ceco: null,
  cv_adjunto: false, descriptor_adjunto: false, aspectos_indagar: "Buceo", es_referido: false,
};

function montar(seguridad = {}) {
  apiFetch.mockImplementation(async (ruta, opciones = {}) => {
    const metodo = opciones.method || "GET";
    if (seguridad.fallarRed) throw new Error("network down");
    if (seguridad.respuestaInicial && ruta.startsWith("/candidatos") && metodo === "GET" && seguridad.escenario === "inicial-falla") {
      return respuesta({}, { ok: false, status: 401 });
    }
    if (metodo === "GET" && ruta === "/candidatos") return respuesta(seguridad.candidatos ?? [FILA_CANDIDATO]);
    if (metodo === "GET" && ruta === "/solicitudes") return respuesta(seguridad.solicitudes ?? [FILA_SOLICITUD]);
    if (typeof seguridad.handler === "function") return seguridad.handler(ruta, opciones);
    return respuesta({});
  });
  return render(
    <DataProvider>
      <Consumidor />
    </DataProvider>,
  );
}

async function esperarCarga() {
  await waitFor(() => expect(contexto).toBeTruthy());
  await waitFor(() => expect(contexto.cargando).toBe(false));
}

describe("DataContext", () => {
  beforeEach(() => {
    contexto = null;
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("tokenSGP", "token-de-prueba");
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("sin token no consulta al servidor y termina la carga", async () => {
    localStorage.removeItem("tokenSGP");
    montar();
    await esperarCarga();
    expect(contexto.candidatos).toEqual([]);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("carga inicial mapea candidatos y solicitudes (con fecha límite y evaluador)", async () => {
    montar();
    await esperarCarga();
    expect(contexto.candidatos[0]).toMatchObject({ id: 3, nombre: "Ana Soto", cargoPostulado: "Buzo" });
    expect(contexto.solicitudes[0]).toMatchObject({
      id: 4, candidatoId: 3, estado: "Pendiente", fechaLimite: "2026-12-20", evaluadorId: 9,
    });
    expect(contexto.nombreCandidato(3)).toBe("Ana Soto");
    expect(contexto.nombreCandidato(999)).toBe("—");
    expect(contexto.obtenerSolicitud(4).cargo).toBe("Buzo");
    expect(contexto.obtenerEvaluacion(4)).toBeUndefined();
  });

  it("error de carga inicial con mensaje se expone y limpiarError lo borra", async () => {
    apiFetch.mockImplementation(async (ruta) => {
      if (ruta === "/candidatos") return respuesta({ mensaje: "Token vencido." }, { ok: false, status: 401 });
      return respuesta([]);
    });
    render(
      <DataProvider>
        <Consumidor />
      </DataProvider>,
    );
    await esperarCarga();
    expect(contexto.error).toBe("Token vencido.");
    act(() => contexto.limpiarError());
    expect(contexto.error).toBeNull();
  });

  it("fallo de red en la carga inicial muestra el mensaje de conexión", async () => {
    montar({ fallarRed: true });
    await esperarCarga();
    expect(contexto.error).toContain("No se pudo conectar");
  });

  it("agregar y editar candidato actualizan el estado y traducen errores", async () => {
    montar({
      handler: async (ruta, opciones) => {
        if (ruta === "/candidatos" && opciones.method === "POST") return respuesta(FILA_CANDIDATO);
        if (ruta === "/candidatos/3" && opciones.method === "PUT") return respuesta({ ...FILA_CANDIDATO, nombre: "Ana María" });
        if (ruta === "/candidatos/3" && opciones.method === "DELETE") return respuesta({ mensaje: "eliminado" });
        return respuesta({});
      },
    });
    await esperarCarga();

    const form = {
      nombre: "Ana Soto", correo: "ana@example.com", telefono: "+56 9 1111 1111",
      cargoPostulado: "Buzo", familiaCargo: "Operaciones",
      perfilProfesional: "Perfil", educacion: "Técnico", habilidades: "Buceo",
    };
    let nuevo;
    await act(async () => { nuevo = await contexto.agregarCandidato(form); });
    expect(nuevo.id).toBe(3);

    let actualizado;
    await act(async () => { actualizado = await contexto.editarCandidato(3, { ...form, nombre: " Ana María " }); });
    expect(actualizado.nombre).toBe("Ana María");
    expect(contexto.candidatos.some((c) => c.nombre === "Ana María")).toBe(true);

    await expect(contexto.editarCandidato(0, form)).rejects.toThrowError("inválido");

    await act(async () => { await contexto.eliminarCandidato(3); });
    expect(contexto.candidatos.some((c) => c.id === 3)).toBe(false);
  });

  it("errores de API en candidato se traducen a mensajes con detalle y _raw", async () => {
    montar({
      handler: async (ruta, opciones) => {
        if (opciones.method === "POST") return respuesta({ error: "correo duplicado" }, { ok: false, status: 409 });
        if (opciones.method === "PUT") return respuesta({ _raw: "<html>no json</html>" }, { ok: false, status: 502 });
        if (opciones.method === "DELETE") return respuesta({ mensaje: "tiene solicitudes" }, { ok: false, status: 400 });
        return respuesta({});
      },
    });
    await esperarCarga();
    const form = {
      nombre: "Ana", correo: "ana@example.com", telefono: "", cargoPostulado: "Buzo",
      familiaCargo: "Operaciones", perfilProfesional: "", educacion: "", habilidades: "",
    };
    await expect(contexto.agregarCandidato(form)).rejects.toThrowError("409");
    await expect(contexto.editarCandidato(3, form)).rejects.toThrowError(/Respuesta inesperada/);
    await expect(contexto.eliminarCandidato(3)).rejects.toThrowError(/tiene solicitudes/);
  });

  it("agregar solicitud envía fecha límite/evaluador y ante error muestra el detalle", async () => {
    let cuerpoEnviado;
    montar({
      handler: async (ruta, opciones) => {
        if (ruta === "/solicitudes" && opciones.method === "POST") {
          cuerpoEnviado = JSON.parse(opciones.body);
          return respuesta(FILA_SOLICITUD);
        }
        return respuesta({});
      },
    });
    await esperarCarga();

    await act(async () => {
      await contexto.agregarSolicitud({
        candidatoId: 3, cargo: "Buzo", familiaCargo: "Operaciones", fechaSolicitud: "2026-12-01",
        fechaLimite: "2026-12-20", evaluadorId: 9, responsable: "Ana", origenCandidato: "Externo",
        unidad: "", requiereReferencias: false, ceco: "", cvAdjunto: false,
        descriptorAdjunto: false, aspectosIndagar: "Buceo", esReferido: false,
      });
    });
    expect(cuerpoEnviado.fecha_limite).toBe("2026-12-20");
    expect(cuerpoEnviado.evaluador_id).toBe(9);
    expect(contexto.solicitudes[0].id).toBe(4);

    apiFetch.mockImplementation(async () => respuesta({ mensaje: "fecha inválida" }, { ok: false, status: 400 }));
    await expect(contexto.agregarSolicitud({ candidatoId: 3 })).rejects.toThrowError(/400.*fecha inválida/);
  });

  it("avanzar y revertir estado usan el flujo compartido y validan extremos y motivo", async () => {
    const estadosServidor = { actual: "Pendiente" };
    montar({
      handler: async (ruta, opciones) => {
        if (ruta.startsWith("/solicitudes/") && opciones.method === "PATCH") {
          const cuerpo = JSON.parse(opciones.body);
          estadosServidor.actual = cuerpo.estado_nuevo;
          return respuesta({ ...FILA_SOLICITUD, estado: cuerpo.estado_nuevo });
        }
        return respuesta({});
      },
    });
    await esperarCarga();

    await expect(contexto.revertirEstado(4, "motivo")).rejects.toThrowError(/primer estado/);
    await expect(contexto.revertirEstado(4, "")).rejects.toThrowError(/motivo es obligatorio/);

    await act(async () => { await contexto.avanzarEstado(4, "Inicio"); });
    expect(contexto.solicitudes[0].estado).toBe("En proceso");

    await act(async () => { await contexto.revertirEstado(4, "Corrección"); });
    expect(contexto.solicitudes[0].estado).toBe("Pendiente");

    // Llevar a Finalizada y confirmar que no se puede avanzar más.
    await act(async () => { await contexto.cambiarEstado(4, "En proceso", ""); });
    await act(async () => { await contexto.cambiarEstado(4, "Finalizada", ""); });
    await expect(contexto.avanzarEstado(4, "otro")).rejects.toThrowError(/último estado/);
  });

  it("cargar y guardar evaluación actualiza el estado local a Finalizada", async () => {
    const filaEvaluacion = {
      id: 11, solicitud_id: 4, fecha_evaluacion: "2026-12-05",
      resultado: "Recomendado", observaciones: "Bien", estado: "Completada",
    };
    montar({
      handler: async (ruta, opciones) => {
        if (ruta === "/evaluaciones/4") return respuesta(filaEvaluacion);
        if (ruta === "/evaluaciones" && opciones.method === "POST") return respuesta(filaEvaluacion);
        return respuesta({});
      },
    });
    await esperarCarga();

    let cargada;
    await act(async () => { cargada = await contexto.cargarEvaluacion(4); });
    expect(cargada.resultado).toBe("Recomendado");
    expect(contexto.obtenerEvaluacion(4).id).toBe(11);

    await act(async () => {
      await contexto.guardarEvaluacion(4, { fechaEvaluacion: "2026-12-05", resultado: "Recomendado", observaciones: "Bien" });
    });
    expect(contexto.solicitudes[0].estado).toBe("Finalizada");
  });

  it("eliminarSolicitud llama a la API, quita la fila local y traduce errores", async () => {
    montar({
      handler: async (ruta, opciones) => {
        if (ruta === "/solicitudes/4" && opciones.method === "DELETE") {
          return respuesta({ mensaje: "Solicitud eliminada correctamente.", id: 4 });
        }
        return respuesta({});
      },
    });
    await esperarCarga();
    expect(contexto.solicitudes.length).toBe(1);

    await act(async () => { await contexto.eliminarSolicitud(4); });
    expect(contexto.solicitudes.length).toBe(0);

    apiFetch.mockImplementation(async () => respuesta({ error: "Tiene una evaluacion registrada" }, { ok: false, status: 409 }));
    await expect(contexto.eliminarSolicitud(4)).rejects.toThrowError(/evaluacion registrada/);
  });
});
