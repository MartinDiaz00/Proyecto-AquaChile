-- Cierre EFT: estados de oferta, código de carpeta, fecha límite, notificaciones,
-- persistencia local de eventos de Calendar/Meet y documentos de la carpeta.
-- Ejecutar en Neon DESPUÉS de 10_historial_estados.sql. Idempotente; no elimina datos.
-- Compatibilidad: en la base real las postulaciones usan UUID; en una base creada
-- desde 08 usan BIGINT. El código/carpeta y las FK se adaptan a ambos casos.

-- 0) El historial admite IDs numéricos (solicitud) y UUID (postulación real).
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'historial_estados'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%entidad_id%'
  LOOP
    EXECUTE 'ALTER TABLE historial_estados DROP CONSTRAINT ' || quote_ident(r.conname);
  END LOOP;
END $$;

ALTER TABLE historial_estados
  ALTER COLUMN entidad_id TYPE TEXT USING entidad_id::text;

-- 1) Ofertas: ciclo de vida completo. `publicada` se mantiene por compatibilidad
--    y queda sincronizada desde el backend (publicada = estado = 'publicada').
ALTER TABLE ofertas
  ADD COLUMN IF NOT EXISTS estado VARCHAR(20) NOT NULL DEFAULT 'borrador';

UPDATE ofertas
   SET estado = CASE WHEN publicada THEN 'publicada' ELSE 'borrador' END
 WHERE estado IS NULL OR estado = 'borrador' AND publicada;

ALTER TABLE ofertas DROP CONSTRAINT IF EXISTS ofertas_estado_check;
ALTER TABLE ofertas ADD CONSTRAINT ofertas_estado_check
  CHECK (estado IN ('borrador', 'publicada', 'despublicada', 'cerrada'));

CREATE INDEX IF NOT EXISTS idx_ofertas_estado_fecha
  ON ofertas (estado, fecha_publicacion DESC, id DESC);

-- 2) Solicitudes: fecha límite y evaluador asignado (para Kanban y jefatura).
ALTER TABLE solicitudes
  ADD COLUMN IF NOT EXISTS fecha_limite DATE,
  ADD COLUMN IF NOT EXISTS evaluador_id INTEGER REFERENCES usuarios_sistema(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_solicitudes_fecha_limite
  ON solicitudes (fecha_limite)
  WHERE estado <> 'Finalizada';
CREATE INDEX IF NOT EXISTS idx_solicitudes_evaluador
  ON solicitudes (evaluador_id);

-- 3) Postulaciones: código único y nombre de la carpeta privada.
ALTER TABLE postulaciones
  ADD COLUMN IF NOT EXISTS codigo VARCHAR(20),
  ADD COLUMN IF NOT EXISTS carpeta_nombre VARCHAR(255);

UPDATE postulaciones
   SET codigo = CASE
     WHEN id::text ~ '^[0-9]+$' THEN 'POST-' || lpad(id::text, 6, '0')
     ELSE 'POST-' || upper(substr(replace(id::text, '-', ''), 1, 12))
   END
 WHERE codigo IS NULL;

UPDATE postulaciones
   SET carpeta_nombre = nombre || ' (' || codigo || ')'
 WHERE carpeta_nombre IS NULL AND codigo IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_postulaciones_codigo_unico
  ON postulaciones (codigo)
  WHERE codigo IS NOT NULL;

-- 4) Documentos adicionales de la carpeta de postulación (informe/transcripción).
-- El tipo de postulacion_id se toma del esquema real (UUID o BIGINT) para que la FK exista.
DO $$
DECLARE tipo_id TEXT;
BEGIN
  SELECT data_type INTO tipo_id
    FROM information_schema.columns
   WHERE table_name = 'postulaciones' AND column_name = 'id';
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS documentos_postulacion (
       id BIGSERIAL PRIMARY KEY,
       postulacion_id %s NOT NULL REFERENCES postulaciones(id) ON DELETE CASCADE,
       tipo VARCHAR(30) NOT NULL CHECK (tipo IN (''informe_psicolaboral'', ''transcripcion'', ''otro'')),
       drive_item_id VARCHAR(255) NOT NULL UNIQUE,
       nombre_archivo VARCHAR(255) NOT NULL,
       web_url TEXT,
       tipo_contenido VARCHAR(150) NOT NULL,
       tamano_bytes BIGINT NOT NULL CHECK (tamano_bytes > 0),
       storage_provider VARCHAR(30) NOT NULL DEFAULT ''google_drive''
         CHECK (storage_provider = ''google_drive''),
       subido_por INTEGER REFERENCES usuarios_sistema(id) ON DELETE SET NULL,
       creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )', tipo_id);
END $$;

CREATE INDEX IF NOT EXISTS idx_documentos_postulacion_principal
  ON documentos_postulacion (postulacion_id, creado_en DESC);

-- 5) Registro de notificaciones enviadas por Resend (éxito, fallo u omisión).
CREATE TABLE IF NOT EXISTS notificaciones (
  id BIGSERIAL PRIMARY KEY,
  evento VARCHAR(60) NOT NULL,
  destinatario VARCHAR(255),
  entidad_tipo VARCHAR(30),
  entidad_id TEXT,
  asunto VARCHAR(255),
  estado VARCHAR(20) NOT NULL
    CHECK (estado IN ('enviada', 'fallida', 'omitida')),
  proveedor_id VARCHAR(255),
  error TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_evento_creado
  ON notificaciones (evento, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_notificaciones_entidad
  ON notificaciones (entidad_tipo, entidad_id, creado_en DESC);

-- 6) Espejo local de los eventos de Google Calendar (con Meet cuando aplica).
CREATE TABLE IF NOT EXISTS eventos_calendario (
  id BIGSERIAL PRIMARY KEY,
  google_event_id VARCHAR(255) NOT NULL UNIQUE,
  candidato_id INTEGER REFERENCES candidatos(id) ON DELETE SET NULL,
  solicitud_id INTEGER REFERENCES solicitudes(id) ON DELETE SET NULL,
  tipo VARCHAR(60),
  resumen VARCHAR(255),
  descripcion TEXT,
  ubicacion VARCHAR(255),
  inicio TIMESTAMPTZ,
  fin TIMESTAMPTZ,
  estado VARCHAR(30) NOT NULL DEFAULT 'confirmada',
  meet_link TEXT,
  html_link TEXT,
  invitados JSONB NOT NULL DEFAULT '[]'::jsonb,
  creado_por INTEGER REFERENCES usuarios_sistema(id) ON DELETE SET NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_eventos_calendario_inicio
  ON eventos_calendario (inicio);
CREATE INDEX IF NOT EXISTS idx_eventos_calendario_candidato
  ON eventos_calendario (candidato_id, inicio);

COMMENT ON TABLE notificaciones IS 'Trazabilidad de correos Resend del proceso de reclutamiento';
COMMENT ON TABLE eventos_calendario IS 'Persistencia local de citas de Google Calendar y enlaces Meet';
COMMENT ON TABLE documentos_postulacion IS 'Informe psicolaboral y transcripción asociados a la carpeta privada de una postulación';
