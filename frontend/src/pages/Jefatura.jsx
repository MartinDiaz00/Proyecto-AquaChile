import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../services/api";
import PageHeader from "../components/PageHeader";

function Barras({ titulo, datos }) {
  const maximo = Math.max(1, ...datos.map((dato) => dato.valor));
  return (
    <section className="card border-0 shadow-sm h-100" aria-labelledby={`jefatura-${titulo.replaceAll(" ", "-")}`}>
      <div className="card-header bg-white">
        <h2 className="h6 mb-0" id={`jefatura-${titulo.replaceAll(" ", "-")}`}>{titulo}</h2>
      </div>
      <div className="card-body">
        {datos.length === 0 ? (
          <p className="text-muted small mb-0">Sin datos para mostrar.</p>
        ) : (
          <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
            {datos.map((dato) => (
              <li key={dato.etiqueta}>
                <div className="d-flex justify-content-between small">
                  <span>{dato.etiqueta}</span>
                  <strong>{dato.valor}</strong>
                </div>
                <div
                  className="progress"
                  role="img"
                  aria-label={`${dato.etiqueta}: ${dato.valor}`}
                  style={{ height: "0.65rem" }}
                >
                  <div
                    className="progress-bar"
                    style={{ width: `${Math.round((dato.valor / maximo) * 100)}%` }}
                  ></div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Jefatura() {
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtroResponsable, setFiltroResponsable] = useState("");
  const [filtroAplicado, setFiltroAplicado] = useState("");

  const cargar = useCallback(async (responsable) => {
    setCargando(true);
    setError("");
    try {
      const consulta = responsable ? `?responsable=${encodeURIComponent(responsable)}` : "";
      const respuesta = await apiFetch(`/jefatura/resumen${consulta}`);
      const datos = await respuesta.safeJson();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo cargar el panel de jefatura.");
      setResumen(datos);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(""); }, [cargar]);

  const aplicarFiltro = (evento) => {
    evento.preventDefault();
    setFiltroAplicado(filtroResponsable.trim());
    cargar(filtroResponsable.trim());
  };

  const solicitudes = resumen?.solicitudes || { total: 0, pendientes: 0, enProceso: 0, finalizadas: 0, atrasadas: 0, proximasAVencer: 0, sinFechaLimite: 0 };
  const indicadores = [
    { titulo: "Solicitudes totales", valor: solicitudes.total },
    { titulo: "Pendientes", valor: solicitudes.pendientes },
    { titulo: "En proceso", valor: solicitudes.enProceso },
    { titulo: "Finalizadas", valor: solicitudes.finalizadas },
    { titulo: "Atrasadas", valor: solicitudes.atrasadas },
    { titulo: "Próximas a vencer (7 días)", valor: solicitudes.proximasAVencer },
    { titulo: "Citas próximas (7 días)", valor: resumen?.proximasCitas7Dias || 0 },
    { titulo: "Postulaciones totales", valor: resumen?.postulaciones?.total || 0 },
  ];

  return (
    <div className="container mt-4">
      <PageHeader
        icon="bi-graph-up-arrow"
        eyebrow="Solo lectura"
        title="Panel de jefatura"
        description="Indicadores de solicitudes, carga por responsable y atrasos según fecha límite."
      />

      <form className="card border-0 shadow-sm mb-3" onSubmit={aplicarFiltro}>
        <div className="card-body d-flex flex-wrap gap-2 align-items-end">
          <div className="flex-grow-1">
            <label className="form-label" htmlFor="jefatura-filtro-responsable">Filtrar por responsable o evaluador</label>
            <input
              id="jefatura-filtro-responsable"
              className="form-control"
              value={filtroResponsable}
              onChange={(evento) => setFiltroResponsable(evento.target.value)}
              placeholder="Nombre del responsable"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={cargando}>Aplicar filtro</button>
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={cargando}
            onClick={() => { setFiltroResponsable(""); setFiltroAplicado(""); cargar(""); }}
          >
            Limpiar
          </button>
        </div>
      </form>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {cargando && !resumen && <p role="status" className="text-muted">Cargando panel...</p>}

      {resumen && (
        <>
          {filtroAplicado && <p className="small text-muted">Filtro activo: {filtroAplicado}</p>}
          <div className="row g-3 mb-3">
            {indicadores.map((indicador) => (
              <div className="col-6 col-lg-3" key={indicador.titulo}>
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-body">
                    <p className="small text-muted mb-1">{indicador.titulo}</p>
                    <p className="fs-3 fw-bold mb-0">{indicador.valor}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-4">
              <Barras titulo="Solicitudes por estado" datos={[
                { etiqueta: "Pendiente", valor: solicitudes.pendientes },
                { etiqueta: "En proceso", valor: solicitudes.enProceso },
                { etiqueta: "Finalizada", valor: solicitudes.finalizadas },
              ]} />
            </div>
            <div className="col-md-4">
              <Barras titulo="Postulaciones por estado" datos={Object.entries(resumen.postulaciones?.porEstado || {}).map(([etiqueta, valor]) => ({ etiqueta, valor }))} />
            </div>
            <div className="col-md-4">
              <Barras titulo="Evaluaciones por resultado" datos={Object.entries(resumen.evaluaciones?.porResultado || {}).map(([etiqueta, valor]) => ({ etiqueta, valor }))} />
            </div>
          </div>

          <section className="card border-0 shadow-sm mb-3" aria-labelledby="jefatura-carga-titulo">
            <div className="card-header bg-white"><h2 className="h6 mb-0" id="jefatura-carga-titulo">Carga por responsable / evaluador</h2></div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr><th>Responsable</th><th>Total</th><th>Pendientes</th><th>En proceso</th><th>Finalizadas</th><th>Atrasadas</th></tr>
                </thead>
                <tbody>
                  {(resumen.cargaPorResponsable || []).map((fila) => (
                    <tr key={`${fila.responsable}-${fila.evaluador_id || "sin-id"}`}>
                      <td>{fila.responsable}</td><td>{fila.total}</td><td>{fila.pendientes}</td>
                      <td>{fila.en_proceso}</td><td>{fila.finalizadas}</td><td>{fila.atrasadas}</td>
                    </tr>
                  ))}
                  {(resumen.cargaPorResponsable || []).length === 0 && (
                    <tr><td colSpan="6" className="text-center text-muted py-3">Sin carga registrada para el filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card border-0 shadow-sm" aria-labelledby="jefatura-atrasos-titulo">
            <div className="card-header bg-white"><h2 className="h6 mb-0" id="jefatura-atrasos-titulo">Solicitudes atrasadas</h2></div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr><th>ID</th><th>Candidato</th><th>Cargo</th><th>Estado</th><th>Responsable</th><th>Fecha límite</th></tr>
                </thead>
                <tbody>
                  {(resumen.solicitudesAtrasadas || []).map((solicitud) => (
                    <tr key={solicitud.id}>
                      <td>#{solicitud.id}</td><td>{solicitud.candidato_nombre}</td><td>{solicitud.cargo}</td>
                      <td>{solicitud.estado}</td><td>{solicitud.responsable}</td><td>{String(solicitud.fecha_limite).slice(0, 10)}</td>
                    </tr>
                  ))}
                  {(resumen.solicitudesAtrasadas || []).length === 0 && (
                    <tr><td colSpan="6" className="text-center text-muted py-3">No hay solicitudes atrasadas para el filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default Jefatura;
