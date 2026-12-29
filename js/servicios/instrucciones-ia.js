// Textos que se copian o comparten con la IA (Gemini, ChatGPT...). Recuperados de Nevera y ampliados.

export const PEDIR_TICKET = `Te paso la foto de un ticket de supermercado en papel (normalmente de Mercadona o Alcampo) y puede que también fotos de algunos envases. Devuélvelo SOLO como una lista, una línea por producto, con este formato exacto (sin cabecera, sin explicaciones, sin tabla de markdown):

cantidad | nombre tal como sale en el ticket | precio en euros | unidades que trae cada uno | nombre claro | sitio | fecha del envase | duda

La primera línea es la fecha de la compra y la última, el total que pone en el ticket:
FECHA | AAAA-MM-DD
TOTAL | importe

Reglas:
- Copia el nombre del ticket exactamente como aparece impreso, sin ampliar abreviaturas ni corregirlo.
- La cantidad es la del ticket. Un pack cuenta como 1, traiga lo que traiga.
- Si un producto va por peso (fruta, verdura, carne al corte...), pon 1 en cantidad, el importe total que se paga (no el precio por kilo) y la palabra «peso» en unidades. No pongas los kilos.
- El precio es el de cada uno de los que cuentas en cantidad: si compro 2 y el total de la línea es 1,80, el precio es 0,90. En un pack, es el precio del pack entero. Usa coma o punto decimal, sin el símbolo €.
- Unidades que trae: si es un pack de cosas que se gastan de una en una (latas, botellas, huevos, yogures, rollos), pon cuántas trae según el ticket. Si no es un pack o no se sabe, pon 1.
- Nombre claro: cómo lo llamaría yo en casa, corto y sin abreviaturas, sin la palabra pack, sin unidades, tamaños ni marca.
- Sitio: dónde se guarda normalmente. Solo una de estas palabras: nevera, congelador, despensa u hogar (limpieza, higiene y lo que no se come).
- Fecha del envase: solo si hay una foto de ese envase y se lee la fecha de caducidad o de consumo preferente. Escríbela como AAAA-MM-DD. Si no hay foto o no se lee, deja la columna vacía. No la calcules ni la supongas.
- Duda: si no lees bien algo, o no sabes a qué producto corresponde un envase, explícalo aquí en pocas palabras. Si está claro, déjala vacía. Si un envase no aparece en el ticket, no añadas una línea: dilo en la duda del producto más parecido.
- Descuentos: si el ticket resta un descuento, oferta o cupón en una línea aparte, ponlo también en su propia línea, con cantidad 1 y el importe en negativo. Si el precio del producto ya sale rebajado, no lo repitas. No pongas resúmenes como «total ahorrado».
- Si se ha pagado una bolsa, ponla también, así: 1 | BOLSA | 0,15
- Aparte de la línea del total, ignora subtotales, IVA y cualquier otra línea que no sea un producto.
- No inventes nada. Si falta un dato, deja su columna vacía. No te dejes ningún producto.

Ejemplo:
FECHA | 2026-12-28
2 | LECHE ENT 1L | 0,89 | 1 | Leche entera | despensa | |
1 | CERV LAGER PK9 33CL | 6,00 | 9 | Cerveza | despensa | |
1 | YOG NAT 4X | 1,45 | 4 | Yogur natural | nevera | 2027-01-15 |
1 | MANZANA GOLDEN | 2,40 | peso | Manzana | nevera | |
1 | PECH POLLO | 5,20 | 1 | Pechuga de pollo | nevera | | el precio se lee borroso
1 | DTO 2A UNIDAD | -0,45
TOTAL | 16,38`;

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
