# Informe de pruebas

Fecha: 2026-12-08 (Fase 1 — cobertura). Resultados reales de esta versión. El umbral de la rúbrica EFT-E12 (≥85 % de líneas por capa) **sí** se alcanza en ambas capas con las herramientas configuradas; no se excluyeron archivos de lógica de negocio.

## Comandos

```powershell
cd backend
npm.cmd test                  # rutas (77 pruebas)
npm.cmd run test:all          # todo el backend (131 pruebas)
npm.cmd run test:coverage     # c8 con --check-coverage --lines 85 (falla si baja del umbral)
npm.cmd run test:coverage:report

cd ..\frontend
npm.cmd test
npm.cmd run test:coverage     # vitest --coverage con umbral de líneas 85 en vite.config.js
npm.cmd run build
```

## Resultados

| Capa | Pruebas | Resultado | Cobertura de líneas | Umbral 85 % |
|---|---|---|---|---|
| Backend `node --test` (todo) | 131 | 131/131 correctas | — | — |
| Backend `npm test` (rutas) | 77 | 77/77 correctas | — | — |
| Backend cobertura (`test:coverage`, exit 0) | — | Reporte en `backend/coverage/` | **91,54 %** | **Alcanzado** |
| Frontend | 35 archivos / 136 | 136/136 correctas | **92,67 %** (2012/2171) | **Alcanzado** |
| Frontend build | — | Correcto, warning chunk > 500 kB (previo) | — | — |

## Metodología de cobertura (sin exclusiones de negocio)

- **Backend:** `c8 --all` sobre `domain/`, `middleware/`, `routes/`, `services/` y `utils/`, excluyendo solo archivos `*.test.js`. El umbral (`--check-coverage --lines 85`) ya estaba en el script `test:coverage` y se verificó con exit 0.
- **Frontend:** Vitest v8 con `coverage.all: true` e `include: src/**/*.{js,jsx}`; se excluyen solo `src/**/*.test.{js,jsx}` y el punto de entrada `src/main.jsx`. Umbral `lines: 85` configurado en `frontend/vite.config.js` (antes no existía; la medición previa solo contaba módulos cargados por las pruebas y subestimaba el denominador real: 1157 líneas frente a las 1794 actuales con inclusión completa).

## Interpretación

- Ninguna prueba llama servicios reales: Resend/Google Calendar/Google Drive/Ollama están simulados con mocks (`require.cache`/mocks de Vitest).
- La Fase 1 agregó pruebas reales para los módulos que estaban al 0 %: rutas `auth`, `candidatos`, `contacto`, `evaluaciones`, `ia`, `solicitudes` y `archivos`; servicios `googleDrive` y ramas de `resend`; `middleware/authMiddleware`; y en el frontend `DataContext`, `AuthContext`, `ToastContext`, `services/api`, `services/contacto`, dominio `estados` y las páginas `Candidatos`, `Dashboard`, `DetalleOferta`, `DetalleSolicitud`, `OfertasAdmin`, `Usuarios`, `App` y layouts. Ningún archivo de negocio fue excluido para llegar al umbral.
- Cobertura por archivo más baja restante (informativa): backend `routes/calendario.js` 64,13 % y `routes/googleForm.js` 79,34 %; frontend `pages/Kanban.jsx` 77,5 %. El umbral de la rúbrica es **global por capa** (líneas), no por archivo.
- No se ejecutaron pruebas E2E con navegador contra el sitio desplegado: faltan `DEMO_EMAIL`/`DEMO_PASSWORD` en el entorno (verificado ausentes en Fase 0) y una sesión de Google autorizada. No hay capturas inventadas. Eso corresponde a la Fase 5.
