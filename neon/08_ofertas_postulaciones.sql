-- Ofertas laborales públicas y postulaciones con CV en Google Drive.
-- Ejecutar en Neon. El script es idempotente y no elimina tablas ni datos existentes.

CREATE TABLE IF NOT EXISTS ofertas (
  id BIGSERIAL PRIMARY KEY,
  cargo VARCHAR(150) NOT NULL CHECK (btrim(cargo) <> ''),
  categoria VARCHAR(100) NOT NULL CHECK (btrim(categoria) <> ''),
  ubicacion VARCHAR(200) NOT NULL CHECK (btrim(ubicacion) <> ''),
  modalidad VARCHAR(20) NOT NULL
    CHECK (modalidad IN ('presencial', 'hibrida', 'remota')),
  fecha_publicacion DATE NOT NULL,
  cupos INTEGER NOT NULL CHECK (cupos >= 1),
  descripcion TEXT NOT NULL CHECK (btrim(descripcion) <> ''),
  funciones TEXT NOT NULL CHECK (btrim(funciones) <> ''),
  requisitos TEXT NOT NULL CHECK (btrim(requisitos) <> ''),
  beneficios TEXT NOT NULL DEFAULT '',
  sueldo_min NUMERIC(14, 2) CHECK (sueldo_min IS NULL OR sueldo_min >= 0),
  sueldo_max NUMERIC(14, 2) CHECK (sueldo_max IS NULL OR sueldo_max >= 0),
  publicada BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (sueldo_min IS NULL OR sueldo_max IS NULL OR sueldo_max >= sueldo_min)
);

CREATE INDEX IF NOT EXISTS idx_ofertas_publicadas_fecha
  ON ofertas (fecha_publicacion DESC, id DESC)
  WHERE publicada = TRUE;
CREATE INDEX IF NOT EXISTS idx_ofertas_publicadas_categoria
  ON ofertas (categoria)
  WHERE publicada = TRUE;

CREATE TABLE IF NOT EXISTS postulaciones (
  id BIGSERIAL PRIMARY KEY,
  oferta_id BIGINT NOT NULL REFERENCES ofertas(id) ON DELETE RESTRICT,
  nombre VARCHAR(150) NOT NULL CHECK (btrim(nombre) <> ''),
  correo VARCHAR(255) NOT NULL CHECK (btrim(correo) <> ''),
  telefono VARCHAR(50) NOT NULL DEFAULT '',
  estado VARCHAR(30) NOT NULL DEFAULT 'Recibida'
    CHECK (estado IN ('Recibida', 'En revisión', 'Evaluando', 'Descartada', 'Contratada')),
  drive_item_id VARCHAR(255),
  storage_provider VARCHAR(30)
    CHECK (storage_provider IS NULL OR storage_provider = 'google_drive'),
  nombre_archivo VARCHAR(255),
  web_url TEXT,
  tipo_contenido VARCHAR(150),
  tamano_bytes BIGINT CHECK (tamano_bytes IS NULL OR tamano_bytes > 0),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (
      drive_item_id IS NULL AND storage_provider IS NULL AND nombre_archivo IS NULL AND
      web_url IS NULL AND tipo_contenido IS NULL AND tamano_bytes IS NULL
    ) OR (
      drive_item_id IS NOT NULL AND storage_provider IS NOT NULL AND nombre_archivo IS NOT NULL AND
      web_url IS NOT NULL AND tipo_contenido IS NOT NULL AND tamano_bytes IS NOT NULL
    )
  )
);

-- Compatibilidad con versiones anteriores sin borrar ni reemplazar registros.
ALTER TABLE ofertas
  ADD COLUMN IF NOT EXISTS sueldo_min NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS sueldo_max NUMERIC(14, 2);

ALTER TABLE ofertas DROP CONSTRAINT IF EXISTS ofertas_modalidad_check;
UPDATE ofertas SET modalidad = LOWER(TRANSLATE(modalidad, 'Áá', 'Aa'));
UPDATE ofertas SET modalidad = 'hibrida' WHERE modalidad = 'híbrida';
ALTER TABLE ofertas ADD CONSTRAINT ofertas_modalidad_check
  CHECK (modalidad IN ('presencial', 'hibrida', 'remota'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='ofertas' AND column_name='sueldo') THEN
    UPDATE ofertas SET sueldo_min = sueldo WHERE sueldo_min IS NULL;
  END IF;
END $$;

ALTER TABLE postulaciones
  ADD COLUMN IF NOT EXISTS nombre VARCHAR(150) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS correo VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS telefono VARCHAR(50) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS drive_item_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS storage_provider VARCHAR(30),
  ADD COLUMN IF NOT EXISTS nombre_archivo VARCHAR(255),
  ADD COLUMN IF NOT EXISTS web_url TEXT,
  ADD COLUMN IF NOT EXISTS tipo_contenido VARCHAR(150),
  ADD COLUMN IF NOT EXISTS tamano_bytes BIGINT;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='postulaciones' AND column_name='candidato_id') THEN
    ALTER TABLE postulaciones ALTER COLUMN candidato_id DROP NOT NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='postulaciones' AND column_name='cv_nombre') THEN
    ALTER TABLE postulaciones ALTER COLUMN cv_nombre DROP NOT NULL;
    UPDATE postulaciones SET nombre_archivo = cv_nombre WHERE nombre_archivo IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='postulaciones' AND column_name='cv_ruta') THEN
    ALTER TABLE postulaciones ALTER COLUMN cv_ruta DROP NOT NULL;
    UPDATE postulaciones SET web_url = cv_ruta WHERE web_url IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='postulaciones' AND column_name='cv_tipo') THEN
    ALTER TABLE postulaciones ALTER COLUMN cv_tipo DROP NOT NULL;
    UPDATE postulaciones SET tipo_contenido = cv_tipo WHERE tipo_contenido IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='postulaciones' AND column_name='cv_tamano') THEN
    ALTER TABLE postulaciones ALTER COLUMN cv_tamano DROP NOT NULL;
    UPDATE postulaciones SET tamano_bytes = cv_tamano WHERE tamano_bytes IS NULL;
  END IF;
END $$;

-- Una persona puede postular una sola vez con el mismo correo a cada oferta.
CREATE UNIQUE INDEX IF NOT EXISTS idx_postulaciones_oferta_correo_unico
  ON postulaciones (oferta_id, LOWER(correo)) WHERE correo <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_postulaciones_drive_item_unico
  ON postulaciones (drive_item_id)
  WHERE drive_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_postulaciones_oferta
  ON postulaciones (oferta_id);
CREATE INDEX IF NOT EXISTS idx_postulaciones_estado
  ON postulaciones (estado);
CREATE INDEX IF NOT EXISTS idx_postulaciones_creado
  ON postulaciones (creado_en DESC, id DESC);

COMMENT ON TABLE ofertas IS 'Ofertas laborales administradas internamente y publicadas para postulación externa';
COMMENT ON TABLE postulaciones IS 'Postulaciones públicas a ofertas, con metadatos privados del CV almacenado en Google Drive';
