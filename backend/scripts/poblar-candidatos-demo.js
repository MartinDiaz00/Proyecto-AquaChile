/*
 * Datos ficticios para demostración. No representa personas reales.
 *
 * Solo inspeccionar: node scripts/poblar-candidatos-demo.js
 * Reemplazar datos:  node scripts/poblar-candidatos-demo.js --aplicar
 *
 * ADVERTENCIA: --aplicar elimina todos los candidatos y sus solicitudes,
 * evaluaciones y referencias de CV antes de insertar los perfiles de prueba.
 */
const pool = require("../db");
const { eliminarArchivo } = require("../services/googleDrive");

const APLICAR = process.argv.includes("--aplicar");

const PERFILES = [
  {
    nombre: "Valentina Rojas",
    correo: "valentina.rojas@example.com",
    telefono: "+56 9 6101 2401",
    cargo_postulado: "Supervisora de Operaciones Acuícolas",
    familia_cargo: "Supervisor B",
    perfil_profesional: "Supervisora acuícola con 9 años de experiencia en centros de cultivo de salmón. Coordina equipos de 18 personas, planifica alimentación, seguimiento de biomasa y control de mortalidad. Ha liderado auditorías de bioseguridad, turnos en condiciones climáticas adversas y mejoras de productividad basadas en indicadores operacionales.",
    educacion: "Ingeniería en Acuicultura, Universidad Austral de Chile (2015). Diplomado en Gestión de Operaciones Acuícolas (2019). Curso de primeros auxilios y seguridad marítima vigente.",
    habilidades: "Supervisión de equipos, Gestión de biomasa, Planificación de alimentación, Bioseguridad acuícola, Control de mortalidad, Análisis de KPI operacionales, Excel avanzado, Liderazgo de turnos",
  },
  {
    nombre: "Matías Fuentes",
    correo: "matias.fuentes@example.com",
    telefono: "+56 9 6101 2402",
    cargo_postulado: "Técnico de Cultivo y Monitoreo",
    familia_cargo: "Operario Calificado",
    perfil_profesional: "Técnico con 5 años de experiencia en operación diaria de centros de cultivo. Ejecuta alimentación, medición de oxígeno y temperatura, muestreos de peces, cambio de redes y registros de producción. Maneja embarcaciones menores y trabaja bajo procedimientos estrictos de seguridad.",
    educacion: "Técnico de Nivel Superior en Acuicultura, sede Puerto Montt (2020). Curso de operación segura de embarcaciones menores (2022).",
    habilidades: "Monitoreo de oxígeno y temperatura, Alimentación de peces, Muestreo de biomasa, Mantenimiento de redes, Registro de producción, Seguridad marítima, Trabajo en turnos",
  },
  {
    nombre: "Carolina Pérez",
    correo: "carolina.perez@example.com",
    telefono: "+56 9 6101 2403",
    cargo_postulado: "Analista de Calidad y Bioseguridad",
    familia_cargo: "Profesional A",
    perfil_profesional: "Profesional de calidad con 8 años en plantas de procesamiento de alimentos y productos hidrobiológicos. Gestiona programas HACCP, inocuidad, trazabilidad y planes de acción correctiva. Ha participado como líder interna en auditorías ISO 22000 y BRC, capacitando a operarios y supervisores.",
    educacion: "Ingeniería en Alimentos, Universidad de Chile (2016). Magíster en Inocuidad Alimentaria (2020). Auditora interna ISO 22000:2018 y BRC Food (2023).",
    habilidades: "HACCP, ISO 22000, BRC Food, Bioseguridad, Trazabilidad, Auditorías de calidad, Acciones correctivas, Análisis de riesgos, Capacitación de personal",
  },
  {
    nombre: "Sebastián Molina",
    correo: "sebastian.molina@example.com",
    telefono: "+56 9 6101 2404",
    cargo_postulado: "Técnico de Laboratorio y Control de Calidad",
    familia_cargo: "Profesional B",
    perfil_profesional: "Técnico de laboratorio con 3 años de experiencia en control de calidad de alimentos. Realiza análisis físico-químicos, toma de muestras microbiológicas, registro de resultados y apoyo en investigaciones de no conformidades. Conoce documentación HACCP y cadena de custodia de muestras.",
    educacion: "Técnico de Nivel Superior en Análisis de Laboratorio (2021). Curso de Buenas Prácticas de Laboratorio y curso HACCP básico (2023).",
    habilidades: "Análisis físico-químico, Muestreo microbiológico, Cadena de custodia, Control de calidad, HACCP básico, Documentación técnica, Excel intermedio",
  },
  {
    nombre: "Daniela Soto",
    correo: "daniela.soto@example.com",
    telefono: "+56 9 6101 2405",
    cargo_postulado: "Ingeniera de Mantenimiento y Confiabilidad",
    familia_cargo: "Profesional A",
    perfil_profesional: "Ingeniera con 10 años de experiencia en mantenimiento industrial y confiabilidad de activos. Implementa planes RCM y TPM, análisis de causa raíz, control de vibraciones y gestión de repuestos críticos. Administra presupuestos, contratos de servicio y equipos multidisciplinarios en plantas de operación continua.",
    educacion: "Ingeniería Civil Mecánica, Universidad Técnica Federico Santa María (2014). Diplomado en Gestión de Activos y Confiabilidad (2018). Certificación internacional en análisis de vibraciones nivel II.",
    habilidades: "Confiabilidad de activos, RCM, TPM, Análisis de causa raíz, Análisis de vibraciones, SAP PM, Gestión de repuestos, Gestión presupuestaria, Liderazgo técnico",
  },
  {
    nombre: "Ignacio Campos",
    correo: "ignacio.campos@example.com",
    telefono: "+56 9 6101 2406",
    cargo_postulado: "Mecánico de Mantenimiento Industrial",
    familia_cargo: "Operario Calificado",
    perfil_profesional: "Mecánico industrial con 7 años de experiencia en mantenimiento preventivo y correctivo. Repara bombas, motores, sistemas hidráulicos, generadores y equipos de proceso. Interpreta planos mecánicos, registra órdenes de trabajo y participa en detenciones programadas de planta.",
    educacion: "Técnico de Nivel Superior en Mecánica Industrial, INACAP (2017). Curso de soldadura básica y trabajo seguro con energías peligrosas (2022).",
    habilidades: "Mantenimiento preventivo, Mantenimiento correctivo, Sistemas hidráulicos, Bombas y motores, Interpretación de planos, Bloqueo de energías, Soldadura básica, Órdenes de trabajo",
  },
  {
    nombre: "Javiera Morales",
    correo: "javiera.morales@example.com",
    telefono: "+56 9 6101 2407",
    cargo_postulado: "Analista de Reclutamiento y Selección",
    familia_cargo: "Profesional B",
    perfil_profesional: "Psicóloga con 5 años de experiencia en reclutamiento masivo y posiciones técnicas para operaciones industriales. Conduce entrevistas por competencias, evaluaciones psicolaborales, onboarding y seguimiento de indicadores de rotación y tiempo de cobertura. Coordina procesos con jefaturas y mantiene registros confidenciales de candidatos.",
    educacion: "Psicología con mención en Psicología del Trabajo, Universidad de La Frontera (2019). Diplomado en Selección por Competencias y Gestión del Talento (2022).",
    habilidades: "Reclutamiento masivo, Entrevistas por competencias, Evaluación psicolaboral, Onboarding, Indicadores de rotación, Gestión de jefaturas, Confidencialidad, HRIS",
  },
  {
    nombre: "Felipe Andrade",
    correo: "felipe.andrade@example.com",
    telefono: "+56 9 6101 2408",
    cargo_postulado: "Coordinador de Logística y Abastecimiento",
    familia_cargo: "Supervisor B",
    perfil_profesional: "Coordinador logístico con 6 años de experiencia en abastecimiento de plantas, inventarios y distribución con cadena de frío. Negocia con proveedores, controla cobertura de insumos críticos y optimiza rutas de despacho. Utiliza indicadores de nivel de servicio, exactitud de inventario y cumplimiento de entregas.",
    educacion: "Ingeniería en Logística y Gestión de la Cadena de Suministro, Duoc UC (2018). Diplomado en Gestión de Compras y Abastecimiento (2021).",
    habilidades: "Gestión de inventarios, Cadena de frío, Abastecimiento, Negociación con proveedores, WMS, SAP MM, Planificación de rutas, Indicadores logísticos",
  },
  {
    nombre: "Nicole Vega",
    correo: "nicole.vega@example.com",
    telefono: "+56 9 6101 2409",
    cargo_postulado: "Operadora de Procesos",
    familia_cargo: "Operario Calificado",
    perfil_profesional: "Operadora con 2 años de experiencia en empaque, inspección visual y registro básico de producción en planta de alimentos. Cumple instrucciones de higiene y apoya al equipo en cambios de turno.",
    educacion: "Enseñanza media completa. Curso de manipulación higiénica de alimentos (2023).",
    habilidades: "Empaque, Inspección visual, Higiene de alimentos, Registro de producción, Trabajo en equipo",
  },
  {
    nombre: "Luis Navarro",
    correo: "luis.navarro@example.com",
    telefono: "",
    cargo_postulado: "Ayudante de Planta",
    familia_cargo: "Operario Calificado",
    perfil_profesional: "",
    educacion: "",
    habilidades: "",
  },
];

async function obtenerEstado(client) {
  const conteos = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM candidatos) AS candidatos,
      (SELECT COUNT(*)::int FROM solicitudes) AS solicitudes,
      (SELECT COUNT(*)::int FROM evaluaciones) AS evaluaciones,
      (SELECT COUNT(*)::int FROM archivos_candidato) AS archivos
  `);
  const columnas = await client.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'candidatos'
  `);
  return { conteos: conteos.rows[0], columnas: new Set(columnas.rows.map((row) => row.column_name)) };
}

async function main() {
  const client = await pool.connect();
  let transaccionIniciada = false;
  try {
    const estado = await obtenerEstado(client);
    const requeridas = ["nombre", "correo", "email", "telefono", "cargo_postulado", "familia_cargo", "perfil_profesional", "educacion", "habilidades"];
    const faltantes = requeridas.filter((columna) => !estado.columnas.has(columna));
    if (faltantes.length) throw new Error(`Faltan columnas requeridas en candidatos: ${faltantes.join(", ")}`);

    console.log("Estado actual:", estado.conteos);
    console.log(`Perfiles ficticios preparados: ${PERFILES.length}`);
    console.log(`- Completos o sólidos: ${PERFILES.length - 2}`);
    console.log("- Parciales: 1");
    console.log("- Sin información profesional: 1");

    if (!APLICAR) {
      console.log("\nModo inspección: no se modificó la base de datos.");
      console.log("Para reemplazar los datos ejecuta: node scripts/poblar-candidatos-demo.js --aplicar");
      return;
    }

    const archivos = await client.query(
      "SELECT id, drive_item_id, storage_provider, nombre_archivo FROM archivos_candidato ORDER BY id"
    );
    const fallosDrive = [];
    for (const archivo of archivos.rows.filter((item) => item.storage_provider === "google_drive")) {
      try {
        await eliminarArchivo(archivo.drive_item_id);
        console.log(`CV eliminado de Google Drive: ${archivo.nombre_archivo}`);
      } catch (error) {
        fallosDrive.push(archivo.nombre_archivo);
        console.warn(`No se pudo eliminar el archivo remoto ${archivo.nombre_archivo}: ${error.message}`);
      }
    }
    const legados = archivos.rows.filter((item) => item.storage_provider !== "google_drive");
    if (legados.length) {
      console.warn(`Se quitarán ${legados.length} referencias antiguas de OneDrive; sus archivos remotos no se modifican.`);
    }

    await client.query("BEGIN");
    transaccionIniciada = true;
    await client.query("DELETE FROM evaluaciones");
    await client.query("DELETE FROM solicitudes");
    await client.query("DELETE FROM archivos_candidato");
    await client.query("DELETE FROM candidatos");

    const insertar = `
      INSERT INTO candidatos
        (nombre, correo, email, telefono, cargo_postulado, familia_cargo, perfil_profesional, educacion, habilidades)
      VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, nombre, cargo_postulado
    `;
    for (const perfil of PERFILES) {
      const resultado = await client.query(insertar, [
        perfil.nombre,
        perfil.correo,
        perfil.telefono,
        perfil.cargo_postulado,
        perfil.familia_cargo,
        perfil.perfil_profesional,
        perfil.educacion,
        perfil.habilidades,
      ]);
      console.log(`Insertado #${resultado.rows[0].id}: ${resultado.rows[0].nombre} — ${resultado.rows[0].cargo_postulado}`);
    }

    await client.query("COMMIT");
    transaccionIniciada = false;

    const final = await obtenerEstado(client);
    console.log("Estado final:", final.conteos);
    if (final.conteos.candidatos !== PERFILES.length || final.conteos.solicitudes !== 0 || final.conteos.evaluaciones !== 0 || final.conteos.archivos !== 0) {
      throw new Error("La verificación final no coincide con el resultado esperado.");
    }
    if (fallosDrive.length) {
      console.warn(`Limpieza completada con ${fallosDrive.length} archivo(s) remoto(s) que requieren revisión manual en Google Drive.`);
    }
    console.log("Carga de demostración completada correctamente.");
  } catch (error) {
    if (transaccionIniciada) {
      await client.query("ROLLBACK");
      console.error("Se revirtió la transacción; no se aplicaron cambios parciales.");
    }
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
