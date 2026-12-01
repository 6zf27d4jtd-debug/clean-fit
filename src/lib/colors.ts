// Abbinamento dei colori negli outfit: i neutri stanno con tutto, al massimo un colore acceso per outfit.
// Il colore di un capo è un testo libero, in qualsiasi delle lingue dell'app (italiano, inglese, spagnolo,
// tedesco): qui lo si riconosce per parole, ignorando maiuscole e accenti. I nomi mostrati sono in t.colori.

/** Colori accesi riconosciuti (chiavi di t.colori); "fantasia" vale per tutte le fantasie. */
export type AccentName =
  | "rosso"
  | "verde"
  | "giallo"
  | "arancione"
  | "azzurro"
  | "celeste"
  | "oro"
  | "argento"
  | "rosa"
  | "viola"
  | "lilla"
  | "fucsia"
  | "turchese"
  | "bluElettrico"
  | "bordeaux"
  | "corallo"
  | "senape"
  | "salmone"
  | "magenta"
  | "lavanda"
  | "menta"
  | "lime"
  | "smeraldo"
  | "petrolio"
  | "fantasia";

/**
 * neutro: nero, bianco, grigio, beige, blu/jeans, toni della terra…
 * acceso: tutti gli altri colori riconosciuti e le fantasie.
 * sconosciuto: colore vuoto o non riconosciuto; vale come neutro, così non blocca niente.
 * `key`: due capi accesi stanno insieme solo con la stessa chiave (stesso colore); le fantasie non ne hanno.
 */
export type ColorInfo =
  | { kind: "neutro" | "sconosciuto" }
  | { kind: "acceso"; name: AccentName; key: AccentName | null };

/** Italiano: forme maschili/femminili/plurali (rosso, rossa, rossi, rosse). */
function it(base: string) {
  if (base.endsWith("co")) return [base, base.slice(0, -1) + "a", base.slice(0, -1) + "hi", base.slice(0, -1) + "he"];
  if (base.endsWith("io")) return [base, base.slice(0, -1) + "a", base.slice(0, -1), base.slice(0, -1) + "e"];
  if (base.endsWith("o")) return [base, base.slice(0, -1) + "a", base.slice(0, -1) + "i", base.slice(0, -1) + "e"];
  if (base.endsWith("e")) return [base, base.slice(0, -1) + "i"];
  return [base];
}

/** Spagnolo: rojo, roja, rojos, rojas; verde, verdes; gris, grises. */
function es(base: string) {
  if (base.endsWith("o")) return [base, base.slice(0, -1) + "a", base + "s", base.slice(0, -1) + "as"];
  if (/[aeiou]$/.test(base)) return [base, base + "s"];
  return [base, base + "es"];
}

/** Tedesco: aggettivi declinati (rot, rote, roten, roter, rotes). Senza accenti: grün → grun, weiß → weiss. */
function de(base: string) {
  return [base, base + "e", base + "en", base + "er", base + "es"];
}

const NEUTRAL = [
  // Italiano
  ...["nero", "bianco", "grigio", "marrone"].flatMap(it),
  ...["beige", "panna", "avorio", "crema", "sabbia", "antracite", "navy", "blu", "jeans", "denim", "cammello"],
  ...["cuoio", "kaki", "khaki", "tortora", "ecru", "nocciola", "taupe", "melange", "carbone", "cioccolato"],
  ...["testa di moro", "blu scuro", "blu notte", "blu navy", "verde militare", "verde oliva", "grigio scuro", "grigio chiaro"],
  // Inglese
  ...["black", "white", "grey", "gray", "brown", "tan", "cognac", "off white", "cream", "ivory", "sand", "stone"],
  ...["charcoal", "blue", "camel", "chocolate", "olive", "dark blue", "navy blue", "midnight blue", "dark grey"],
  ...["dark gray", "light grey", "light gray", "olive green", "army green", "khaki green", "nude"],
  // Spagnolo
  ...["negro", "blanco", "gris", "marron"].flatMap(es),
  ...es("azul"),
  ...["marfil", "arena", "antracita", "vaquero", "tejano", "caqui", "topo", "chocolate", "camel", "crudo"],
  ...["azul marino", "azul oscuro", "verde militar", "verde oliva", "gris oscuro", "gris claro"],
  // Tedesco
  ...["schwarz", "weiss", "grau", "braun", "blau", "dunkelblau", "marineblau", "dunkelgrau", "hellgrau"].flatMap(de),
  ...["creme", "elfenbein", "sand", "anthrazit", "marine", "olivgrun", "oliv", "schokobraun", "cognac", "camel"],
];

/** Colori accesi: forma scritta → colore (stesso colore = si abbinano tra loro). */
const ACCENT: Record<string, AccentName> = Object.fromEntries(
  (
    [
      ["rosso", [...it("rosso"), "red", ...es("rojo"), ...de("rot")]],
      ["verde", [...it("verde"), "green", ...es("verde"), ...de("grun")]],
      ["giallo", [...it("giallo"), "yellow", ...es("amarillo"), ...de("gelb")]],
      ["arancione", [...it("arancione"), "arancio", "orange", ...es("naranja"), ...de("orange")]],
      ["azzurro", [...it("azzurro"), "light blue", "sky blue", "azul claro", ...de("hellblau")]],
      ["celeste", [...it("celeste"), ...es("celeste"), "baby blue"]],
      ["oro", ["oro", ...it("dorato"), "gold", "golden", ...es("dorado"), ...de("golden")]],
      ["argento", ["argento", ...it("argentato"), "silver", "plata", ...es("plateado"), ...de("silbern"), "silber"]],
      ["rosa", ["rosa", ...es("rosa"), "pink", ...de("pink")]],
      ["viola", ["viola", "purple", "violet", ...es("morado"), "violeta", ...de("violett")]],
      ["lilla", ["lilla", "lilac", "lila", "lilas"]],
      ["fucsia", ["fucsia", "fuchsia", "fucsias"]],
      ["turchese", ["turchese", "turquoise", ...es("turquesa"), "turkis"]],
      [
        "bluElettrico",
        ["blu elettrico", "blu royal", "electric blue", "royal blue", "cobalt", "azul electrico", "azul klein"].concat(
          de("royalblau"),
          de("kobaltblau"),
        ),
      ],
      ["bordeaux", ["bordeaux", "bordo", "burgundy", "maroon", "wine", "burdeos", "granate", "vino", ...de("weinrot")]],
      ["corallo", ["corallo", "coral", "koralle", ...de("korallrot")]],
      ["senape", ["senape", "mustard", "mostaza", "senf", ...de("senfgelb")]],
      ["salmone", ["salmone", "salmon", "lachs", ...de("lachsfarben")]],
      ["magenta", ["magenta"]],
      ["lavanda", ["lavanda", "lavender", "lavendel"]],
      ["menta", ["menta", "mint", ...de("mintgrun")]],
      ["lime", ["lime", "lima", "limette", ...de("limettengrun")]],
      ["smeraldo", ["smeraldo", "emerald", "esmeralda", "smaragd", ...de("smaragdgrun")]],
      ["petrolio", ["petrolio", "ottanio", "teal", "petrol", "azul petroleo"]],
    ] as [AccentName, string[]][]
  ).flatMap(([name, words]) => words.map((word) => [word, name])),
);

/** Fantasie: contano come colore acceso, e due fantasie non stanno mai insieme. */
const PATTERNS = [
  // Italiano
  ...["fantasia", "righe", "rigato", "rigata", "quadri", "quadretti", "scozzese", "stampa", "stampato", "stampata"],
  ...["fiori", "floreale", "animalier", "leopardato", "zebrato", "camouflage", "mimetico", "mimetica", "tie dye"],
  ...["multicolore", "pois"],
  // Inglese
  ...["striped", "stripes", "stripe", "checked", "check", "plaid", "tartan", "print", "printed", "floral", "flowers"],
  ...["animal print", "leopard", "zebra", "camo", "multicolour", "multicolor", "polka dots", "dots", "patterned"],
  // Spagnolo
  ...["rayas", "cuadros", "estampado", "estampada", "flores", "leopardo", "camuflaje", "multicolor", "lunares"],
  // Tedesco
  ...["gestreift", "streifen", "kariert", "karo", "gemustert", "muster", "geblumt", "blumen", "leo", "tarnmuster"],
  ...["bunt", "mehrfarbig", "gepunktet", "punkte", "batik"],
];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim();

/** Riconosce il colore di un capo. Con più colori ("bianco e rosso") vale il primo acceso. */
export function colorInfo(text: string | null | undefined): ColorInfo {
  const words = normalize(text ?? "").split(" ").filter(Boolean);
  let neutral = false;
  for (let i = 0; i < words.length; i++) {
    // Prima le espressioni più lunghe: "blu elettrico" è acceso anche se "blu" da solo è neutro
    for (const length of [3, 2, 1]) {
      const phrase = words.slice(i, i + length).join(" ");
      if (words.length - i < length) continue;
      if (PATTERNS.includes(phrase)) return { kind: "acceso", name: "fantasia", key: null };
      if (ACCENT[phrase]) return { kind: "acceso", name: ACCENT[phrase], key: ACCENT[phrase] };
      if (NEUTRAL.includes(phrase)) {
        neutral = true;
        i += length - 1;
        break;
      }
    }
  }
  return { kind: neutral ? "neutro" : "sconosciuto" };
}

/** Colori accesi diversi presenti tra i capi; due o più = colori che non si abbinano. */
export function accentNames(colors: ColorInfo[]) {
  const accents = colors.filter((color) => color.kind === "acceso");
  const names: AccentName[] = [];
  for (const [index, color] of accents.entries()) {
    const sameAsBefore = accents.slice(0, index).some((other) => color.key !== null && other.key === color.key);
    if (!sameAsBefore) names.push(color.name);
  }
  return names;
}

/** Il capo si abbina ai capi già scelti: neutro, oppure acceso dello stesso colore dell'unico acceso presente. */
export function matchesColors(color: ColorInfo, chosen: ColorInfo[]) {
  return color.kind !== "acceso" || accentNames([...chosen, color]).length <= 1;
}
