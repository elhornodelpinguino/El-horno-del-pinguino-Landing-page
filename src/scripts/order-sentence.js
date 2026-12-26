// The closing section turns "¿Se te antojó?" into the order itself: a
// sentence with three blanks (what, for how many, when) whose WhatsApp link
// sends exactly what the visitor composed. The copy used to ask for those
// three facts in prose and leave the visitor to type them.

export const ORDER_CHOICES = {
  what: [
    { value: "minitortas", label: "minitortas", message: "minitortas" },
    { value: "minidonas", label: "minidonas", message: "minidonas" },
    { value: "mix", label: "un poco de todo", message: "un poco de todo (minitortas y minidonas)" },
  ],
  who: [
    { value: "1", label: "solo para mí", message: "solo para mí" },
    { value: "2", label: "para 2", message: "para 2" },
    { value: "4", label: "para 4", message: "para 4" },
    { value: "8", label: "para 8", message: "para 8" },
    { value: "group", label: "para un grupo grande", message: "para un grupo grande" },
  ],
  when: [
    { value: "asap", label: "lo antes posible", message: "lo antes posible" },
    { value: "tomorrow", label: "para mañana", message: "para mañana" },
    { value: "weekend", label: "para el fin de semana", message: "para el fin de semana" },
    { value: "special", label: "para una fecha especial", message: "para una fecha especial" },
  ],
};

/** Default selection, shown before any interaction and in the no-JS link. */
export const DEFAULT_ORDER = { what: "minitortas", who: "4", when: "asap" };

function choice(blank, value) {
  const options = ORDER_CHOICES[blank];
  return options.find((option) => option.value === value) ?? options[0];
}

export function choiceLabel(blank, value) {
  return choice(blank, value).label;
}

/**
 * @param {string} siteName
 * @param {{ what?: string, who?: string, when?: string }} order
 */
export function buildOrderMessage(siteName, order) {
  const what = choice("what", order.what).message;
  const who = choice("who", order.who).message;
  const when = choice("when", order.when).message;
  return `¡Hola, ${siteName}! Se me antojó: quiero ${what} ${who}, ${when}. ¿Qué sabores tienen y cuánto sería?`;
}
