# Decisiones

## 2026-12-08 — Ejecutar Fase 0 y detenerse

- **Decisión:** la línea `FASE A EJECUTAR` llegó sin completar, por lo que se ejecutó únicamente la Fase 0 (verificación de solo lectura) y se detuvo la sesión, según la sección 3 del encargo.
- **Alternativa descartada:** continuar directamente con cobertura (Fase 1) o funcionalidades (Fase 3) asumiendo el reporte del equipo.
- **Motivo:** el propio encargo define ese comportamiento ante la ausencia de fase indicada; además la verificación confirmó diferencias relevantes no reportadas (OpenAPI manual e incompleta, sin tutorial, sin simulación Entra ID, sin validación de RUT/+56 y vulnerabilidades críticas/altas en dependencias), que cambian el orden de trabajo de las fases siguientes.

## 2026-12-08 — No aplicar `npm audit fix` en Fase 0

- **Decisión:** registrar los hallazgos de `npm audit` en `docs/ESTADO_VERIFICADO.md` sin corregirlos en esta fase.
- **Alternativa descartada:** ejecutar `npm audit fix` (o `--force`) de inmediato.
- **Motivo:** la Fase 0 es de solo lectura; los arreglos tocan dependencias runtime sensibles (`proxy-addr`/`express`, `express-rate-limit`) y el frontend depende de `xlsx` sin fix publicado, por lo que requieren una fase con pruebas de regresión antes/después y aprobación del equipo.

## 2026-12-08 — Cobertura frontend con inclusión completa (`all: true`)

- **Decisión:** configurar la cobertura del frontend con `all: true` e `include: src/**/*.{js,jsx}` (excluyendo solo pruebas y el punto de entrada `src/main.jsx`), con umbral `lines: 85` en `vite.config.js`.
- **Alternativa descartada:** mantener la medición previa de Vitest sin `all`, que solo contaba los módulos cargados por las pruebas (1157 líneas) y dejaba fuera páginas completas sin tocar (p. ej. `Candidatos.jsx`, `OfertasAdmin.jsx`, `Usuarios.jsx`).
- **Motivo:** la medición por defecto inflaba el porcentaje y equivalía a excluir archivos de negocio, prohibido por el encargo. Con inclusión completa el denominador real es 1794 líneas y el resultado de Fase 1 es 93,31 % sin exclusiones de negocio; el backend ya medía con `c8 --all` sobre sus carpetas.

## 2026-12-08 — Continuar Fases 2, 3, 4 (acotada) y 6 en una sesión; Fase 5 bloqueada

- **Decisión:** por instrucción explícita del usuario se avanzó sin detenerse: Fase 2 (scripts de prueba real, sin ejecutarlos contra servicios), Fase 3 (Swagger completo, fallback de IA, RUT/teléfono, tutorial y documento Entra), Fase 4 acotada a tokens/contraste sin tocar el login, y Fase 6 (documentación de entrega y script de verificación). La Fase 5 (E2E con navegador) **no** se ejecutó: faltan `DEMO_EMAIL`/`DEMO_PASSWORD` y la reautorización de Google, y se dejó registrada con sus pasos exactos en `docs/PENDIENTES.md`.
- **Alternativas descartadas:** detener el trabajo tras cada fase; ejecutar envíos reales de Resend/Calendar sin destinatario ni autorización verificados; rediseñar el login junto con el resto de la interfaz.
- **Motivo:** el encargo prohíbe presentar mocks como integraciones reales y tocar el login sin aprobación; las integraciones reales quedan como scripts ejecutables por el equipo con su validación humana.

## 2026-12-08 — Swagger con definición central + swagger-jsdoc

- **Decisión:** mantener la especificación OpenAPI como objeto central en `backend/docs/openapi.js` (completada a 47 rutas) procesada con `swagger-jsdoc` (`apis: []`) y servida con `swagger-ui-express` en `/api/docs`, sin CDN externo.
- **Alternativa descartada:** reescribir todas las rutas con comentarios `@swagger`.
- **Motivo:** la definición central ya existía y funcionaba; reescribirla como JSDoc disperso arriesgaba romper rutas operativas (regla de conservar lo que funciona) por un cambio solo de forma. El resultado verificable es el mismo: UI en `/api/docs` y JSON completo en `/api/openapi.json`.

## 2026-12-08 — Correcciones Ofertas/postulaciones contra la BD real (cast `$1::varchar` y migración 13)

- **Decisión:** corregir el `PATCH /ofertas/:id/publicacion` con cast explícito `$1::varchar` y crear la migración `13_alinear_estado_postulaciones.sql` (aplicada en Neon) que alinea el CHECK de `postulaciones.estado` con el dominio compartido, mapeando el legado `Derivada a evaluación` → `Evaluando`.
- **Alternativa descartada:** cambiar los estados del dominio a los 3 valores legados de la base desplegada.
- **Motivo:** diagnóstico contra la BD real: PostgreSQL rechazaba deducir el tipo de `$1` (42P08) al mezclar `estado = $1` con `publicada = ($1 = 'publicada')`, y el CHECK legado rechazaba `Evaluando`/`Descartada`/`Contratada` (23514) aunque frontend y dominio ya los definían. Ambas ramas de publicación y la aceptación de una postulación real quedaron verificadas por HTTP (200).

## 2026-12-08 — Propuesta (sin aplicar): JWT del login a cookie httpOnly

- **Decisión:** no modificar el login en esta sesión; dejar la propuesta registrada.
- **Alternativa descartada:** migrar el token a cookie `httpOnly`/`SameSite`/`Secure` ahora.
- **Motivo:** el encargo prohíbe tocar el login sin aprobación del equipo. El riesgo vigente (JWT en `localStorage`/`sessionStorage`, robo vía XSS) ya está reportado como S02 en `docs/AUDITORIA.md`. La migración exige cambiar `frontend/src/context/AuthContext.jsx`, `frontend/src/services/api.js` y el emisor/verificador del backend, con pruebas de sesión en navegador; debe aprobarse y ejecutarse como cambio propio, nunca mezclado con el rediseño visual.
