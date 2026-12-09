import { useCallback, useEffect, useState } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";
import PageHeader from "../components/PageHeader";

const TIPOS_CITA = ["Entrevista", "Evaluación psicolaboral"];
const DURACIONES_CITA = [30, 45, 60, 90, 120];

function fechaParaInput(fecha) {
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function fechaHoraPredeterminada() {
  const fecha = new Date(Date.now() + 60 * 60 * 1000);
  fecha.setMinutes(Math.ceil(fecha.getMinutes() / 30) * 30, 0, 0);
  return fechaParaInput(fecha);
}

function formularioPredeterminado(candidatoId = "") {
  return {
    candidatoId: candidatoId ? String(candidatoId) : "",
    tipo: TIPOS_CITA[0],
    inicio: fechaHoraPredeterminada(),
    duracionMinutos: "60",
    ubicacion: "",
    observaciones: "",
    conMeet: false,
    invitados: "",
  };
}

function obtenerDuracionMinutos(evento) {
  const inicio = new Date(evento.inicio).getTime();
  const fin = new Date(evento.fin).getTime();
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) return 60;
  return Math.round((fin - inicio) / 60_000);
}

function obtenerObservaciones(evento) {
  const lineas = String(evento.descripcion || "").split(/\r?\n/);
  const indiceObservaciones = lineas.findIndex((texto) => texto.startsWith("Observaciones:"));
  if (indiceObservaciones < 0) return "";
  return [
    lineas[indiceObservaciones].slice("Observaciones:".length),
    ...lineas.slice(indiceObservaciones + 1),
  ].join("\n").trim();
}

function tituloEvento(evento, candidato) {
  const resumen = typeof evento.resumen === "string" ? evento.resumen : "";
  if (resumen.includes("[object Object]")) {
    if (evento.tipo && candidato?.nombre) return `${evento.tipo}: ${candidato.nombre}`;
    return resumen.replace("[object Object]", evento.tipo || "Cita");
  }
  return resumen || `${evento.tipo || "Cita"}${candidato?.nombre ? `: ${candidato.nombre}` : ""}`;
}

function formatearFecha(valor) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(fecha);
}

async function obtenerEventos() {
  const respuesta = await apiFetch("/calendario/eventos");
  const datos = await respuesta.safeJson();
  if (!respuesta.ok) throw new Error(datos.error || "No se pudieron cargar las citas.");
  if (!Array.isArray(datos.eventos)) throw new Error("Google Calendar devolvió una lista inválida.");
  return datos.eventos;
}

function Calendar() {
  const { candidatos } = useData();
  const { permisos } = useAuth();
  const { mostrarToast } = useToast();
  const [eventos, setEventos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [eventoEditando, setEventoEditando] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(() => formularioPredeterminado(candidatos[0]?.id));
  const puedeCrear = Boolean(permisos.crearSolicitud || permisos.evaluar);
  const candidatoPorId = new Map(candidatos.map((candidato) => [String(candidato.id), candidato]));

  const cargarEventos = useCallback(async () => {
    setCargando(true);
    try {
      setEventos(await obtenerEventos());
    } catch (errorCarga) {
      setError(errorCarga.message || "No se pudieron cargar las citas de Google Calendar.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    obtenerEventos()
      .then((eventosCargados) => { if (vigente) setEventos(eventosCargados); })
      .catch((errorCarga) => {
        if (vigente) setError(errorCarga.message || "No se pudieron cargar las citas de Google Calendar.");
      })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, []);

  const manejarCambio = (evento) => {
    const { name, type, value, checked } = evento.target;
    setForm((actual) => ({ ...actual, [name]: type === "checkbox" ? checked : value }));
  };

  const guardarCita = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const actualizando = Boolean(eventoEditando);
      const ruta = actualizando
        ? `/calendario/eventos/${encodeURIComponent(eventoEditando.id)}`
        : "/calendario/eventos";
      const respuesta = await apiFetch(ruta, {
        method: actualizando ? "PATCH" : "POST",
        body: JSON.stringify({
          candidato_id: Number(form.candidatoId),
          tipo: form.tipo,
          inicio: new Date(form.inicio).toISOString(),
          duracion_minutos: Number(form.duracionMinutos),
          ubicacion: form.ubicacion,
          observaciones: form.observaciones,
          con_meet: Boolean(form.conMeet),
          invitados_prueba: String(form.invitados || "").split(/[,;]/).map((c) => c.trim()).filter(Boolean),
        }),
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) {
        throw new Error(datos.error || `No se pudo ${actualizando ? "actualizar" : "crear"} la cita.`);
      }
      setEventos((actuales) =>
        [...actuales.filter((actual) => actual.id !== datos.id), datos]
          .sort((a, b) => new Date(a.inicio) - new Date(b.inicio))
      );
      setEventoEditando(null);
      setForm(formularioPredeterminado(candidatos[0]?.id));
      mostrarToast(actualizando ? "Cita actualizada en Google Calendar." : "Cita creada en Google Calendar.", "success");
    } catch (errorCreacion) {
      setError(errorCreacion.message || "No se pudo guardar la cita.");
    } finally {
      setGuardando(false);
    }
  };

  const editarCita = (evento) => {
    const inicio = new Date(evento.inicio);
    setEventoEditando(evento);
    setError("");
    setForm({
      candidatoId: String(evento.candidatoId || candidatos[0]?.id || ""),
      tipo: TIPOS_CITA.includes(evento.tipo) ? evento.tipo : TIPOS_CITA[0],
      inicio: Number.isNaN(inicio.getTime()) ? fechaHoraPredeterminada() : fechaParaInput(inicio),
      duracionMinutos: String(obtenerDuracionMinutos(evento)),
      ubicacion: evento.ubicacion || "",
      observaciones: obtenerObservaciones(evento),
      conMeet: Boolean(evento.meetLink),
      invitados: (evento.invitados || []).join(", "),
    });
  };

  const cancelarEdicion = () => {
    setEventoEditando(null);
    setError("");
    setForm(formularioPredeterminado(candidatos[0]?.id));
  };

  const eliminarCita = async (evento) => {
    if (!window.confirm("¿Seguro que deseas cancelar esta cita?")) return;
    setEliminandoId(evento.id);
    setError("");
    try {
      const respuesta = await apiFetch(`/calendario/eventos/${encodeURIComponent(evento.id)}`, {
        method: "DELETE",
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo cancelar la cita.");
      setEventos((actuales) => actuales.filter((actual) => actual.id !== evento.id));
      if (eventoEditando?.id === evento.id) cancelarEdicion();
      mostrarToast("Cita cancelada en Google Calendar.", "success");
    } catch (errorEliminacion) {
      setError(errorEliminacion.message || "No se pudo cancelar la cita.");
    } finally {
      setEliminandoId(null);
    }
  };

  return (
    <div className="container py-4">
      <PageHeader
        icon="bi-calendar2-week-fill"
        eyebrow="Gestión de talento"
        title="Agenda de evaluaciones"
        description="Programa entrevistas y evaluaciones en un solo calendario."
        actions={(
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => { setError(""); cargarEventos(); }}
            disabled={cargando}
          >
            <i className={`bi ${cargando ? "bi-arrow-repeat" : "bi-arrow-clockwise"} me-1`}></i>
            {cargando ? "Actualizando..." : "Actualizar agenda"}
          </button>
        )}
      />

      <div className="alert alert-info" role="note">
        Se usa el calendario autorizado en el backend. Si marcas Meet y agregas invitados de prueba,
        Google generará el enlace y enviará las invitaciones. El enlace y la reserva quedan guardados
        en la aplicación web.
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="row g-4">
        {puedeCrear && (
          <div className="col-lg-5">
            <section className="bg-white rounded-4 shadow-sm p-3 p-md-4">
              <h3 className="h5 mb-3">{eventoEditando ? "Editar cita" : "Agendar cita"}</h3>
              {candidatos.length === 0 ? (
                <p className="text-muted mb-0">Registra candidatos antes de agendar una cita.</p>
              ) : (
                <form onSubmit={guardarCita}>
                  <div className="mb-3">
                    <label className="form-label" htmlFor="calendar-candidato">Candidato</label>
                    <select
                      id="calendar-candidato"
                      name="candidatoId"
                      className="form-select"
                      value={form.candidatoId}
                      onChange={manejarCambio}
                      required
                    >
                      {candidatos.map((candidato) => (
                        <option value={candidato.id} key={candidato.id}>
                          {candidato.nombre} — {candidato.cargoPostulado || "Cargo no indicado"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label" htmlFor="calendar-tipo">Tipo de cita</label>
                    <select
                      id="calendar-tipo"
                      name="tipo"
                      className="form-select"
                      value={form.tipo}
                      onChange={manejarCambio}
                    >
                      {TIPOS_CITA.map((tipo) => <option value={tipo} key={tipo}>{tipo}</option>)}
                    </select>
                  </div>

                  <div className="row g-3">
                    <div className="col-sm-7">
                      <label className="form-label" htmlFor="calendar-inicio">Fecha y hora</label>
                      <input
                        id="calendar-inicio"
                        type="datetime-local"
                        name="inicio"
                        className="form-control"
                        min={fechaParaInput(new Date())}
                        value={form.inicio}
                        onChange={manejarCambio}
                        required
                      />
                    </div>
                    <div className="col-sm-5">
                      <label className="form-label" htmlFor="calendar-duracion">Duración</label>
                      <select
                        id="calendar-duracion"
                        name="duracionMinutos"
                        className="form-select"
                        value={form.duracionMinutos}
                        onChange={manejarCambio}
                      >
                        {[...new Set([...DURACIONES_CITA, Number(form.duracionMinutos)])]
                          .filter(Number.isFinite)
                          .sort((a, b) => a - b)
                          .map((minutos) => (
                          <option value={minutos} key={minutos}>{minutos} min</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-3">
                    <label className="form-label" htmlFor="calendar-ubicacion">Lugar o enlace (opcional)</label>
                    <input
                      id="calendar-ubicacion"
                      name="ubicacion"
                      className="form-control"
                      maxLength={250}
                      value={form.ubicacion}
                      onChange={manejarCambio}
                    />
                  </div>

                  <div className="mt-3">
                    <label className="form-label" htmlFor="calendar-observaciones">Observaciones (opcional)</label>
                    <textarea
                      id="calendar-observaciones"
                      name="observaciones"
                      className="form-control"
                      rows={3}
                      maxLength={2000}
                      value={form.observaciones}
                      onChange={manejarCambio}
                    />
                  </div>

                  <div className="mt-3">
                    <div className="form-check">
                      <input
                        id="calendar-meet"
                        type="checkbox"
                        name="conMeet"
                        className="form-check-input"
                        checked={Boolean(form.conMeet)}
                        onChange={manejarCambio}
                      />
                      <label className="form-check-label" htmlFor="calendar-meet">Crear videollamada con Google Meet</label>
                    </div>
                    <label className="form-label mt-3" htmlFor="calendar-invitados">Invitados de prueba (opcional)</label>
                    <input
                      id="calendar-invitados"
                      type="text"
                      name="invitados"
                      className="form-control"
                      value={form.invitados}
                      onChange={manejarCambio}
                      placeholder="persona@example.com, evaluador@example.com"
                    />
                    <div className="form-text">Correos separados por coma, máximo 5. Usa solo cuentas de prueba.</div>
                  </div>

                  <div className="d-flex flex-wrap gap-2 mt-3">
                    <button type="submit" className="btn btn-success" disabled={guardando}>
                      <i className={`bi ${guardando ? "bi-arrow-repeat" : eventoEditando ? "bi-save2" : "bi-calendar-plus"} me-2`}></i>
                      {guardando ? "Guardando..." : eventoEditando ? "Guardar cambios" : "Crear cita"}
                    </button>
                    {eventoEditando && (
                      <button type="button" className="btn btn-outline-secondary" onClick={cancelarEdicion} disabled={guardando}>
                        Cancelar edición
                      </button>
                    )}
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        <div className={puedeCrear ? "col-lg-7" : "col-12"}>
          <section className="bg-white rounded-4 shadow-sm p-3 p-md-4">
            <h3 className="h5 mb-3">Próximas citas</h3>
            {cargando ? (
              <p role="status" className="text-muted mb-0">Cargando agenda...</p>
            ) : eventos.length === 0 ? (
              <p className="text-muted mb-0">No hay citas de la aplicación en los próximos 90 días.</p>
            ) : (
              <div className="d-flex flex-column gap-3">
                {eventos.map((evento) => {
                  const candidato = candidatoPorId.get(String(evento.candidatoId));
                  return (
                    <article className="border rounded-3 p-3" key={evento.id}>
                      <div className="d-flex flex-wrap justify-content-between gap-2">
                    <h4 className="h6 mb-0">{tituloEvento(evento, candidato)}</h4>
                        <span className="badge text-bg-primary">{evento.tipo || "Cita"}</span>
                      </div>
                      <p className="small mb-1 mt-2">
                        <i className="bi bi-clock me-2"></i>{formatearFecha(evento.inicio)}
                        {evento.fin && ` — ${formatearFecha(evento.fin)}`}
                      </p>
                      {candidato && <p className="small mb-1">Candidato: {candidato.nombre}</p>}
                      {evento.ubicacion && <p className="small mb-1"><i className="bi bi-geo-alt me-2"></i>{evento.ubicacion}</p>}
                      {evento.meetLink && (
                        <p className="small mb-1">
                          <i className="bi bi-camera-video me-2"></i>
                          <a href={evento.meetLink} target="_blank" rel="noreferrer">Unirse a la reunión de Meet</a>
                        </p>
                      )}
                      {(evento.invitados || []).length > 0 && (
                        <p className="small mb-1"><i className="bi bi-people me-2"></i>Invitados: {evento.invitados.join(", ")}</p>
                      )}
                      {evento.htmlLink && (
                        <p className="small mb-1">
                          <a href={evento.htmlLink} target="_blank" rel="noreferrer">Abrir en Google Calendar</a>
                        </p>
                      )}
                      {evento.descripcion && <p className="small text-muted mb-0">{evento.descripcion}</p>}
                      {puedeCrear && (
                        <div className="calendar-cita__acciones">
                          <button
                            type="button"
                            className="btn calendar-cita__editar"
                            onClick={() => editarCita(evento)}
                            disabled={guardando || eliminandoId !== null}
                          >
                            <i className="bi bi-pencil me-1" aria-hidden="true"></i>Editar
                          </button>
                          <button
                            type="button"
                            className="btn calendar-cita__eliminar"
                            onClick={() => eliminarCita(evento)}
                            disabled={guardando || eliminandoId !== null}
                          >
                            <i className="bi bi-trash me-1" aria-hidden="true"></i>
                            {eliminandoId === evento.id ? "Eliminando..." : "Eliminar"}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default Calendar;
