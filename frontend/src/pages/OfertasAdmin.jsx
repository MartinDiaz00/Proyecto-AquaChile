import { useCallback, useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import { apiFetch } from "../services/api";

const VACIO = {
  cargo: "", categoria: "Profesional A", ubicacion: "", modalidad: "Presencial", fecha_publicacion: new Date().toISOString().slice(0, 10),
  cupos: 1, descripcion: "", funciones: "", requisitos: "", beneficios: "", sueldo_min: "", sueldo_max: "", publicada: false,
};

function OfertasAdmin() {
  const [vista, setVista] = useState("ofertas");
  const [ofertas, setOfertas] = useState([]);
  const [postulaciones, setPostulaciones] = useState([]);
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [cargando, setCargando] = useState(true);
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
    setForm({ ...VACIO, ...oferta, fecha_publicacion: String(oferta.fecha_publicacion).slice(0, 10) });
    setMostrarFormulario(true);
    setMensaje("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    setError("");
    try {
      const payload = { ...form, cupos: Number(form.cupos), sueldo_min: form.sueldo_min || null, sueldo_max: form.sueldo_max || null };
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

  const cambiarPublicacion = async (oferta) => {
    setError("");
    try {
      const respuesta = await apiFetch(`/ofertas/${oferta.id}/publicacion`, {
        method: "PATCH",
        body: JSON.stringify({ publicada: !oferta.publicada }),
      });
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo cambiar la publicación.");
      setMensaje(oferta.publicada ? "Oferta despublicada." : "Oferta publicada en el portal público.");
      await cargarDatos();
    } catch (err) {
      setError(err.message);
    }
  };

  const descargarCv = async (postulacion) => {
    setError("");
    try {
      const respuesta = await apiFetch(`/postulaciones/${postulacion.id}/cv`);
      if (!respuesta.ok) {
        const datos = await respuesta.safeJson();
        throw new Error(datos.error || "No se pudo recuperar el CV.");
      }
      const blob = await respuesta.blob();
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = postulacion.nombre_archivo || `CV_${postulacion.id}`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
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
              <div className="col-md-6 d-flex align-items-end"><div className="form-check mb-2"><input id="oferta-publicada" name="publicada" type="checkbox" className="form-check-input" checked={form.publicada} onChange={cambiar} /><label htmlFor="oferta-publicada" className="form-check-label">Publicar en el portal público</label></div></div>
            </div>
            <div className="d-flex gap-2 mt-4"><button className="btn btn-primary" disabled={guardando}>{guardando ? "Guardando..." : editando ? "Guardar cambios" : "Crear oferta"}</button><button type="button" className="btn btn-outline-secondary" onClick={limpiar}>Cancelar</button></div>
          </form>
        </section>
      )}

      {cargando ? <p className="text-muted" role="status">Cargando...</p> : vista === "ofertas" ? (
        <div className="table-responsive solicitudes-tabla-contenedor">
          <table className="table table-hover align-middle mb-0"><thead><tr><th>Cargo</th><th>Categoría</th><th>Ubicación</th><th>Cupos</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            {ofertas.map((oferta) => <tr key={oferta.id}><td><strong>{oferta.cargo}</strong><small className="d-block text-muted">{oferta.modalidad}</small></td><td>{oferta.categoria}</td><td>{oferta.ubicacion}</td><td>{oferta.cupos}</td><td><span className={`badge ${oferta.publicada ? "text-bg-success" : "text-bg-secondary"}`}>{oferta.publicada ? "Publicada" : "Borrador"}</span></td><td><div className="d-flex flex-wrap gap-2"><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => editar(oferta)}><i className="bi bi-pencil me-1"></i>Editar</button><button type="button" className={`btn btn-sm ${oferta.publicada ? "btn-outline-danger" : "btn-outline-primary"}`} onClick={() => cambiarPublicacion(oferta)}>{oferta.publicada ? "Despublicar" : "Publicar"}</button></div></td></tr>)}
            {!ofertas.length && <tr><td colSpan="6" className="text-center text-muted py-4">No hay ofertas registradas. Usa “Nueva oferta” para crear la primera.</td></tr>}
          </tbody></table>
        </div>
      ) : (
        <div className="table-responsive solicitudes-tabla-contenedor">
          <table className="table table-hover align-middle mb-0"><thead><tr><th>Postulante</th><th>Oferta</th><th>Contacto</th><th>Estado</th><th>CV</th></tr></thead><tbody>
            {postulaciones.map((postulacion) => <tr key={postulacion.id}><td><strong>{postulacion.postulante_nombre || postulacion.nombre}</strong><small className="d-block text-muted">#{postulacion.id}</small></td><td>{postulacion.cargo || postulacion.oferta_cargo}</td><td>{postulacion.correo || postulacion.postulante_correo}<small className="d-block text-muted">{postulacion.telefono || postulacion.postulante_telefono || "Sin teléfono"}</small></td><td><select className="form-select form-select-sm" aria-label={`Estado de ${postulacion.postulante_nombre || postulacion.nombre}`} value={postulacion.estado} onChange={(evento) => cambiarEstado(postulacion, evento.target.value)}>{["Recibida", "En revisión", "Evaluando", "Descartada", "Contratada"].map((estado) => <option key={estado}>{estado}</option>)}</select></td><td><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => descargarCv(postulacion)}><i className="bi bi-download me-1"></i>Descargar CV</button></td></tr>)}
            {!postulaciones.length && <tr><td colSpan="5" className="text-center text-muted py-4">Aún no llegan postulaciones.</td></tr>}
          </tbody></table>
        </div>
      )}
      <p className="form-text mt-2 mb-0"><a href="/oportunidades" target="_blank" rel="noreferrer">Abrir portal público</a>. Los CV solo se descargan con una sesión autorizada.</p>
    </div>
  );
}

export default OfertasAdmin;
