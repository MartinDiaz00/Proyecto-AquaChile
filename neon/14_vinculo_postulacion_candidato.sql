-- Vínculo explícito postulación -> candidato para el Perfil 360 (Fase 3 ampliada).
-- Ejecutar DESPUÉS de 13_alinear_estado_postulaciones.sql. Idempotente.
-- En bases nuevas la columna puede no existir; en la base real ya existe como legado.

ALTER TABLE postulaciones
  ADD COLUMN IF NOT EXISTS candidato_id INTEGER REFERENCES candidatos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_postulaciones_candidato
  ON postulaciones (candidato_id);

CREATE INDEX IF NOT EXISTS idx_postulaciones_correo_lower
  ON postulaciones (LOWER(correo));

-- Respaldo por correo único: si hay exactamente un candidato con el mismo
-- correo normalizado, se sugiere automáticamente el vínculo al abrir el expediente.
UPDATE postulaciones p
   SET candidato_id = c.id
  FROM candidatos c
 WHERE p.candidato_id IS NULL
   AND LOWER(BTRIM(p.correo)) = LOWER(BTRIM(c.correo))
   AND (SELECT COUNT(*) FROM candidatos c2 WHERE LOWER(BTRIM(c2.correo)) = LOWER(BTRIM(p.correo))) = 1;

COMMENT ON COLUMN postulaciones.candidato_id IS 'Candidato interno vinculado a esta postulación (Perfil 360); NULL si aún no se vincula';
