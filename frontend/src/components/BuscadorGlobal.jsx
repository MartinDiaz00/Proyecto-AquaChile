import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../services/api";

async function obtenerLista(ruta) {
  try {
    const respuesta = await apiFetch(ruta);
    const datos = await respuesta.safeJson();
    return respuesta.ok && Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

export default function BuscadorGlobal() {
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState("");
  const [indice, setIndice] = useState(0);
  const [datos, setDatos] = useState({ candidatos: [], solicitudes: [], ofertas: [], postulaciones: [] });

  const cargarDatos = useCallback(async () => {
    const [candidatos, solicitudes, ofertas, postulaciones] = await Promise.all([
      obtenerLista("/candidatos"),
      obtenerLista("/solicitudes"),
      obtenerLista("/ofertas"),
      obtenerLista("/postulaciones"),
    ]);
    setDatos({ candidatos, solicitudes, ofertas, postulaciones });
  }, []);

  useEffect(() => {
    const alPresionar = (evento) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        setAbierto(true);
        cargarDatos();
      }
    };
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [cargarDatos]);

  const resultados = useMemo(() => {
    const texto = consulta.trim().toLowerCase();
    const todos = [
      ...datos.candidatos.map((c) => ({
        tipo: "Candidato",
        titulo: c.nombre || "Sin nombre",
        detalle: c.cargo_postulado || c.cargoPostulado || c.correo || "",
        destino: `/candidatos/${c.id}`,
      })),
      ...datos.solicitudes.map((s) => ({
        tipo: "Solicitud",
        titulo: `Solicitud #${s.id} · ${s.cargo || "Sin cargo"}`,
        detalle: s.estado || "",
        destino: `/solicitudes/${s.id}`,
      })),
      ...datos.ofertas.map((o) => ({
        tipo: "Oferta",
        titulo: o.cargo || "Sin cargo",
        detalle: o.estado || (o.publicada ? "Publicada" : "Borrador"),
        destino: "/ofertas",
      })),
      ...datos.postulaciones.map((p) => ({
        tipo: "Postulación",
        titulo: `${p.codigo || `#${p.id}`} · ${p.nombre || ""}`,
        detalle: p.oferta_cargo || p.cargo || p.estado || "",
        destino: "/ofertas?vista=postulaciones",
      })),
    ];
    if (!texto) return todos.slice(0, 12);
    return todos
      .filter((item) => `${item.tipo} ${item.titulo} ${item.detalle}`.toLowerCase().includes(texto))
      .slice(0, 12);
  }, [datos, consulta]);

  useEffect(() => { setIndice(0); }, [consulta, abierto]);

  const ir = (item) => {
    if (!item) return;
    setAbierto(false);
    setConsulta("");
    navigate(item.destino);
  };

  const alPresionarTecla = (evento) => {
    if (evento.key === "Escape") {
      setAbierto(false);
    } else if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setIndice((i) => Math.min(resultados.length - 1, i + 1));
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setIndice((i) => Math.max(0, i - 1));
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      ir(resultados[indice]);
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary"
        onClick={() => { setAbierto(true); cargarDatos(); }}
        aria-label="Buscar en la aplicación (Ctrl K)"
      >
        <i className="bi bi-search me-1" aria-hidden="true"></i>Buscar
        <kbd className="ms-1">Ctrl K</kbd>
      </button>
      {abierto && (
        <div className="modal d-block" role="presentation" style={{ zIndex: 2100 }} onMouseDown={(e) => { if (e.target === e.currentTarget) setAbierto(false); }}>
          <div className="modal-dialog modal-dialog-centered" role="dialog" aria-modal="true" aria-labelledby="buscador-titulo">
            <div className="modal-content border-0 shadow">
              <div className="modal-header py-2">
                <h2 className="modal-title fs-6" id="buscador-titulo">
                  <i className="bi bi-search me-1" aria-hidden="true"></i>Buscar en la aplicación
                </h2>
                <button type="button" className="btn-close" aria-label="Cerrar buscador" onClick={() => setAbierto(false)}></button>
              </div>
              <div className="modal-body py-2">
                <input
                  type="search"
                  className="form-control"
                  placeholder="Candidato, solicitud, oferta o postulación…"
                  aria-label="Buscar en la aplicación"
                  autoFocus
                  value={consulta}
                  onChange={(e) => setConsulta(e.target.value)}
                  onKeyDown={alPresionarTecla}
                />
                <ul className="list-unstyled mt-2 mb-0" role="listbox" aria-label="Resultados de búsqueda">
                  {resultados.length === 0 ? (
                    <li className="small text-muted py-2">Sin resultados para la búsqueda.</li>
                  ) : resultados.map((item, i) => (
                    <li key={`${item.tipo}-${item.destino}-${i}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={i === indice}
                        className={`btn w-100 text-start ${i === indice ? "btn-light border" : ""}`}
                        onMouseEnter={() => setIndice(i)}
                        onClick={() => ir(item)}
                      >
                        <span className="badge text-bg-secondary me-2">{item.tipo}</span>
                        <strong>{item.titulo}</strong>
                        {item.detalle && <span className="small text-muted d-block">{item.detalle}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="small text-muted mt-2 mb-0">Usa ↑ ↓ para moverte y Enter para abrir. Esc cierra.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
