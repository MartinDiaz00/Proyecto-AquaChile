import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";

const PASOS_POR_ROL = {
  "Administrador académico": [
    { titulo: "Resumen del día", texto: "El Dashboard muestra candidatos, solicitudes pendientes, en proceso y finalizadas. Parte tu jornada revisándolo." },
    { titulo: "Candidatos y CV", texto: "En Candidatos registras perfiles, subes su CV a Drive y puedes generar el CV en Word desde sus datos." },
    { titulo: "Solicitudes y tablero", texto: "Las solicitudes avanzan Pendiente → En proceso → Finalizada. El Tablero (Kanban) muestra el mismo proceso por columnas; revertir siempre exige motivo." },
    { titulo: "Usuarios y roles", texto: "Como administrador creas cuentas internas @aquachile.cl y activas o desactivas accesos desde Usuarios." },
  ],
  "Analista de Reclutamiento": [
    { titulo: "Ofertas y postulaciones", texto: "Publica ofertas en el portal y revisa las postulaciones con su carpeta privada (CV, informe y transcripción) desde Ofertas." },
    { titulo: "Solicitudes", texto: "Crea solicitudes de evaluación psicolaboral con fecha límite; el panel de atrasos del tablero depende de esa fecha." },
    { titulo: "Mapa de talento", texto: "El mapa agrupa perfiles por similitud profesional. Los análisis quedan guardados y puedes consultar versiones anteriores." },
  ],
  "Profesional Evaluador": [
    { titulo: "Tus solicitudes", texto: "En Solicitudes ves las evaluaciones asignadas y su estado actual, con el historial de cambios." },
    { titulo: "Tablero de trabajo", texto: "El Tablero muestra tus solicitudes por columna. Avanza o revierte el estado indicando siempre el motivo." },
    { titulo: "Agenda y evaluación", texto: "Agenda entrevistas y evaluaciones con Meet desde Agenda, y registra el resultado desde el detalle de cada solicitud; eso la cierra con historial." },
  ],
  "Jefatura o contraparte simulada": [
    { titulo: "Panel de jefatura", texto: "El Panel de jefatura es de solo lectura: indicadores, carga por responsable y solicitudes atrasadas según su fecha límite." },
    { titulo: "Tablero general", texto: "El Tablero resume el avance de todas las solicitudes sin editarlas. Tu rol no puede modificar estados." },
  ],
};

const PASOS_GENERICOS = [
  { titulo: "Bienvenido/a a la aplicación web", texto: "Este recorrido muestra las funciones principales de tu perfil. Puedes omitirlo y volver a verlo cuando quieras desde el menú." },
  { titulo: "Solicitudes", texto: "Las solicitudes de evaluación avanzan por estados y conservan un historial con usuario, fecha y motivo." },
];

function claveVisto(usuario) {
  return `tutorialGuiadoVisto:${usuario?.email || usuario?.rol || "invitado"}`;
}

export default function TutorialGuiado() {
  const { usuario } = useAuth() || {};
  const pasos = PASOS_POR_ROL[usuario?.rol] || PASOS_GENERICOS;
  const [abierto, setAbierto] = useState(() => {
    try {
      return localStorage.getItem(claveVisto(usuario)) !== "1";
    } catch {
      return true;
    }
  });
  const [paso, setPaso] = useState(0);

  useEffect(() => {
    const abrir = () => {
      setPaso(0);
      setAbierto(true);
    };
    window.addEventListener("sgp-abrir-tutorial", abrir);
    return () => window.removeEventListener("sgp-abrir-tutorial", abrir);
  }, []);

  const cerrar = (marcarVisto = true) => {
    if (marcarVisto) {
      try {
        localStorage.setItem(claveVisto(usuario), "1");
      } catch {
        // Sin almacenamiento disponible el tutorial simplemente se cierra.
      }
    }
    setAbierto(false);
  };

  if (!abierto) return null;

  const actual = pasos[Math.min(paso, pasos.length - 1)];
  const esUltimo = paso >= pasos.length - 1;

  return (
    <div className="modal d-block" role="presentation" style={{ zIndex: 2000 }}>
      <div className="modal-dialog modal-dialog-centered" role="dialog" aria-modal="true" aria-labelledby="tutorial-titulo">
        <div className="modal-content border-0 shadow">
          <div className="modal-header">
            <div>
              <span className="small text-muted">Tutorial guiado · Paso {paso + 1} de {pasos.length}</span>
              <h2 className="modal-title fs-5 mt-1" id="tutorial-titulo">{actual.titulo}</h2>
            </div>
            <button type="button" className="btn-close" aria-label="Cerrar tutorial" onClick={() => cerrar(true)}></button>
          </div>
          <div className="modal-body">
            <p className="mb-0">{actual.texto}</p>
            <p className="small text-muted mt-3 mb-0">
              La IA de esta aplicación web es un apoyo descriptivo: no puntúa ni descarta personas, y toda sugerencia requiere revisión humana.
            </p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline-secondary" onClick={() => cerrar(true)}>Omitir tutorial</button>
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={paso === 0}
              onClick={() => setPaso((p) => Math.max(0, p - 1))}
            >
              Anterior
            </button>
            {esUltimo ? (
              <button type="button" className="btn btn-primary" onClick={() => cerrar(true)}>Finalizar</button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setPaso((p) => Math.min(pasos.length - 1, p + 1))}>
                Siguiente
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
