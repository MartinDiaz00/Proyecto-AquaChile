import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../services/api";

function sueldo(oferta) {
  if (oferta.sueldo_min && oferta.sueldo_max) return `$${Number(oferta.sueldo_min).toLocaleString("es-CL")} – $${Number(oferta.sueldo_max).toLocaleString("es-CL")}`;
  if (oferta.sueldo_min) return `Desde $${Number(oferta.sueldo_min).toLocaleString("es-CL")}`;
  if (oferta.sueldo_max) return `Hasta $${Number(oferta.sueldo_max).toLocaleString("es-CL")}`;
  return "A convenir";
}

export default function DetalleOferta() {
  const { id } = useParams();
  const [oferta, setOferta] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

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

  if (cargando) return <p className="text-muted" role="status">Cargando detalle...</p>;
  if (error) return <div className="alert alert-danger" role="alert">{error} <Link to="/oportunidades" className="alert-link">Volver a oportunidades</Link></div>;
  if (!oferta) return null;

  return (
    <article className="public-detail">
      <Link to="/oportunidades" className="public-detail__back"><i className="bi bi-arrow-left me-1"></i>Volver a oportunidades</Link>
      <header className="public-detail__header">
        <span className="public-offer-card__category">{oferta.categoria}</span>
        <h1>{oferta.cargo}</h1>
        <p>{oferta.ubicacion} · {oferta.modalidad} · Publicada el {oferta.fecha_publicacion}</p>
      </header>
      <div className="public-detail__body">
        <div className="public-detail__facts">
          <div className="public-detail__fact"><small>Cupos</small><strong>{oferta.cupos}</strong></div>
          <div className="public-detail__fact"><small>Modalidad</small><strong>{oferta.modalidad}</strong></div>
          <div className="public-detail__fact"><small>Rango salarial</small><strong>{sueldo(oferta)}</strong></div>
        </div>
        <section className="public-detail__section"><h2>Descripción del cargo</h2><p>{oferta.descripcion}</p></section>
        <section className="public-detail__section"><h2>Funciones principales</h2><p>{oferta.funciones}</p></section>
        <section className="public-detail__section"><h2>Requisitos</h2><p>{oferta.requisitos}</p></section>
        <section className="public-detail__section"><h2>Beneficios</h2><p>{oferta.beneficios || "No informados"}</p></section>
        <div className="public-detail__cta">
          <Link to={`/postular/${oferta.id}`} className="btn btn-primary"><i className="bi bi-send me-1"></i>Postular a esta oferta</Link>
          <small>El formulario te tomará solo unos minutos.</small>
        </div>
      </div>
    </article>
  );
}
