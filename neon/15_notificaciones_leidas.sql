-- Estado leído/no leído para el centro de notificaciones in-app.
-- Ejecutar DESPUÉS de 11_notificaciones_calendario_jefatura.sql. Idempotente.

ALTER TABLE notificaciones
  ADD COLUMN IF NOT EXISTS leida_en TIMESTAMPTZ;

COMMENT ON COLUMN notificaciones.leida_en IS 'Cuándo fue marcada como leída en la bandeja in-app; NULL = no leída';
