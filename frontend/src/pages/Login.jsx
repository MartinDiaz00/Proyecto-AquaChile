import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Brand from "../components/Brand";
import "./Login.css";

const ICONOS_ROL = {
  "Administrador académico": "bi-shield-check",
  "Analista de Reclutamiento": "bi-person-workspace",
  "Profesional Evaluador": "bi-clipboard2-pulse",
  "Jefatura o contraparte simulada": "bi-briefcase",
};

function Login() {
  const { iniciarSesion, cuentasDisponibles, cargandoCuentas } = useAuth();
  const correoGuardado = localStorage.getItem("ultimoCorreoSGP") || "";
  const [modo, setModo] = useState("cuenta");
  const [email, setEmail] = useState(correoGuardado);
  const [password, setPassword] = useState("");
  const [recordar, setRecordar] = useState(true);
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const modoActivo = modo === "cuenta" && !cargandoCuentas && cuentasDisponibles.length === 0 ? "manual" : modo;

  const cuentaSeleccionada = useMemo(
    () => cuentasDisponibles.find((cuenta) => cuenta.email.toLowerCase() === email.toLowerCase()),
    [cuentasDisponibles, email]
  );

  const cambiarModo = (nuevoModo) => {
    setModo(nuevoModo);
    setError("");
    setPassword("");
    if (nuevoModo === "manual") setEmail("");
    if (nuevoModo === "cuenta" && correoGuardado) setEmail(correoGuardado);
  };

  const manejarEnvio = async (e) => {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      await iniciarSesion(email.trim(), password, recordar);
    } catch (err) {
      setError(err.message || "No se pudo iniciar sesión.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-visual" aria-label="AquaChile, gestión del talento">
        <div className="login-visual__overlay"></div>
        <div className="login-visual__top">
          <span className="login-visual__tag"><i className="bi bi-water" aria-hidden="true"></i> Gestión de personas</span>
        </div>
        <div className="login-visual__content">
          <span className="login-visual__eyebrow">Talento · Confianza · Futuro</span>
          <h1>Las personas son el impulso de nuestro futuro.</h1>
          <p>Una plataforma simple y segura para acompañar cada etapa del proceso psicolaboral.</p>
          <div className="login-visual__features" aria-label="Funciones principales">
            <span><i className="bi bi-people" aria-hidden="true"></i> Candidatos</span>
            <span><i className="bi bi-clipboard2-check" aria-hidden="true"></i> Evaluaciones</span>
            <span><i className="bi bi-graph-up" aria-hidden="true"></i> Seguimiento</span>
          </div>
        </div>
        <div className="login-visual__footer">
          <span><i className="bi bi-shield-lock" aria-hidden="true"></i> Información protegida y acceso por roles</span>
          <small>Fotografía: Unsplash</small>
        </div>
      </section>

      <section className="login-access">
        <div className="login-access__inner">
          <div className="login-brand"><Brand /></div>
          <div className="login-heading">
            <span className="login-heading__badge">Portal corporativo</span>
            <h2>Bienvenido/a</h2>
            <p>Ingresa al Sistema de Gestión Psicolaboral.</p>
          </div>

          <div className="login-modes" role="group" aria-label="Forma de ingreso">
            <button
              type="button"
              className={modoActivo === "cuenta" ? "active" : ""}
              onClick={() => cambiarModo("cuenta")}
              aria-pressed={modoActivo === "cuenta"}
            >
              <i className="bi bi-person-lines-fill" aria-hidden="true"></i> Elegir cuenta
            </button>
            <button
              type="button"
              className={modoActivo === "manual" ? "active" : ""}
              onClick={() => cambiarModo("manual")}
              aria-pressed={modoActivo === "manual"}
            >
              <i className="bi bi-keyboard" aria-hidden="true"></i> Ingreso manual
            </button>
          </div>

          <form className="login-form" onSubmit={manejarEnvio} noValidate>
            {modoActivo === "cuenta" ? (
              <div className="login-field">
                <label htmlFor="login-account">Cuenta de acceso</label>
                <div className="login-input-wrap">
                  <i className="bi bi-person-circle login-input-icon" aria-hidden="true"></i>
                  <select
                    id="login-account"
                    className="form-select login-input"
                    value={email}
                    onChange={(evento) => { setEmail(evento.target.value); setError(""); }}
                    disabled={cargandoCuentas || cuentasDisponibles.length === 0}
                    required
                  >
                    <option value="">
                      {cargandoCuentas ? "Cargando cuentas..." : cuentasDisponibles.length ? "Selecciona tu cuenta" : "No hay cuentas guardadas"}
                    </option>
                    {cuentasDisponibles.map((cuenta) => (
                      <option value={cuenta.email} key={cuenta.email}>{cuenta.nombre} · {cuenta.email}</option>
                    ))}
                  </select>
                </div>
                {cuentaSeleccionada && (
                  <div className="login-selected-account" aria-live="polite">
                    <span><i className={`bi ${ICONOS_ROL[cuentaSeleccionada.rol] || "bi-person"}`} aria-hidden="true"></i></span>
                    <div><strong>{cuentaSeleccionada.rol}</strong><small>{cuentaSeleccionada.email}</small></div>
                    <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                  </div>
                )}
                {!cargandoCuentas && cuentasDisponibles.length === 0 && (
                  <p className="login-field__hint">Usa el ingreso manual para escribir tu correo.</p>
                )}
              </div>
            ) : (
              <div className="login-field">
                <label htmlFor="login-email">Correo electrónico</label>
                <div className="login-input-wrap">
                  <i className="bi bi-envelope login-input-icon" aria-hidden="true"></i>
                  <input
                    id="login-email"
                    type="email"
                    className="form-control login-input"
                    autoComplete="username"
                    placeholder="nombre@aquachile.cl"
                    value={email}
                    onChange={(evento) => { setEmail(evento.target.value); setError(""); }}
                    required
                    autoFocus
                  />
                </div>
              </div>
            )}

            <div className="login-field">
              <label htmlFor="login-password">Contraseña</label>
              <div className="login-input-wrap">
                <i className="bi bi-lock login-input-icon" aria-hidden="true"></i>
                <input
                  id="login-password"
                  type={mostrarPassword ? "text" : "password"}
                  className="form-control login-input login-input--password"
                  autoComplete="current-password"
                  placeholder="Ingresa tu contraseña"
                  value={password}
                  onChange={(evento) => { setPassword(evento.target.value); setError(""); }}
                  required
                />
                <button
                  className="login-password-toggle"
                  type="button"
                  onClick={() => setMostrarPassword((visible) => !visible)}
                  aria-label={mostrarPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  title={mostrarPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  <i className={`bi ${mostrarPassword ? "bi-eye-slash" : "bi-eye"}`} aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="login-remember">
                <input type="checkbox" checked={recordar} onChange={(evento) => setRecordar(evento.target.checked)} />
                <span>Mantener sesión iniciada</span>
              </label>
              <span className="login-secure"><i className="bi bi-shield-check" aria-hidden="true"></i> Acceso seguro</span>
            </div>

            {error && <div className="alert alert-danger login-error" role="alert"><i className="bi bi-exclamation-circle me-2" aria-hidden="true"></i>{error}</div>}

            <button type="submit" className="login-submit" disabled={enviando || !email || !password}>
              {enviando ? (
                <><span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Verificando acceso...</>
              ) : (
                <>Iniciar sesión <i className="bi bi-arrow-right" aria-hidden="true"></i></>
              )}
            </button>
          </form>

          <div className="login-public-link">
            <i className="bi bi-briefcase" aria-hidden="true"></i>
            <Link to="/oportunidades">Ver oportunidades laborales sin iniciar sesión</Link>
          </div>

          <div className="login-help">
            <i className="bi bi-info-circle" aria-hidden="true"></i>
            <p>¿No puedes acceder? Solicita ayuda al administrador del sistema. Tu rol se asigna automáticamente a tu cuenta.</p>
          </div>

          <footer className="login-footer">
            <span>© 2026 AquaChile</span>
            <span>SGP Psicolaboral · v2.0</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

export default Login;
