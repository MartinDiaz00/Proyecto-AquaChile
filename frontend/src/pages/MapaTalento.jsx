import { useEffect, useState } from "react";
import { useData } from "../context/DataContext";
import { apiFetch } from "../services/api";
import PageHeader from "../components/PageHeader";

const COLORES_GRUPO = [
  { fondo: "#e3f3f0", borde: "#72b7ae", punto: "#137a75" },
  { fondo: "#e6eff5", borde: "#8fb2c6", punto: "#356b86" },
  { fondo: "#edf3f5", borde: "#a1b6c0", punto: "#527788" },
  { fondo: "#e2efed", borde: "#83b3aa", punto: "#387a70" },
  { fondo: "#f8eee6", borde: "#ddb18f", punto: "#a6653d" },
  { fondo: "#e8eef2", borde: "#a5b8c5", punto: "#536f83" },
];

const ETIQUETAS_DE_PRUEBA = new Set(["a", "as", "c"]);

function esEtiquetaValida(etiqueta) {
  return etiqueta && !ETIQUETAS_DE_PRUEBA.has(etiqueta.toLocaleLowerCase("es"));
}

function obtenerEtiquetas(candidato) {
  return [...new Set(
    String(candidato.habilidades || "")
      .split(/[,\n;•]+/)
      .map((habilidad) => habilidad.trim())
      .filter(esEtiquetaValida)
  )];
}

function obtenerIniciales(nombre) {
  return String(nombre || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0] || "")
    .join("")
    .toLocaleUpperCase("es");
}

function MapaTalento() {
  const { candidatos } = useData();
  const [mapa, setMapa] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [historial, setHistorial] = useState([]);
  const [analisisId, setAnalisisId] = useState(null);
  const [cargandoHistorial, setCargandoHistorial] = useState(true);

  const cargarHistorial = async () => {
    setCargandoHistorial(true);
    try {
      const response = await apiFetch("/mapa-talento");
      const data = await response.safeJson();
      if (!response.ok || !Array.isArray(data)) return;
      setHistorial(data);
      if (data[0]) {
        const detalle = await apiFetch(`/mapa-talento/${data[0].id}`);
        const guardado = await detalle.safeJson();
        if (detalle.ok && guardado.resultado) {
          setMapa(guardado.resultado);
          setAnalisisId(guardado.id);
        }
      }
    } catch {
      // El mapa puede generarse igualmente aunque el historial no esté disponible.
    } finally {
      setCargandoHistorial(false);
    }
  };

  useEffect(() => { cargarHistorial(); }, []);

  const guardarAnalisis = async (resultado) => {
    const response = await apiFetch("/mapa-talento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parametros: {
          criterios: ["habilidades", "educación", "área del cargo", "experiencia explícita"],
          modo: "local o IA según configuración del servidor",
        },
        resultado,
      }),
    });
    const guardado = await response.safeJson();
    if (response.ok && guardado.id) {
      setAnalisisId(guardado.id);
      await cargarHistorial();
    }
  };

  const generarMapa = async () => {
    setCargando(true);
    setError("");
    try {
      const response = await apiFetch("/ia/mapa-talento", { method: "POST" });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || data.mensaje || "No se pudo generar el mapa.");
      setMapa(data);
      await guardarAnalisis(data);
    } catch (err) {
      setError(err.message || "No se pudo generar el mapa de talento.");
    } finally {
      setCargando(false);
    }
  };

  const verAnalisis = async (id) => {
    if (!id) return;
    setCargando(true);
    setError("");
    try {
      const response = await apiFetch(`/mapa-talento/${id}`);
      const data = await response.safeJson();
      if (!response.ok || !data.resultado) throw new Error(data.error || "No se pudo cargar el análisis guardado.");
      setMapa(data.resultado);
      setAnalisisId(data.id);
    } catch (err) {
      setError(err.message || "No se pudo cargar el análisis guardado.");
    } finally {
      setCargando(false);
    }
  };

  const candidatoPorId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
  const grupos = mapa?.grupos || [];
  const perfilesAgrupados = mapa?.grupos?.reduce(
    (total, grupo) => total + grupo.candidatoIds.length,
    0
  ) || 0;

  return (
    <div className="container py-4">
      <PageHeader
        icon="bi-diagram-3-fill"
        eyebrow="Análisis y apoyo"
        title="Mapa de talento"
        description="Explora grupos de perfiles con experiencia y habilidades similares."
        actions={(
          <button type="button" className="btn btn-primary" onClick={generarMapa} disabled={cargando || candidatos.length === 0}>
            <i className={`bi ${cargando ? "bi-arrow-repeat" : "bi-stars"} me-1`}></i>
            {cargando ? "Analizando perfiles..." : mapa ? "Actualizar mapa" : "Generar mapa"}
          </button>
        )}
      />

      <div className="alert alert-info" role="note">
        <strong>Mapa descriptivo, no evaluativo.</strong> Agrupación local e inmediata según
        habilidades, educación, área de cargo y experiencia escrita en los perfiles.
        No puntúa ni recomienda candidatos y no depende de Ollama.
        <br /><strong>Revisión humana obligatoria:</strong> un agrupamiento puede reflejar sesgos de los datos o del modelo. No se usa para descartar personas.
      </div>

      <section className="card mb-3" aria-labelledby="titulo-historial-mapa">
        <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <h2 className="h6 mb-1" id="titulo-historial-mapa"><i className="bi bi-clock-history me-2"></i>Análisis guardados</h2>
            <p className="small text-muted mb-0">El último análisis se recupera al volver a esta vista o cambiar de pestaña.</p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <label className="visually-hidden" htmlFor="historial-mapa">Seleccionar análisis guardado</label>
            <select id="historial-mapa" className="form-select form-select-sm" style={{ minWidth: "280px" }} value={analisisId || ""} onChange={(evento) => verAnalisis(evento.target.value)} disabled={cargandoHistorial || historial.length === 0}>
              <option value="">{cargandoHistorial ? "Cargando historial..." : historial.length ? "Selecciona un análisis" : "Sin análisis guardados"}</option>
              {historial.map((analisis) => (
                <option key={analisis.id} value={analisis.id}>#{analisis.id} · {new Date(analisis.creado_en).toLocaleString("es-CL")} · {analisis.grupos} grupos</option>
              ))}
            </select>
          </div>
        </div>
        {analisisId && <div className="card-footer small text-muted">Mostrando el análisis guardado #{analisisId}. Puedes consultar versiones anteriores en el selector.</div>}
      </section>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {candidatos.length === 0 && (
        <div className="estado-vacio">
          <i className="bi bi-people"></i>
          <h3>Aún no hay perfiles para mostrar.</h3>
          <p>Registra candidatos antes de generar el mapa.</p>
        </div>
      )}

      {!mapa && candidatos.length > 0 && !cargando && (
        <section className="estado-vacio" aria-labelledby="titulo-inicio-mapa">
          <i className="bi bi-diagram-3"></i>
          <h3 id="titulo-inicio-mapa">Visualiza las afinidades entre perfiles</h3>
          <p>Genera el mapa para agrupar a los {candidatos.length} {candidatos.length === 1 ? "candidato registrado" : "candidatos registrados"} según su información profesional.</p>
          <button type="button" className="btn btn-primary mt-2" onClick={generarMapa}><i className="bi bi-stars me-1"></i>Generar mi primer mapa</button>
        </section>
      )}

      {mapa && (
        <>
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 text-dark">
            <h3 className="h5 mb-0">Grupos de perfiles</h3>
            <span>
              {perfilesAgrupados} {perfilesAgrupados === 1 ? "perfil agrupado" : "perfiles agrupados"}
            </span>
          </div>

          {mapa.grupos.length === 0 && mapa.sinDatos.length === 0 && (
            <div className="alert alert-secondary">No hay perfiles registrados para analizar.</div>
          )}

          {grupos.length > 0 && (
            <section className="mapa-talento-visual mb-4" aria-labelledby="titulo-mapa-visual">
              <div className="mapa-talento-visual__encabezado">
                <h3 id="titulo-mapa-visual" className="h6 mb-0">Mapa visual de similitud profesional</h3>
                <span className="small text-muted">Cada zona representa un clúster; cada tarjeta, un perfil.</span>
              </div>
              <div className="mapa-talento-clusteres">
                {grupos.map((grupo, indice) => {
                  const color = COLORES_GRUPO[indice % COLORES_GRUPO.length];
                  const habilidadesGrupo = grupo.habilidades.filter(esEtiquetaValida);
                  const candidatosGrupo = grupo.candidatoIds
                    .map((id) => candidatoPorId.get(id))
                    .filter(Boolean);

                  return (
                    <article
                      className="mapa-talento-cluster"
                      key={`${grupo.nombre}-${indice}`}
                      style={{
                        "--cluster-fondo": color.fondo,
                        "--cluster-borde": color.borde,
                        "--cluster-punto": color.punto,
                      }}
                    >
                      <header className="mapa-talento-cluster__encabezado">
                        <div className="mapa-talento-cluster__titulo">
                          <span className="mapa-talento-muestra-color" aria-hidden="true"></span>
                          <h4>{grupo.nombre}</h4>
                        </div>
                        <span className="mapa-talento-cluster__contador">
                          {candidatosGrupo.length} {candidatosGrupo.length === 1 ? "perfil" : "perfiles"}
                        </span>
                        <p className="mapa-talento-cluster__criterio">
                          <strong>Criterio de agrupación:</strong> {grupo.descripcion}
                        </p>
                      </header>

                      {habilidadesGrupo.length > 0 && (
                        <div className="mapa-talento-cluster__habilidades" aria-label="Habilidades compartidas del grupo">
                          {habilidadesGrupo.map((habilidad) => (
                            <span className="mapa-talento-etiqueta mapa-talento-etiqueta--grupo" key={habilidad}>
                              {habilidad}
                            </span>
                          ))}
                        </div>
                      )}

                      <ul className="mapa-talento-nodos">
                        {candidatosGrupo.map((candidato) => {
                          const etiquetas = obtenerEtiquetas(candidato);
                          return (
                            <li className="mapa-talento-nodo" key={candidato.id}>
                              <span className="mapa-talento-nodo__avatar" aria-hidden="true">
                                {obtenerIniciales(candidato.nombre)}
                              </span>
                              <div className="mapa-talento-nodo__contenido">
                                <div className="mapa-talento-nodo__cabecera">
                                  <span className="mapa-talento-nodo__nombre">{candidato.nombre}</span>
                                </div>
                                <span className="mapa-talento-nodo__cargo">
                                  {[candidato.cargoPostulado, candidato.familiaCargo].filter(Boolean).join(" · ") || "Cargo no indicado"}
                                </span>
                                {candidato.perfilProfesional && (
                                  <p className="mapa-talento-nodo__perfil">{candidato.perfilProfesional}</p>
                                )}
                                <div className="mapa-talento-nodo__etiquetas">
                                  {etiquetas.length > 0
                                    ? (
                                      <>
                                        {etiquetas.slice(0, 3).map((etiqueta) => (
                                          <span className="mapa-talento-etiqueta" key={etiqueta}>{etiqueta}</span>
                                        ))}
                                        {etiquetas.length > 3 && (
                                          <span
                                            className="mapa-talento-etiqueta"
                                            title={etiquetas.slice(3).join(", ")}
                                          >
                                            +{etiquetas.length - 3} más
                                          </span>
                                        )}
                                      </>
                                    )
                                    : <span className="mapa-talento-nodo__sin-etiquetas">Sin habilidades registradas</span>}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {mapa.sinDatos.length > 0 && (
            <section className="mt-4 p-3 rounded bg-white">
              <h3 className="h6">Perfiles sin información profesional</h3>
              <p className="small text-muted">No se incluyeron en los grupos porque faltan habilidades, educación o perfil profesional.</p>
              <ul className="mb-0">
                {mapa.sinDatos.map((id) => candidatoPorId.get(id)).filter(Boolean).map((candidato) => (
                  <li key={candidato.id}>{candidato.nombre}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default MapaTalento;
