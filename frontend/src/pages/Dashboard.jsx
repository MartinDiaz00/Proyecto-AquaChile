import { Link } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";

function Dashboard() {
  const { candidatos, solicitudes, nombreCandidato } = useData();
  const { permisos, usuario } = useAuth();

  const pendientes = solicitudes.filter((s) => s.estado === "Pendiente").length;
  const enProceso = solicitudes.filter((s) => s.estado === "En proceso").length;
  const finalizadas = solicitudes.filter((s) => s.estado === "Finalizada").length;
  const porcentajeFinalizadas = solicitudes.length ? Math.round((finalizadas / solicitudes.length) * 100) : 0;
  const primerNombre = usuario?.nombre?.trim().split(/\s+/)[0] || "";

  const fechaActual = new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const metricas = [
    permisos.candidatos
      ? { label: "Candidatos registrados", valor: candidatos.length, icono: "bi-people-fill", link: "/candidatos", color: "#176f78", fondo: "#e8f5f4" }
      : { label: "Solicitudes totales", valor: solicitudes.length, icono: "bi-clipboard2-check-fill", link: "/solicitudes", color: "#176f78", fondo: "#e8f5f4" },
    { label: "Pendientes por revisar", valor: pendientes, icono: "bi-hourglass-split", link: "/solicitudes?estado=Pendiente", color: "#8a641c", fondo: "#fff6df" },
    { label: "Evaluaciones en proceso", valor: enProceso, icono: "bi-arrow-repeat", link: "/solicitudes?estado=En proceso", color: "#2c6682", fondo: "#ebf4f8" },
    { label: "Procesos finalizados", valor: finalizadas, icono: "bi-check2-circle", link: "/solicitudes?estado=Finalizada", color: "#287059", fondo: "#ebf7f1" },
  ];

  const accionesRapidas = [
    permisos.candidatos && { to: "/candidatos", icono: "bi-person-plus", titulo: "Registrar candidato", detalle: "Crear o actualizar un perfil" },
    permisos.crearSolicitud && { to: "/nueva-solicitud", icono: "bi-clipboard2-plus", titulo: "Nueva solicitud", detalle: "Solicitar una evaluación" },
    permisos.solicitudes && { to: "/calendario", icono: "bi-calendar2-plus", titulo: "Revisar agenda", detalle: "Entrevistas y evaluaciones" },
    permisos.candidatos && { to: "/mapa-talento", icono: "bi-diagram-3", titulo: "Explorar talento", detalle: "Ver grupos de perfiles" },
  ].filter(Boolean).slice(0, 3);

  return (
    <div className="container mt-4">
      <section className="dashboard-welcome">
        <div>
          <span className="dashboard-welcome__date">{fechaActual}</span>
          <h1>Hola{primerNombre ? `, ${primerNombre}` : ""}. Este es el resumen de hoy.</h1>
          <p>Gestiona candidatos y da seguimiento a las evaluaciones desde un solo lugar.</p>
        </div>
        <div className="dashboard-welcome__actions">
          <Link to="/solicitudes" className="btn btn-outline-secondary"><i className="bi bi-clipboard2-data me-1"></i>Ver solicitudes</Link>
          {permisos.crearSolicitud && (
            <Link to="/nueva-solicitud" className="btn btn-primary"><i className="bi bi-plus-lg me-1"></i>Nueva solicitud</Link>
          )}
        </div>
      </section>

      <section className="dashboard-metrics" aria-label="Resumen de gestión">
        {metricas.map((metrica) => (
          <Link
            to={metrica.link}
            className="dashboard-metric"
            key={metrica.label}
            style={{ "--metric-color": metrica.color, "--metric-bg": metrica.fondo }}
          >
            <span className="dashboard-metric__icon"><i className={`bi ${metrica.icono}`} aria-hidden="true"></i></span>
            <span className="dashboard-metric__copy">
              <strong className="dashboard-metric__value">{metrica.valor}</strong>
              <span className="dashboard-metric__label">{metrica.label}</span>
            </span>
          </Link>
        ))}
      </section>

      <div className="dashboard-grid">
        <section className="dashboard-panel" aria-labelledby="titulo-recientes">
          <div className="dashboard-panel__header">
            <h2 id="titulo-recientes"><i className="bi bi-clock-history me-2"></i>Solicitudes recientes</h2>
            <Link to="/solicitudes">Ver todas <i className="bi bi-arrow-right ms-1"></i></Link>
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr><th>Candidato</th><th>Cargo</th><th>Fecha</th><th>Estado</th><th><span className="visually-hidden">Acción</span></th></tr>
              </thead>
              <tbody>
                {solicitudes.slice(0, 6).map((solicitud) => (
                  <tr key={solicitud.id}>
                    <td className="fw-semibold">{nombreCandidato(solicitud.candidatoId)}</td>
                    <td>{solicitud.cargo}</td>
                    <td className="text-nowrap">{solicitud.fechaSolicitud}</td>
                    <td><StatusBadge estado={solicitud.estado} /></td>
                    <td className="text-end"><Link to={`/solicitudes/${solicitud.id}`} className="btn btn-sm btn-outline-secondary" aria-label={`Ver solicitud ${solicitud.id}`}><i className="bi bi-chevron-right"></i></Link></td>
                  </tr>
                ))}
                {solicitudes.length === 0 && (
                  <tr><td colSpan="5" className="text-center text-muted py-4">Aún no hay solicitudes registradas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="d-grid gap-3">
          <section className="dashboard-panel" aria-labelledby="titulo-acciones">
            <div className="dashboard-panel__header"><h2 id="titulo-acciones">Acciones frecuentes</h2></div>
            <div className="dashboard-panel__body dashboard-quick-actions">
              {accionesRapidas.map((accion) => (
                <Link to={accion.to} className="dashboard-quick-action" key={accion.to}>
                  <i className={`bi ${accion.icono}`} aria-hidden="true"></i>
                  <span><strong>{accion.titulo}</strong><small>{accion.detalle}</small></span>
                  <i className="bi bi-chevron-right" aria-hidden="true"></i>
                </Link>
              ))}
            </div>
          </section>

          <section className="dashboard-panel" aria-labelledby="titulo-avance">
            <div className="dashboard-panel__header"><h2 id="titulo-avance">Avance general</h2></div>
            <div className="dashboard-panel__body">
              <strong>{porcentajeFinalizadas}% de solicitudes finalizadas</strong>
              <div className="dashboard-progress" role="progressbar" aria-label="Solicitudes finalizadas" aria-valuenow={porcentajeFinalizadas} aria-valuemin="0" aria-valuemax="100">
                <span style={{ width: `${porcentajeFinalizadas}%` }}></span>
              </div>
              <div className="dashboard-progress-meta"><span>{finalizadas} finalizadas</span><span>{solicitudes.length} en total</span></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
