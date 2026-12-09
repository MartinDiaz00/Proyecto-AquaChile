-- RUT chileno opcional para candidatos (Fase 3).
-- Ejecutar en Neon DESPUÉS de 11_notificaciones_calendario_jefatura.sql. Idempotente.
-- Se guarda normalizado sin puntos, con guión: 12345678-5. NULL = sin RUT informado.

ALTER TABLE candidatos
  ADD COLUMN IF NOT EXISTS rut VARCHAR(10);

CREATE UNIQUE INDEX IF NOT EXISTS idx_candidatos_rut_unico
  ON candidatos (rut)
  WHERE rut IS NOT NULL;

COMMENT ON COLUMN candidatos.rut IS 'RUT chileno normalizado (sin puntos, con dígito verificador), único cuando está informado';
