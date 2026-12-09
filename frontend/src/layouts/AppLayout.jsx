import { Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import TutorialGuiado from "../components/TutorialGuiado";
import CentroNotificaciones from "../components/CentroNotificaciones";
import BuscadorGlobal from "../components/BuscadorGlobal";
import "./AppLayout.css";

export default function AppLayout() {
  return (
    <div className="app-layout">
      <a className="app-skip-link" href="#contenido-principal">Saltar al contenido</a>
      <Navbar />
      <TutorialGuiado />
      <main className="app-layout__main" id="contenido-principal">
        <header className="app-topbar">
          <span className="app-topbar__label">SGP Psicolaboral · AquaChile</span>
          <span className="app-topbar__acciones">
            <BuscadorGlobal />
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => window.dispatchEvent(new Event("sgp-abrir-tutorial"))}
            >
              <i className="bi bi-question-circle me-1" aria-hidden="true"></i>Ver tutorial
            </button>
            <CentroNotificaciones />
          </span>
        </header>
        <Outlet />
      </main>
    </div>
  );
}
