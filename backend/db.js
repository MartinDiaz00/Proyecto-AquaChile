const { Pool } = require("pg");
require("dotenv").config();

// Neon usa TLS con certificado válido. No desactives la verificación salvo en un
// entorno de desarrollo controlado y de forma explícita.
const sinSsl = process.env.DATABASE_SSL === "false";
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sinSsl ? false : { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false" },
});

module.exports = pool;