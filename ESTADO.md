# Estado de ComprApp

Actualizado el 29-12-2026. Máximo una página.

## Versiones

| | Versión | Dónde |
|---|---|---|
| Publicada | 1.2 | Rama `main`, desde el 29-12-2026. <https://mikelpobla2-svg.github.io/ComprApp_V2/> |
| Anterior | 1.1 | Etiqueta `v1.1` |
| En curso | 1.3 | Rama `rediseno`, hecha y sin publicar; número y novedades ya puestos |
| Pendiente | Etiqueta `v1.2` | Creada en el ordenador, sin subir a GitHub |

## Hecho en la 1.3

- El aviso de «Deshacer» se quita deslizándolo a los lados. El de versión nueva no: espera a sus botones. Probado en Chrome con toques simulados; falta en un móvil.

## Hecho en la 1.2

- Corregidos los 6 fallos graves de `INFORME-FALLOS.md`: salir sin guardar, compras repetidas, precios que desaparecían, copias con datos raros, productos confundidos con el total, importes y fechas imposibles.
- «Volver a cerrar» un producto abierto.
- Limpieza de código sin uso.

## Falta

- Elegir diseño (ver Decisiones).
- Los fallos menos graves del informe, 8 correcciones:
  - Medios: cantidades disparatadas, fechas disparatadas, lista que no entiende cómo se escribe, respuestas de la IA con adornos, «Deshacer» que deshace de más, códigos que no son de producto.
  - Leves: el producto cambia mientras se edita, botones pequeños.
- Probar la 1.2 y la 1.3 en un móvil.

## Decisiones

- **Diseño: sin elegir.** Hay 3 propuestas en `ComprApp\propuestas-diseno` (fuera de este repositorio): Casa 3D, Con peso y Madurez.
- Los productos a peso se quedan como están.
- Descartado por ahora: repetir la compra habitual y presupuesto mensual.
- Idea futura: usar un mini PC como servidor para compartir la casa, hacia mediados de enero de 2027.
- Las decisiones técnicas están en `CLAUDE.md`.

## Sin probar

- Un móvil de verdad: sobre todo el botón Atrás de Android; también cámara, linterna, instalación, compartir y deslizar.
- iPhone/Safari y Firefox.
- Una IA real leyendo un ticket con el formato actual.
- Una copia real de Nevera.
