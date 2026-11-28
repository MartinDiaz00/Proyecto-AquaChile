// Planilla profesional local: extrae únicamente información explícita y
// respaldada por el texto. No requiere Ollama ni realiza solicitudes externas.

function normalizar(valor) {
  return String(valor || "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function palabrasClave(texto) {
  const ignoradas = new Set([
    "a", "al", "de", "del", "el", "en", "la", "las", "los", "un", "una", "y", "con", "para", "por",
    "profesional", "cargo", "tecnico", "tecnica", "operario", "operaria", "operacion", "operaciones",
    "supervisor", "supervisora", "jefatura", "profesionala", "profesionalb",
  ]);
  return normalizar(texto)
    .split(/[^a-z0-9ñ]+/)
    .filter((palabra) => palabra.length >= 4 && !ignoradas.has(palabra));
}

function habilidadesExplicitas(perfil) {
  const vistas = new Set();
  return String(perfil.habilidades || "")
    .split(/[,\n;•]+/)
    .map((habilidad) => habilidad.trim())
    .filter((habilidad) => habilidad.length > 1)
    .filter((habilidad) => {
      const clave = normalizar(habilidad);
      if (!clave || vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    })
    .slice(0, 6)
    .map((nombre) => ({ nombre, evidencia: nombre }));
}

function oraciones(texto) {
  return String(texto || "")
    .split(/\r?\n|(?<=[.!?])\s+|[•]+/)
    .map((oracion) => oracion.trim())
    .filter((oracion) => oracion.length >= 12);
}

function experienciaExplicita(perfil) {
  const texto = String(perfil.perfilProfesional || "");
  const todas = oraciones(texto);
  const palabras = [
    "años", "anos", "experiencia", "ha ", "gestiona", "gestion", "coordina", "coordinacion", "implementa",
    "conduce", "realiza", "ejecuta", "lidera", "liderazgo", "responsable", "administra", "registra", "maneja",
    "participa", "mantiene", "cumple", "trabajo", "conoce", "hace", "supervisa",
  ];
  const conExperiencia = todas.filter((oracion) => {
    const normalizada = normalizar(oracion);
    return palabras.some((palabra) => normalizada.includes(palabra));
  });
  return (conExperiencia.length ? conExperiencia : todas)
    .slice(0, 3)
    .map((evidencia) => ({ descripcion: evidencia, evidencia }));
}

function contextoConPalabra(campos, palabra) {
  for (const campo of campos) {
    const candidatas = oraciones(campo);
    const coincidencia = candidatas.find((oracion) => normalizar(oracion).includes(palabra));
    if (coincidencia) return coincidencia;
    if (normalizar(campo).includes(palabra)) return campo.trim();
  }
  return palabra;
}

function cargosRelacionados(perfil, cargosDisponibles) {
  const cargoActual = normalizar(perfil.cargo);
  const campos = [
    perfil.cargo,
    perfil.familiaCargo,
    perfil.perfilProfesional,
    perfil.educacion,
    perfil.habilidades,
  ].map((valor) => String(valor || ""));
  const palabrasPerfil = new Set(palabrasClave(campos.join(" ")));
  const cargos = [...new Set((cargosDisponibles || [])
    .filter((cargo) => typeof cargo === "string" && cargo.trim())
    .map((cargo) => cargo.trim()))];
  const vistos = new Set();

  return cargos.map((cargo) => {
    const cargoNormalizado = normalizar(cargo);
    if (!cargoNormalizado || vistos.has(cargoNormalizado)) return null;
    vistos.add(cargoNormalizado);
    const propio = cargoNormalizado === cargoActual;
    const compartidas = palabrasClave(cargo).filter((palabra) => palabrasPerfil.has(palabra));
    if (!propio && compartidas.length === 0) return null;
    const palabra = compartidas[0] || palabrasClave(cargo)[0] || "";
    return {
      cargo,
      motivo: propio
        ? "Coincide con el cargo registrado."
        : `Comparte “${palabra}” con la información profesional registrada.`,
      evidencia: propio ? perfil.cargo.trim() : contextoConPalabra(campos, palabra),
      puntaje: propio ? 1000 : compartidas.length,
    };
  })
    .filter(Boolean)
    .sort((a, b) => b.puntaje - a.puntaje || a.cargo.localeCompare(b.cargo, "es"))
    .slice(0, 2)
    .map(({ cargo, motivo, evidencia }) => ({ cargo, motivo, evidencia }));
}

function analizarPerfilesLocal(perfiles, cargosDisponibles) {
  return perfiles.map((perfil) => {
    const perfilProfesional = String(perfil.perfilProfesional || "").trim();
    const educacion = String(perfil.educacion || "").trim();
    const habilidadesTexto = String(perfil.habilidades || "").trim();
    const habilidades = habilidadesExplicitas(perfil);
    const experiencia = experienciaExplicita(perfil);
    const advertencias = [];

    if (!perfilProfesional && !educacion && !habilidadesTexto) {
      advertencias.push("No hay datos profesionales suficientes para generar sugerencias.");
    } else {
      if (!habilidades.length) advertencias.push("No hay habilidades explícitamente registradas.");
      if (!experiencia.length) advertencias.push("No hay experiencia respaldada por texto explícito.");
    }

    return {
      codigo: perfil.codigo,
      habilidades,
      experiencia,
      cargosRelacionados: cargosRelacionados(perfil, cargosDisponibles),
      advertencias,
    };
  });
}

function normalizarTelefono(valor) {
  return String(valor || "").replace(/\D/g, "");
}

function detectarPosiblesDuplicadosLocal(perfiles) {
  if (perfiles.length < 2) return [];
  const pares = [];

  for (let indiceA = 0; indiceA < perfiles.length; indiceA += 1) {
    for (let indiceB = indiceA + 1; indiceB < perfiles.length; indiceB += 1) {
      const perfilA = perfiles[indiceA];
      const perfilB = perfiles[indiceB];
      const correoA = normalizar(perfilA.correo);
      const correoB = normalizar(perfilB.correo);
      const telefonoA = normalizarTelefono(perfilA.telefono);
      const telefonoB = normalizarTelefono(perfilB.telefono);
      const nombreA = normalizar(perfilA.nombre);
      const nombreB = normalizar(perfilB.nombre);
      const motivos = [];

      if (correoA && correoA === correoB) motivos.push("Correo igual");
      if (telefonoA && telefonoA === telefonoB) motivos.push("Teléfono igual");
      if (nombreA && nombreA === nombreB) motivos.push("Nombre completo igual");
      if (!motivos.length) continue;

      const [codigoA, codigoB] = [perfilA.codigo, perfilB.codigo].sort();
      pares.push({
        codigoA,
        codigoB,
        nivel: motivos.some((motivo) => motivo === "Correo igual" || motivo === "Teléfono igual") ? "alta" : "media",
        motivos,
      });
    }
  }

  return pares;
}

module.exports = { analizarPerfilesLocal, detectarPosiblesDuplicadosLocal };
