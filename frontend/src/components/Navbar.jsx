import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Brand from "./Brand";

const ROLES_CORTOS = {
  "Administrador académico": "Administración",
  "Analista de Reclutamiento": "Reclutamiento",
  "Profesional Evaluador": "Evaluación",
  "Jefatura o contraparte simulada": "Jefatura",
};

function obtenerIniciales(nombre = "") {
  return nombre.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join("").toUpperCase() || "U";
}

function Navbar() {
  const [abierto, setAbierto] = useState(false);
  const { usuario, cerrarSesion, permisos } = useAuth();

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrarConEscape = (evento) => { if (evento.key === "Escape") setAbierto(false); };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [abierto]);

  const grupos = [
    {
      titulo: "Principal",
      enlaces: [
        { to: "/", label: "Dashboard", icon: "bi-grid-1x2-fill", exacto: true, mostrar: true },
      ],
    },
    {
      titulo: "Gestión de talento",
      enlaces: [
        { to: "/candidatos", label: "Candidatos", icon: "bi-people-fill", mostrar: permisos.candidatos },
        { to: "/ofertas", label: "Ofertas", icon: "bi-briefcase-fill", mostrar: permisos.ofertas },
        { to: "/solicitudes", label: "Solicitudes", icon: "bi-clipboard2-check-fill", mostrar: permisos.solicitudes },
        { to: "/tablero", label: "Tablero", icon: "bi-kanban-fill", mostrar: permisos.solicitudes },
        { to: "/calendario", label: "Agenda", icon: "bi-calendar2-week-fill", mostrar: permisos.solicitudes },
      ],
    },
    {
      titulo: "Análisis y apoyo",
      enlaces: [
        { to: "/mapa-talento", label: "Mapa de talento", icon: "bi-diagram-3-fill", mostrar: permisos.candidatos },
        { to: "/planilla-inteligente", label: "Planilla inteligente", icon: "bi-file-earmark-spreadsheet-fill", mostrar: permisos.candidatos },
        { to: "/contacto", label: "Contacto", icon: "bi-question-circle-fill", mostrar: true },
      ],
    },
    {
      titulo: "Administración",
      enlaces: [
        { to: "/jefatura", label: "Panel jefatura", icon: "bi-graph-up-arrow", mostrar: permisos.jefatura },
        { to: "/usuarios", label: "Usuarios", icon: "bi-person-gear", mostrar: permisos.usuarios },
      ],
    },
  ];

  const renderEnlaces = (onNavigate) => grupos.map((grupo) => {
    const enlaces = grupo.enlaces.filter((enlace) => enlace.mostrar);
    if (!enlaces.length) return null;
    return (
      <div className="app-nav-group" key={grupo.titulo}>
        <span className="app-nav-group__title">{grupo.titulo}</span>
        {enlaces.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.exacto}
            onClick={onNavigate}
            className={({ isActive }) => `app-nav-link text-nowrap ${isActive ? "active" : ""}`}
          >
            <i className={`bi ${link.icon}`} aria-hidden="true"></i>
            <span>{link.label}</span>
          </NavLink>
        ))}
      </div>
    );
  });

  const renderUsuario = () => (
    <div className="app-user">
      <div className="app-user__profile">
        <span className="app-user__avatar" aria-hidden="true">{obtenerIniciales(usuario.nombre)}</span>
        <span className="app-user__copy">
          <strong>{usuario.nombre}</strong>
          <small>{ROLES_CORTOS[usuario.rol] || usuario.rol}</small>
        </span>
      </div>
      <button className="app-user__logout" type="button" onClick={cerrarSesion} title="Cerrar sesión" aria-label="Cerrar sesión">
        <i className="bi bi-box-arrow-right" aria-hidden="true"></i>
      </button>
    </div>
  );

  return (
    <nav className="app-navigation" aria-label="Navegación principal">
      <aside className="app-sidebar d-none d-lg-flex">
        <NavLink className="app-brand-link" to="/" aria-label="AquaChile, ir al inicio">
          <Brand light />
        </NavLink>
        <div className="app-sidebar__menu">{renderEnlaces()}</div>
        <div className="app-sidebar__footer">
          <div className="app-sidebar__help">
            <i className="bi bi-shield-check" aria-hidden="true"></i>
            <span>Acceso seguro<br /><small>Sesión protegida</small></span>
          </div>
          {renderUsuario()}
        </div>
      </aside>

      <div className="app-mobile d-lg-none">
        <div className="app-mobile__bar">
          <NavLink className="app-brand-link" to="/" aria-label="AquaChile, ir al inicio" onClick={() => setAbierto(false)}>
            <Brand compact light />
          </NavLink>
          <button
            className="app-mobile__toggle"
            type="button"
            aria-expanded={abierto}
            aria-controls="menu-movil"
            aria-label={abierto ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setAbierto((actual) => !actual)}
          >
            <i className={`bi ${abierto ? "bi-x-lg" : "bi-list"}`} aria-hidden="true"></i>
          </button>
        </div>
        {abierto && <button className="app-mobile__backdrop" type="button" aria-label="Cerrar menú" onClick={() => setAbierto(false)}></button>}
        <aside className={`app-mobile__drawer ${abierto ? "is-open" : ""}`} id="menu-movil" aria-hidden={!abierto}>
          <div className="app-sidebar__menu">{renderEnlaces(() => setAbierto(false))}</div>
          <div className="app-sidebar__footer">{renderUsuario()}</div>
        </aside>
      </div>
    </nav>
  );
}

export default Navbar;
