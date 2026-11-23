-- Guarda las respuestas del formulario de contacto recibidas desde Google Forms.
-- Ejecutar en Neon. No modifica ni elimina otras tablas o datos.

CREATE TABLE IF NOT EXISTS mensajes_contacto (
  id BIGSERIAL PRIMARY KEY,
  form_response_id VARCHAR(500) NOT NULL UNIQUE,
  nombre VARCHAR(150) NOT NULL,
  correo VARCHAR(255) NOT NULL,
  institucion VARCHAR(200) NOT NULL DEFAULT '',
  asunto VARCHAR(200) NOT NULL,
  mensaje TEXT NOT NULL,
  recibido_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mensajes_contacto_recibido_en
  ON mensajes_contacto(recibido_en DESC);
