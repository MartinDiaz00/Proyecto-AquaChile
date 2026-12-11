# Estado verificado — Fase 0

Verificación de solo lectura ejecutada el 2026-12-08 sobre la carpeta de trabajo local.
Método: ejecución de pruebas/build/arranque, consultas `information_schema` de solo lectura en Neon y revisión de código por búsqueda. No se modificó código de aplicación en esta fase.

## 1. Comparación con el reporte del equipo

| Ítem reportado | Verificación Fase 0 | Resultado |
|---|---|---|
| Backend 77/77 | `npm.cmd run test:all` en `backend/` | **Coincide:** 77 pass, 0 fail |
| Frontend 38/38 en 16 archivos | `npm.cmd test` en `frontend/` | **Coincide:** 16 archivos, 38 pass |
| Build frontend correcto | `npm.cmd run build` | **Coincide:** built OK (persiste el warning de chunk > 500 kB, previo) |
| Backend arranca | `npm.cmd run dev` + `GET /health` | **Coincide:** `{"ok":true}`; `GET /api/ofertas/publicas` devolvió 2 ofertas |
| Cobertura 62,86 % / 68,62 % | No re-medida en Fase 0 (eso corresponde a Fase 1) | **Actualizado en Fase 1:** backend 91,97 % y frontend 92,28 % con inclusión completa de archivos; ver `docs/INFORME_PRUEBAS.md` |
| Migración 11 aplicada | Consultas de solo lectura (ver §2) | **Confirmada** |
| Sin `.git` local | `Test-Path .git` → False | **Confirmado**; ver `docs/ENTREGA_GIT.md`. No se hizo `git init` |

Al inicio de la verificación los puertos 4000 y 5173 estaban libres (servidores apagados); se levantó el backend solo para la comprobación de arranque/salud.

## 2. Base de datos (solo lectura)

Columnas presentes: `ofertas.estado`, `solicitudes.fecha_limite`, `solicitudes.evaluador_id`, `postulaciones.codigo`, `postulaciones.carpeta_nombre`, `historial_estados.entidad_id` (TEXT). Tablas presentes: `notificaciones`, `eventos_calendario`, `documentos_postulacion`, `historial_estados`, `mapa_talento_analisis`. `postulaciones.id` es UUID en esta base. Conteos al verificar: 3 ofertas (1 borrador, 2 publicadas), 1 postulación (con código), 3 solicitudes, 0 notificaciones/eventos/documentos registrados.

## 3. Lista «Por verificar»

| Punto | Estado | Evidencia / brecha |
|---|---|---|
| Swagger/OpenAPI en `/api/docs` | **Parcial** | Existe UI en `/api/docs` y `/api/openapi.json` desde `backend/docs/openapi.js` (registrado en `backend/server.js:88`), pero la especificación es manual: **no** hay `swagger-jsdoc` ni `swagger-ui-express` en `backend/package.json`, y no cubre todos los routers montados en `server.js` (quedan fuera, entre otros, `mapa-talento`, `documentos`, `ia`, `archivos`, `usuarios`, `contacto`). Fase 3 debe completarla. |
| IA con criterios, sesgos y revisión humana | **Parcial** | La UI sí muestra criterios y la advertencia de revisión humana obligatoria (`frontend/src/pages/MapaTalento.jsx:79`, `:151`; `PlanillaInteligente.jsx`; `NuevaSolicitud.jsx:291`). Brecha: el proveedor es único (Ollama por `OLLAMA_URL`/`OLLAMA_MODEL`, `backend/services/llm.jsx:3`) y sin un fallback determinista general: si Ollama no responde, las rutas de IA devuelven error (p. ej. `backend/routes/ia.js:110`). |
| Tutorial guiado por rol | **Faltante** | Sin coincidencias de tutorial/tour/guía guiada en `frontend/src` (búsqueda sin resultados). |
| Simulación Entra ID + `@aquachile.cl` | **Parcial** | La validación de dominio interno sí existe en backend (`backend/utils/correoInstitucional.js:2`, `INTERNAL_EMAIL_DOMAIN` por defecto `aquachile.cl`) y restringe la creación de cuentas internas. **No** existe flujo ni documento de simulación de Microsoft Entra ID (sin coincidencias de Entra/SSO en el código). |
| Mapa de talento persistente | **Implementado** | Migración 09 y tabla `mapa_talento_analisis` presentes en la BD; la vista carga el último análisis y un selector de historial (`frontend/src/pages/MapaTalento.jsx:52`, `:154`) y el análisis muestra revisión humana obligatoria (`:151`). |
| Reversión de postulación con motivo | **Implementado** | `PATCH /postulaciones/:id/estado` usa el servicio transaccional con historial (`backend/routes/postulaciones.js`, `backend/services/historialEstados.js`); la reversión exige motivo vía `backend/domain/estados.js` y `shared/estados.json`. El historial admite IDs numéricos y UUID. |
| Bitácora por solicitud | **Implementado** (como historial de estados) | `GET /solicitudes/:id/historial` (`backend/routes/solicitudes.js`) y línea de tiempo en `frontend/src/pages/DetalleSolicitud.jsx:187`. Alcance real: registra cambios de estado con usuario, fecha y motivo; no incluye anotaciones libres de bitácora. |
| Vista de postulante / portal público | **Implementado** | Rutas públicas sin login `/oportunidades`, detalle y `/postular/:id` (`frontend/src/App.jsx`); búsqueda por texto y filtro por categoría en `frontend/src/pages/Oportunidades.jsx:7` (no hay filtro por modalidad/ubicación como formulario dedicado, aunque ambos campos se muestran y la búsqueda los incluye). |
| Documentos PDF por defecto + editable | **Implementado** | `backend/routes/documentos.js`: PDF por defecto (`application/pdf`) y DOCX editable bajo demanda en CV; listado e informe en PDF (`:47`, `:75`, `:97`). |
| Logotipo y paleta AquaChile | **Parcial** | **No** existe el logotipo oficial en `frontend/public/brand/` (solo `README.md` marcador); `frontend/src/components/Brand.jsx` es un marcador provisional. La paleta en `frontend/src/styles/theme.css` es una derivación no oficial documentada en `docs/MARCA.md:11`. Requiere entrega humana del archivo/manual. |
| Validación de RUT y teléfono +56 | **Faltante** | No hay campo RUT ni algoritmo de dígito verificador en frontend ni backend. El teléfono solo aparece como placeholder/tests (`+56 9 ...` en `Candidatos.jsx:481`); no hay validación de formato +56 en `frontend/src/utils/validaciones.js` ni en las rutas. |

## 4. Dependencias (`npm audit`, sin aplicar correcciones en Fase 0)

**Backend — 15 vulnerabilidades: 2 críticas, 4 altas, 9 moderadas.**

- Críticas: `proxy-addr` 1.1.0–2.0.7 (GHSA-jqcg-44mw-7w3h, suplantación de IP vía subred IPv4-mapped IPv6 en trust proxy; hay fix) y `cross-spawn` 7.0.0–7.1.0 (inyección de comandos en Windows; asociada a tooling de desarrollo vía `nodemon`).
- Altas: `body-parser` 2.0.0–2.3.0 (DoS), `brace-expansion` 4.0.0–5.0.11 (DoS por expansión), `express-rate-limit` 8.0.1–8.5.0 junto a `ip-address` ≤10.7.3 (bypass de rate-limit por IP / SSRF en utilidades de parseo de direcciones).

**Frontend — 5 vulnerabilidades: 4 altas, 1 moderada, 0 críticas.**

- Altas: `vite` 8.3.0–8.3.2 (varios GHSA, con fix disponible), `react-router` (fix disponible), `source-map-js` (fix disponible) y `xlsx` (SheetJS: prototype pollution GHSA-4r6h-8v6p-xvw6 y ReDoS GHSA-5pgg-2g8v-p4x9; **sin fix publicado** en el registro npm).
- Moderada: `react-router-dom` (depende de `react-router`).

Decisión de alcance: en Fase 0 no se ejecutó `npm audit fix` (es de solo lectura). La corrección corresponde a una fase posterior, probando que no rompa runtime — en especial `proxy-addr`/`express` y la definición de confianza de proxy del servidor, y la sustitución o aislamiento de `xlsx` si el equipo la aprueba.

## 5. Seguridad del login

No se modificó el login en esta sesión. El riesgo ya conocido —JWT en `localStorage`/`sessionStorage`— consta en `docs/AUDITORIA.md` (S02) con su propuesta de mitigación; la propuesta formal sin aplicar queda en `docs/DECISIONES.md`.
