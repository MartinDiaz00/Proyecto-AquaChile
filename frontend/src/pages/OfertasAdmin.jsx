import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { apiFetch } from "../services/api";

const VACIO = {
  cargo: "", categoria: "Profesional A", ubicacion: "", modalidad: "Presencial", fecha_publicacion: new Date().toISOString().slice(0, 10),
  cupos: 1, descripcion: "", funciones: "", requisitos: "", beneficios: "", sueldo_min: "", sueldo_max: "", publicada: false, estado: "borrador",
};

const ETIQUETAS_ESTADO_OFERTA = {
  borrador: "Borrador",
  publicada: "Publicada",
  despublicada: "Despublicada",
  cerrada: "Cerrada",
};

const ETIQUETAS_DOCUMENTO = {
  cv: "CV",
  informe_psicolaboral: "Informe psicolaboral",
  transcripcion: "Transcripción",
  otro: "Documento",
};

function estadoOferta(oferta) {
  return oferta?.estado || (oferta?.publicada ? "publicada" : "borrador");
}

function OfertasAdmin() {
  const [searchParams] = useSearchParams();
  const [vista, setVista] = useState(searchParams.get("vista") === "postulaciones" ? "postulaciones" : "ofertas");
  const [ofertas, setOfertas] = useState([]);
  const [postulaciones, setPostulaciones] = useState([]);
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [carpeta, setCarpeta] = useState(null);
  const [docTipo, setDocTipo] = useState("informe_psicolaboral");
  const [docArchivo, setDocArchivo] = useState(null);
  const [subiendoDocumento, setSubiendoDocumento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const [resOfertas, resPostulaciones] = await Promise.all([apiFetch("/ofertas"), apiFetch("/postulaciones")]);
      const datosOfertas = await resOfertas.safeJson();
      const datosPostulaciones = await resPostulaciones.safeJson();
      if (!resOfertas.ok || !resPostulaciones.ok) throw new Error(datosOfertas.error || datosPostulaciones.error || "No se pudieron cargar los datos.");
      setOfertas(Array.isArray(datosOfertas) ? datosOfertas : datosOfertas.ofertas || []);
      setPostulaciones(Array.isArray(datosPostulaciones) ? datosPostulaciones : datosPostulaciones.postulaciones || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);

  const cambiar = (evento) => {
    const { name, value, type, checked } = evento.target;
    setForm((actual) => ({ ...actual, [name]: type === "checkbox" ? checked : value }));
  };

  const limpiar = () => {
    setForm(VACIO);
    setEditando(null);
    setMostrarFormulario(false);
  };

  const editar = (oferta) => {
    setEditando(oferta.id);
    setForm({ ...VACIO, ...oferta, estado: estadoOferta(oferta), fecha_publicacion: String(oferta.fecha_publicacion).slice(0, 10) });
    setMostrarFormulario(true);
    setMensaje("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const payload = { ...form, estado: form.estado || "borrador", publicada: (form.estado || "borrador") === "publicada", cupos: Number(form.cupos), sueldo_min: form.sueldo_min || null, sueldo_max: form.sueldo_max || null };
      const respuesta = await apiFetch(editando ? `/ofertas/${editando}` : "/ofertas", {
        method: editando ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || datos.mensaje || "No se pudo guardar la oferta.");
      limpiar();
      setMensaje(editando ? "Oferta actualizada correctamente." : "Oferta creada correctamente.");
      await cargarDatos();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstadoOferta = async (oferta, estado) => {
    setError("");
    try {
      const respuesta = await apiFetch(`/ofertas/${oferta.id}/publicacion`, {
        method: "PATCH",
        body: JSON.stringify({ estado }),
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo cambiar el estado de la oferta.");
      setMensaje(`Oferta marcada como ${ETIQUETAS_ESTADO_OFERTA[estado].toLowerCase()}.`);
      await cargarDatos();
    } catch (err) {
      setError(err.message);
    }
  };

  const descargarRuta = async (ruta, nombreArchivo) => {
    const respuesta = await apiFetch(ruta);
    if (!respuesta.ok) {
      const datos = await respuesta.safeJson();
      throw new Error(datos.error || "No se pudo recuperar el archivo.");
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
  };

  const abrirCarpeta = async (postulacion) => {
    setError("");
    try {
      const respuesta = await apiFetch(`/postulaciones/${postulacion.id}/carpeta`);
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo abrir la carpeta de la postulación.");
      setCarpeta(datos);
      setDocArchivo(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const subirDocumentoCarpeta = async (evento) => {
    evento.preventDefault();
    if (!carpeta) return;
    if (!docArchivo) {
      setError("Selecciona el documento a guardar en la carpeta privada.");
      return;
    }
    setSubiendoDocumento(true);
    setError("");
    try {
      const datosFormulario = new FormData();
      datosFormulario.append("tipo", docTipo);
      datosFormulario.append("archivo", docArchivo);
      const respuesta = await apiFetch(`/postulaciones/${carpeta.postulacion.id}/documentos`, {
        method: "POST",
        body: datosFormulario,
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo guardar el documento.");
      setMensaje("Documento guardado en la carpeta privada de la postulación.");
      setDocArchivo(null);
      await abrirCarpeta(carpeta.postulacion);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubiendoDocumento(false);
    }
  };

  const descargarCv = async (postulacion) => {
    setError("");
    try {
      await descargarRuta(`/postulaciones/${postulacion.id}/cv`, postulacion.nombre_archivo || `CV_${postulacion.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const cambiarEstado = async (postulacion, estado) => {
    try {
      const respuesta = await apiFetch(`/postulaciones/${postulacion.id}/estado`, { method: "PATCH", body: JSON.stringify({ estado }) });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo actualizar el estado.");
      setPostulaciones((actual) => actual.map((item) => item.id === postulacion.id ? { ...item, estado } : item));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container mt-4">
      <PageHeader
        icon="bi-briefcase-fill"
        eyebrow="Reclutamiento"
        title="Ofertas y postulaciones"
        description="Administra el portal público y revisa los CV recibidos."
        actions={<button type="button" className="btn btn-primary" onClick={() => { limpiar(); setMostrarFormulario((actual) => !actual); }}><i className="bi bi-plus-lg me-1"></i>Nueva oferta</button>}
      />

      <div className="d-flex gap-2 mb-3" role="tablist" aria-label="Vista de reclutamiento">
        <button type="button" role="tab" aria-selected={vista === "ofertas"} className={`btn ${vista === "ofertas" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setVista("ofertas")}><i className="bi bi-briefcase me-1"></i>Ofertas ({ofertas.length})</button>
        <button type="button" role="tab" aria-selected={vista === "postulaciones"} className={`btn ${vista === "postulaciones" ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setVista("postulaciones")}><i className="bi bi-inbox me-1"></i>Postulaciones ({postulaciones.length})</button>
      </div>

      {mensaje && <div className="alert alert-success" role="status">{mensaje}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {vista === "ofertas" && mostrarFormulario && (
        <section className="form-card" aria-labelledby="titulo-form-oferta">
          <h2 className="h5" id="titulo-form-oferta">{editando ? "Editar oferta" : "Nueva oferta"}</h2>
          <form onSubmit={guardar}>
            <div className="row g-3">
              <div className="col-md-8"><label className="form-label" htmlFor="oferta-cargo">Cargo *</label><input id="oferta-cargo" name="cargo" className="form-control" required value={form.cargo} onChange={cambiar} /></div>
              <div className="col-md-4"><label className="form-label" htmlFor="oferta-categoria">Categoría *</label><select id="oferta-categoria" name="categoria" className="form-select" value={form.categoria} onChange={cambiar}>{["Profesional A", "Profesional B", "Operario Calificado", "Supervisor B", "Jefatura"].map((item) => <option key={item}>{item}</option>)}</select></div>
              <div className="col-md-4"><label className="form-label" htmlFor="oferta-ubicacion">Ubicación *</label><input id="oferta-ubicacion" name="ubicacion" className="form-control" required value={form.ubicacion} onChange={cambiar} /></div>
              <div className="col-md-4"><label className="form-label" htmlFor="oferta-modalidad">Modalidad *</label><select id="oferta-modalidad" name="modalidad" className="form-select" value={form.modalidad} onChange={cambiar}>{["Presencial", "Hibrida", "Remota"].map((item) => <option key={item}>{item}</option>)}</select></div>
              <div className="col-md-2"><label className="form-label" htmlFor="oferta-fecha">Publicación *</label><input id="oferta-fecha" name="fecha_publicacion" type="date" className="form-control" required value={form.fecha_publicacion} onChange={cambiar} /></div>
              <div className="col-md-2"><label className="form-label" htmlFor="oferta-cupos">Cupos *</label><input id="oferta-cupos" name="cupos" type="number" min="1" className="form-control" required value={form.cupos} onChange={cambiar} /></div>
              <div className="col-12"><label className="form-label" htmlFor="oferta-descripcion">Descripción *</label><textarea id="oferta-descripcion" name="descripcion" className="form-control" rows="2" required value={form.descripcion} onChange={cambiar} /></div>
              <div className="col-md-6"><label className="form-label" htmlFor="oferta-funciones">Funciones principales *</label><textarea id="oferta-funciones" name="funciones" className="form-control" rows="3" required value={form.funciones} onChange={cambiar} /></div>
              <div className="col-md-6"><label className="form-label" htmlFor="oferta-requisitos">Requisitos *</label><textarea id="oferta-requisitos" name="requisitos" className="form-control" rows="3" required value={form.requisitos} onChange={cambiar} /></div>
              <div className="col-12"><label className="form-label" htmlFor="oferta-beneficios">Beneficios</label><textarea id="oferta-beneficios" name="beneficios" className="form-control" rows="2" value={form.beneficios} onChange={cambiar} /></div>
              <div className="col-md-3"><label className="form-label" htmlFor="oferta-sueldo-min">Sueldo mínimo</label><input id="oferta-sueldo-min" name="sueldo_min" type="number" min="0" className="form-control" value={form.sueldo_min} onChange={cambiar} /></div>
              <div className="col-md-3"><label className="form-label" htmlFor="oferta-sueldo-max">Sueldo máximo</label><input id="oferta-sueldo-max" name="sueldo_max" type="number" min="0" className="form-control" value={form.sueldo_max} onChange={cambiar} /></div>
              <div className="col-md-6"><label className="form-label" htmlFor="oferta-estado">Estado de la oferta</label><select id="oferta-estado" name="estado" className="form-select" value={form.estado || "borrador"} onChange={cambiar}><option value="borrador">Borrador</option><option value="publicada">Publicada en el portal público</option><option value="despublicada">Despublicada</option><option value="cerrada">Cerrada</option></select></div>
            </div>
            <div className="d-flex gap-2 mt-4"><button className="btn btn-primary" disabled={guardando}>{guardando ? "Guardando..." : editando ? "Guardar cambios" : "Crear oferta"}</button><button type="button" className="btn btn-outline-secondary" onClick={limpiar}>Cancelar</button></div>
          </form>
        </section>
      )}

      {cargando ? <p className="text-muted" role="status">Cargando...</p> : vista === "ofertas" ? (
        <div className="table-responsive solicitudes-tabla-contenedor">
          <table className="table table-hover align-middle mb-0"><thead><tr><th>Cargo</th><th>Categoría</th><th>Ubicación</th><th>Cupos</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            {ofertas.map((oferta) => {
              const estado = estadoOferta(oferta);
              const claseBadge = { borrador: "text-bg-secondary", publicada: "text-bg-success", despublicada: "text-bg-warning", cerrada: "text-bg-dark" }[estado] || "text-bg-secondary";
              return (
                <tr key={oferta.id}>
                  <td><strong>{oferta.cargo}</strong><small className="d-block text-muted">{oferta.modalidad}</small></td>
                  <td>{oferta.categoria}</td><td>{oferta.ubicacion}</td><td>{oferta.cupos}</td>
                  <td><span className={`badge ${claseBadge}`}>{ETIQUETAS_ESTADO_OFERTA[estado] || estado}</span></td>
                  <td>
                    <div className="d-flex flex-wrap gap-2">
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => editar(oferta)}><i className="bi bi-pencil me-1"></i>Editar</button>
                      {estado !== "publicada" && estado !== "cerrada" && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => cambiarEstadoOferta(oferta, "publicada")}>Publicar</button>}
                      {estado === "publicada" && <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => cambiarEstadoOferta(oferta, "despublicada")}>Despublicar</button>}
                      {estado !== "cerrada" && <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => cambiarEstadoOferta(oferta, "cerrada")}>Cerrar</button>}
                      {estado === "cerrada" && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => cambiarEstadoOferta(oferta, "borrador")}>Reabrir como borrador</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!ofertas.length && <tr><td colSpan="6" className="text-center text-muted py-4">No hay ofertas registradas. Usa “Nueva oferta” para crear la primera.</td></tr>}
          </tbody></table>
        </div>
      ) : (
        <div className="table-responsive solicitudes-tabla-contenedor">
          <table className="table table-hover align-middle mb-0"><thead><tr><th>Postulante</th><th>Oferta</th><th>Contacto</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            {postulaciones.map((postulacion) => <tr key={postulacion.id}><td><strong>{postulacion.postulante_nombre || postulacion.nombre}</strong><small className="d-block text-muted">{postulacion.codigo || `#${postulacion.id}`}</small></td><td>{postulacion.cargo || postulacion.oferta_cargo}</td><td>{postulacion.correo || postulacion.postulante_correo}<small className="d-block text-muted">{postulacion.telefono || postulacion.postulante_telefono || "Sin teléfono"}</small></td><td><select className="form-select form-select-sm" aria-label={`Estado de ${postulacion.postulante_nombre || postulacion.nombre}`} value={postulacion.estado} onChange={(evento) => cambiarEstado(postulacion, evento.target.value)}>{["Recibida", "En revisión", "Evaluando", "Descartada", "Contratada"].map((estado) => <option key={estado}>{estado}</option>)}</select></td><td><div className="d-flex flex-wrap gap-2"><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => descargarCv(postulacion)}><i className="bi bi-download me-1"></i>Descargar CV</button><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => abrirCarpeta(postulacion)} aria-label={`Abrir carpeta de ${postulacion.nombre || postulacion.postulante_nombre}`}><i className="bi bi-folder2-open me-1"></i>Carpeta</button></div></td></tr>)}
            {!postulaciones.length && <tr><td colSpan="5" className="text-center text-muted py-4">Aún no llegan postulaciones.</td></tr>}
          </tbody></table>
        </div>
      )}
      {carpeta && (
        <section className="card border-0 shadow-sm mt-3" aria-labelledby="carpeta-titulo">
          <div className="card-header bg-white d-flex justify-content-between align-items-center">
            <h2 className="h6 mb-0" id="carpeta-titulo">Carpeta privada · {carpeta.codigo}</h2>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setCarpeta(null)}>Cerrar carpeta</button>
          </div>
          <div className="card-body">
            <p className="small text-muted mb-3">
              {carpeta.carpeta_nombre} · {carpeta.postulacion?.nombre} · {carpeta.postulacion?.correo}
            </p>
            <ul className="list-unstyled d-flex flex-column gap-2">
              {(carpeta.documentos || []).map((documento, indice) => (
                <li className="d-flex flex-wrap justify-content-between gap-2 border rounded-3 p-2" key={`${documento.tipo}-${documento.id ?? indice}`}>
                  <span>
                    <strong>{ETIQUETAS_DOCUMENTO[documento.tipo] || documento.tipo}</strong>
                    <small className="d-block text-muted">{documento.nombre_archivo}</small>
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => descargarRuta(documento.descargar_url, documento.nombre_archivo).catch((err) => setError(err.message))}
                  >
                    <i className="bi bi-download me-1"></i>Descargar
                  </button>
                </li>
              ))}
              {(carpeta.documentos || []).length === 0 && <li className="text-muted small">Esta carpeta aún no tiene documentos.</li>}
            </ul>

            <form onSubmit={subirDocumentoCarpeta} className="row g-2 align-items-end mt-3">
              <div className="col-md-4">
                <label className="form-label" htmlFor="carpeta-tipo">Tipo de documento</label>
                <select id="carpeta-tipo" className="form-select" value={docTipo} onChange={(evento) => setDocTipo(evento.target.value)}>
                  <option value="informe_psicolaboral">Informe psicolaboral</option>
                  <option value="transcripcion">Transcripción de entrevista</option>
                  <option value="otro">Otro documento</option>
                </select>
              </div>
              <div className="col-md-5">
                <label className="form-label" htmlFor="carpeta-archivo">Archivo (PDF, DOC, DOCX o TXT)</label>
                <input
                  id="carpeta-archivo"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                  className="form-control"
                  onChange={(evento) => setDocArchivo(evento.target.files?.[0] || null)}
                />
              </div>
              <div className="col-md-3">
                <button type="submit" className="btn btn-primary w-100" disabled={subiendoDocumento}>
                  {subiendoDocumento ? "Guardando..." : "Guardar en carpeta"}
                </button>
              </div>
            </form>
            <p className="form-text mb-0">Los documentos se guardan en la carpeta privada de Drive de esta postulación y solo pueden descargarlos sesiones autorizadas.</p>
          </div>
        </section>
      )}

      <p className="form-text mt-2 mb-0"><a href="/oportunidades" target="_blank" rel="noreferrer">Abrir portal público</a>. Los CV solo se descargan con una sesión autorizada.</p>
    </div>
  );
}

export default OfertasAdmin;
