import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { apiFetch } from "../services/api";
import { ESTADOS_SOLICITUD, estadoAnterior, estadoSiguiente } from "../domain/estados";

const DataContext = createContext();
export function useData() {
  return useContext(DataContext);
}

const soloFecha = (valor) => {
  if (!valor) return "";
  if (valor instanceof Date) {
    const mes = String(valor.getMonth() + 1).padStart(2, "0");
    const dia = String(valor.getDate()).padStart(2, "0");
    return `${valor.getFullYear()}-${mes}-${dia}`;
  }
  return String(valor).slice(0, 10);
};

const candidatoDesdeApi = (c) => ({
  id: c.id,
  nombre: c.nombre,
  correo: c.correo,
  telefono: c.telefono,
  rut: c.rut || "",
  cargoPostulado: c.cargo_postulado,
  familiaCargo: c.familia_cargo,
  perfilProfesional: c.perfil_profesional || "",
  educacion: c.educacion || "",
  habilidades: c.habilidades || "",
});

const solicitudDesdeApi = (s) => ({
  id: s.id,
  candidatoId: s.candidato_id,
  cargo: s.cargo,
  familiaCargo: s.familia_cargo,
  fechaSolicitud: soloFecha(s.fecha_solicitud),
  fechaLimite: soloFecha(s.fecha_limite),
  evaluadorId: s.evaluador_id || null,
  estado: s.estado,
  responsable: s.responsable,
  observaciones: s.observaciones,
  origenCandidato: s.origen_candidato,
  unidad: s.unidad,
  requiereReferencias: s.requiere_referencias,
  ceco: s.ceco,
  cvAdjunto: s.cv_adjunto,
  descriptorAdjunto: s.descriptor_adjunto,
  aspectosIndagar: s.aspectos_indagar,
  esReferido: s.es_referido,
});

const evaluacionDesdeApi = (e) => ({
  id: e.id,
  solicitudId: e.solicitud_id,
  fechaEvaluacion: soloFecha(e.fecha_evaluacion),
  resultado: e.resultado,
  observaciones: e.observaciones,
  estado: e.estado,
});

export function DataProvider({ children }) {
  const [candidatos, setCandidatos] = useState([]);
  const [solicitudes, setSolicitudes] = useState([]);
  const [evaluaciones, setEvaluaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const flujoEstados = ESTADOS_SOLICITUD;
  const montadoRef = useRef(true);

  const cargarDatos = useCallback(async ({ mostrarCargando = true } = {}) => {
    const token = localStorage.getItem("tokenSGP") || sessionStorage.getItem("tokenSGP");
    if (!token) {
      if (mostrarCargando) setCargando(false);
      return;
    }
    if (mostrarCargando) setCargando(true);
    try {
      const [candidatosRes, solicitudesRes] = await Promise.all([
        apiFetch("/candidatos"),
        apiFetch("/solicitudes"),
      ]);
      if (!montadoRef.current) return;
      const candidatosApi = await candidatosRes.safeJson();
      const solicitudesApi = await solicitudesRes.safeJson();
      if (!candidatosRes.ok || !solicitudesRes.ok) {
        if (!mostrarCargando) return; // Recarga silenciosa: se conserva lo último mostrado.
        const esErrorRed =
          candidatosApi._nonJson ||
          solicitudesApi._nonJson ||
          candidatosApi.mensaje?.includes("conectar") ||
          solicitudesApi.mensaje?.includes("conectar");
        if (!esErrorRed) {
          setError(
            candidatosApi.mensaje ||
              solicitudesApi.mensaje ||
              "No se pudieron cargar los datos."
          );
        } else {
          setError("No se pudo conectar con el servidor. Verifica que el backend esté corriendo.");
        }
      } else {
        setCandidatos(candidatosApi.map(candidatoDesdeApi));
        setSolicitudes(solicitudesApi.map(solicitudDesdeApi));
        if (mostrarCargando) setError(null);
      }
    } catch {
      if (!montadoRef.current || !mostrarCargando) return;
      setError("No se pudo conectar con el servidor. Verifica que el backend esté corriendo.");
    } finally {
      if (mostrarCargando && montadoRef.current) setCargando(false);
    }
  }, []);

  const recargarDatos = useCallback(() => cargarDatos({ mostrarCargando: false }), [cargarDatos]);

  useEffect(() => {
    montadoRef.current = true;
    cargarDatos();
    // Al volver a la pestaña (ej: tras enviar el formulario de Google), los
    // datos se refrescan solos sin recargar la página completa.
    const alVolver = () => {
      if (document.visibilityState === "visible") recargarDatos();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      montadoRef.current = false;
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargarDatos, recargarDatos]);

  const agregarCandidato = async (form) => {
    setGuardando(true);
    try {
      const resultado = await apiFetch("/candidatos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: form.nombre,
          correo: form.correo,
          telefono: form.telefono,
          rut: form.rut || null,
          cargo_postulado: form.cargoPostulado,
          familia_cargo: form.familiaCargo,
          perfil_profesional: form.perfilProfesional,
          educacion: form.educacion,
          habilidades: form.habilidades,
        }),
      });
      if (!resultado.ok) {
        const errorData = await resultado.safeJson();
        const detalle = errorData.error || errorData.mensaje || "sin respuesta del servidor";
        throw new Error(`Error ${resultado.status}: ${detalle}`);
      }
      const nuevo = candidatoDesdeApi(await resultado.safeJson());
      setCandidatos((prev) => [...prev, nuevo]);
      return nuevo;
    } finally {
      setGuardando(false);
    }
  };

  const editarCandidato = async (id, form) => {
    if (!Number.isInteger(id) || id < 1) {
      throw new Error("ID de candidato inválido.");
    }

    setGuardando(true);
    try {
      const resultado = await apiFetch(`/candidatos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: String(form.nombre || "").trim(),
          correo: String(form.correo || "").trim(),
          telefono: form.telefono ? String(form.telefono).trim() : null,
          rut: String(form.rut || "").trim() || null,
          cargo_postulado: String(form.cargoPostulado || "").trim(),
          familia_cargo: String(form.familiaCargo || "").trim(),
          perfil_profesional: String(form.perfilProfesional || "").trim(),
          educacion: String(form.educacion || "").trim(),
          habilidades: String(form.habilidades || "").trim(),
        }),
      });

      if (!resultado.ok) {
        const errorData = await resultado.safeJson();
        const detalle =
          errorData.error ||
          errorData.mensaje ||
          (errorData._raw ? `Respuesta inesperada: ${errorData._raw.slice(0, 200)}` : "") ||
          "sin respuesta del servidor";
        throw new Error(`Error ${resultado.status}: ${detalle}`);
      }

      const actualizado = candidatoDesdeApi(await resultado.safeJson());
      setCandidatos((prev) => prev.map((c) => (c.id === id ? actualizado : c)));
      return actualizado;
    } finally {
      setGuardando(false);
    }
  };

  const eliminarCandidato = async (id) => {
    setGuardando(true);
    try {
      const resultado = await apiFetch(`/candidatos/${id}`, {
        method: "DELETE",
      });
      if (!resultado.ok) {
        const errorData = await resultado.safeJson();
        throw new Error(errorData.error || errorData.mensaje || "No se pudo eliminar el candidato.");
      }
      setCandidatos((prev) => prev.filter((c) => c.id !== id));
      return resultado.safeJson();
    } finally {
      setGuardando(false);
    }
  };

  const eliminarSolicitud = async (id) => {
    setGuardando(true);
    try {
      const resultado = await apiFetch(`/solicitudes/${id}`, {
        method: "DELETE",
      });
      if (!resultado.ok) {
        const errorData = await resultado.safeJson();
        throw new Error(errorData.error || errorData.mensaje || "No se pudo eliminar la solicitud.");
      }
      setSolicitudes((prev) => prev.filter((s) => s.id !== id));
      return resultado.safeJson();
    } finally {
      setGuardando(false);
    }
  };

  const agregarSolicitud = async (form) => {
    setGuardando(true);
    try {
      const resultado = await apiFetch("/solicitudes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidato_id: form.candidatoId,
          cargo: form.cargo,
          familia_cargo: form.familiaCargo,
          fecha_solicitud: form.fechaSolicitud,
          fecha_limite: form.fechaLimite || null,
          evaluador_id: form.evaluadorId || null,
          responsable: form.responsable,
          origen_candidato: form.origenCandidato,
          unidad: form.unidad,
          requiere_referencias: form.requiereReferencias,
          ceco: form.ceco,
          cv_adjunto: form.cvAdjunto,
          descriptor_adjunto: form.descriptorAdjunto,
          aspectos_indagar: form.aspectosIndagar,
          es_referido: form.esReferido,
        }),
      });
      if (!resultado.ok) {
        const errorData = await resultado.safeJson();
        const detalle = errorData.error || errorData.mensaje || "sin respuesta del servidor";
        throw new Error(`Error ${resultado.status}: ${detalle}`);
      }
      const nueva = solicitudDesdeApi(await resultado.safeJson());
      setSolicitudes((prev) => [nueva, ...prev]);
      return nueva;
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (id, estadoNuevo, motivo = "") => {
    setGuardando(true);
    try {
      const resultado = await apiFetch(`/solicitudes/${id}/estado`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado_nuevo: estadoNuevo, motivo: String(motivo || "").trim() }),
      });
      const data = await resultado.safeJson();
      if (!resultado.ok) {
        throw new Error(data.error || data.mensaje || "No se pudo actualizar el estado.");
      }
      const actualizada = solicitudDesdeApi(data);
      setSolicitudes((prev) => prev.map((s) => (s.id === id ? actualizada : s)));
      return actualizada;
    } finally {
      setGuardando(false);
    }
  };

  const avanzarEstado = async (id, motivo = "") => {
    const actual = solicitudes.find((s) => s.id === id);
    const siguiente = actual && estadoSiguiente(flujoEstados, actual.estado);
    if (!siguiente) throw new Error("La solicitud ya está en el último estado.");
    return cambiarEstado(id, siguiente, motivo);
  };

  const revertirEstado = async (id, motivo) => {
    if (!String(motivo || "").trim()) throw new Error("El motivo es obligatorio para revertir el estado.");
    const actual = solicitudes.find((s) => s.id === id);
    const anterior = actual && estadoAnterior(flujoEstados, actual.estado);
    if (!anterior) throw new Error("La solicitud ya está en el primer estado.");
    return cambiarEstado(id, anterior, motivo);
  };

  const obtenerSolicitud = (id) => solicitudes.find((s) => s.id === Number(id));

  const obtenerEvaluacion = (solicitudId) => evaluaciones.find((e) => e.solicitudId === Number(solicitudId));

  const cargarEvaluacion = useCallback(async (solicitudId) => {
    const resultado = await apiFetch(`/evaluaciones/${solicitudId}`);
    const data = await resultado.safeJson();
    if (!data) return null;
    const evaluacion = evaluacionDesdeApi(data);
    setEvaluaciones((prev) => [...prev.filter((e) => e.solicitudId !== evaluacion.solicitudId), evaluacion]);
    return evaluacion;
  }, []);

  const guardarEvaluacion = async (solicitudId, form) => {
    setGuardando(true);
    try {
      const resultado = await apiFetch("/evaluaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          solicitud_id: Number(solicitudId),
          fecha_evaluacion: form.fechaEvaluacion,
          resultado: form.resultado,
          observaciones: form.observaciones,
        }),
      });
      if (!resultado.ok) {
        const errorData = await resultado.safeJson();
        throw new Error(errorData.error || errorData.mensaje || "No se pudo guardar la evaluación.");
      }
      const evaluacion = evaluacionDesdeApi(await resultado.safeJson());
      setEvaluaciones((prev) => [...prev.filter((e) => e.solicitudId !== evaluacion.solicitudId), evaluacion]);
      setSolicitudes((prev) =>
        prev.map((s) => (s.id === Number(solicitudId) ? { ...s, estado: "Finalizada" } : s))
      );
      return evaluacion;
    } finally {
      setGuardando(false);
    }
  };

  const nombreCandidato = (candidatoId) => {
    const candidato = candidatos.find((c) => c.id === Number(candidatoId));
    return candidato ? candidato.nombre : "—";
  };

  const limpiarError = () => setError(null);

  return (
    <DataContext.Provider
      value={{
        candidatos,
        solicitudes,
        evaluaciones,
        cargando,
        guardando,
        error,
        limpiarError,
        agregarCandidato,
        editarCandidato,
        eliminarCandidato,
        eliminarSolicitud,
        recargarDatos,
        agregarSolicitud,
        avanzarEstado,
        revertirEstado,
        cambiarEstado,
        obtenerSolicitud,
        obtenerEvaluacion,
        cargarEvaluacion,
        guardarEvaluacion,
        nombreCandidato,
        flujoEstados,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}
