import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../services/api";

const AuthContext = createContext(null);
const CLAVE_CUENTAS_RECIENTES = "cuentasRecientesSGP";

const PERMISOS_POR_ROL = {
  "Administrador académico": { candidatos: true, solicitudes: true, crearSolicitud: true, avanzar: true, evaluar: true, usuarios: true, ofertas: true, expediente: true },
  "Analista de Reclutamiento": { candidatos: true, solicitudes: true, crearSolicitud: true, avanzar: false, evaluar: false, usuarios: false, ofertas: true, expediente: true },
  "Profesional Evaluador": { candidatos: false, solicitudes: true, crearSolicitud: false, avanzar: true, evaluar: true, usuarios: false, expediente: true },
  "Jefatura o contraparte simulada": { candidatos: false, solicitudes: true, crearSolicitud: false, avanzar: false, evaluar: false, usuarios: false, jefatura: true, expediente: true },
};

function obtenerSesionGuardada() {
  for (const storage of [localStorage, sessionStorage]) {
    const token = storage.getItem("tokenSGP");
    if (!token) continue;
    try {
      return { token, usuario: JSON.parse(storage.getItem("usuarioSGP") || "null"), storage };
    } catch {
      storage.removeItem("tokenSGP");
      storage.removeItem("usuarioSGP");
    }
  }
  return { token: null, usuario: null, storage: null };
}

function obtenerCuentasRecientes() {
  try {
    const cuentas = JSON.parse(localStorage.getItem(CLAVE_CUENTAS_RECIENTES) || "[]");
    return Array.isArray(cuentas) ? cuentas.filter((cuenta) => cuenta?.email) : [];
  } catch {
    return [];
  }
}

function combinarCuentas(...listas) {
  const cuentas = new Map();
  listas.flat().forEach((cuenta) => {
    if (cuenta?.email) cuentas.set(cuenta.email.toLowerCase(), cuenta);
  });
  return [...cuentas.values()];
}

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [sesionInicial] = useState(obtenerSesionGuardada);
  const [usuario, setUsuario] = useState(sesionInicial.usuario);
  const [cargando, setCargando] = useState(Boolean(sesionInicial.token));
  const [cuentasDisponibles, setCuentasDisponibles] = useState(obtenerCuentasRecientes);
  const [cargandoCuentas, setCargandoCuentas] = useState(true);

  const cerrarSesion = () => {
    for (const storage of [localStorage, sessionStorage]) {
      storage.removeItem("tokenSGP");
      storage.removeItem("usuarioSGP");
    }
    setUsuario(null);
  };

  useEffect(() => {
    let vigente = true;
    apiFetch("/auth/cuentas")
      .then(async (response) => {
        const data = await response.safeJson();
        if (!response.ok || !Array.isArray(data)) return;
        if (vigente) setCuentasDisponibles((recientes) => combinarCuentas(data, recientes));
      })
      .catch(() => {
        // El ingreso manual y las cuentas usadas recientemente siguen disponibles.
      })
      .finally(() => { if (vigente) setCargandoCuentas(false); });
    return () => { vigente = false; };
  }, []);

  useEffect(() => {
    let vigente = true;
    const { token, storage } = obtenerSesionGuardada();
    if (!token) return undefined;

    apiFetch("/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!vigente) return null;
        const data = await res.safeJson();
        if (!res.ok) throw new Error(data.mensaje || "Sesión no válida.");
        return data.usuario;
      })
      .then((user) => {
        if (vigente && user) {
          setUsuario(user);
          storage?.setItem("usuarioSGP", JSON.stringify(user));
        }
      })
      .catch(() => {
        if (!vigente) return;
        for (const almacenamiento of [localStorage, sessionStorage]) {
          almacenamiento.removeItem("tokenSGP");
          almacenamiento.removeItem("usuarioSGP");
        }
        setUsuario(null);
      })
      .finally(() => { if (vigente) setCargando(false); });

    return () => { vigente = false; };
  }, []);

  useEffect(() => {
    const expirada = () => cerrarSesion();
    window.addEventListener("sgp-session-expired", expirada);
    return () => window.removeEventListener("sgp-session-expired", expirada);
  }, []);

  const iniciarSesion = async (email, password, recordar = true) => {
    const response = await apiFetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: String(email || "").trim(), password: String(password || "") }),
    });
    const data = await response.safeJson();
    if (!response.ok) throw new Error(data.mensaje || "No se pudo iniciar sesión.");

    const destino = recordar ? localStorage : sessionStorage;
    const otroDestino = recordar ? sessionStorage : localStorage;
    otroDestino.removeItem("tokenSGP");
    otroDestino.removeItem("usuarioSGP");
    destino.setItem("tokenSGP", data.token);
    destino.setItem("usuarioSGP", JSON.stringify(data.usuario));

    const recientes = combinarCuentas([data.usuario], obtenerCuentasRecientes()).slice(0, 8);
    localStorage.setItem(CLAVE_CUENTAS_RECIENTES, JSON.stringify(recientes));
    localStorage.setItem("ultimoCorreoSGP", data.usuario.email);
    setCuentasDisponibles((cuentas) => combinarCuentas(cuentas, recientes));
    setUsuario(data.usuario);
    return data.usuario;
  };

  const permisos = useMemo(() => usuario ? (PERMISOS_POR_ROL[usuario.rol] || {}) : {}, [usuario]);

  return (
    <AuthContext.Provider value={{ usuario, cargando, iniciarSesion, cerrarSesion, permisos, cuentasDisponibles, cargandoCuentas }}>
      {children}
    </AuthContext.Provider>
  );
}
