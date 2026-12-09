import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { TextoSano } from "../components/TextoSano";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import { apiFetch } from "../services/api";

function DetalleSolicitud() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { obtenerSolicitud, obtenerEvaluacion, cargarEvaluacion, guardarEvaluacion, candidatos, guardando } = useData();
  const { permisos } = useAuth();
  const { mostrarToast } = useToast();

  const solicitud = obtenerSolicitud(id);
  const evaluacionExistente = obtenerEvaluacion(id);
  const candidato = solicitud ? candidatos.find((c) => c.id === solicitud.candidatoId) : null;

  const [form, setForm] = useState({
    fechaEvaluacion: "",
    resultado: "",
    observaciones: "",
  });
  const [errores, setErrores] = useState({});
  const [guardadoOk, setGuardadoOk] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [formSincronizadoPara, setFormSincronizadoPara] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [errorHistorial, setErrorHistorial] = useState("");

  useEffect(() => {
    cargarEvaluacion(id);
  }, [id, cargarEvaluacion]);

  useEffect(() => {
    let vigente = true;
    apiFetch(`/solicitudes/${id}/historial`)
      .then(async (respuesta) => {
        const data = await respuesta.safeJson();
        if (!respuesta.ok) throw new Error(data.error || "No se pudo cargar el historial.");
        if (vigente) setHistorial(Array.isArray(data) ? data : []);
      })
      .catch((error) => { if (vigente) setErrorHistorial(error.message); });
    return () => { vigente = false; };
  }, [id, solicitud?.estado]);

  // La evaluación se carga de forma asíncrona: hay que rellenar el formulario
  // cuando llegue, o se mostraría vacío aunque la solicitud ya esté evaluada.
  // Se sincroniza una vez por solicitud (por id) para no pisar lo que el
  // evaluador está escribiendo.
  useEffect(() => {
    if (!evaluacionExistente || formSincronizadoPara === id) return;
    setForm({
      fechaEvaluacion: evaluacionExistente.fechaEvaluacion || "",
      resultado: evaluacionExistente.resultado || "",
      observaciones: evaluacionExistente.observaciones || "",
    });
    setFormSincronizadoPara(id);
  }, [evaluacionExistente, formSincronizadoPara, id]);

  if (!solicitud) {
    return (
      <div className="container mt-4">
        <div className="alert alert-warning">
          No se encontró la solicitud #{id}.{" "}
          <Link to="/solicitudes" className="alert-link">Volver a Solicitudes</Link>
        </div>
      </div>
    );
  }

  const colorResultado = (resultado) => {
    if (resultado === "Recomendado") return "success";
    if (resultado === "Recomendado con observaciones") return "warning";
    if (resultado === "No recomendado") return "danger";
    return "secondary";
  };

  const manejarCambio = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setGuardadoOk(false);
  };

  const validar = () => {
    const nuevosErrores = {};
    if (!form.fechaEvaluacion) nuevosErrores.fechaEvaluacion = "La fecha es obligatoria";
    if (!form.resultado) nuevosErrores.resultado = "Selecciona un resultado";
    return nuevosErrores;
  };

  const manejarEnvio = async (e) => {
    e.preventDefault();
    const nuevosErrores = validar();
    if (Object.keys(nuevosErrores).length > 0) {
      setErrores(nuevosErrores);
      return;
    }
    setEnviando(true);
    try {
      await guardarEvaluacion(id, form);
      setErrores({});
      setGuardadoOk(true);
      mostrarToast("Evaluación guardada correctamente");
    } catch (error) {
      console.error("Error guardando evaluación:", error);
      mostrarToast(`Error al guardar evaluación: ${error.message}`, "error");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="container mt-4">
      <PageHeader
        icon="bi-file-earmark-text"
        eyebrow="Detalle del proceso"
        title={`Solicitud #${solicitud.id}`}
        description={`${candidato?.nombre || "Candidato"} · ${solicitud.cargo}`}
        actions={<Link to="/solicitudes" className="btn btn-outline-secondary"><i className="bi bi-arrow-left me-1"></i>Volver a solicitudes</Link>}
      />

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-start mb-3">
                <h5 className="mb-0">
                  <i className="bi bi-file-earmark-text me-2" style={{ color: "var(--azul-medio)" }}></i>
                  Solicitud #{solicitud.id}
                </h5>
                <StatusBadge estado={solicitud.estado} />
              </div>

              <dl className="row mb-0">
                <dt className="col-5 text-muted">Candidato</dt>
                <dd className="col-7">
                  {candidato ? (
                    <Link to={`/candidatos/${candidato.id}`} title="Ver expediente 360 del candidato">
                      <TextoSano valor={candidato.nombre} />
                    </Link>
                  ) : (
                    <TextoSano valor={candidato?.nombre} />
                  )}
                </dd>

                <dt className="col-5 text-muted">Correo</dt>
                <dd className="col-7">{candidato?.correo || "—"}</dd>

                <dt className="col-5 text-muted">Teléfono</dt>
                <dd className="col-7">{candidato?.telefono || "—"}</dd>

                <dt className="col-5 text-muted">Cargo</dt>
                <dd className="col-7">{solicitud.cargo}</dd>

                <dt className="col-5 text-muted">Familia de cargo</dt>
                <dd className="col-7">{solicitud.familiaCargo}</dd>

                <dt className="col-5 text-muted">Fecha solicitud</dt>
                <dd className="col-7">{solicitud.fechaSolicitud}</dd>

                <dt className="col-5 text-muted">Responsable</dt>
                <dd className="col-7">{solicitud.responsable}</dd>

                <dt className="col-5 text-muted">Origen candidato</dt>
                <dd className="col-7">{solicitud.origenCandidato || "—"}</dd>

                <dt className="col-5 text-muted">Unidad</dt>
                <dd className="col-7">{solicitud.unidad || "—"}</dd>

                <dt className="col-5 text-muted">CECO</dt>
                <dd className="col-7">{solicitud.ceco || "—"}</dd>

                <dt className="col-5 text-muted">Requiere referencias</dt>
                <dd className="col-7">{solicitud.requiereReferencias ? "Sí" : "No"}</dd>

                <dt className="col-5 text-muted">CV adjunto</dt>
                <dd className="col-7">{solicitud.cvAdjunto ? "Sí" : "No"}</dd>

                <dt className="col-5 text-muted">Descriptor adjunto</dt>
                <dd className="col-7">{solicitud.descriptorAdjunto ? "Sí" : "No"}</dd>

                <dt className="col-5 text-muted">Candidato referido</dt>
                <dd className="col-7">{solicitud.esReferido ? "Sí" : "No"}</dd>

                <dt className="col-5 text-muted">Aspectos a indagar</dt>
                <dd className="col-7"><TextoSano valor={solicitud.aspectosIndagar} /></dd>
              </dl>

              <hr />
              <h6 className="mb-3"><i className="bi bi-clock-history me-2"></i>Historial de estados</h6>
              {errorHistorial && <div className="alert alert-warning py-2">{errorHistorial}</div>}
              {historial.length === 0 ? (
                <p className="small text-muted mb-0">Aún no hay cambios de estado registrados.</p>
              ) : (
                <ol className="list-unstyled small mb-0">
                  {historial.map((cambio) => (
                    <li key={cambio.id} className="border-start border-3 ps-3 pb-3" style={{ borderColor: "var(--turquesa)" }}>
                      <strong>{cambio.estado_anterior || "Inicio"} → {cambio.estado_nuevo}</strong>
                      <span className={`badge ms-2 ${cambio.tipo === "reversion" ? "text-bg-warning" : "text-bg-info"}`}>{cambio.tipo}</span>
                      <div className="text-muted">{new Date(cambio.creado_en).toLocaleString("es-CL")} · {cambio.usuario_nombre || "Usuario del sistema"}</div>
                      {cambio.motivo && <div>Motivo: {cambio.motivo}</div>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <h5 className="mb-3">
                <i className="bi bi-clipboard2-pulse me-2" style={{ color: "var(--turquesa)" }}></i>
                Evaluación psicolaboral
              </h5>

              {evaluacionExistente && (
                <div className={`alert alert-${colorResultado(evaluacionExistente.resultado)} py-2`}>
                  Esta solicitud ya tiene una evaluación registrada. Puedes actualizarla abajo.
                </div>
              )}

              {guardadoOk && (
                <div className="alert alert-success py-2">
                  <i className="bi bi-check-circle-fill me-2"></i>Evaluación guardada correctamente.
                </div>
              )}

              {!permisos.evaluar && evaluacionExistente && (
                <dl className="row">
                  <dt className="col-sm-4">Fecha de evaluación</dt>
                  <dd className="col-sm-8">{evaluacionExistente.fechaEvaluacion || "—"}</dd>
                  <dt className="col-sm-4">Resultado</dt>
                  <dd className="col-sm-8">{evaluacionExistente.resultado || "—"}</dd>
                  <dt className="col-sm-4">Observaciones</dt>
                  <dd className="col-sm-8">{evaluacionExistente.observaciones || "—"}</dd>
                </dl>
              )}
              {!permisos.evaluar && !evaluacionExistente && (
                <p className="text-muted">Aún no hay una evaluación registrada. Tu rol tiene acceso de consulta.</p>
              )}
              {permisos.evaluar && <form onSubmit={manejarEnvio} noValidate>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label">Fecha de evaluación</label>
                    <input
                      type="date"
                      name="fechaEvaluacion"
                      className={`form-control ${errores.fechaEvaluacion ? "is-invalid" : ""}`}
                      value={form.fechaEvaluacion}
                      onChange={manejarCambio}
                    />
                    {errores.fechaEvaluacion && <div className="invalid-feedback">{errores.fechaEvaluacion}</div>}
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">Resultado</label>
                    <select
                      name="resultado"
                      className={`form-select ${errores.resultado ? "is-invalid" : ""}`}
                      value={form.resultado}
                      onChange={manejarCambio}
                    >
                      <option value="">Selecciona un resultado</option>
                      <option value="Recomendado">Recomendado</option>
                      <option value="Recomendado con observaciones">Recomendado con observaciones</option>
                      <option value="No recomendado">No recomendado</option>
                    </select>
                    {errores.resultado && <div className="invalid-feedback">{errores.resultado}</div>}
                  </div>

                  <div className="col-12">
                    <label className="form-label">Observaciones</label>
                    <textarea
                      name="observaciones"
                      className="form-control"
                      rows="4"
                      placeholder="Comentarios del evaluador sobre el desempeño, competencias observadas, etc."
                      value={form.observaciones}
                      onChange={manejarCambio}
                    ></textarea>
                  </div>
                </div>

                <div className="d-flex gap-2 mt-4">
                  <button type="submit" className="btn btn-success" disabled={enviando || guardando}>
                    <i className="bi bi-save2-fill me-1"></i>
                    {enviando ? "Guardando..." : evaluacionExistente ? "Actualizar evaluación" : "Guardar evaluación"}
                  </button>
                  <button type="button" className="btn btn-outline-secondary" onClick={() => navigate("/solicitudes")}>
                    Volver
                  </button>
                </div>
              </form>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DetalleSolicitud;
