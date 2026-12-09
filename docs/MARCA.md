# Identidad visual AquaChile

## Estado del logotipo

- **No existe el logotipo oficial en `frontend/public/brand/`.** No fue entregado en esta sesión.
- El componente actual `frontend/src/components/Brand.jsx` dibuja un SVG propio. Es un **marcador provisional**, no el logotipo oficial, y debe reemplazarse cuando el equipo entregue el archivo autorizado.
- Nunca redibujar, recortar, cambiar colores, proporciones ni tipografía del logotipo oficial. Respetar área de protección y tamaño mínimo del manual de marca.

## Paleta actual

Los colores de `frontend/src/styles/theme.css` (`--azul-profundo`, `--turquesa`, `--salmon-acento`, etc.) son una **derivación del diseño existente**, no valores oficiales de AquaChile. Si el equipo entrega el manual de marca en `docs/marca/`, reemplazar estos valores y documentar la fuente.

## Uso

- Definir las variables en `:root` y sobrescribir las de Bootstrap desde ahí.
- Evitar colores fijos nuevos en componentes.
- Verificar contraste AA (4.5:1 para texto normal y 3:1 para texto grande/botones) antes de la presentación.
- El logotipo se muestra en la cabecera pública y en el acceso interno; no se usa como texto de relleno.

## Contraste medido (Fase 4, cálculo WCAG sobre los tokens actuales)

| Par | Ratio | AA texto normal (≥4,5:1) |
|---|---:|---|
| `--texto-oscuro` #193247 sobre `--gris-fondo` #e9efec | 11,35:1 | Sí |
| `--texto-oscuro` #193247 sobre `--superficie` #f5f7f3 | 12,26:1 | Sí |
| `--texto-secundario` #647787 sobre fondo (uso global previo) | 3,98:1 | **No** → corregido en intranet/portal a #50697e (4,92:1) vía regla acotada en `theme.css`, sin tocar el login |
| Enlace `--turquesa-oscuro` #0c6f70 sobre superficie | 5,53:1 | Sí |
| Blanco sobre `--bs-primary` #128785 (uso global previo) | 4,35:1 | **No** → corregido en intranet/portal a #0c6f70 (5,96:1) vía variables acotadas |
| Blanco sobre `--azul-profundo` #0b2239 | 16,13:1 | Sí |

Los tokens de espaciado/radio/sombra (`--espacio-*`, `--radio-*`, `--sombra-*`) y `--fuente-sans` se definieron en `:root` durante la Fase 4 con alcance visual limitado a la intranet y el portal público; el login conserva su CSS propio sin cambios. La tipografía sigue siendo la pila sans del sistema (“Inter” si está disponible localmente, si no Segoe UI): no se cargó `@fontsource` para no depender de descargas ni alterar el login, y queda registrado como pendiente si el equipo aprueba el cambio.
