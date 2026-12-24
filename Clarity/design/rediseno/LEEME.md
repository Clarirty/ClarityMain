# Paquete de implementación · Clarity Learning

## Cómo usarlo
1. Descomprime esta carpeta **dentro de tu repositorio** como `design/rediseno/`.
2. Abre el repositorio en Visual Studio Code y abre Claude.
3. Haz un commit (o una rama nueva) antes de empezar, para poder devolverte.
4. Pega el mensaje de abajo y luego sigue `PASOS.md`, un paso a la vez.

## Mensaje para pegar

```text
Vas a implementar el rediseño de la app autenticada de Clarity Learning en este repositorio
(React 19 + Vite + React Router, CSS por componente, sin Tailwind ni librerías de UI).

Todo el diseño está en design/rediseno/. Antes de tocar código lee:
- LEEME.md (reglas), DESIGN_SYSTEM.md (completo), tokens.css e INDICE.md.

Para cada pantalla que implementes, abre su captura en capturas/ y su HTML en pantallas/,
y usa css/ para copiar medidas, espacios y estilos exactos.

Reglas:
1. La landing (/) y las páginas legales no se tocan.
2. No inventes pantallas, colores, componentes, iconos ni textos. Si algo no está definido o
   dos archivos se contradicen, pregúntame.
3. No decidas por tu cuenta las "Decisiones abiertas" (sección 10): pregúntamelas cuando
   lleguen a afectar tu trabajo.
4. Conserva la lógica, las rutas, las llamadas a la API y los permisos actuales. Cambia la
   presentación; si un diseño necesita datos que hoy no existen, avísame.
5. Avanza por las olas de la sección 9.2, una a la vez. No pases a la siguiente sin mi aprobación.
6. Al terminar cada pantalla, compárala con su captura en el mismo ancho y dime las diferencias.

Primer paso, sin cambiar código todavía: revisa src/components, corrige el mapa de la
sección 9.1 con lo que de verdad existe y preséntame el plan de la ola 1.
```

## Qué hay en cada carpeta
| Carpeta o archivo | Para qué sirve |
|---|---|
| `capturas/` | Cómo debe verse cada pantalla |
| `pantallas/` | HTML estático de cada captura; se abre en el navegador |
| `css/` | Estilos con los que se dibujaron las pantallas |
| `logos/`, `iconos/` | Logos de Clarity e iconos Lucide que aparecen en las pantallas |
| `tokens.css` | **Fuente de verdad de los tokens** |
| `DESIGN_SYSTEM.md` | Reglas, componentes, accesibilidad y plan |
| `INDICE.md` | Lista de pantallas |

## Cómo leer el material
- **El HTML y `css/` son referencia, no código de producción.** Las clases `.cl`, los anchos fijos y los datos de ejemplo son de la maqueta.
- **No importes `css/clarity.css` en la app.** Define tokens de forma global y cambiaría la landing. Los tokens salen de `tokens.css`.
- Si dos fases muestran la misma pantalla, **manda la fase de número mayor** (las de `1-shell-y-acceso` llamadas «Ejemplo» quedaron reemplazadas por las de cada panel). Para medidas táctiles, filtros móviles y estados, manda lo corregido en la Fase 6.
- Las capturas son de anchos fijos: el comportamiento entre anchos está en la sección 7.
- El icono de Google de las maquetas es provisional: usa el `GoogleIcon` del proyecto.
- Animaciones, arrastrar y soltar y navegación no se ven en capturas: ver secciones 4.5, 8 y 9.5.
- Las fuentes (Inter, Fira Code, Lora) no van incluidas; el HTML las pide a Google Fonts.
