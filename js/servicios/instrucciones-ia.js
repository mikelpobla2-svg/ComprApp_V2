// Textos que se copian o comparten con la IA (Gemini, ChatGPT...). Recuperados de Nevera y ampliados.

export const PEDIR_TICKET = `Te paso la foto de un ticket de supermercado. Devuélvelo SOLO como una lista, una línea por producto, con este formato exacto (sin cabecera, sin explicaciones, sin tabla de markdown):

cantidad | nombre tal como sale en el ticket | precio en euros | unidades que trae cada uno | nombre claro

Reglas:
- Copia el nombre del ticket exactamente como aparece impreso, sin ampliar abreviaturas ni corregirlo.
- La cantidad es la del ticket. Un pack cuenta como 1, traiga lo que traiga. Si un producto va por peso, pon 1 y el importe total.
- El precio es el de cada uno de los que cuentas en cantidad: si compro 2 y el total de la línea es 1,80, el precio es 0,90. En un pack, es el precio del pack entero. Usa coma o punto decimal, sin el símbolo €.
- Unidades que trae: si es un pack de cosas que se gastan de una en una (latas, botellas, huevos, yogures, rollos), pon cuántas trae según el ticket. Si no es un pack o no se sabe, pon 1.
- Nombre claro: cómo lo llamaría yo en casa, corto y sin abreviaturas, sin la palabra pack, sin unidades, tamaños ni marca.
- Descuentos: si el ticket resta un descuento, oferta o cupón en una línea aparte, ponlo también en su propia línea, con cantidad 1 y el importe en negativo. Si el precio del producto ya sale rebajado, no lo repitas. No pongas resúmenes como «total ahorrado».
- Ignora totales, IVA, bolsas y cualquier otra línea que no sea un producto.
- No inventes datos ni códigos de barras.

Ejemplo:
2 | LECHE ENT 1L | 0,89 | 1 | Leche entera
1 | CERV LAGER PK9 33CL | 6,00 | 9 | Cerveza
1 | YOG NAT 4X | 1,45 | 4 | Yogur natural
1 | DTO 2A UNIDAD | -0,45`;

export const PEDIR_LISTA = `Te paso la foto de productos de mi casa (por ejemplo especias, latas o botes). Devuélvelo SOLO como una lista, una línea por producto, con este formato exacto (sin cabecera, sin explicaciones, sin tabla de markdown):

cantidad | nombre del producto

Reglas:
- Lee el nombre de la etiqueta de cada envase (tipo y marca, por ejemplo: Pimentón dulce Carmencita).
- Si hay varios iguales, pon cuántos hay en cantidad; si no, 1. De un pack, cuenta las unidades que trae.
- En el nombre no pongas la palabra pack, ni unidades, ni tamaños.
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
