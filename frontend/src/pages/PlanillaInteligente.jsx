import { useState } from "react";
import { agregarHojaProfesional, crearLibroProfesional, guardarExcelProfesional } from "../utils/excel";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { apiFetch } from "../services/api";
import PageHeader from "../components/PageHeader";

const CLAVE_ESTADOS = "planilla-inteligente-estados-v1";
const ESTADOS_REVISION = {
  pendiente: "Pendiente",
  confirmado: "Revisado y confirmado",
  corregir: "Requiere corrección",
};

function cargarEstadosRevision() {
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE_ESTADOS) || "{}");
    if (!guardados || typeof guardados !== "object" || Array.isArray(guardados)) return {};
    return Object.fromEntries(
      Object.entries(guardados).filter(([, estado]) =>
        Object.prototype.hasOwnProperty.call(ESTADOS_REVISION, estado)
      )
    );
  } catch {
    return {};
  }
}

function obtenerIniciales(nombre) {
  return String(nombre || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => Array.from(parte)[0]?.toLocaleUpperCase("es-CL") || "")
    .join("") || "?";
}

function obtenerEtiquetaRevision(estado) {
  if (estado === "confirmado") return { texto: "Verificado", clase: "planilla-revision__estado--verificado" };
  if (estado === "corregir") return { texto: "Requiere corrección", clase: "planilla-revision__estado--corregir" };
  return { texto: "Requiere revisión", clase: "planilla-revision__estado--pendiente" };
}

function obtenerSugerenciaDuplicado(motivos) {
  const textoMotivos = (motivos || []).join(" ").toLocaleLowerCase("es");
  const campos = [];
  if (textoMotivos.includes("teléfono") || textoMotivos.includes("telefono")) {
    campos.push("el teléfono");
  }
  if (textoMotivos.includes("correo")) campos.push("el correo");
  if (textoMotivos.includes("nombre")) campos.push("el nombre completo");

  if (campos.length === 0) {
    return "Sugerencia: revisa el correo, teléfono y nombre completo para confirmar si se trata del mismo candidato.";
  }
  const camposTexto = campos.length > 1
    ? `${campos.slice(0, -1).join(", ")} y ${campos[campos.length - 1]}`
    : campos[0];
  return `Sugerencia: revisa ${camposTexto} en ambos registros para confirmar si se trata del mismo candidato.`;
}

function PlanillaInteligente() {
  const { candidatos } = useData();
  const { mostrarToast } = useToast();
  const [analisis, setAnalisis] = useState(null);
  const [duplicados, setDuplicados] = useState([]);
  const [estadosRevision, setEstadosRevision] = useState(cargarEstadosRevision);
  const [analizando, setAnalizando] = useState(false);
  const [faseAnalisis, setFaseAnalisis] = useState("");
  const [error, setError] = useState("");

  const analizarCandidatos = async () => {
    setAnalizando(true);
    setError("");
    try {
      setFaseAnalisis("perfiles");
      const respuestaAnalisis = await apiFetch("/ia/planilla-inteligente", { method: "POST" });
      const datosAnalisis = await respuestaAnalisis.safeJson();
      if (!respuestaAnalisis.ok) {
        throw new Error(datosAnalisis.error || "No se pudo analizar la planilla.");
      }
      if (!Array.isArray(datosAnalisis.perfiles)) {
        throw new Error("El servidor devolvió datos incompletos para la planilla.");
      }

      setFaseAnalisis("duplicados");
      const respuestaDuplicados = await apiFetch("/ia/posibles-duplicados", { method: "POST" });
      const datosDuplicados = await respuestaDuplicados.safeJson();
      if (!respuestaDuplicados.ok) {
        throw new Error(datosDuplicados.error || "No se pudieron revisar posibles duplicados.");
      }
      if (!Array.isArray(datosDuplicados.pares)) {
        throw new Error("El servidor devolvió datos incompletos para la planilla.");
      }
      setAnalisis(datosAnalisis.perfiles);
      setDuplicados(datosDuplicados.pares);
    } catch (analisisError) {
      setError(analisisError.message || "No se pudo generar la planilla inteligente.");
    } finally {
      setAnalizando(false);
      setFaseAnalisis("");
    }
  };

  const actualizarEstado = (candidatoId, estado) => {
    const nuevosEstados = { ...estadosRevision, [candidatoId]: estado };
    try {
      localStorage.setItem(CLAVE_ESTADOS, JSON.stringify(nuevosEstados));
      setEstadosRevision(nuevosEstados);
    } catch {
      mostrarToast("No se pudo guardar el estado de revisión en este navegador.", "error");
    }
  };

  const exportarExcel = () => {
    const confirmado = window.confirm(
      "El Excel contiene datos personales de candidatos. Guárdalo solo en una ubicación con acceso restringido."
    );
    if (!confirmado) return;

    const sugerenciasPorId = new Map((analisis || []).map((perfil) => [perfil.candidatoId, perfil]));
    const candidatosPorId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
    const duplicadosPorId = new Map(candidatos.map((candidato) => [candidato.id, []]));
    for (const par of duplicados) {
      const candidatoA = candidatosPorId.get(par.candidatoA);
      const candidatoB = candidatosPorId.get(par.candidatoB);
      const resumen = (otro) =>
        `${par.nivel}: ${otro?.nombre || "Candidato"} (${(par.motivos || []).join("; ")})`;
      if (duplicadosPorId.has(par.candidatoA)) {
        duplicadosPorId.get(par.candidatoA).push(resumen(candidatoB));
      }
      if (duplicadosPorId.has(par.candidatoB)) {
        duplicadosPorId.get(par.candidatoB).push(resumen(candidatoA));
      }
    }

    const filas = candidatos.map((candidato) => {
      const perfil = sugerenciasPorId.get(candidato.id) || {};
      const habilidades = perfil.habilidades || [];
      const experiencias = perfil.experiencia || [];
      const cargos = perfil.cargosRelacionados || [];
      return {
        Nombre: candidato.nombre,
        Correo: candidato.correo,
        Teléfono: candidato.telefono || "",
        "Cargo registrado": candidato.cargoPostulado || "",
        "Familia de cargo": candidato.familiaCargo || "",
        "Habilidades sugeridas": habilidades.map((item) => item.nombre).join("; "),
        "Evidencia de habilidades": habilidades.map((item) => `${item.nombre}: ${item.evidencia}`).join("\n"),
        "Experiencia sugerida": experiencias.map((item) => item.descripcion).join("; "),
        "Evidencia de experiencia": experiencias.map((item) => `${item.descripcion}: ${item.evidencia}`).join("\n"),
        "Cargos relacionados": cargos.map((item) => item.cargo).join("; "),
        "Motivos y evidencia de cargos": cargos.map((item) => `${item.cargo}: ${item.motivo} Evidencia: ${item.evidencia}`).join("\n"),
        "Posibles duplicados": (duplicadosPorId.get(candidato.id) || []).join("\n"),
        "Estado de revisión": ESTADOS_REVISION[estadosRevision[candidato.id]] || ESTADOS_REVISION.pendiente,
        "Advertencias de revisión": (perfil.advertencias || []).join(" "),
      };
    });

    const paresUnicos = new Map();
    for (const par of duplicadosPorId.values().flatMap((valor) => valor)) {
      if (!par.candidatoA || !par.candidatoB) continue;
      const clave = [par.candidatoA, par.candidatoB].sort((a, b) => a - b).join("-");
      if (!paresUnicos.has(clave)) paresUnicos.set(clave, par);
    }
    // Se recuperan los pares originales sin duplicarlos por cada dirección.
    const paresOriginales = duplicados.filter((par, indice, lista) => {
      const clave = [par.candidatoA, par.candidatoB].sort((a, b) => a - b).join("-");
      return lista.findIndex((otro) => [otro.candidatoA, otro.candidatoB].sort((a, b) => a - b).join("-") === clave) === indice;
    });
    const paresDuplicados = (paresOriginales.length ? paresOriginales : [...paresUnicos.values()]).map((par) => [
      candidatoPorId.get(par.candidatoA)?.nombre || `Candidato ${par.candidatoA}`,
      candidatoPorId.get(par.candidatoB)?.nombre || `Candidato ${par.candidatoB}`,
      par.nivel || "media",
      (par.motivos || []).join("; "),
      "Revisar manualmente antes de corregir o fusionar registros.",
    ]);

    const evidencias = filas.flatMap((fila) => [
      ["Evidencia de habilidades", fila["Evidencia de habilidades"]],
      ["Evidencia de experiencia", fila["Evidencia de experiencia"]],
      ["Motivos y evidencia de cargos", fila["Motivos y evidencia de cargos"]],
    ].filter(([, contenido]) => contenido).map(([seccion, contenido]) => [fila.Nombre, seccion, contenido]));
    const habilidadesTotal = filas.reduce((total, fila) => total + (fila["Habilidades sugeridas"] ? fila["Habilidades sugeridas"].split("; ").length : 0), 0);
    const experienciasTotal = filas.reduce((total, fila) => total + (fila["Experiencia sugerida"] ? fila["Experiencia sugerida"].split("; ").length : 0), 0);
    const libro = crearLibroProfesional();

    agregarHojaProfesional(libro, "Resumen", {
      title: "Planilla inteligente · AquaChile",
      subtitle: "Sugerencias locales con evidencia literal y revisión humana",
      headers: ["Indicador", "Valor"],
      rows: [
        ["Candidatos", candidatos.length],
        ["Habilidades sugeridas", habilidadesTotal],
        ["Experiencias sugeridas", experienciasTotal],
        ["Posibles duplicados", paresDuplicados.length],
        ["Revisados y confirmados", candidatos.filter((candidato) => (estadosRevision[candidato.id] || "pendiente") === "confirmado").length],
        ["Generado el", new Date().toLocaleString("es-CL")],
      ],
      footnote: "La IA no toma decisiones de contratación. Las evidencias se muestran literalmente y cada fila requiere revisión humana.",
      freezeFirstColumn: false,
    });
    agregarHojaProfesional(libro, "Planilla inteligente", {
      title: "Planilla inteligente de candidatos",
      subtitle: "Habilidades, experiencia, cargos relacionados y revisión",
      headers: [
        "Nombre", "Correo", "Teléfono", "Cargo registrado", "Familia de cargo", "Habilidades sugeridas",
        "Experiencia sugerida", "Cargos relacionados", "Estado de revisión", "Advertencias de revisión",
      ],
      rows: filas.map((fila) => [
        fila.Nombre, fila.Correo, fila["Teléfono"], fila["Cargo registrado"], fila["Familia de cargo"], fila["Habilidades sugeridas"],
        fila["Experiencia sugerida"], fila["Cargos relacionados"], fila["Estado de revisión"], fila["Advertencias de revisión"],
      ]),
      metadata: [["Registros", candidatos.length]],
      footnote: "La evidencia literal se detalla en la hoja “Evidencias”. Los posibles duplicados no se fusionan automáticamente.",
    });
    agregarHojaProfesional(libro, "Evidencias", {
      title: "Evidencias verificables",
      subtitle: "Citas literales de perfil, educación, habilidades y cargos",
      headers: ["Candidato", "Sección", "Evidencia original"],
      rows: evidencias,
      metadata: [["Registros con evidencia", evidencias.length]],
      footnote: "Cada cita aparece textualmente en los datos registrados; no se han inventado experiencias ni atributos.",
    });
    agregarHojaProfesional(libro, "Posibles duplicados", {
      title: "Posibles duplicados",
      subtitle: "Solo coincidencias explícitas; revisión humana obligatoria",
      headers: ["Candidato A", "Candidato B", "Prioridad", "Motivos", "Acción recomendada"],
      rows: paresDuplicados,
      metadata: [["Pares detectados", paresDuplicados.length]],
      footnote: "No se ha fusionado ni eliminado ningún registro.",
    });

    guardarExcelProfesional(libro, `Planilla_Inteligente_Candidatos_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const sugerenciasPorId = new Map((analisis || []).map((perfil) => [perfil.candidatoId, perfil]));
  const duplicadosPorId = new Map(candidatos.map((candidato) => [candidato.id, []]));
  const candidatoPorId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));
  for (const par of duplicados) {
    if (duplicadosPorId.has(par.candidatoA)) duplicadosPorId.get(par.candidatoA).push({ ...par, otroId: par.candidatoB });
    if (duplicadosPorId.has(par.candidatoB)) duplicadosPorId.get(par.candidatoB).push({ ...par, otroId: par.candidatoA });
  }

  return (
    <div className="container mt-4 pb-4 planilla-inteligente">
      <PageHeader
        icon="bi-file-earmark-spreadsheet-fill"
        eyebrow="Análisis y apoyo"
        title="Planilla inteligente"
        description="Revisa sugerencias profesionales con evidencia y expórtalas a Excel."
        actions={(
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={exportarExcel} disabled={!analisis || candidatos.length === 0}>
              <i className="bi bi-download me-1"></i>Descargar Excel
            </button>
            <button type="button" className="btn btn-primary" onClick={analizarCandidatos} disabled={analizando || candidatos.length === 0}>
              <i className={`bi ${analizando ? "bi-arrow-repeat" : "bi-stars"} me-1`}></i>
              {analizando ? faseAnalisis === "duplicados" ? "Revisando duplicados..." : "Analizando perfiles..." : analisis ? "Actualizar análisis" : "Generar planilla"}
            </button>
          </>
        )}
      />

      <div className="alert alert-info" role="note">
        <strong>Sugerencias locales; la revisión humana es necesaria.</strong>{" "}
        Las evidencias aparecen literalmente en los datos registrados. El análisis usa perfil
        profesional, educación y habilidades; no lee CV adjuntos ni requiere Ollama. Los estados
        de revisión se guardan en este navegador.
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {candidatos.length === 0 ? (
        <div className="estado-vacio">
          <i className="bi bi-people"></i>
          <h3>No hay candidatos para analizar.</h3>
          <p>Registra candidatos antes de generar la planilla.</p>
        </div>
      ) : !analisis ? (
        <div className="alert alert-secondary">
          Analiza los perfiles para generar habilidades, experiencia, cargos relacionados y alertas de duplicados.
        </div>
      ) : (
        <div className="planilla-candidatos">
          {candidatos.map((candidato) => {
            const perfil = sugerenciasPorId.get(candidato.id);
            const posiblesDuplicados = duplicadosPorId.get(candidato.id) || [];
            const estadoRevision = estadosRevision[candidato.id] || "pendiente";
            const etiquetaRevision = obtenerEtiquetaRevision(estadoRevision);
            return (
              <article className="planilla-candidato-card" key={candidato.id}>
                <header className="planilla-candidato-card__cabecera">
                  <div className="planilla-candidato-card__identidad">
                    <span className="planilla-candidato-card__avatar" aria-hidden="true">
                      {obtenerIniciales(candidato.nombre)}
                    </span>
                    <div className="planilla-candidato-card__datos">
                      <h3>{candidato.nombre}</h3>
                      <p>
                        {[candidato.cargoPostulado || "Cargo no indicado", candidato.familiaCargo]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>

                  <div className="planilla-revision">
                    <label className="planilla-revision__titulo" htmlFor={`revision-${candidato.id}`}>
                      Revisión humana
                    </label>
                    <span className={`planilla-revision__estado ${etiquetaRevision.clase}`}>
                      {etiquetaRevision.texto}
                    </span>
                    <select
                      id={`revision-${candidato.id}`}
                      className="form-select"
                      value={estadoRevision}
                      onChange={(evento) => actualizarEstado(candidato.id, evento.target.value)}
                    >
                      {Object.entries(ESTADOS_REVISION).map(([valor, etiqueta]) => (
                        <option value={valor} key={valor}>{etiqueta}</option>
                      ))}
                    </select>
                  </div>
                </header>

                {perfil?.advertencias?.length > 0 && (
                  <div className="planilla-advertencias" role="note">
                    {perfil.advertencias.map((advertencia) => (
                      <p key={advertencia}>
                        <i className="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>
                        {advertencia}
                      </p>
                    ))}
                  </div>
                )}

                <div className="row g-3 planilla-candidato-card__sugerencias">
                  <section className="col-lg-4">
                    <div className="planilla-sugerencia">
                      <h4><i className="bi bi-stars me-2" aria-hidden="true"></i>Habilidades sugeridas</h4>
                      {perfil?.habilidades?.length ? (
                        <div className="planilla-habilidades">
                          {perfil.habilidades.map((habilidad, indice) => (
                            <span
                              className="planilla-habilidad"
                              key={`${habilidad.nombre}-${indice}`}
                              title={`Evidencia: “${habilidad.evidencia}”`}
                              aria-label={`${habilidad.nombre}. Evidencia: ${habilidad.evidencia}`}
                            >
                              <i className="bi bi-patch-check me-1" aria-hidden="true"></i>
                              {habilidad.nombre}
                            </span>
                          ))}
                        </div>
                      ) : <p className="planilla-sugerencia__vacia">Sin sugerencias</p>}
                    </div>
                  </section>

                  <section className="col-lg-4">
                    <div className="planilla-sugerencia">
                      <h4><i className="bi bi-briefcase me-2" aria-hidden="true"></i>Experiencia sugerida</h4>
                      {perfil?.experiencia?.length ? (
                        <ul className="planilla-experiencias">
                          {perfil.experiencia.map((experiencia, indice) => (
                            <li key={`${experiencia.descripcion}-${indice}`}>
                              <span>{experiencia.descripcion}</span>
                              {experiencia.evidencia && (
                                <em>“{experiencia.evidencia}”</em>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : <p className="planilla-sugerencia__vacia">Sin sugerencias</p>}
                    </div>
                  </section>

                  <section className="col-lg-4">
                    <div className="planilla-sugerencia">
                      <h4><i className="bi bi-diagram-3 me-2" aria-hidden="true"></i>Cargos relacionados</h4>
                      {perfil?.cargosRelacionados?.length ? (
                        <div className="planilla-cargos">
                          {perfil.cargosRelacionados.map((cargo, indice) => (
                            <span
                              className="planilla-cargo"
                              key={`${cargo.cargo}-${indice}`}
                              title={[cargo.motivo, cargo.evidencia && `Evidencia: “${cargo.evidencia}”`]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {cargo.cargo}
                            </span>
                          ))}
                        </div>
                      ) : <p className="planilla-sugerencia__vacia">Sin sugerencias</p>}
                    </div>
                  </section>
                </div>

                {posiblesDuplicados.length > 0 && (
                  <div className="planilla-duplicados">
                    {posiblesDuplicados.map((par) => {
                      const otro = candidatoPorId.get(par.otroId);
                      const nivelAlto = par.nivel === "alta";
                      return (
                        <details
                          className={`planilla-duplicado planilla-duplicado--${nivelAlto ? "alta" : "media"}`}
                          key={`${par.otroId}-${par.nivel}`}
                        >
                          <summary>
                            <i className="bi bi-exclamation-triangle-fill me-2" aria-hidden="true"></i>
                            Posible duplicado · Prioridad {nivelAlto ? "alta" : "media"} · con {otro?.nombre || "Candidato"}
                          </summary>
                          <p className="mb-0 mt-2">
                            {(par.motivos || []).length ? par.motivos.join("; ") : "Revisa manualmente los datos coincidentes."}
                          </p>
                          <p className="mb-0 mt-2 small">
                            {obtenerSugerenciaDuplicado(par.motivos)}
                          </p>
                        </details>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default PlanillaInteligente;
