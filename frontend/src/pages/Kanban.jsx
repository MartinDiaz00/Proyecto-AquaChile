import { useState } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import PageHeader from "../components/PageHeader";

const COLUMNAS = ["Pendiente", "En proceso", "Finalizada"];

function hoyLocal() {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, "0");
  const dia = String(ahora.getDate()).padStart(2, "0");
  return `${ahora.getFullYear()}-${mes}-${dia}`;
}

function Kanban() {
  const { solicitudes, avanzarEstado, revertirEstado, nombreCandidato, cargando } = useData();
  const { permisos } = useAuth();
  const { mostrarToast } = useToast();
  const [cambioEstado, setCambioEstado] = useState(null);
  const [motivoCambio, setMotivoCambio] = useState("");
  const [procesandoCambio, setProcesandoCambio] = useState(false);
  const hoy = hoyLocal();

  const confirmarCambio = async (evento) => {
    evento.preventDefault();
    if (!motivoCambio.trim()) {
      mostrarToast("Escribe el motivo del cambio de estado.", "error");
      return;
    }
    setProcesandoCambio(true);
    try {
      const { solicitud, direccion } = cambioEstado;
      if (direccion === "avanzar") await avanzarEstado(solicitud.id, motivoCambio);
      else await revertirEstado(solicitud.id, motivoCambio);
      mostrarToast(`Estado ${direccion === "avanzar" ? "avanzado" : "revertido"} correctamente.`, "success");
      setCambioEstado(null);
      setMotivoCambio("");
    } catch (error) {
      mostrarToast(error.message || "No se pudo cambiar el estado.", "error");
    } finally {
      setProcesandoCambio(false);
    }
  };

  if (cargando) {
    return <p role="status" className="text-muted">Cargando tablero...</p>;
  }

  return (
    <div className="container mt-4">
      <PageHeader
        icon="bi-kanban-fill"
        eyebrow="Seguimiento del proceso"
        title="Tablero de solicitudes"
        description="Avanza o revierte cada solicitud con motivo; el cambio queda en el historial."
      />

      <div className="row g-3" aria-label="Columnas por estado">
        {COLUMNAS.map((estado) => {
          const enColumna = solicitudes.filter((solicitud) => solicitud.estado === estado);
          return (
            <section className="col-md-4" key={estado} aria-labelledby={`kanban-${estado.replaceAll(" ", "-")}`}>
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-white d-flex justify-content-between align-items-center">
                  <h2 className="h6 mb-0" id={`kanban-${estado.replaceAll(" ", "-")}`}>{estado}</h2>
                  <span className="badge text-bg-secondary">{enColumna.length}</span>
                </div>
                <div className="card-body d-flex flex-column gap-3">
                  {enColumna.length === 0 ? (
                    <p className="text-muted small mb-0">Sin solicitudes en este estado.</p>
                  ) : enColumna.map((solicitud) => {
                    const atrasada = solicitud.estado !== "Finalizada" && solicitud.fechaLimite && solicitud.fechaLimite < hoy;
                    return (
                      <article className="border rounded-3 p-3" key={solicitud.id}>
                        <div className="d-flex justify-content-between gap-2">
                          <strong>#{solicitud.id} · {nombreCandidato(solicitud.candidatoId)}</strong>
                          {atrasada && <span className="badge text-bg-danger">Atrasada</span>}
                        </div>
                        <p className="small mb-1 mt-2">{solicitud.cargo}</p>
                        <p className="small text-muted mb-1">
                          Responsable: {solicitud.responsable || "Sin responsable"}
                          <br />Solicitud: {solicitud.fechaSolicitud || "Sin fecha"}
                          {solicitud.fechaLimite && <><br />Límite: {solicitud.fechaLimite}</>}
                        </p>
                        {permisos?.avanzar && (
                          <div className="d-flex flex-wrap gap-2 mt-2">
                            {solicitud.estado !== "Finalizada" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={() => { setCambioEstado({ solicitud, direccion: "avanzar" }); setMotivoCambio(""); }}
                                aria-label={`Avanzar estado de la solicitud ${solicitud.id}`}
                              >
                                Avanzar →
                              </button>
                            )}
                            {solicitud.estado !== "Pendiente" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                onClick={() => { setCambioEstado({ solicitud, direccion: "revertir" }); setMotivoCambio(""); }}
                                aria-label={`Revertir estado de la solicitud ${solicitud.id}`}
                              >
                                ← Revertir
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {cambioEstado && (
        <div className="modal d-block solicitudes-modal" role="presentation" onMouseDown={(evento) => { if (evento.target === evento.currentTarget) setCambioEstado(null); }}>
          <div className="modal-dialog modal-dialog-centered" role="dialog" aria-modal="true" aria-labelledby="kanban-cambio-titulo">
            <form className="modal-content border-0 shadow" onSubmit={confirmarCambio}>
              <div className="modal-header">
                <h2 className="modal-title fs-5" id="kanban-cambio-titulo">
                  {cambioEstado.direccion === "avanzar" ? "Avanzar estado" : "Revertir estado"} · Solicitud #{cambioEstado.solicitud.id}
                </h2>
                <button type="button" className="btn-close" aria-label="Cerrar" onClick={() => setCambioEstado(null)}></button>
              </div>
              <div className="modal-body">
                <p className="mb-3">
                  Estado actual: <strong>{cambioEstado.solicitud.estado}</strong>
                  {cambioEstado.direccion === "avanzar" ? " → siguiente estado" : " → estado anterior"}
                </p>
                <label htmlFor="kanban-motivo-cambio" className="form-label">Motivo del cambio *</label>
                <textarea id="kanban-motivo-cambio" className="form-control" rows="3" required value={motivoCambio} onChange={(evento) => setMotivoCambio(evento.target.value)} placeholder="Explica brevemente por qué cambias el estado; quedará en el historial."></textarea>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setCambioEstado(null)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={procesandoCambio || !motivoCambio.trim()}>
                  {procesandoCambio ? "Guardando..." : "Confirmar cambio"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Kanban;
