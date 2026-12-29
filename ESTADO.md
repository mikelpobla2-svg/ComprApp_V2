# Estado de ComprApp

Actualizado el 29-12-2026. Máximo una página.

## Versiones

| | Versión | Dónde |
|---|---|---|
| Publicada | 1.2 | Rama `main`, desde el 29-12-2026. <https://mikelpobla2-svg.github.io/ComprApp_V2/> |
| Anterior | 1.1 | Etiqueta `v1.1` |
| En curso | Sin número | Rama `desarrollo`, también en GitHub: cambios acumulados, sin publicar |
| Pendiente | Etiqueta `v1.2` | Creada en el ordenador, sin subir a GitHub |

## Pendiente de publicar

Cada cambio se apunta aquí; el número de versión se pone solo al publicar. Excepción: el código ya dice 1.3, puesto antes de esta regla. Al publicar **será la 1.3, no la 1.4**, y hay que completar sus novedades con lo que se haya añadido.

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
- Probar en un móvil la 1.2 y lo pendiente de publicar.

## Decisiones

- **Diseño: sin elegir.** Hay 3 propuestas en `ComprApp\propuestas-diseno` (fuera de este repositorio): Casa 3D, Con peso y Madurez.
- Los productos a peso se quedan como están.
- Descartado por ahora: repetir la compra habitual y presupuesto mensual.
- Idea futura: usar un mini PC como servidor para compartir la casa, hacia mediados de enero de 2027. Hablar antes cómo se accede desde fuera de casa y las copias.
- Las decisiones técnicas están en `CLAUDE.md`.

## Sin probar

- Un móvil de verdad: sobre todo el botón Atrás de Android; también cámara, linterna, instalación, compartir y deslizar.
- iPhone/Safari y Firefox.
- Una IA real leyendo un ticket con el formato actual.
- El lector propio de Android (`BarcodeDetector`) y los QR GS1 con cámara.
- Una copia real de Nevera.
