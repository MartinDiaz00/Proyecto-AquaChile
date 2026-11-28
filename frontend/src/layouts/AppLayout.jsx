import { Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import "./AppLayout.css";

export default function AppLayout() {
  return (
    <div className="app-layout">
      <a className="app-skip-link" href="#contenido-principal">Saltar al contenido</a>
      <Navbar />
      <main className="app-layout__main" id="contenido-principal">
        <Outlet />
      </main>
    </div>
  );
}
