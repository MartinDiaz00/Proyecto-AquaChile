export const FAMILIAS_CARGO = [
  "Profesional A",
  "Profesional B",
  "Operario Calificado",
  "Supervisor B",
  "Jefatura",
];

// Espejo de backend/utils/validaciones.js: mantener ambas copias en sintonía.
export function digitoVerificadorRut(cuerpo) {
  let suma = 0;
  let factor = 2;
  for (let i = String(cuerpo).length - 1; i >= 0; i -= 1) {
    suma += Number(String(cuerpo)[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

export function normalizarRut(valor) {
  if (valor === null || valor === undefined) return null;
  const limpio = String(valor).replace(/[\s.]/g, "").toUpperCase();
  const coincidencia = limpio.match(/^(\d{7,8})-?([\dK])$/);
  if (!coincidencia) return null;
  const [, cuerpo, verificador] = coincidencia;
  if (digitoVerificadorRut(cuerpo) !== verificador) return null;
  return `${cuerpo}-${verificador}`;
}

export function esRutValido(valor) {
  return normalizarRut(valor) !== null;
}

export function normalizarTelefonoChile(valor) {
  if (valor === null || valor === undefined) return null;
  // Google Forms / Apps Script a veces entrega el número sin el "+" inicial
  // (o con apóstrofo de Excel/Sheets); se acepta 56… y se normaliza a +56….
  const limpio = String(valor).replace(/[\s()-]/g, "").replace(/^'/, "");
  if (/^\+569\d{8}$/.test(limpio)) return limpio;
  if (/^\+562\d{8}$/.test(limpio)) return limpio;
  if (/^\+56\d{8}$/.test(limpio)) return limpio;
  if (/^569\d{8}$/.test(limpio)) return `+${limpio}`;
  if (/^562\d{8}$/.test(limpio)) return `+${limpio}`;
  if (/^56\d{8}$/.test(limpio)) return `+${limpio}`;
  if (/^9\d{8}$/.test(limpio)) return `+56${limpio}`;
  return null;
}

export function esTelefonoChileValido(valor) {
  return normalizarTelefonoChile(valor) !== null;
}

export function validarFormularioCandidato(form) {
  const errores = {};
  if (!form.nombre.trim()) errores.nombre = "El nombre es obligatorio";
  if (!form.correo.trim()) {
    errores.correo = "El correo es obligatorio";
  } else if (!/\S+@\S+\.\S+/.test(form.correo)) {
    errores.correo = "El correo no tiene un formato válido";
  }
  if (form.rut && !esRutValido(form.rut)) {
    errores.rut = "El RUT no tiene un formato válido (ej: 12345678-5)";
  }
  if (form.telefono && !esTelefonoChileValido(form.telefono)) {
    errores.telefono = "El teléfono debe tener formato +56 (ej: +56 9 1234 5678)";
  }
  if (!form.cargoPostulado.trim()) errores.cargoPostulado = "El cargo es obligatorio";
  if (!form.familiaCargo) errores.familiaCargo = "Selecciona una familia de cargo";
  return errores;
}

export function filtrarCandidatos(candidatos, busqueda) {
  const texto = busqueda.toLowerCase();
  return candidatos.filter((candidato) => (
    candidato.nombre.toLowerCase().includes(texto) ||
    (candidato.correo || "").toLowerCase().includes(texto) ||
    (candidato.cargoPostulado || "").toLowerCase().includes(texto)
  ));
}

export function validarFormularioSolicitud(form, hoy) {
  const errores = {};
  if (!form.candidatoId) errores.candidatoId = "Selecciona un candidato";
  if (!form.origenCandidato) errores.origenCandidato = "Indica si es externo o interno";
  if (!form.cargo.trim()) errores.cargo = "El cargo es obligatorio";
  if (!form.familiaCargo.trim()) errores.familiaCargo = "La familia de cargo es obligatoria";
  if (!form.fechaSolicitud) errores.fechaSolicitud = "La fecha es obligatoria";
  else if (form.fechaSolicitud < hoy) errores.fechaSolicitud = "La fecha no puede ser anterior a hoy";
  if (!form.responsable.trim()) errores.responsable = "El responsable es obligatorio";
  return errores;
}

export function filtrarSolicitudes(
  solicitudes,
  { estado, cargo, candidato, fecha },
  nombreCandidato
) {
  return solicitudes
    .filter((solicitud) => estado === "Todos" || solicitud.estado === estado)
    .filter((solicitud) => solicitud.cargo.toLowerCase().includes(cargo.toLowerCase()))
    .filter((solicitud) => nombreCandidato(solicitud.candidatoId).toLowerCase().includes(candidato.toLowerCase()))
    .filter((solicitud) => !fecha || solicitud.fechaSolicitud === fecha);
}

export function validarFormularioEvaluacion(form) {
  const errores = {};
  if (!form.fechaEvaluacion) errores.fechaEvaluacion = "La fecha es obligatoria";
  if (!form.resultado) errores.resultado = "Selecciona un resultado";
  return errores;
}
