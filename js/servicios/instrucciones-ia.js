// Textos que se copian o comparten con la IA (Gemini, ChatGPT...). Recuperados de Nevera.

export const PEDIR_TICKET = `Te paso la foto de un ticket de supermercado. Devuélvelo SOLO como una lista, una línea por producto, con este formato exacto (sin cabecera, sin explicaciones, sin tabla de markdown):

cantidad | nombre tal como sale en el ticket | precio por unidad en euros

Reglas:
- Copia el nombre exactamente como aparece impreso, sin ampliar abreviaturas ni corregirlo.
- La cantidad es el número de unidades. Si un producto va por peso, pon 1.
- El precio es por unidad: si compro 2 y el total de la línea es 1,80, el precio es 0,90. Usa coma o punto decimal, sin el símbolo €.
- Ignora descuentos, totales, IVA, bolsas y cualquier línea que no sea un producto.
- No inventes datos ni códigos de barras.

Ejemplo:
2 | LECHE ENT 1L | 0,89
1 | YOG NAT 4X | 1,45`;

export const PEDIR_LISTA = `Te paso la foto de productos de mi casa (por ejemplo especias, latas o botes). Devuélvelo SOLO como una lista, una línea por producto, con este formato exacto (sin cabecera, sin explicaciones, sin tabla de markdown):

cantidad | nombre del producto

Reglas:
- Lee el nombre de la etiqueta de cada envase (tipo y marca, por ejemplo: Pimentón dulce Carmencita).
- Si hay varios iguales, pon cuántos hay en cantidad; si no, 1.
- No inventes productos que no se vean o no se lean.

Ejemplo:
1 | Pimentón dulce Carmencita
2 | Orégano`;

export const PEDIR_RECETAS = `Quiero cocinar sin desperdiciar comida. Abajo está lo que tengo en casa. Los alimentos de la sección PRIORIDAD están a punto de caducar (o ya los he abierto): hay que gastarlos primero.

Qué necesito:
- Propón 3 recetas sencillas (o un plan para los próximos 2-3 días).
- Cada receta debe usar al menos 2 alimentos de PRIORIDAD, empezando por los más urgentes, y puede completarse con el resto de mi lista.
- Para cada receta: nombre, ingredientes que uso de mi lista (con cantidades aproximadas), pasos cortos y tiempo total.
- Al final, dime qué alimentos de PRIORIDAD no he conseguido aprovechar y qué tendría que comprar como mucho (lo mínimo).
- Si algo aparece como CADUCADO, avísame de que lo revise (olor, aspecto) antes de usarlo; no lo des por bueno.`;
