import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../services/api";

export default function Oportunidades() {
  const [ofertas, setOfertas] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let vigente = true;
    apiFetch("/ofertas/publicas")
      .then(async (respuesta) => {
        const datos = await respuesta.safeJson();
        if (!respuesta.ok) throw new Error(datos.error || "No se pudieron cargar las ofertas.");
        if (vigente) setOfertas(Array.isArray(datos) ? datos : datos.ofertas || []);
      })
      .catch((err) => { if (vigente) setError(err.message); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, []);

  const categorias = useMemo(() => [...new Set(ofertas.map((oferta) => oferta.categoria).filter(Boolean))].sort(), [ofertas]);
  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase("es");
    return ofertas.filter((oferta) => {
      const coincideCategoria = !categoria || oferta.categoria === categoria;
      const contenido = [oferta.cargo, oferta.ubicacion, oferta.descripcion, oferta.funciones].join(" ").toLocaleLowerCase("es");
      return coincideCategoria && (!texto || contenido.includes(texto));
    });
  }, [ofertas, busqueda, categoria]);

  return (
    <>
      <section className="public-hero">
        <div>
          <span className="public-hero__eyebrow">Trabaja con nosotros</span>
          <h1>Tu próximo desafío profesional comienza aquí.</h1>
          <p>Conoce las oportunidades disponibles y postula en pocos pasos. Revisa el detalle de cada cargo antes de enviar tu currículum.</p>
        </div>
        <div className="public-hero__stat">
          <strong>{ofertas.length}</strong>
          <span>{ofertas.length === 1 ? "oferta publicada" : "ofertas publicadas"}</span>
        </div>
      </section>

      <section className="public-filters" aria-label="Filtros de oportunidades">
        <div>
          <label htmlFor="buscar-ofertas">Buscar por cargo, ubicación o descripción</label>
          <input id="buscar-ofertas" type="search" className="form-control" placeholder="Ej: mantenimiento, Puerto Montt..." value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} />
        </div>
        <div>
          <label htmlFor="categoria-ofertas">Categoría</label>
          <select id="categoria-ofertas" className="form-select" value={categoria} onChange={(evento) => setCategoria(evento.target.value)}>
            <option value="">Todas las categorías</option>
            {categorias.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </div>
      </section>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {cargando ? (
        <p className="text-muted" role="status">Cargando oportunidades...</p>
      ) : filtradas.length === 0 ? (
        <div className="estado-vacio">
          <i className="bi bi-briefcase"></i>
          <h2 className="h5">{ofertas.length ? "No hay ofertas que coincidan" : "No hay ofertas publicadas por ahora"}</h2>
          <p>{ofertas.length ? "Prueba con otros términos o limpia los filtros." : "Revisa nuevamente más tarde."}</p>
          {ofertas.length > 0 && <button type="button" className="btn btn-outline-secondary" onClick={() => { setBusqueda(""); setCategoria(""); }}>Limpiar filtros</button>}
        </div>
      ) : (
        <section className="public-offers-grid" aria-label="Ofertas disponibles">
          {filtradas.map((oferta) => (
            <article className="public-offer-card" key={oferta.id}>
              <span className="public-offer-card__category">{oferta.categoria}</span>
              <h2>{oferta.cargo}</h2>
              <div className="public-offer-card__meta">
                <span><i className="bi bi-geo-alt"></i>{oferta.ubicacion}</span>
                <span><i className="bi bi-laptop"></i>{oferta.modalidad}</span>
                <span><i className="bi bi-people"></i>{oferta.cupos} {oferta.cupos === 1 ? "cupo" : "cupos"}</span>
              </div>
              <p className="public-offer-card__description">{oferta.descripcion}</p>
              <div className="public-offer-card__actions">
                <Link to={`/oportunidades/${oferta.id}`} className="btn btn-outline-primary flex-fill">Ver detalle</Link>
                <Link to={`/postular/${oferta.id}`} className="btn btn-primary flex-fill">Postular</Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </>
  );
}
