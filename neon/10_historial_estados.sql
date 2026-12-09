-- Historial inmutable de cambios de estado para solicitudes y postulaciones.
-- No elimina ni reescribe estados existentes; se ejecuta después de 02 y 08.

CREATE TABLE IF NOT EXISTS historial_estados (
  id BIGSERIAL PRIMARY KEY,
  entidad_tipo VARCHAR(20) NOT NULL CHECK (entidad_tipo IN ('solicitud', 'postulacion')),
  entidad_id BIGINT NOT NULL CHECK (entidad_id > 0),
  estado_anterior VARCHAR(40),
  estado_nuevo VARCHAR(40) NOT NULL,
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('avance', 'reversion')),
  motivo TEXT NOT NULL DEFAULT '',
  usuario_id INTEGER REFERENCES usuarios_sistema(id) ON DELETE SET NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (tipo <> 'reversion' OR btrim(motivo) <> '')
);

CREATE INDEX IF NOT EXISTS idx_historial_estados_entidad
  ON historial_estados (entidad_tipo, entidad_id, creado_en DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_historial_estados_usuario
  ON historial_estados (usuario_id, creado_en DESC);

-- El historial es de solo anexado: nunca se edita ni elimina.
CREATE OR REPLACE FUNCTION impedir_modificacion_historial_estados()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'El historial de estados es inmutable: no se permite % en historial_estados', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_estados_inmutable ON historial_estados;
CREATE TRIGGER trg_historial_estados_inmutable
  BEFORE UPDATE OR DELETE ON historial_estados
  FOR EACH ROW EXECUTE FUNCTION impedir_modificacion_historial_estados();

COMMENT ON TABLE historial_estados IS
  'Bitácora inmutable de avances y reversiones de estado con motivo, usuario y fecha.';
COMMENT ON COLUMN historial_estados.motivo IS
  'Obligatorio en reversiones; se conserva también para avances cuando se informa.';
