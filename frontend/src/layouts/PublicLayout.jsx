import { Link, NavLink } from "react-router-dom";
import Brand from "../components/Brand";
import "./PublicLayout.css";

export default function PublicLayout({ children }) {
  return (
    <div className="public-layout">
      <header className="public-header">
        <NavLink to="/oportunidades" className="public-header__brand" aria-label="AquaChile, oportunidades laborales">
          <Brand light />
        </NavLink>
        <nav className="public-header__nav" aria-label="Navegación pública">
          <NavLink to="/oportunidades" className="public-header__link">Oportunidades</NavLink>
          <Link to="/login" className="btn btn-outline-light public-header__login">
            <i className="bi bi-shield-lock me-1" aria-hidden="true"></i>Acceso interno
          </Link>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="public-footer">
        <span>© 2026 AquaChile · Personas que hacen posible el futuro del mar.</span>
        <span>Postulaciones con datos ficticios para demostración académica.</span>
      </footer>
    </div>
  );
}
