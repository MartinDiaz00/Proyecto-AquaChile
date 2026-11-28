// Agrupación profesional local e inmediata. No utiliza IA ni servicios externos.
// Las reglas solo clasifican texto laboral explícito; no puntúan personas ni
// recomiendan contrataciones.
const AREAS = [
  {
    id: "calidad",
    nombre: "Calidad, laboratorio y bioseguridad",
    descripcion: "Perfiles con experiencia explícita en control de calidad, laboratorio, inocuidad, trazabilidad y bioseguridad.",
    palabras: ["calidad", "bioseguridad", "haccp", "iso 22000", "brc", "inocuidad", "trazabilidad", "microbiolog", "laboratorio", "auditoria", "accion correctiva"],
  },
  {
    id: "mantenimiento",
    nombre: "Mantenimiento y confiabilidad",
    descripcion: "Perfiles con experiencia explícita en mantenimiento industrial, confiabilidad, maquinaria y sistemas mecánicos.",
    palabras: ["mantenimiento", "mecanic", "confiabilidad", "rcm", "tpm", "bomba", "motor", "hidraul", "vibracion", "repuesto", "soldadura", "planos", "activos"],
  },
  {
    id: "personas",
    nombre: "Reclutamiento y gestión de personas",
    descripcion: "Perfiles con experiencia explícita en reclutamiento, selección, evaluación psicolaboral y gestión de personas.",
    palabras: ["reclutamiento", "seleccion", "psicolog", "onboarding", "rotacion", "recursos humanos", "rrhh", "entrevista", "hris"],
  },
  {
    id: "logistica",
    nombre: "Logística y abastecimiento",
    descripcion: "Perfiles con experiencia explícita en logística, inventarios, abastecimiento, proveedores y distribución.",
    palabras: ["logistic", "abastecimiento", "inventario", "proveedor", "wms", "sap mm", "cadena de frio", "rutas", "compras", "distribucion", "suministro"],
  },
  {
    id: "operaciones",
    nombre: "Operaciones acuícolas y producción",
    descripcion: "Perfiles con experiencia explícita en operaciones de planta, producción, cultivo y procesamiento de alimentos.",
    palabras: ["acuic", "cultivo", "salmon", "biomasa", "peces", "oxigeno", "embarcac", "redes", "operador", "operaciones", "produccion", "empaque", "planta", "alimentacion"],
  },
  {
    id: "administracion",
    nombre: "Administración y soporte",
    descripcion: "Perfiles con experiencia explícita en administración, archivo, documentación y apoyo operativo.",
    palabras: ["administrativ", "archivo", "digitacion", "documentos", "secretaria", "contabilidad", "finanzas"],
  },
];

const AREA_GENERAL = {
  id: "otros",
  nombre: "Otros perfiles profesionales",
  descripcion: "Perfiles agrupados por su información profesional registrada, sin un área predominante entre las reglas actuales.",
  palabras: [],
};

function normalizar(valor) {
  return String(valor || "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function puntuar(texto, palabras) {
  return palabras.reduce((total, palabra) => total + (texto.includes(palabra) ? 1 : 0), 0);
}

function clasificar(perfil) {
  const cargo = normalizar(perfil.cargo);
  const habilidades = normalizar(perfil.habilidades);
  const antecedentes = normalizar([
    perfil.familiaCargo,
    perfil.perfilProfesional,
    perfil.educacion,
  ].join(" "));

  let seleccionada = AREA_GENERAL;
  let mejorPuntaje = 0;
  for (const area of AREAS) {
    const puntaje = puntuar(cargo, area.palabras) * 4
      + puntuar(habilidades, area.palabras) * 3
      + puntuar(antecedentes, area.palabras);
    if (puntaje > mejorPuntaje) {
      seleccionada = area;
      mejorPuntaje = puntaje;
    }
  }
  return seleccionada;
}

function habilidadesDe(perfil) {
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
    });
}

function habilidadesDelGrupo(perfiles) {
  const habilidades = new Map();
  let orden = 0;
  for (const perfil of perfiles) {
    for (const habilidad of habilidadesDe(perfil)) {
      const clave = normalizar(habilidad);
      const actual = habilidades.get(clave) || { texto: habilidad, coincidencias: 0, orden: orden++ };
      actual.coincidencias += 1;
      habilidades.set(clave, actual);
    }
  }
  return [...habilidades.values()]
    .sort((a, b) => b.coincidencias - a.coincidencias || a.orden - b.orden)
    .slice(0, 8)
    .map((item) => item.texto);
}

function agruparPerfilesProfesionales(perfiles) {
  const conDatos = perfiles.filter((perfil) =>
    [perfil.perfilProfesional, perfil.educacion, perfil.habilidades]
      .some((valor) => String(valor || "").trim())
  );
  const sinDatos = perfiles
    .filter((perfil) => !conDatos.includes(perfil))
    .map((perfil) => perfil.codigo);

  const porArea = new Map();
  for (const perfil of conDatos) {
    const area = clasificar(perfil);
    if (!porArea.has(area.id)) porArea.set(area.id, { area, perfiles: [] });
    porArea.get(area.id).perfiles.push(perfil);
  }

  const grupos = [...porArea.values()]
    .sort((a, b) => b.perfiles.length - a.perfiles.length || a.area.nombre.localeCompare(b.area.nombre, "es"))
    .map(({ area, perfiles: perfilesDelGrupo }) => ({
      nombre: area.nombre,
      descripcion: area.descripcion,
      habilidades: habilidadesDelGrupo(perfilesDelGrupo),
      codigosPerfiles: perfilesDelGrupo.map((perfil) => perfil.codigo),
    }));

  return { grupos, sinDatos };
}

module.exports = { agruparPerfilesProfesionales };
