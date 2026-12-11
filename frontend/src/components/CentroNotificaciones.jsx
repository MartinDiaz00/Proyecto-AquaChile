import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../services/api";

const TITULOS_POR_EVENTO = {
  candidato_registrado: "Nuevo candidato registrado",
  solicitud_eliminada: "Solicitud eliminada",
  postulacion_recibida: "Confirmación enviada al postulante",
  postulacion_recibida_equipo: "Nueva persona postulante",
  solicitud_creada: "Nueva solicitud creada",
  solicitud_asignada: "Solicitud asignada a un evaluador",
  estado_actualizado: "Estado actualizado",
  estado_revertido: "Estado revertido",
  estado_actualizado_persona: "Actualización enviada a la persona",
  estado_revertido_persona: "Reversión avisada a la persona",
  reunion_agendada: "Reunión agendada",
  reunion_reprogramada: "Reunión reprogramada",
};

function formatearFecha(valor) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  return fecha.toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function destinoDe(item) {
  if (item.entidad_tipo === "candidato" && item.entidad_id) return `/candidatos/${item.entidad_id}`;
  if (item.entidad_tipo === "solicitud" && item.entidad_id) return `/solicitudes/${item.entidad_id}`;
  if (item.entidad_tipo === "postulacion") return "/ofertas?vista=postulaciones";
  if (String(item.evento || "").startsWith("reunion")) return "/calendario";
  return "/ofertas?vista=postulaciones";
}

export default function CentroNotificaciones() {
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [items, setItems] = useState([]);
  const [filtro, setFiltro] = useState("todas");

  const cargar = useCallback(async () => {
    try {
      const respuesta = await apiFetch("/notificaciones");
      const datos = await respuesta.safeJson();
      if (respuesta.ok && Array.isArray(datos)) setItems(datos);
      else setItems([]);
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const noLeidas = items.filter((item) => !item.leida_en).length;
  const visibles = filtro === "no-leidas" ? items.filter((item) => !item.leida_en) : items;

  const marcarLeida = async (item) => {
    if (item.leida_en) return;
    setItems((actuales) => actuales.map((n) => (n.id === item.id ? { ...n, leida_en: new Date().toISOString() } : n)));
    try {
      await apiFetch(`/notificaciones/${item.id}/leida`, { method: "PATCH" });
    } catch {
      // La marca optimista se mantiene en la interfaz; el servidor reintenta al recargar.
    }
  };

  const marcarTodas = async () => {
    setItems((actuales) => actuales.map((n) => ({ ...n, leida_en: n.leida_en || new Date().toISOString() })));
    try {
      await apiFetch("/notificaciones/marcar-todas", { method: "PATCH" });
    } catch {
      // Se mantiene la marca local.
    }
  };

  const abrirItem = async (item) => {
    await marcarLeida(item);
    setAbierto(false);
    navigate(destinoDe(item));
  };

  const alternar = () => {
    const nuevo = !abierto;
    setAbierto(nuevo);
    if (nuevo) cargar();
  };

  return (
    <div className="centro-notificaciones">
      <button
        type="button"
        className="centro-notificaciones__btn"
        aria-label="Ver notificaciones del proceso"
        aria-expanded={abierto}
        onClick={alternar}
      >
        <i className="bi bi-bell" aria-hidden="true"></i>
        {noLeidas > 0 && <span className="centro-notificaciones__badge">{noLeidas}</span>}
      </button>
      {abierto && (
        <section className="centro-notificaciones__panel" aria-label="Notificaciones recientes">
          <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
            <h2 className="h6 mb-0">Notificaciones del proceso</h2>
            {noLeidas > 0 && (
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={marcarTodas}>
                Marcar todas leídas
              </button>
            )}
          </div>
          <div className="d-flex gap-2 mb-2" role="group" aria-label="Filtrar notificaciones">
            <button
              type="button"
              className={`btn btn-sm ${filtro === "todas" ? "btn-primary" : "btn-outline-secondary"}`}
              aria-pressed={filtro === "todas"}
              onClick={() => setFiltro("todas")}
            >
              Todas
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filtro === "no-leidas" ? "btn-primary" : "btn-outline-secondary"}`}
              aria-pressed={filtro === "no-leidas"}
              onClick={() => setFiltro("no-leidas")}
            >
              No leídas ({noLeidas})
            </button>
          </div>
          {visibles.length === 0 ? (
            <p className="small text-muted mb-0">{filtro === "no-leidas" ? "No tienes notificaciones sin leer." : "Aún no hay notificaciones registradas."}</p>
          ) : (
            <ul className="list-unstyled mb-0">
              {visibles.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`centro-notificaciones__item-btn ${item.leida_en ? "" : "centro-notificaciones__item-btn--nueva"}`}
                    onClick={() => abrirItem(item)}
                  >
                    <strong>{TITULOS_POR_EVENTO[item.evento] || "Notificación del proceso"}</strong>
                    {item.asunto && <span className="d-block small">{item.asunto}</span>}
                    <small className="text-muted">
                      {formatearFecha(item.creado_en)}
                      {item.destinatario ? ` · Para: ${item.destinatario}` : ""}
                      {` · ${item.estado === "enviada" ? "Enviada" : item.estado === "omitida" ? "Omitida" : "Fallida"}`}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
