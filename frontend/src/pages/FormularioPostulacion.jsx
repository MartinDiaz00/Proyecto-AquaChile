import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../services/api";

const TIPOS = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

export default function FormularioPostulacion() {
  const { id } = useParams();
  const [oferta, setOferta] = useState(null);
  const [form, setForm] = useState({ nombre: "", correo: "", telefono: "" });
  const [archivo, setArchivo] = useState(null);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [exito, setExito] = useState(null);

  useEffect(() => {
    let vigente = true;
    apiFetch(`/ofertas/publicas/${id}`)
      .then(async (respuesta) => {
        const datos = await respuesta.safeJson();
        if (!respuesta.ok) throw new Error(datos.error || "No se pudo cargar la oferta.");
        if (vigente) setOferta(datos.oferta || datos);
      })
      .catch((err) => { if (vigente) setError(err.message); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [id]);

  const cambiarArchivo = (evento) => {
    const seleccionado = evento.target.files?.[0] || null;
    setArchivo(seleccionado);
    setErrores((actual) => ({ ...actual, archivo: "" }));
  };

  const validar = () => {
    const nuevos = {};
    if (form.nombre.trim().length < 2) nuevos.nombre = "Ingresa tu nombre completo.";
    if (!/\S+@\S+\.\S+/.test(form.correo)) nuevos.correo = "Ingresa un correo válido.";
    if (!archivo) nuevos.archivo = "Adjunta tu CV.";
    else if (archivo.size > 10 * 1024 * 1024) nuevos.archivo = "El CV no puede superar los 10 MB.";
    else if (!TIPOS.includes(archivo.type)) nuevos.archivo = "El CV debe ser PDF, DOC o DOCX.";
    setErrores(nuevos);
    return Object.keys(nuevos).length === 0;
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    setError("");
    if (!validar()) return;
    setEnviando(true);
    try {
      const datos = new FormData();
      datos.append("nombre", form.nombre.trim());
      datos.append("correo", form.correo.trim());
      datos.append("telefono", form.telefono.trim());
      datos.append("cv", archivo);
      const respuesta = await apiFetch(`/postulaciones/oferta/${id}`, { method: "POST", body: datos });
      const resultado = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(resultado.error || resultado.mensaje || "No se pudo enviar la postulación.");
      setExito(resultado.postulacion || resultado);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  if (cargando) return <p className="text-muted" role="status">Preparando formulario...</p>;
  if (error && !oferta) return <div className="alert alert-danger" role="alert">{error} <Link to="/oportunidades" className="alert-link">Volver</Link></div>;
  if (exito) {
    return (
      <section className="public-success" role="status">
        <i className="bi bi-check2-circle" aria-hidden="true"></i>
        <h1>¡Postulación enviada correctamente!</h1>
        <p>Registramos tu postulación a <strong>{oferta.cargo}</strong>. Tu CV quedó almacenado de forma privada y vinculado a esta oferta para revisión del equipo de reclutamiento.</p>
        {exito.codigo && <p><strong>Código de postulación:</strong> {exito.codigo}</p>}
        {exito.id && <p><strong>Número de postulación:</strong> {exito.id}</p>}
        <p>Te enviaremos una confirmación al correo registrado.</p>
        <Link to="/oportunidades" className="btn btn-primary">Ver otras oportunidades</Link>
      </section>
    );
  }

  return (
    <div className="public-apply">
      <Link to={`/oportunidades/${id}`} className="public-detail__back"><i className="bi bi-arrow-left me-1"></i>Volver al detalle</Link>
      <div className="public-apply__summary">
        <strong>Postulación a {oferta.cargo}</strong>
        <span>{oferta.ubicacion} · {oferta.modalidad}</span>
      </div>
      <form className="public-apply__form" onSubmit={enviar} noValidate>
        <h1 className="h4 mb-1">Completa tu postulación</h1>
        <p className="text-muted small mb-4">Usa datos ficticios y un CV de prueba para esta demostración.</p>
        <div className="mb-3">
          <label htmlFor="postulante-nombre" className="form-label">Nombre completo *</label>
          <input id="postulante-nombre" className={`form-control ${errores.nombre ? "is-invalid" : ""}`} autoComplete="name" value={form.nombre} onChange={(evento) => setForm({ ...form, nombre: evento.target.value })} />
          {errores.nombre && <div className="invalid-feedback">{errores.nombre}</div>}
        </div>
        <div className="mb-3">
          <label htmlFor="postulante-correo" className="form-label">Correo electrónico *</label>
          <input id="postulante-correo" type="email" className={`form-control ${errores.correo ? "is-invalid" : ""}`} autoComplete="email" value={form.correo} onChange={(evento) => setForm({ ...form, correo: evento.target.value })} />
          {errores.correo && <div className="invalid-feedback">{errores.correo}</div>}
        </div>
        <div className="mb-3">
          <label htmlFor="postulante-telefono" className="form-label">Teléfono (opcional)</label>
          <input id="postulante-telefono" className="form-control" autoComplete="tel" value={form.telefono} onChange={(evento) => setForm({ ...form, telefono: evento.target.value })} />
        </div>
        <div className="public-file-drop mb-3">
          <label htmlFor="postulante-cv" className="form-label">Currículum en PDF, DOC o DOCX *</label>
          <input id="postulante-cv" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={cambiarArchivo} />
          <small className="text-muted d-block">Máximo 10 MB. El archivo se guarda de forma privada y solo puede recuperarlo personal autorizado.</small>
          {errores.archivo && <div className="invalid-feedback d-block">{errores.archivo}</div>}
        </div>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <button type="submit" className="btn btn-primary w-100" disabled={enviando}>
          <i className={`bi ${enviando ? "bi-arrow-repeat" : "bi-send"} me-1`}></i>
          {enviando ? "Enviando postulación..." : "Enviar postulación y CV"}
        </button>
      </form>
    </div>
  );
}
