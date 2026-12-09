# Simulación de acceso corporativo con Microsoft Entra ID

Estado: **simulado/documentado**. La aplicación web **no** se conecta a ningún
tenant real de Microsoft Entra ID ni a sistemas corporativos reales. Esta nota
describe el flujo objetivo y cómo se simula hoy con cuentas locales.

## Cómo se simula hoy

1. El acceso interno usa correo y contraseña locales (`POST /api/auth/login`):
   verificación `bcrypt` contra `usuarios_sistema` y emisión de un JWT propio.
2. Solo pueden crearse cuentas internas con correo del dominio institucional
   (`@aquachile.cl` por defecto, configurable con `INTERNAL_EMAIL_DOMAIN`),
   validado en el backend por `backend/utils/correoInstitucional.js`. La cuenta
   demo académica se admite explícitamente por configuración del entorno.
3. Cada usuario local tiene exactamente un rol del sistema
   (Administrador académico, Analista de Reclutamiento, Profesional Evaluador o
   Jefatura o contraparte simulada), equivalente al **rol de aplicación** que en
   el flujo real vendría de Entra ID.
4. La interfaz simula el selector de cuentas y los permisos por rol; el rol
   Jefatura es de solo lectura y la API responde 403 fuera de rol.

En términos de la rúbrica, esto demuestra el modelo de acceso (identidad
institucional + rol + dominio) sin credenciales corporativas reales.

## Flujo objetivo con Entra ID (no implementado)

1. Registrar una aplicación en un tenant de AquaChile (app registration) con
   plataforma web y redirect URI del backend.
2. Flujo OIDC Authorization Code con PKCE desde el backend; el token de ID se
   valida contra las claves públicas JWKS del tenant (emisor, audiencia, firma
   y expiración) antes de crear la sesión interna.
3. Mapear claims a la cuenta local: `oid` (vínculo estable) + correo
   institucional verificado; si el correo no pertenece al dominio permitido, se
   rechaza el acceso aunque la autenticación de Microsoft sea válida.
4. Mapear el rol de aplicación de Entra (`roles`) a los roles actuales; sin rol
   reconocido, la cuenta queda sin permisos (equivalente a 403 en la API).
5. Provisionamiento justo a tiempo opcional: crear la fila en
   `usuarios_sistema` en el primer inicio válido, sin contraseña local.

Variables futuras (no activan ninguna conexión por sí solas; hoy no existen en
el código): `MICROSOFT_ENTRA_TENANT_ID`, `MICROSOFT_ENTRA_CLIENT_ID`,
`MICROSOFT_ENTRA_CLIENT_SECRET`, `MICROSOFT_ENTRA_REDIRECT_URI`.

## Riesgos y decisiones asociadas

- Migrar el JWT actual en `localStorage` a cookie `httpOnly`/`SameSite`/`Secure`
  es un cambio separado y requiere aprobación del equipo (ver `docs/DECISIONES.md`
  y el hallazgo S02 en `docs/AUDITORIA.md`). No se aplicó en esta sesión y el
  login no fue modificado.
- Nunca se deben registrar secretos del tenant en el repositorio ni en
  capturas; solo en el `.env` del backend desplegado.
