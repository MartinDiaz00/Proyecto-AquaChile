-- Alinea el CHECK de postulaciones.estado con el dominio compartido
-- (shared/estados.json): Recibida, En revisión, Evaluando, Descartada, Contratada.
-- En la base real existía un CHECK legado con 'Derivada a evaluación', que hacía
-- fallar (23514) los cambios a Evaluando/Descartada/Contratada desde la aplicación.
-- Ejecutar DESPUÉS de 12_rut_candidatos.sql. Idempotente.

UPDATE postulaciones
   SET estado = 'Evaluando'
 WHERE estado = 'Derivada a evaluación';

ALTER TABLE postulaciones DROP CONSTRAINT IF EXISTS postulaciones_estado_check;

DO $$
BEGIN
  ALTER TABLE postulaciones ADD CONSTRAINT postulaciones_estado_check
    CHECK (estado IN ('Recibida', 'En revisión', 'Evaluando', 'Descartada', 'Contratada'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
