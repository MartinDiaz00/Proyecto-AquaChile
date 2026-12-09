# Procedimiento de entrega en Git (sin `.git` en la carpeta de trabajo)

Estado verificado en Fase 0: la carpeta local **no** contiene `.git`. Por instrucción de la fase, **no** se ejecuta `git init` sobre ella. El trabajo debe llevarse al repositorio público clonándolo en una ubicación nueva.

## Procedimiento para el equipo

1. Clonar el repositorio público en una carpeta nueva (no sobre esta copia):

   ```powershell
   git clone https://github.com/MartinDiaz00/Proyecto-AquaChile.git C:\Users\ignac\Desktop\Proyecto-AquaChile
   cd C:\Users\ignac\Desktop\Proyecto-AquaChile
   ```

2. Crear la rama de entrega desde `main` y trabajar solo ahí:

   ```powershell
   git checkout main
   git pull --ff-only
   git checkout -b feat/entrega-eft
   ```

3. Copiar desde la carpeta de trabajo verificada **solo** los archivos fuente y de documentación modificados, excluyendo siempre: `.env` (en cualquier capa), `node_modules/`, `dist/`, `coverage/`, `storage/` y cualquier CV o dato real.

4. Antes del primer commit, escanear el diff en busca de secretos (nunca commitear valores reales; las credenciales demo solo pueden referenciarse como `DEMO_EMAIL`/`DEMO_PASSWORD`):

   ```powershell
   git status --short
   git diff --stat
   git diff | Select-String -Pattern 'password|secret|api[_-]?key|token\s*=' -CaseSensitive:$false
   ```

   Revisar además que `.gitignore` excluya `.env`, `node_modules`, `dist` y `coverage`, y que `.env.example` no contenga valores reales.

5. Correr la verificación local en el clon antes de commitear (pruebas de ambas capas y build del frontend; ver comandos en `docs/INFORME_PRUEBAS.md`).

6. Commits por funcionalidad con Conventional Commits, por ejemplo:

   ```text
   feat(backend): migración 11, notificaciones, Calendar/Meet, carpeta y jefatura
   feat(frontend): kanban, panel de jefatura y carpeta de postulación
   docs: estado verificado, pendientes e informe de pruebas de Fase 0
   ```

7. Subir la rama y abrir el PR hacia `main` para revisión del equipo (no pushear directo a `main`):

   ```powershell
   git push -u origin feat/entrega-eft
   ```

## Identidad solicitada para los commits

- Usuario: `MartinDiaz00`
- Correo: `maa.diazg@duocuc.cl`

Solo debe usarse tras confirmación explícita del equipo y con el escaneo de secretos del paso 4 ejecutado. Ningún commit de esta sesión fue creado todavía.
