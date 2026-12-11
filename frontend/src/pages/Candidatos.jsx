import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { TextoSano } from "../components/TextoSano";
import PageHeader from "../components/PageHeader";
import { apiFetch } from "../services/api";
import {
  agregarHojaProfesional,
  crearLibroProfesional,
  excelProfesionalABuffer,
} from "../utils/excel";
import { esRutValido, esTelefonoChileValido } from "../utils/validaciones";

function obtenerIniciales(nombre = "") {
  return nombre.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join("").toUpperCase() || "?";
}

const CAMPOS_COMPLETO = [
  ["nombre", "nombre"],
  ["correo", "correo"],
  ["telefono", "teléfono"],
  ["cargoPostulado", "cargo"],
  ["familiaCargo", "familia"],
  ["perfilProfesional", "perfil"],
  ["educacion", "educación"],
  ["habilidades", "habilidades"],
];

function camposFaltantes(candidato) {
  return CAMPOS_COMPLETO
    .filter(([campo]) => !String(candidato[campo] || "").trim())
    .map(([, etiqueta]) => etiqueta);
}

function esPerfilCompleto(candidato) {
  return camposFaltantes(candidato).length === 0;
}

function Candidatos() {
  const { candidatos, agregarCandidato, editarCandidato, eliminarCandidato, recargarDatos, guardando } = useData();
  const { permisos } = useAuth();
  const { mostrarToast } = useToast();

  const [mostrarForm, setMostrarForm] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [soloCompletos, setSoloCompletos] = useState(true);
  const [eliminandoId, setEliminandoId] = useState(null);
  const [archivosCv, setArchivosCv] = useState([]);
  const [subiendoCvId, setSubiendoCvId] = useState(null);
  const [generandoCvId, setGenerandoCvId] = useState(null);
  const [eliminandoCvId, setEliminandoCvId] = useState(null);
  const [analizandoCvId, setAnalizandoCvId] = useState(null);
  const [analisisCv, setAnalisisCv] = useState(null);
  const [subiendoReporte, setSubiendoReporte] = useState(false);
  const [buscandoDuplicados, setBuscandoDuplicados] = useState(false);
  const [duplicados, setDuplicados] = useState(null);
  const [errorDuplicados, setErrorDuplicados] = useState("");
  const [generandoEntrevistaId, setGenerandoEntrevistaId] = useState(null);
  const [guiaEntrevista, setGuiaEntrevista] = useState(null);

  const formVacio = {
    nombre: "",
    correo: "",
    telefono: "",
    rut: "",
    cargoPostulado: "",
    familiaCargo: "",
    perfilProfesional: "",
    educacion: "",
    habilidades: "",
  };
  const [form, setForm] = useState(formVacio);
  const [errores, setErrores] = useState({});

  useEffect(() => {
    if (!permisos.candidatos) return undefined;
    let vigente = true;
    apiFetch("/archivos/cvs")
      .then(async (response) => {
        const data = await response.safeJson();
        if (!response.ok) throw new Error(data.error || "No se pudieron cargar los CV.");
        if (vigente) setArchivosCv(data);
      })
      .catch((error) => {
        if (vigente) mostrarToast(error.message, "error");
      });
    return () => { vigente = false; };
  }, [permisos.candidatos, mostrarToast]);

  const familiasCargo = ["Profesional A", "Profesional B", "Operario Calificado", "Supervisor B", "Jefatura"];

  const manejarCambio = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const validar = () => {
    const nuevosErrores = {};
    if (!form.nombre.trim()) nuevosErrores.nombre = "El nombre es obligatorio";
    if (!form.correo.trim()) {
      nuevosErrores.correo = "El correo es obligatorio";
    } else if (!/\S+@\S+\.\S+/.test(form.correo)) {
      nuevosErrores.correo = "El correo no tiene un formato válido";
    }
    if (form.rut && !esRutValido(form.rut)) {
      nuevosErrores.rut = "El RUT no tiene un formato válido (ej: 12345678-5)";
    }
    if (form.telefono && !esTelefonoChileValido(form.telefono)) {
      nuevosErrores.telefono = "El teléfono debe tener formato +56 (ej: +56 9 1234 5678)";
    }
    if (!form.cargoPostulado.trim()) nuevosErrores.cargoPostulado = "El cargo es obligatorio";
    if (!form.familiaCargo) nuevosErrores.familiaCargo = "Selecciona una familia de cargo";
    return nuevosErrores;
  };

  const manejarEnvio = async (e) => {
    e.preventDefault();

    const nuevosErrores = validar();
    if (Object.keys(nuevosErrores).length > 0) {
      setErrores(nuevosErrores);
      return;
    }

    setEnviando(true);

    try {
      if (editandoId) {
        await editarCandidato(editandoId, form);
        mostrarToast("Candidato actualizado correctamente", "success");
      } else {
        await agregarCandidato(form);
        mostrarToast("Candidato creado correctamente", "success");
      }

      cerrarFormulario();
    } catch (error) {
      console.error("Error al guardar candidato:", error);
      // Mostrar mensaje detallado para facilitar depuración
      mostrarToast(`Error al guardar: ${error.message}`, "error");
    } finally {
      setEnviando(false);
    }
  };

  const empezarEdicion = (candidato) => {
    setForm({
      nombre: candidato.nombre,
      correo: candidato.correo,
      telefono: candidato.telefono || "",
      rut: candidato.rut || "",
      cargoPostulado: candidato.cargoPostulado || "",
      familiaCargo: candidato.familiaCargo || "",
      perfilProfesional: candidato.perfilProfesional || "",
      educacion: candidato.educacion || "",
      habilidades: candidato.habilidades || "",
    });
    setEditandoId(candidato.id);
    setMostrarForm(true);
  };

  const cerrarFormulario = () => {
    setForm(formVacio);
    setErrores({});
    setEditandoId(null);
    setMostrarForm(false);
  };

  const confirmarEliminar = async (id, nombre) => {
    const seguro = window.confirm(
      `¿Estás seguro de que deseas eliminar al candidato "${nombre}"?\n\nEsta acción no se puede deshacer si el candidato tiene solicitudes asociadas. También se eliminarán sus CV de Google Drive.`
    );
    if (!seguro) return;

    setEliminandoId(id);
    try {
      await eliminarCandidato(id);
      mostrarToast("Candidato eliminado correctamente", "success");
    } catch (error) {
      console.error("Error eliminando candidato:", error);
      mostrarToast(`Error al eliminar: ${error.message}`, "error");
    } finally {
      setEliminandoId(null);
    }
  };

  const subirCv = async (candidatoId, evento) => {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;

    const extension = archivo.name.split(".").pop()?.toLowerCase();
    const tiposPorExtension = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    const tipoContenido = tiposPorExtension[extension];
    if (!tipoContenido || (archivo.type && archivo.type !== tipoContenido)) {
      mostrarToast("El CV debe ser un archivo PDF, DOC o DOCX.", "error");
      evento.target.value = "";
      return;
    }
    if (archivo.size > 10 * 1024 * 1024) {
      mostrarToast("El CV no puede superar los 10 MB.", "error");
      evento.target.value = "";
      return;
    }

    setSubiendoCvId(candidatoId);
    try {
      const response = await apiFetch(`/archivos/candidatos/${candidatoId}/cv`, {
        method: "POST",
        headers: { "Content-Type": tipoContenido },
        body: archivo,
      });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || "No se pudo subir el CV.");
      setArchivosCv((prev) => [data, ...prev]);
      mostrarToast("CV guardado en Google Drive.", "success");
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setSubiendoCvId(null);
      evento.target.value = "";
    }
  };

  const analizarCv = async (candidatoId, archivo) => {
    setAnalizandoCvId(archivo.id);
    setAnalisisCv(null);
    try {
      const response = await apiFetch("/ia/analizar-cv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidatoId, archivoId: archivo.id }),
      });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || "No se pudo analizar el CV.");
      setAnalisisCv({ candidatoId, archivoId: archivo.id, ...data });
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setAnalizandoCvId(null);
    }
  };

  const revisarSugerenciasCv = (candidato, sugerencias) => {
    const textoActual = [candidato.perfilProfesional, candidato.educacion, candidato.habilidades]
      .some((texto) => String(texto || "").trim());
    if (
      (mostrarForm || textoActual) &&
      !window.confirm(
        "Se abrirá el formulario del candidato con las propuestas de IA. Revisa las citas y los campos antes de guardar; los cambios no se guardan automáticamente. ¿Continuar?"
      )
    ) {
      return;
    }

    setForm({
      nombre: candidato.nombre,
      correo: candidato.correo,
      telefono: candidato.telefono || "",
      cargoPostulado: candidato.cargoPostulado || "",
      familiaCargo: candidato.familiaCargo || "",
      perfilProfesional: sugerencias.perfilProfesional.texto || candidato.perfilProfesional || "",
      educacion: sugerencias.educacion.texto || candidato.educacion || "",
      habilidades: sugerencias.habilidades.texto || candidato.habilidades || "",
    });
    setErrores({});
    setEditandoId(candidato.id);
    setMostrarForm(true);
  };

  const generarCv = async (candidato) => {
    if (!candidato.perfilProfesional && !candidato.educacion && !candidato.habilidades) {
      mostrarToast("Completa el perfil, la educación o las habilidades al editar el candidato antes de generar el CV.", "error");
      return;
    }
    const confirmado = window.confirm(
      `Se generará un CV Word con los datos de ${candidato.nombre} y se guardará en su carpeta personal de Google Drive. Confirma que tienes autorización para almacenar estos datos personales.`
    );
    if (!confirmado) return;

    setGenerandoCvId(candidato.id);
    try {
      const response = await apiFetch(`/archivos/candidatos/${candidato.id}/generar-cv`, {
        method: "POST",
      });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || "No se pudo generar el CV.");
      setArchivosCv((prev) => {
        const sinDuplicado = prev.filter((archivo) => archivo.drive_item_id !== data.drive_item_id);
        return [data, ...sinDuplicado];
      });
      mostrarToast("CV Word generado y guardado en la carpeta del candidato en Google Drive.", "success");
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setGenerandoCvId(null);
    }
  };

  const eliminarCv = async (archivo) => {
    const esGoogleDrive = archivo.storage_provider === "google_drive";
    const mensajeConfirmacion = esGoogleDrive
      ? `¿Eliminar "${archivo.nombre_archivo}" de Google Drive?`
      : `Primero elimina "${archivo.nombre_archivo}" directamente en OneDrive. ¿Ya lo hiciste y quieres quitar su referencia de la aplicación?`;
    if (!window.confirm(mensajeConfirmacion)) return;
    setEliminandoCvId(archivo.id);
    try {
      const endpoint = esGoogleDrive
        ? `/archivos/cvs/${archivo.id}`
        : `/archivos/cvs/${archivo.id}/referencia`;
      const response = await apiFetch(endpoint, { method: "DELETE" });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || "No se pudo eliminar el CV.");
      setArchivosCv((prev) => prev.filter((item) => item.id !== archivo.id));
      mostrarToast(
        esGoogleDrive ? "CV eliminado de Google Drive." : "Referencia antigua eliminada.",
        "success"
      );
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setEliminandoCvId(null);
    }
  };

  const guardarReporteEnGoogleDrive = async () => {
    const confirmado = window.confirm(
      "El Excel contiene nombres, correos, teléfonos y cargos de candidatos. Confirma que la carpeta institucional de Google Drive tiene acceso restringido antes de subirlo."
    );
    if (!confirmado) return;

    setSubiendoReporte(true);
    try {
      const datos = candidatos.map((c) => ({
        Nombre: c.nombre,
        Correo: c.correo,
        Teléfono: c.telefono || "",
        Cargo: c.cargoPostulado,
        "Familia de cargo": c.familiaCargo,
      }));
      const libro = crearLibroProfesional();
      const encabezados = ["Nombre", "Correo", "Teléfono", "Cargo", "Familia de cargo"];
      const claves = ["Nombre", "Correo", "Teléfono", "Cargo", "Familia de cargo"];
      agregarHojaProfesional(libro, "Candidatos", {
        title: "Candidatos registrados",
        subtitle: "Reporte profesional · SGP Psicolaboral · AquaChile",
        headers: encabezados,
        rows: datos.map((fila) => claves.map((clave) => fila[clave] ?? "")),
        metadata: [["Registros", datos.length]],
        footnote: "Datos personales: conservar en ubicaciones con acceso restringido. Revisar precisión y vigencia antes de compartir.",
      });
      const fecha = new Date().toISOString().slice(0, 10);
      const nombre = `Candidatos_AquaChile_${fecha}.xlsx`;
      const contenido = excelProfesionalABuffer(libro);
      const response = await apiFetch("/archivos/reportes/candidatos", {
        method: "POST",
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "X-Report-Name": nombre,
        },
        body: contenido,
      });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || "No se pudo subir el reporte.");
      mostrarToast(`Reporte ${data.nombre} guardado en Google Drive.`, "success");
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setSubiendoReporte(false);
    }
  };

  const revisarDuplicados = async () => {
    setBuscandoDuplicados(true);
    setErrorDuplicados("");
    try {
      const response = await apiFetch("/ia/posibles-duplicados", { method: "POST" });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || data.mensaje || "No se pudieron revisar los duplicados.");
      setDuplicados(data.pares);
    } catch (error) {
      setErrorDuplicados(error.message || "No se pudieron revisar posibles duplicados.");
    } finally {
      setBuscandoDuplicados(false);
    }
  };

  const generarGuiaEntrevista = async (candidato) => {
    setGenerandoEntrevistaId(candidato.id);
    setGuiaEntrevista(null);
    try {
      const response = await apiFetch(`/ia/entrevista-candidatos/${candidato.id}`, { method: "POST" });
      const data = await response.safeJson();
      if (!response.ok) throw new Error(data.error || "No se pudo preparar la guía de entrevista.");
      setGuiaEntrevista({ candidatoId: candidato.id, secciones: data.secciones || [] });
    } catch (error) {
      mostrarToast(error.message, "error");
    } finally {
      setGenerandoEntrevistaId(null);
    }
  };

  const candidatoPorId = new Map(candidatos.map((candidato) => [candidato.id, candidato]));

  const candidatosFiltrados = candidatos.filter((c) => {
    const texto = busqueda.toLowerCase();
    const coincideBusqueda =
      c.nombre.toLowerCase().includes(texto) ||
      (c.correo || "").toLowerCase().includes(texto) ||
      (c.cargoPostulado || "").toLowerCase().includes(texto);
    return coincideBusqueda && (!soloCompletos || esPerfilCompleto(c));
  });

  return (
    <div className="container mt-4">
      <PageHeader
        icon="bi-people-fill"
        eyebrow="Gestión de talento"
        title="Candidatos"
        description="Registra perfiles y centraliza sus datos, CV y evaluaciones."
        actions={(
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={() => recargarDatos && recargarDatos()}>
              <i className="bi bi-arrow-clockwise me-1"></i>Actualizar
            </button>
            {permisos.candidatos && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={guardando}
                onClick={() => (mostrarForm ? cerrarFormulario() : setMostrarForm(true))}
              >
                <i className={`bi ${mostrarForm ? "bi-x-lg" : "bi-person-plus"} me-1`}></i>
                {mostrarForm ? "Cerrar formulario" : "Nuevo candidato"}
              </button>
            )}
          </>
        )}
      />

      {permisos.candidatos && candidatos.length > 0 && (
        <details className="tool-panel">
          <summary><span><i className="bi bi-sliders me-2"></i>Herramientas de datos y revisión</span><span className="badge text-bg-light">Opcional</span></summary>
          <div className="tool-panel__content">
            <div className="tool-panel__actions">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={buscandoDuplicados || candidatos.length < 2}
                onClick={revisarDuplicados}
                title={candidatos.length < 2 ? "Se necesitan al menos dos candidatos." : "Buscar posibles registros repetidos con revisión local"}
              >
                <i className={`bi ${buscandoDuplicados ? "bi-arrow-repeat" : "bi-person-exclamation"} me-1`}></i>
                {buscandoDuplicados ? "Revisando..." : "Revisar duplicados"}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={subiendoReporte || candidatos.length === 0}
                onClick={guardarReporteEnGoogleDrive}
              >
                <i className="bi bi-cloud-arrow-up me-1"></i>
                {subiendoReporte ? "Subiendo..." : "Guardar Excel en Drive"}
              </button>
            </div>
            <p className="tool-panel__hint"><i className="bi bi-shield-check me-1"></i>La revisión local solo sugiere coincidencias. Nunca combina ni modifica registros automáticamente.</p>
          </div>
        </details>
      )}

      {/* Formulario dentro de card */}
      {mostrarForm && (
        <div className="form-card">
          <form onSubmit={manejarEnvio} noValidate>
            <h6>
              <i className="bi bi-person-plus-fill me-2"></i>
              {editandoId ? "Editando candidato" : "Nuevo candidato"}
            </h6>

            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label">Nombre completo</label>
                <input
                  type="text"
                  name="nombre"
                  className={`form-control ${errores.nombre ? "is-invalid" : ""}`}
                  placeholder="Ej: Juan Pérez"
                  value={form.nombre}
                  onChange={manejarCambio}
                  autoFocus
                />
                {errores.nombre && <div className="invalid-feedback">{errores.nombre}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">Correo electrónico</label>
                <input
                  type="email"
                  name="correo"
                  className={`form-control ${errores.correo ? "is-invalid" : ""}`}
                  placeholder="Ej: juan@empresa.cl"
                  value={form.correo}
                  onChange={manejarCambio}
                />
                {errores.correo && <div className="invalid-feedback">{errores.correo}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">Teléfono</label>
                <input
                  type="text"
                  name="telefono"
                  className={`form-control ${errores.telefono ? "is-invalid" : ""}`}
                  placeholder="+56 9 1234 5678"
                  value={form.telefono}
                  onChange={manejarCambio}
                />
                {errores.telefono && <div className="invalid-feedback">{errores.telefono}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">RUT (opcional)</label>
                <input
                  type="text"
                  name="rut"
                  className={`form-control ${errores.rut ? "is-invalid" : ""}`}
                  placeholder="Ej: 12345678-5"
                  value={form.rut}
                  onChange={manejarCambio}
                />
                {errores.rut && <div className="invalid-feedback">{errores.rut}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">Cargo al que postula</label>
                <input
                  type="text"
                  name="cargoPostulado"
                  className={`form-control ${errores.cargoPostulado ? "is-invalid" : ""}`}
                  placeholder="Ej: Analista de datos"
                  value={form.cargoPostulado}
                  onChange={manejarCambio}
                />
                {errores.cargoPostulado && <div className="invalid-feedback">{errores.cargoPostulado}</div>}
              </div>

              <div className="col-md-6">
                <label className="form-label">Familia de cargo</label>
                <select
                  name="familiaCargo"
                  className={`form-select ${errores.familiaCargo ? "is-invalid" : ""}`}
                  value={form.familiaCargo}
                  onChange={manejarCambio}
                >
                  <option value="">Selecciona una opción</option>
                  {familiasCargo.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                {errores.familiaCargo && <div className="invalid-feedback">{errores.familiaCargo}</div>}
              </div>

              <div className="col-12">
                <label className="form-label">Perfil profesional</label>
                <textarea
                  name="perfilProfesional"
                  className="form-control"
                  rows="3"
                  maxLength="2000"
                  placeholder="Resumen profesional proporcionado por el candidato"
                  value={form.perfilProfesional}
                  onChange={manejarCambio}
                />
              </div>

              <div className="col-12">
                <label className="form-label">Educación y certificaciones</label>
                <textarea
                  name="educacion"
                  className="form-control"
                  rows="3"
                  maxLength="4000"
                  placeholder="Institución, título, certificaciones y años si corresponde"
                  value={form.educacion}
                  onChange={manejarCambio}
                />
              </div>

              <div className="col-12">
                <label className="form-label">Habilidades</label>
                <textarea
                  name="habilidades"
                  className="form-control"
                  rows="3"
                  maxLength="3000"
                  placeholder="Habilidades técnicas y profesionales"
                  value={form.habilidades}
                  onChange={manejarCambio}
                />
              </div>
            </div>

            <div className="d-flex gap-2 mt-4 pt-3 border-top">
              <button
                type="submit"
                className="btn-guardar-candidato flex-fill"
                disabled={enviando || guardando}
              >
                {enviando ? "Guardando..." : editandoId ? "Guardar cambios" : "Guardar candidato"}
              </button>
              <button
                type="button"
                className="btn-cancelar-form"
                onClick={cerrarFormulario}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="busqueda-card">
        <div className="input-group">
          <span className="input-group-text bg-white border-end-0">
            <i className="bi bi-search text-muted"></i>
          </span>
          <input
            type="search"
            className="form-control border-start-0"
            aria-label="Buscar candidatos"
            placeholder="Buscar por nombre, correo o cargo..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <div className="form-check">
          <input
            id="solo-completos"
            type="checkbox"
            className="form-check-input"
            checked={soloCompletos}
            onChange={(e) => setSoloCompletos(e.target.checked)}
          />
          <label className="form-check-label" htmlFor="solo-completos">Solo perfiles completos</label>
        </div>
        <span className="search-results-count">{candidatosFiltrados.length} de {candidatos.length} {candidatos.length === 1 ? "candidato" : "candidatos"}</span>
      </div>

      {errorDuplicados && <div className="alert alert-danger" role="alert">{errorDuplicados}</div>}
      {duplicados && (
        <section className="duplicados-panel mb-4" aria-labelledby="titulo-duplicados">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h3 id="titulo-duplicados" className="h5 mb-1">
                <i className="bi bi-person-exclamation me-2"></i>Posibles candidatos duplicados
              </h3>
              <p className="small text-muted mb-0">
                Revisión local de nombre, correo y teléfono, sin exigir similitud profesional por sí sola.
                Los datos se procesan en este equipo. Son sugerencias: confirma manualmente antes de corregir registros.
              </p>
            </div>
            <button type="button" className="btn-close" aria-label="Cerrar resultados" onClick={() => setDuplicados(null)}></button>
          </div>

          {duplicados.length === 0 ? (
            <div className="alert alert-success mb-0">No se encontraron pares con similitud suficiente en los datos revisados.</div>
          ) : (
            <div className="row g-3">
              {duplicados.map((par, indice) => {
                const candidatoA = candidatoPorId.get(par.candidatoA);
                const candidatoB = candidatoPorId.get(par.candidatoB);
                if (!candidatoA || !candidatoB) return null;
                return (
                  <div className="col-12" key={`${par.candidatoA}-${par.candidatoB}-${indice}`}>
                    <article className="duplicados-par">
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                        <span className={`badge ${par.nivel === "alta" ? "text-bg-danger" : "text-bg-warning"}`}>
                          Similitud {par.nivel}
                        </span>
                        <span className="small text-muted">Posible coincidencia; requiere revisión humana</span>
                      </div>
                      <div className="row g-3">
                        {[candidatoA, candidatoB].map((candidato) => (
                          <div className="col-md-6" key={candidato.id}>
                            <div className="duplicados-candidato">
                              <h4 className="h6 mb-2"><TextoSano valor={candidato.nombre} /></h4>
                              <div className="small text-muted">{candidato.correo || "Sin correo"}</div>
                              <div className="small text-muted">{candidato.telefono || "Sin teléfono"}</div>
                              <div className="small mt-1">
                                {[candidato.cargoPostulado, candidato.familiaCargo].filter(Boolean).join(" · ") || "Cargo no indicado"}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      {par.motivos.length > 0 && (
                        <ul className="small mt-3 mb-0">
                          {par.motivos.map((motivo, motivoIndice) => <li key={`${motivo}-${motivoIndice}`}>{motivo}</li>)}
                        </ul>
                      )}
                    </article>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Lista de candidatos como tarjetas */}
      {candidatosFiltrados.length === 0 ? (
        <div className="estado-vacio">
          <i className="bi bi-inbox"></i>
          <h3>{candidatos.length === 0 ? "Aún no hay candidatos registrados." : soloCompletos ? "Ningún perfil completo coincide con la búsqueda." : "Ningún candidato coincide con la búsqueda."}</h3>
          {candidatos.length === 0 && permisos.candidatos && (
            <p className="mt-2 text-muted">Usa el botón <strong>“Nuevo candidato”</strong> para agregar uno.</p>
          )}
        </div>
      ) : (
        <div className="row g-3">
          {candidatosFiltrados.map((c) => (
            <div className="col-md-6 col-xl-4" key={c.id}>
              <div className="candidato-card">
                <div className="acciones-card">
                  {permisos.candidatos && (
                    <>
                      <Link
                      className="btn-accion-sm btn-editar-sm"
                      to={`/candidatos/${c.id}`}
                      title="Ver expediente 360"
                      aria-label={`Ver expediente de ${c.nombre}`}
                    >
                      <i className="bi bi-person-vcard-fill"></i>
                    </Link>
                    <button
                        className="btn-accion-sm btn-editar-sm"
                        onClick={() => empezarEdicion(c)}
                        title="Editar candidato"
                        aria-label={`Editar candidato ${c.nombre}`}
                      >
                        <i className="bi bi-pencil-fill"></i>
                      </button>
                      <button
                        className="btn-accion-sm btn-eliminar-sm"
                        onClick={() => confirmarEliminar(c.id, c.nombre)}
                        disabled={eliminandoId === c.id}
                        title={eliminandoId === c.id ? "Eliminando..." : "Eliminar candidato"}
                        aria-label={`Eliminar candidato ${c.nombre}`}
                      >
                        {eliminandoId === c.id ? (
                          <i className="bi bi-arrow-repeat" style={{ animation: "spin 1s linear infinite" }}></i>
                        ) : (
                          <i className="bi bi-trash-fill"></i>
                        )}
                      </button>
                    </>
                  )}
                </div>

                <div className="candidato-card__top">
                  <span className="candidato-card__avatar" aria-hidden="true">{obtenerIniciales(c.nombre)}</span>
                  <div>
                    <h5><TextoSano valor={c.nombre} /></h5>
                    <span className="candidato-card__role">{c.cargoPostulado || "Cargo no indicado"}</span>
                  </div>
                </div>

                <div className="candidato-card__contact">
                  <div className="candidato-detalle">
                    <i className="bi bi-envelope"></i>
                    <span>{c.correo}</span>
                  </div>
                  <div className="candidato-detalle">
                    <i className="bi bi-telephone"></i>
                    <span>{c.telefono || "Teléfono no registrado"}</span>
                  </div>
                </div>

                <span className="familia-chip">
                  <i className="bi bi-briefcase me-1"></i>{c.familiaCargo || "Sin familia de cargo"}
                </span>
                {(() => {
                  const faltantes = camposFaltantes(c);
                  return faltantes.length === 0 ? (
                    <span className="badge text-bg-success ms-2">Completo</span>
                  ) : (
                    <span className="badge text-bg-warning ms-2" title={`Faltan: ${faltantes.join(", ")}`}>
                      Incompleto · faltan {faltantes.join(", ")}
                    </span>
                  );
                })()}

                {permisos.candidatos && (
                  <details className="candidato-herramientas">
                    <summary>Documentos y herramientas IA</summary>
                    <div className="candidato-herramientas__content">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary me-2 mb-2"
                      disabled={generandoEntrevistaId === c.id}
                      onClick={() => generarGuiaEntrevista(c)}
                    >
                      <i className="bi bi-chat-square-text me-1"></i>
                      {generandoEntrevistaId === c.id ? "Preparando entrevista..." : "Generar entrevista con IA"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-success me-2"
                      disabled={generandoCvId === c.id}
                      onClick={() => generarCv(c)}
                    >
                      <i className="bi bi-file-earmark-word me-1"></i>
                      {generandoCvId === c.id ? "Generando..." : "Generar CV Word"}
                    </button>
                    <label className={`btn btn-sm btn-outline-primary ${subiendoCvId === c.id ? "disabled" : ""}`}>
                      <i className="bi bi-file-earmark-arrow-up me-1"></i>
                      {subiendoCvId === c.id ? "Subiendo CV..." : "Subir CV"}
                      <input
                        type="file"
                        className="visually-hidden"
                        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        disabled={subiendoCvId === c.id}
                        onChange={(evento) => subirCv(c.id, evento)}
                      />
                    </label>
                    {archivosCv
                      .filter((archivo) => archivo.candidato_id === c.id)
                      .map((archivo) => (
                        <div key={archivo.id} className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-2 small">
                          <a href={archivo.web_url} target="_blank" rel="noreferrer" className="text-truncate">
                            <i className="bi bi-file-earmark-person me-1"></i>{archivo.nombre_archivo}
                          </a>
                          {archivo.storage_provider !== "google_drive" && (
                            <span className="text-muted flex-shrink-0">OneDrive (anterior)</span>
                          )}
                          {archivo.storage_provider === "google_drive" && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary flex-shrink-0"
                              title={archivo.tipo_contenido === "application/msword"
                                ? "Convierte el archivo DOC a PDF o DOCX para analizarlo"
                                : "Extraer propuestas profesionales con IA local"}
                              disabled={
                                analizandoCvId === archivo.id ||
                                ![
                                  "application/pdf",
                                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                                ].includes(archivo.tipo_contenido)
                              }
                              onClick={() => analizarCv(c.id, archivo)}
                            >
                              {analizandoCvId === archivo.id ? "Analizando..." : "Analizar con IA"}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger flex-shrink-0"
                            title={archivo.storage_provider === "google_drive" ? "Eliminar CV de Google Drive" : "Quitar referencia después de eliminarlo de OneDrive"}
                            disabled={eliminandoCvId === archivo.id}
                            onClick={() => eliminarCv(archivo)}
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                          {analisisCv?.archivoId === archivo.id && (
                            <section className="w-100 mt-2 rounded border bg-light p-2" aria-live="polite">
                              <p className="small mb-2">
                                Propuestas de IA con citas del CV. Se procesa localmente y no se guarda nada hasta que revises y guardes el formulario.
                              </p>
                              {analisisCv.advertencia && (
                                <div className="alert alert-warning py-2 small">{analisisCv.advertencia}</div>
                              )}
                              {[
                                ["perfilProfesional", "Perfil profesional"],
                                ["educacion", "Educación y certificaciones"],
                                ["habilidades", "Habilidades"],
                              ].map(([campo, etiqueta]) => {
                                const propuesta = analisisCv.sugerencias[campo];
                                return (
                                  <div className="small mb-2" key={campo}>
                                    <strong>{etiqueta}:</strong>{" "}
                                    {propuesta.texto || "No se encontró información con citas verificables."}
                                    {propuesta.evidencias.length > 0 && (
                                      <ul className="mb-0 mt-1">
                                        {propuesta.evidencias.map((evidencia, indice) => (
                                          <li key={`${campo}-${indice}`}>Cita del CV: “{evidencia}”</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                );
                              })}
                              <button
                                type="button"
                                className="btn btn-sm btn-primary mt-1"
                                disabled={!Object.values(analisisCv.sugerencias).some((propuesta) => propuesta.texto)}
                                onClick={() => revisarSugerenciasCv(c, analisisCv.sugerencias)}
                              >
                                Revisar en el formulario
                              </button>
                            </section>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                {guiaEntrevista?.candidatoId === c.id && (
                  <section className="mt-3 rounded border bg-light p-3" aria-live="polite">
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <h6 className="mb-1">
                          <i className="bi bi-chat-square-text me-2"></i>Guía de entrevista
                        </h6>
                        <p className="small text-muted mb-3">
                          Preguntas de apoyo para el entrevistador. No es una evaluación automática.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-close"
                        aria-label="Cerrar guía de entrevista"
                        onClick={() => setGuiaEntrevista(null)}
                      ></button>
                    </div>
                    {guiaEntrevista.secciones.length === 0 ? (
                      <p className="small mb-0">No se generaron preguntas para este perfil.</p>
                    ) : (
                      guiaEntrevista.secciones.map((seccion) => (
                        <div className="small mb-3" key={seccion.tema}>
                          <strong>{seccion.tema}</strong>
                          <ol className="mb-0 mt-1">
                            {seccion.preguntas.map((pregunta) => <li key={pregunta}>{pregunta}</li>)}
                          </ol>
                        </div>
                      ))
                    )}
                  </section>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Candidatos;
