# 100 maneras de romper ComprApp 1.1

Pruebas hechas el 25-12-2026 en el ordenador, con la pantalla a tamaño de móvil y datos inventados.

- **49** las aguanta bien.
- **42** son fallos reales. Se arreglan con **14 correcciones**, porque muchos comparten causa.
- **9** parecían fallos y no lo son: el navegador o la propia app ya los frenan, o el resultado es razonable (27, 36, 38, 39, 44, 46, 47, 57 y 58).

Los seis graves (1 a 6) están corregidos en la 1.2. El 7, 8, 9, 10 y 12 están corregidos en la 1.5. El 11 y el 13 están corregidos en la rama `fase-3-guardado`, sin publicar. Sigue igual el 14, por decisión del usuario. El número entre paréntesis es el de la prueba.

## Graves: pierdes algo o las cuentas salen mal sin que te enteres

1. **Se pierde lo que estabas escribiendo** (40, 41, 42). Con «Atrás» o la ✕ se cierra un producto a medias, y con «Atrás» también un ticket ya revisado.
   *Corrección:* si hay algo escrito, preguntar «¿Salir sin guardar?». «Atrás» cierra solo la ventana, no la pantalla.
2. **La misma compra se cuenta dos veces** (65, 66). Pasa al meter dos veces el mismo ticket, o al terminar la lista y luego meter el ticket.
   *Corrección:* si ya hay una compra parecida de ese día, preguntar «¿Es la misma?» y, si lo es, completarla en vez de sumarla otra vez.
3. **Precios que desaparecen** (21, 25, 51, 52, 72). «1.234,56», «1'50» o «tres» se guardan sin precio y sin avisar.
   *Corrección:* entender los formatos habituales; si no se entiende, señalar la casilla y no guardar.
4. **Copias de seguridad con datos raros** (1, 6, 7, 9, 13). Un dato mal formado impide importar toda la copia, con un error que no se entiende (lo que ya tenías no se pierde). Otros entran tal cual: cantidades negativas, productos sin nombre o dos con el mismo identificador, y entonces uno desaparece.
   *Corrección:* revisar cada dato al importar, arreglar lo que se pueda y decir cuántos se han descartado.
5. **Productos del ticket que se confunden con el total** (74). «TOTAL 0% FAGE» o «TARJETA REGALO» se descartan.
   *Corrección:* descartar solo las líneas que sean claramente el total o el pago.
6. **Importes y fechas de compra imposibles** (75, 76, 77, 79). Un descuento mayor que la compra deja un total de −4 €; se admite una compra en 2050 o en el año 2; y pagar 50 € de una compra de 1 €.
   *Corrección:* avisar y no dejar confirmar hasta corregirlo.

## Medios: resultados absurdos o que confunden

7. **Corregido. Cantidades disparatadas** (4, 23, 24, 45, 73, 96). Admite 999.999.999 unidades, y textos como «1e9» como precio.
   *Corrección:* un máximo razonable (999) y solo cifras normales.
8. **Corregido. Fechas disparatadas** (48, 49, 50, 61). Caducidad en el año 1 o en el 9999; con una duración enorme sale «Caduca NaN/NaN».
   *Corrección:* limitar años y días, y no guardar nunca una fecha que no exista.
9. **Corregido. La lista no entiende cómo escribe la gente** (26, 31, 32, 33). «dos tomates», «100 huevos» y «leche, pan, huevos» se apuntan como un solo artículo con ese nombre; «tomate» se duplica si ya existe «Tomates».
   *Corrección:* entender números en palabras y de tres cifras, separar por comas y reconocer singular y plural.
10. **Corregido. Respuestas de la IA con adornos** (70). Con negritas, numeración o cabecera se pierden líneas o se cuela basura.
    *Corrección:* limpiar esos adornos antes de leer.
11. **Corregido (sin publicar). «Deshacer» deshace de más** (82). Si después cambiaste otra cosa del mismo producto, también la borra.
    *Corrección:* deshace solo aquel cambio y respeta lo posterior. Si no puede, no toca nada y dice «No se puede deshacer: ha cambiado después».
12. **Corregido. Códigos que no son de producto** (83, 84, 85). Acepta texto, códigos mal leídos y el QR de cualquier web.
    *Corrección:* comprobar que el código es válido y, si no, decir «Este QR no trae datos del producto. Prueba con el código de barras». Además, los QR con caducidad la perdían si iba en la ruta del enlace, detrás de otro dato o con un prefijo del lector: ahora se lee.

## Leves

13. **Corregido (sin publicar). El producto cambia mientras lo editas** (63, 64). Al guardar se pisa el cambio, o reaparece algo borrado.
    *Corrección:* al guardar se juntan los dos cambios; si los dos tocan lo mismo, vale el último. Lo borrado no reaparece: avisa y la ventana sigue abierta. Probado con dos ventanas de verdad.
14. **Botones pequeños** (93). Los de + y − miden 32 puntos; para dedos grandes conviene un mínimo de 44.
    *Corrección:* agrandarlos en el rediseño.

## Lo que aguanta bien

Entre otras cosas: 3.000 productos, nombres de 5.000 letras, un ticket de 300 líneas, archivos rotos, pegar un texto que no es un ticket, la memoria llena al guardar (avisa y no cambia nada), la letra al doble de tamaño, usar el escáner sin cámara, tocar + muy rápido y deshacer una importación.

## Lo que no se ha probado

Un móvil de verdad, un iPhone, una IA real leyendo un ticket y tus datos reales de Nevera.
