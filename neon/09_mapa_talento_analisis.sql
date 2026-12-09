-- Historial persistente de análisis del mapa de talento.
-- No reemplaza candidatos ni guarda datos personales adicionales: solo el resultado
-- agregado y los parámetros explícitos usados para generarlo.
-- Idempotente y no destructivo.

CREATE TABLE IF NOT EXISTS mapa_talento_analisis (
  id BIGSERIAL PRIMARY KEY,
  parametros_usados JSONB NOT NULL DEFAULT '{}'::jsonb,
  resultado JSONB NOT NULL,
  creado_por INTEGER REFERENCES usuarios_sistema(id) ON DELETE SET NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (jsonb_typeof(parametros_usados) = 'object'),
  CHECK (jsonb_typeof(resultado) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_mapa_talento_analisis_fecha
  ON mapa_talento_analisis (creado_en DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_mapa_talento_analisis_usuario
  ON mapa_talento_analisis (creado_por, creado_en DESC);

COMMENT ON TABLE mapa_talento_analisis IS
  'Historial de análisis agregados del mapa de talento con parámetros y resultado JSON; requiere revisión humana.';
COMMENT ON COLUMN mapa_talento_analisis.parametros_usados IS
  'Modo de análisis y criterios explícitos; nunca credenciales ni datos de contacto.';
COMMENT ON COLUMN mapa_talento_analisis.resultado IS
  'Grupos y perfiles sin datos devueltos por el agrupador; no contiene CV ni información sensible.';
