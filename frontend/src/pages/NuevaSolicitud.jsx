import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";
import PageHeader from "../components/PageHeader";

function NuevaSolicitud() {
  const { candidatos, agregarSolicitud, guardando } = useData();
  const { mostrarToast } = useToast();
  const navigate = useNavigate();

  // Fecha local (no UTC): en Chile después de las 21:00 el toISOString() ya
  // devuelve el día siguiente y el formulario aceptaría fechas equivocadas.
  const hoy = (() => {
    const ahora = new Date();
    const mes = String(ahora.getMonth() + 1).padStart(2, "0");
    const dia = String(ahora.getDate()).padStart(2, "0");
    return `${ahora.getFullYear()}-${mes}-${dia}`;
  })();

  const formVacio = {
    candidatoId: "",
    origenCandidato: "",
    cargo: "",
    familiaCargo: "",
    unidad: "",
    ceco: "",
    fechaSolicitud: hoy,
    fechaLimite: "",
    responsable: "",
    requiereReferencias: false,
    cvAdjunto: false,
    descriptorAdjunto: false,
    esReferido: false,
    aspectosIndagar: "",
  };
  const [form, setForm] = useState(formVacio);
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [generandoAspectos, setGenerandoAspectos] = useState(false);
  const [buscandoPerfiles, setBuscandoPerfiles] = useState(false);
  const [perfilesRelacionados, setPerfilesRelacionados] = useState(null);
  const [errorPerfiles, setErrorPerfiles] = useState("");

  const manejarCambio = (e) => {
    const { name, type, value, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
    if (["cargo", "familiaCargo", "aspectosIndagar", "candidatoId"].includes(name)) {
      setPerfilesRelacionados(null);
      setErrorPerfiles("");
    }
  };

  const generarAspectos = async () => {
    if (!form.cargo.trim() || !form.familiaCargo.trim()) {
      mostrarToast("Completa el cargo y la familia de cargo para generar una sugerencia.", "error");
      return;
    }

    setGenerandoAspectos(true);
    try {
      const response = await apiFetch("/ia/aspectos-indagar", {
        method: "POST",
        body: JSON.stringify({ cargo: form.cargo, familia_cargo: form.familiaCargo }),
      });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || data.mensaje || "No se pudo generar la sugerencia.");
      setForm((actual) => ({ ...actual, aspectosIndagar: data.sugerencia }));
      mostrarToast("Sugerencia generada. Revísala antes de enviar la solicitud.");
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setGenerandoAspectos(false);
    }
  };

  const buscarPerfilesSimilares = async () => {
    if (!form.cargo.trim() || !form.familiaCargo.trim()) {
      mostrarToast("Completa el cargo y la familia de cargo para buscar perfiles.", "error");
      return;
    }

    setBuscandoPerfiles(true);
    setErrorPerfiles("");
    try {
      const response = await apiFetch("/ia/recomendar-candidatos", {
        method: "POST",
        body: JSON.stringify({
          candidato_id: form.candidatoId || null,
          cargo: form.cargo,
          familia_cargo: form.familiaCargo,
          aspectos_indagar: form.aspectosIndagar,
        }),
      });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || data.mensaje || "No se pudieron buscar perfiles.");
      setPerfilesRelacionados(data.perfiles);
    } catch (error) {
      setErrorPerfiles(error.message || "No se pudieron buscar perfiles similares.");
    } finally {
      setBuscandoPerfiles(false);
    }
  };

  const validar = () => {
    const nuevosErrores = {};
    if (!form.candidatoId) nuevosErrores.candidatoId = "Selecciona un candidato";
    if (!form.origenCandidato) nuevosErrores.origenCandidato = "Indica si es externo o interno";
    if (!form.cargo.trim()) nuevosErrores.cargo = "El cargo es obligatorio";
    if (!form.familiaCargo.trim()) nuevosErrores.familiaCargo = "La familia de cargo es obligatoria";
    if (!form.fechaSolicitud) nuevosErrores.fechaSolicitud = "La fecha es obligatoria";
    else if (form.fechaSolicitud < hoy) nuevosErrores.fechaSolicitud = "La fecha no puede ser anterior a hoy";
    if (form.fechaLimite && form.fechaSolicitud && form.fechaLimite < form.fechaSolicitud) nuevosErrores.fechaLimite = "La fecha límite no puede ser anterior a la fecha de solicitud";
    if (!form.responsable.trim()) nuevosErrores.responsable = "El responsable es obligatorio";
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
      await agregarSolicitud({ ...form, candidatoId: Number(form.candidatoId) });
      mostrarToast("Solicitud creada correctamente");
      navigate("/solicitudes");
    } catch (error) {
      console.error("Error creando solicitud:", error);
      mostrarToast(`Error al crear solicitud: ${error.message}`, "error");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="container mt-4" style={{ maxWidth: "980px" }}>
      <PageHeader
        icon="bi-clipboard2-plus"
        eyebrow="Nuevo proceso"
        title="Solicitar evaluación"
        description="Completa los tres pasos. Los campos de apoyo con IA son opcionales."
        actions={<Link to="/solicitudes" className="btn btn-outline-secondary"><i className="bi bi-arrow-left me-1"></i>Volver a solicitudes</Link>}
      />

      <div className="card request-form-card">
        <div className="card-body p-4">
          <form onSubmit={manejarEnvio} noValidate>
            <section className="request-form-section" aria-labelledby="paso-candidato">
            <h6 className="form-section-title" id="paso-candidato"><span>1</span>Datos del candidato</h6>
            <div className="row g-3 mb-4">
              <div className="col-md-8">
                <label className="form-label">Nombre del candidato</label>
                <select
                  name="candidatoId"
                  className={`form-select ${errores.candidatoId ? "is-invalid" : ""}`}
                  value={form.candidatoId}
                  onChange={manejarCambio}
                >
                  <option value="">Selecciona un candidato</option>
                  {candidatos.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
                {errores.candidatoId && <div className="invalid-feedback">{errores.candidatoId}</div>}
                <div className="form-text">
                  ¿No está en la lista? <Link to="/candidatos">Regístralo primero aquí</Link>.
                </div>
              </div>

              <div className="col-md-4">
                <label className="form-label">Origen</label>
                <select
                  name="origenCandidato"
                  className={`form-select ${errores.origenCandidato ? "is-invalid" : ""}`}
                  value={form.origenCandidato}
                  onChange={manejarCambio}
                >
                  <option value="">Selecciona</option>
                  <option value="Externo">Externo</option>
                  <option value="Interno">Interno</option>
                </select>
                {errores.origenCandidato && <div className="invalid-feedback">{errores.origenCandidato}</div>}
              </div>

              <div className="col-12">
                <div className="form-check">
                  <input
                    type="checkbox"
                    name="esReferido"
                    className="form-check-input"
                    id="chkReferido"
                    checked={form.esReferido}
                    onChange={manejarCambio}
                  />
                  <label className="form-check-label" htmlFor="chkReferido">Es un candidato referido</label>
                </div>
              </div>
            </div>
            </section>

            <section className="request-form-section" aria-labelledby="paso-cargo">
            <h6 className="form-section-title" id="paso-cargo"><span>2</span>Datos del cargo</h6>
            <div className="row g-3 mb-4">
              <div className="col-md-6">
                <label className="form-label">Nombre del cargo</label>
                <input
                  type="text"
                  name="cargo"
                  className={`form-control ${errores.cargo ? "is-invalid" : ""}`}
                  value={form.cargo}
                  onChange={manejarCambio}
                />
                {errores.cargo && <div className="invalid-feedback">{errores.cargo}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">Familia de cargo</label>
                <input
                  type="text"
                  name="familiaCargo"
                  className={`form-control ${errores.familiaCargo ? "is-invalid" : ""}`}
                  value={form.familiaCargo}
                  onChange={manejarCambio}
                />
                {errores.familiaCargo && <div className="invalid-feedback">{errores.familiaCargo}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">Unidad / Ubicación</label>
                <input
                  type="text"
                  name="unidad"
                  className="form-control"
                  placeholder="Ej: Planta Magallanes"
                  value={form.unidad}
                  onChange={manejarCambio}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label">Centro de costos (CECO)</label>
                <input
                  type="text"
                  name="ceco"
                  className="form-control"
                  value={form.ceco}
                  onChange={manejarCambio}
                />
              </div>
              <div className="col-12">
                <section className="perfiles-relacionados-panel" aria-labelledby="titulo-perfiles-relacionados">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <div>
                      <h3 id="titulo-perfiles-relacionados" className="h6 mb-1">
                        <i className="bi bi-person-lines-fill me-2"></i>Perfiles relacionados con el cargo
                      </h3>
                      <p className="small text-muted mb-0">
                        Compara criterios laborales explícitos con perfiles registrados. La búsqueda usa Ollama
                        (local por defecto), omite los campos de nombre y contacto y no decide quién es apto para contratar.
                        Revisa que el texto libre de los perfiles no contenga datos personales.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary flex-shrink-0"
                      onClick={buscarPerfilesSimilares}
                      disabled={
                        buscandoPerfiles ||
                        candidatos.length === 0 ||
                        !form.cargo.trim() ||
                        !form.familiaCargo.trim()
                      }
                    >
                      <i className={`bi ${buscandoPerfiles ? "bi-arrow-repeat" : "bi-search"} me-1`}></i>
                      {buscandoPerfiles ? "Buscando perfiles..." : "Buscar perfiles similares"}
                    </button>
                  </div>
                  {errorPerfiles && <div className="alert alert-danger py-2 mt-3 mb-0" role="alert">{errorPerfiles}</div>}
                  {perfilesRelacionados && (
                    <div className="mt-3" aria-live="polite">
                      {perfilesRelacionados.length === 0 ? (
                        <div className="alert alert-secondary py-2 mb-0">
                          No se encontraron perfiles con coincidencias explícitas suficientes para mostrar.
                        </div>
                      ) : (
                        <>
                          <h4 className="small fw-bold">Perfiles sugeridos para revisión humana</h4>
                          <div className="row g-2">
                            {perfilesRelacionados.map((perfil) => {
                              const candidato = candidatos.find((item) => item.id === perfil.candidatoId);
                              if (!candidato) return null;
                              return (
                                <div className="col-12" key={perfil.candidatoId}>
                                  <article className="perfil-relacionado">
                                    <div className="fw-semibold">{candidato.nombre}</div>
                                    <div className="small text-muted">
                                      {[candidato.cargoPostulado, candidato.familiaCargo].filter(Boolean).join(" · ") || "Cargo no indicado"}
                                    </div>
                                    {perfil.motivos.length > 0 && (
                                      <ul className="small mb-0 mt-2">
                                        {perfil.motivos.map((motivo, indice) => (
                                          <li key={`${motivo}-${indice}`}>{motivo}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </article>
                                </div>
                              );
                            })}
                          </div>
                          <p className="form-text mb-0 mt-2">
                            La IA presenta coincidencias de perfil, no una recomendación de contratación.
                            Verifica cada dato y aplica el proceso de selección habitual.
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </div>
            </section>

            <section className="request-form-section" aria-labelledby="paso-evaluacion">
            <h6 className="form-section-title" id="paso-evaluacion"><span>3</span>Detalles de la evaluación</h6>
            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label">Fecha de solicitud</label>
                <input
                  type="date"
                  name="fechaSolicitud"
                  className={`form-control ${errores.fechaSolicitud ? "is-invalid" : ""}`}
                  value={form.fechaSolicitud}
                  onChange={manejarCambio}
                  min={hoy}
                />
                {errores.fechaSolicitud && <div className="invalid-feedback">{errores.fechaSolicitud}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label" htmlFor="nueva-fecha-limite">Fecha límite (opcional)</label>
                <input
                  id="nueva-fecha-limite"
                  type="date"
                  name="fechaLimite"
                  className={`form-control ${errores.fechaLimite ? "is-invalid" : ""}`}
                  value={form.fechaLimite}
                  onChange={manejarCambio}
                  min={form.fechaSolicitud || hoy}
                />
                {errores.fechaLimite && <div className="invalid-feedback">{errores.fechaLimite}</div>}
                <div className="form-text">Se usa para marcar atrasos en el tablero y en el panel de jefatura.</div>
              </div>

              <div className="col-md-6">
                <label className="form-label">Solicitado por (responsable)</label>
                <input
                  type="text"
                  name="responsable"
                  className={`form-control ${errores.responsable ? "is-invalid" : ""}`}
                  value={form.responsable}
                  onChange={manejarCambio}
                />
                {errores.responsable && <div className="invalid-feedback">{errores.responsable}</div>}
              </div>

              <div className="col-12">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <label className="form-label mb-0">Aspectos a indagar en la evaluación</label>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={generarAspectos}
                    disabled={generandoAspectos || !form.cargo.trim() || !form.familiaCargo.trim()}
                  >
                    <i className="bi bi-stars me-1"></i>
                    {generandoAspectos ? "Generando..." : "Sugerir con IA"}
                  </button>
                </div>
                <textarea
                  name="aspectosIndagar"
                  className="form-control"
                  rows="3"
                  placeholder="Ej: funciones del cargo, liderazgo, manejo de confidencialidad..."
                  value={form.aspectosIndagar}
                  onChange={manejarCambio}
                ></textarea>
                <div className="form-text">La IA usa solo el cargo y su familia, no datos del candidato. Revisa y edita la sugerencia antes de guardarla.</div>
              </div>

              <div className="col-12 d-flex flex-wrap gap-4 mt-1">
                <div className="form-check">
                  <input
                    type="checkbox"
                    name="requiereReferencias"
                    className="form-check-input"
                    id="chkReferencias"
                    checked={form.requiereReferencias}
                    onChange={manejarCambio}
                  />
                  <label className="form-check-label" htmlFor="chkReferencias">Requiere referencias</label>
                </div>
                <div className="form-check">
                  <input
                    type="checkbox"
                    name="cvAdjunto"
                    className="form-check-input"
                    id="chkCv"
                    checked={form.cvAdjunto}
                    onChange={manejarCambio}
                  />
                  <label className="form-check-label" htmlFor="chkCv">Currículum adjunto</label>
                </div>
                <div className="form-check">
                  <input
                    type="checkbox"
                    name="descriptorAdjunto"
                    className="form-check-input"
                    id="chkDescriptor"
                    checked={form.descriptorAdjunto}
                    onChange={manejarCambio}
                  />
                  <label className="form-check-label" htmlFor="chkDescriptor">Descriptor de cargo adjunto</label>
                </div>
              </div>
            </div>
            </section>

            <div className="request-form-actions">
              <button type="submit" className="btn btn-primary" disabled={enviando || guardando}>
                <i className="bi bi-check2-circle me-1"></i>
                {enviando ? "Creando solicitud..." : "Crear solicitud"}
              </button>
              <button type="button" className="btn btn-outline-secondary" onClick={() => navigate("/solicitudes")}>
                Cancelar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default NuevaSolicitud;
