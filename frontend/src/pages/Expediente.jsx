import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";
import PageHeader from "../components/PageHeader";
import { TextoSano } from "../components/TextoSano";

const CAMPOS_IA = [
  ["perfilProfesional", "Perfil profesional"],
  ["educacion", "Educación y certificaciones"],
  ["habilidades", "Habilidades"],
];
const ETIQUETAS_DOCUMENTO = {
  cv: "CV del postulante",
  informe_psicolaboral: "Informe psicolaboral",
  transcripcion: "Transcripción",
  otro: "Documento",
};

function iniciales(nombre = "") {
  return nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
}

function fechaCorta(valor) {
  if (!valor) return "—";
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? String(valor).slice(0, 10) : fecha.toLocaleString("es-CL", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

async function descargarRuta(ruta, nombreArchivo) {
  const respuesta = await apiFetch(ruta);
  if (!respuesta.ok) {
    const datos = await respuesta.safeJson();
    throw new Error(datos.error || "No se pudo descargar el documento.");
  }
  const blob = await respuesta.blob();
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo || "documento";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PanelIA({ candidato, documentosCandidato, editarCandidato, mostrarToast, recargar }) {
  const analizables = documentosCandidato.filter((doc) =>
    ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(doc.tipo_contenido));
  const [archivoId, setArchivoId] = useState("");
  const [analizando, setAnalizando] = useState(false);
  const [sugerencias, setSugerencias] = useState(null);
  const [advertencia, setAdvertencia] = useState("");
  const [textos, setTextos] = useState({ perfilProfesional: "", educacion: "", habilidades: "" });
  const [aceptados, setAceptados] = useState([]);
  const [aplicando, setAplicando] = useState(false);
  const [generandoGuia, setGenerandoGuia] = useState(false);
  const [guia, setGuia] = useState(null);

  useEffect(() => {
    if (!archivoId && analizables[0]) setArchivoId(String(analizables[0].id));
  }, [analizables, archivoId]);

  const analizar = async () => {
    setAnalizando(true);
    try {
      const respuesta = await apiFetch("/ia/analizar-cv", {
        method: "POST",
        body: JSON.stringify({ candidatoId: candidato.id, archivoId: Number(archivoId) }),
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo analizar el CV.");
      setSugerencias(datos.sugerencias);
      setAdvertencia(datos.advertencia || "");
      const inicialesTextos = {};
      for (const [campo] of CAMPOS_IA) inicialesTextos[campo] = datos.sugerencias?.[campo]?.texto || "";
      setTextos(inicialesTextos);
      setAceptados([]);
      mostrarToast("Análisis de IA listo. Revisa cada sugerencia antes de aplicar.", "success");
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setAnalizando(false);
    }
  };

  const aplicar = async () => {
    if (!aceptados.length) return;
    setAplicando(true);
    try {
      const form = {
        nombre: candidato.nombre,
        correo: candidato.correo,
        telefono: candidato.telefono || "",
        rut: candidato.rut || "",
        cargoPostulado: candidato.cargo_postulado || "",
        familiaCargo: candidato.familia_cargo || "",
        perfilProfesional: candidato.perfil_profesional || "",
        educacion: candidato.educacion || "",
        habilidades: candidato.habilidades || "",
      };
      for (const campo of aceptados) form[campo] = textos[campo];
      await editarCandidato(candidato.id, form);
      mostrarToast("Sugerencias aplicadas al perfil. El resto de los campos no cambió.", "success");
      setSugerencias(null);
      setAceptados([]);
      await recargar();
    } catch (error) {
      mostrarToast(`No se pudieron aplicar las sugerencias: ${error.message}`, "error");
    } finally {
      setAplicando(false);
    }
  };

  const generarGuia = async () => {
    setGenerandoGuia(true);
    try {
      const respuesta = await apiFetch(`/ia/entrevista-candidatos/${candidato.id}`, { method: "POST" });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo preparar la guía de entrevista.");
      setGuia(datos.secciones || []);
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setGenerandoGuia(false);
    }
  };

  return (
    <div>
      <div className="alert alert-info" role="note">
        La IA es un copiloto descriptivo: extrae propuestas con citas del CV y no puntúa,
        ordena ni decide contrataciones. Cada campo se aplica solo si lo aceptas.
        Proveedor: Ollama local o fallback determinista local.
      </div>

      <section aria-labelledby="ia-analizar-titulo" className="mb-4">
        <h3 className="h6" id="ia-analizar-titulo">Analizar CV con IA</h3>
        {analizables.length === 0 ? (
          <p className="small text-muted mb-0">Sube primero un CV en PDF o DOCX desde Candidatos para poder analizarlo.</p>
        ) : (
          <>
            <div className="d-flex flex-wrap gap-2 align-items-end">
              <div className="flex-grow-1">
                <label className="form-label" htmlFor="ia-archivo">CV en Drive</label>
                <select id="ia-archivo" className="form-select" value={archivoId} onChange={(e) => setArchivoId(e.target.value)}>
                  {analizables.map((doc) => (
                    <option key={doc.id} value={doc.id}>{doc.nombre_archivo}</option>
                  ))}
                </select>
              </div>
              <button type="button" className="btn btn-primary" disabled={analizando || !archivoId} onClick={analizar}>
                <i className="bi bi-stars me-1" aria-hidden="true"></i>
                {analizando ? "Analizando..." : "Analizar CV"}
              </button>
            </div>
            {advertencia && <div className="alert alert-warning py-2 mt-3 mb-0">{advertencia}</div>}
          </>
        )}

        {sugerencias && (
          <div className="mt-3">
            <div className="row g-3">
              {CAMPOS_IA.map(([campo, etiqueta]) => {
                const propuesta = sugerencias[campo] || { texto: "", evidencias: [] };
                return (
                  <div className="col-md-4" key={campo}>
                    <div className="card h-100">
                      <div className="card-body">
                        <h4 className="h6">{etiqueta}</h4>
                        <p className="small mb-2">{propuesta.texto || "Sin evidencia suficiente en el CV."}</p>
                        {(propuesta.evidencias || []).length > 0 && (
                          <ul className="small text-muted mb-2">
                            {propuesta.evidencias.map((evidencia, indice) => (
                              <li key={`${campo}-${indice}`}>Cita del CV: “{evidencia}”</li>
                            ))}
                          </ul>
                        )}
                        <label className="form-label" htmlFor={`ia-texto-${campo}`}>Texto propuesto (editable)</label>
                        <textarea
                          id={`ia-texto-${campo}`}
                          className="form-control mb-2"
                          rows="4"
                          value={textos[campo]}
                          onChange={(e) => setTextos((actual) => ({ ...actual, [campo]: e.target.value }))}
                        ></textarea>
                        <div className="form-check">
                          <input
                            id={`ia-aceptar-${campo}`}
                            type="checkbox"
                            className="form-check-input"
                            checked={aceptados.includes(campo)}
                            onChange={(e) => setAceptados((actual) => (e.target.checked ? [...actual, campo] : actual.filter((c) => c !== campo)))}
                          />
                          <label className="form-check-label" htmlFor={`ia-aceptar-${campo}`}>Aceptar sugerencia de {etiqueta}</label>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <button type="button" className="btn btn-success mt-3" disabled={aplicando || aceptados.length === 0} onClick={aplicar}>
              {aplicando ? "Aplicando..." : `Aplicar ${aceptados.length} sugerencia(s) aceptada(s)`}
            </button>
          </div>
        )}
      </section>

      <section aria-labelledby="ia-guia-titulo">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h3 className="h6 mb-0" id="ia-guia-titulo">Guía de entrevista</h3>
          <button type="button" className="btn btn-outline-primary btn-sm" disabled={generandoGuia} onClick={generarGuia}>
            <i className="bi bi-chat-square-text me-1" aria-hidden="true"></i>
            {generandoGuia ? "Preparando..." : "Generar guía con IA"}
          </button>
        </div>
        {guia === null && <p className="small text-muted mb-0">Todavía no se genera la guía para este candidato.</p>}
        {guia && guia.length === 0 && <p className="small text-muted mb-0">No se generaron preguntas para este perfil.</p>}
        {guia && guia.map((seccion) => (
          <div className="border rounded-3 p-3 mb-2" key={seccion.tema}>
            <strong>{seccion.tema}</strong>
            <ol className="mb-0 mt-1 small">
              {(seccion.preguntas || []).map((pregunta) => <li key={pregunta}>{pregunta}</li>)}
            </ol>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function Expediente() {
  const { id } = useParams();
  const { editarCandidato } = useData();
  const { mostrarToast } = useToast();
  const [expediente, setExpediente] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("resumen");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const respuesta = await apiFetch(`/candidatos/${id}/expediente`);
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo cargar el expediente.");
      setExpediente(datos);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  const lineaTiempo = useMemo(() => {
    if (!expediente) return [];
    const eventos = [];
    for (const p of expediente.postulaciones || []) {
      eventos.push({ fecha: p.creado_en, tipo: "Postulación", titulo: `Postulación recibida · ${p.codigo || ""}`, detalle: p.oferta_cargo || "", estado: p.estado });
    }
    for (const s of expediente.solicitudes || []) {
      eventos.push({ fecha: s.creado_en || s.fecha_solicitud, tipo: "Solicitud", titulo: `Solicitud #${s.id} · ${s.cargo}`, detalle: s.estado, href: `/solicitudes/${s.id}` });
    }
    for (const e of expediente.eventos || []) {
      eventos.push({ fecha: e.inicio, tipo: "Agenda", titulo: e.resumen || "Reunión agendada", detalle: e.meet_link ? "Meet disponible" : "Sin Meet", href: "/calendario" });
    }
    for (const e of expediente.evaluaciones || []) {
      eventos.push({ fecha: e.fecha_evaluacion, tipo: "Evaluación", titulo: `Evaluación: ${e.resultado}`, detalle: e.observaciones || "" });
    }
    for (const h of expediente.historial || []) {
      eventos.push({
        fecha: h.creado_en, tipo: "Historial",
        titulo: `${h.entidad_tipo === "solicitud" ? "Solicitud" : "Postulación"}: ${h.estado_anterior || "Inicio"} → ${h.estado_nuevo}`,
        detalle: h.motivo || h.tipo,
      });
    }
    for (const n of expediente.notificaciones || []) {
      eventos.push({ fecha: n.creado_en, tipo: "Notificación", titulo: n.asunto || n.evento, detalle: `${n.estado || ""} · ${n.destinatario || ""}` });
    }
    return eventos
      .filter((evento) => evento.fecha)
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  }, [expediente]);

  const vincular = async (postulacionId) => {
    try {
      const respuesta = await apiFetch(`/postulaciones/${postulacionId}/candidato`, {
        method: "PATCH",
        body: JSON.stringify({ candidato_id: expediente.candidato.id }),
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo vincular la postulación.");
      mostrarToast("Postulación vinculada a este candidato.", "success");
      await cargar();
    } catch (err) {
      mostrarToast(err.message, "error");
    }
  };

  if (cargando) return <p className="text-muted mt-4" role="status">Cargando expediente...</p>;
  if (error) {
    return (
      <div className="container mt-4">
        <div className="alert alert-danger" role="alert">{error}</div>
        <Link to="/candidatos" className="btn btn-outline-secondary">Volver a candidatos</Link>
      </div>
    );
  }
  if (!expediente) return null;

  const { candidato, postulaciones = [], solicitudes = [], eventos = [], documentos, historial = [], notificaciones = [] } = expediente;
  const postulacionPrincipal = postulaciones[0];
  const pestanas = [
    ["resumen", "Resumen"],
    ["ia", "IA"],
    ["documentos", "Documentos"],
    ["agenda", "Agenda"],
    ["historial", "Historial"],
  ];

  return (
    <div className="container mt-4">
      <PageHeader
        icon="bi-person-vcard-fill"
        eyebrow="Perfil 360"
        title={candidato.nombre}
        description={`${candidato.cargo_postulado || "Cargo no indicado"} · ${candidato.correo}`}
        actions={(
          <>
            <Link to="/calendario" className="btn btn-outline-secondary"><i className="bi bi-calendar2-plus me-1" aria-hidden="true"></i>Agendar</Link>
            <Link to="/solicitudes" className="btn btn-primary"><i className="bi bi-clipboard2-check me-1" aria-hidden="true"></i>Ver solicitudes</Link>
          </>
        )}
      />

      <section className="card border-0 shadow-sm mb-3" aria-label="Resumen del candidato">
        <div className="card-body d-flex flex-wrap gap-3 align-items-center">
          <span className="candidato-card__avatar fs-5" aria-hidden="true">{iniciales(candidato.nombre)}</span>
          <div className="flex-grow-1">
            <p className="mb-1">
              <strong><TextoSano valor={candidato.nombre} /></strong>
              {postulacionPrincipal && <span className="badge text-bg-primary ms-2">{postulacionPrincipal.estado}</span>}
            </p>
            <p className="small text-muted mb-0">
              {candidato.correo} · {candidato.telefono || "Sin teléfono"}
              {candidato.rut ? ` · RUT ${candidato.rut}` : ""}
              {postulacionPrincipal ? ` · Postulación ${postulacionPrincipal.codigo || ""} a ${postulacionPrincipal.oferta_cargo || ""}` : ""}
            </p>
          </div>
          <dl className="row mb-0 small w-100">
            <dt className="col-sm-2 text-muted">Familia de cargo</dt><dd className="col-sm-4">{candidato.familia_cargo || "—"}</dd>
            <dt className="col-sm-2 text-muted">Perfil</dt><dd className="col-sm-4"><TextoSano valor={candidato.perfil_profesional} /></dd>
            <dt className="col-sm-2 text-muted">Educación</dt><dd className="col-sm-4"><TextoSano valor={candidato.educacion} /></dd>
            <dt className="col-sm-2 text-muted">Habilidades</dt><dd className="col-sm-4"><TextoSano valor={candidato.habilidades} /></dd>
          </dl>
        </div>
      </section>

      <div className="d-flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Secciones del expediente">
        {pestanas.map(([clave, etiqueta]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={tab === clave}
            className={`btn ${tab === clave ? "btn-primary" : "btn-outline-secondary"}`}
            onClick={() => setTab(clave)}
          >
            {etiqueta}
          </button>
        ))}
      </div>

      {tab === "resumen" && (
        <div className="row g-3">
          <section className="col-lg-6" aria-labelledby="exp-postulaciones">
            <h2 className="h6" id="exp-postulaciones">Postulaciones</h2>
            {postulaciones.length === 0 ? (
              <p className="text-muted small">Este candidato aún no registra postulaciones desde el portal.</p>
            ) : postulaciones.map((p) => (
              <article className="card border-0 shadow-sm mb-2" key={p.id}>
                <div className="card-body py-3">
                  <div className="d-flex justify-content-between gap-2">
                    <strong>{p.codigo || "Sin código"} · {p.oferta_cargo || "Oferta"}</strong>
                    <span className="badge text-bg-secondary">{p.estado}</span>
                  </div>
                  <p className="small text-muted mb-2">{fechaCorta(p.creado_en)} · {p.carpeta_nombre || ""}</p>
                  {!p.candidato_id && (
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => vincular(p.id)}>
                      Vincular a este candidato
                    </button>
                  )}
                </div>
              </article>
            ))}
            <h2 className="h6 mt-4">Solicitudes asociadas</h2>
            {solicitudes.length === 0 ? (
              <p className="text-muted small">Sin solicitudes para este candidato.</p>
            ) : (
              <ul className="list-unstyled">
                {solicitudes.map((s) => (
                  <li className="border rounded-3 p-2 mb-2" key={s.id}>
                    <Link to={`/solicitudes/${s.id}`}>Solicitud #{s.id} · {s.cargo}</Link>
                    <span className="badge text-bg-secondary ms-2">{s.estado}</span>
                    {s.fecha_limite && <span className="small text-muted d-block">Límite: {String(s.fecha_limite).slice(0, 10)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="col-lg-6" aria-labelledby="exp-reporte">
            <h2 className="h6" id="exp-reporte">Actividad reciente</h2>
            {lineaTiempo.length === 0 ? (
              <p className="text-muted small">Aún no hay actividad registrada.</p>
            ) : (
              <ol className="list-unstyled small mb-0">
                {lineaTiempo.slice(0, 8).map((evento, indice) => (
                  <li className="border-start border-3 ps-3 pb-3" key={`${evento.tipo}-${evento.titulo}-${indice}`} style={{ borderColor: "var(--turquesa)" }}>
                    <strong>{evento.titulo}</strong>
                    <div className="text-muted">{evento.tipo} · {fechaCorta(evento.fecha)}{evento.detalle ? ` · ${evento.detalle}` : ""}</div>
                    {evento.href && <Link to={evento.href}>Abrir</Link>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}

      {tab === "ia" && (
        <PanelIA
          candidato={candidato}
          documentosCandidato={documentos?.candidato || []}
          editarCandidato={editarCandidato}
          mostrarToast={mostrarToast}
          recargar={cargar}
        />
      )}

      {tab === "documentos" && (
        <div>
          <h3 className="h6">CV del perfil (Drive)</h3>
          {(documentos?.candidato || []).length === 0 ? (
            <p className="small text-muted">Este candidato aún no tiene CV en su ficha. Súbelo desde Candidatos.</p>
          ) : (
            <ul className="list-unstyled">
              {(documentos.candidato || []).map((doc) => (
                <li className="border rounded-3 p-2 mb-2 d-flex flex-wrap justify-content-between gap-2" key={`cand-${doc.id}`}>
                  <span><strong>CV</strong> <span className="small">{doc.nombre_archivo}</span><small className="d-block text-muted">{fechaCorta(doc.creado_en)}</small></span>
                  {doc.web_url && <a className="btn btn-sm btn-outline-primary" href={doc.web_url} target="_blank" rel="noreferrer">Abrir en Drive</a>}
                </li>
              ))}
            </ul>
          )}
          <h3 className="h6 mt-4">Carpeta de postulación</h3>
          {postulaciones.map((p) => (
            <div key={p.id} className="mb-3">
              <p className="small mb-1"><strong>{p.codigo}</strong> · {p.oferta_cargo || ""}</p>
              <ul className="list-unstyled">
                {p.nombre_archivo && (
                  <li className="border rounded-3 p-2 mb-2 d-flex justify-content-between gap-2">
                    <span><strong>CV del postulante</strong> <span className="small">{p.nombre_archivo}</span></span>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => descargarRuta(`/postulaciones/${p.id}/cv`, p.nombre_archivo).catch((e) => mostrarToast(e.message, "error"))}>Descargar CV</button>
                  </li>
                )}
                {(documentos?.postulacion || []).filter((d) => String(d.postulacion_id) === String(p.id)).map((doc) => (
                  <li className="border rounded-3 p-2 mb-2 d-flex justify-content-between gap-2" key={`post-${doc.id}`}>
                    <span><strong>{ETIQUETAS_DOCUMENTO[doc.tipo] || doc.tipo}</strong> <span className="small">{doc.nombre_archivo}</span></span>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => descargarRuta(`/postulaciones/${p.id}/documentos/${doc.id}/descargar`, doc.nombre_archivo).catch((e) => mostrarToast(e.message, "error"))}>Descargar</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {postulaciones.length === 0 && <p className="small text-muted">Sin postulaciones asociadas.</p>}
        </div>
      )}

      {tab === "agenda" && (
        <div>
          {eventos.length === 0 ? (
            <p className="text-muted small">Aún no hay reuniones agendadas para este candidato. <Link to="/calendario">Agendar en Agenda</Link>.</p>
          ) : eventos.map((evento) => (
            <article className="border rounded-3 p-3 mb-2" key={evento.id}>
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <strong>{evento.resumen || "Reunión"}</strong>
                <span className="badge text-bg-primary">{evento.tipo || "Cita"}</span>
              </div>
              <p className="small mb-1 mt-2">{fechaCorta(evento.inicio)}{evento.fin ? ` — ${fechaCorta(evento.fin)}` : ""}</p>
              {evento.meet_link && <p className="small mb-1"><a href={evento.meet_link} target="_blank" rel="noreferrer">Unirse a la reunión de Meet</a></p>}
              {evento.html_link && <p className="small mb-0"><a href={evento.html_link} target="_blank" rel="noreferrer">Abrir en Google Calendar</a></p>}
            </article>
          ))}
        </div>
      )}

      {tab === "historial" && (
        <div className="row g-3">
          <section className="col-lg-6" aria-labelledby="exp-historial">
            <h3 className="h6" id="exp-historial">Historial de estados</h3>
            {historial.length === 0 ? (
              <p className="small text-muted">Aún no hay cambios de estado registrados.</p>
            ) : (
              <ol className="list-unstyled small mb-0">
                {historial.map((h) => (
                  <li className="border-start border-3 ps-3 pb-3" key={h.id} style={{ borderColor: "var(--turquesa)" }}>
                    <strong>{h.estado_anterior || "Inicio"} → {h.estado_nuevo}</strong>
                    <span className={`badge ms-2 ${h.tipo === "reversion" ? "text-bg-warning" : "text-bg-info"}`}>{h.tipo}</span>
                    <div className="text-muted">{fechaCorta(h.creado_en)} · {h.usuario_nombre || "Usuario del sistema"}</div>
                    {h.motivo && <div>Motivo: {h.motivo}</div>}
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="col-lg-6" aria-labelledby="exp-notificaciones">
            <h3 className="h6" id="exp-notificaciones">Notificaciones relacionadas</h3>
            {notificaciones.length === 0 ? (
              <p className="small text-muted">Aún no hay notificaciones para este caso.</p>
            ) : (
              <ul className="list-unstyled small mb-0">
                {notificaciones.map((n) => (
                  <li className="border rounded-3 p-2 mb-2" key={n.id}>
                    <strong>{n.asunto || n.evento}</strong>
                    <span className="d-block text-muted">{fechaCorta(n.creado_en)} · {n.estado} · Para: {n.destinatario || "—"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
