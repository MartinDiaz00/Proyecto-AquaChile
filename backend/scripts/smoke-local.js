// Smoke test local de solo lectura (no muta datos salvo los PATCH indicados).
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { Pool } = require(path.join(__dirname, "..", "node_modules", "pg"));
const jwt = require(path.join(__dirname, "..", "node_modules", "jsonwebtoken"));
const ssl = process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false" };
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl });

async function main() {
  const admin = await pool.query("SELECT u.id FROM usuarios_sistema u JOIN roles_sistema r ON r.id=u.rol_id WHERE r.nombre='Administrador académico' AND u.activo ORDER BY u.id LIMIT 1");
  if (!admin.rows[0]) { console.log("SIN_ADMIN"); return; }
  const token = jwt.sign({ sub: String(admin.rows[0].id) }, process.env.JWT_SECRET, { expiresIn: "10m" });
  const cab = { Authorization: `Bearer ${token}` };
  const rutas = [
    "/api/candidatos",
    "/api/solicitudes",
    "/api/ofertas",
    "/api/postulaciones",
    "/api/mapa-talento",
    "/api/auth/usuarios",
    "/api/jefatura/resumen",
    "/api/archivos/cvs",
    "/api/calendario/eventos",
    "/api/documentos/solicitudes",
    "/api/postulaciones/00000000-0000-4000-8000-000000000000/carpeta",
  ];
  for (const ruta of rutas) {
    try {
      const r = await fetch(`http://localhost:4000${ruta}`, { headers: cab });
      const texto = await r.text();
      let detalle = "";
      try {
        const j = JSON.parse(texto);
        detalle = Array.isArray(j) ? `items=${j.length}` : (j.error || j.mensaje || "ok");
      } catch { detalle = texto.slice(0, 80); }
      console.log(`${r.status} ${ruta} :: ${detalle}`);
    } catch (e) {
      console.log(`ERROR_RED ${ruta} :: ${e.message}`);
    }
  }
}

main().catch((e) => console.error("SMOKE_ERROR", e.message)).finally(() => pool.end());
