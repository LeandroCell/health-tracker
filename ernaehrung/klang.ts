/** Klang eines deutschen Wortes nach der Kölner Phonetik: Gleich Klingendes hat dieselben Ziffern, „filadelfia“ wie „philadelphia“. */
export function sound(written: string) {
  // „Zucchini“, „Broccoli“ und „Zucker“ klingen wie mit einem k.
  const word = written.replace(/cch|cc|ck/g, "k");
  let digits = "";
  for (let i = 0; i < word.length; i++) {
    const [before = "", letter, after = ""] = [word[i - 1], word[i]!, word[i + 1]];
    if (/[aeiouyj]/.test(letter)) digits += "0";
    else if (letter === "b") digits += "1";
    else if (letter === "p") digits += after === "h" ? "3" : "1";
    else if (/[dt]/.test(letter)) digits += /[csz]/.test(after) ? "8" : "2";
    else if (/[fvw]/.test(letter)) digits += "3";
    else if (/[gkq]/.test(letter)) digits += "4";
    else if (letter === "c") digits += !/[sz]/.test(before) && (i === 0 ? /[ahkloqrux]/ : /[ahkoqux]/).test(after) ? "4" : "8";
    else if (letter === "x") digits += /[ckq]/.test(before) ? "8" : "48";
    else if (letter === "l") digits += "5";
    else if (/[mn]/.test(letter)) digits += "6";
    else if (letter === "r") digits += "7";
    else if (/[sz]/.test(letter)) digits += "8";
  }
  const short = digits.replace(/(.)\1+/g, "$1");
  return short.slice(0, 1) + short.slice(1).replaceAll("0", "");
}

/** Bekannte Marken und Wörter, die man oft nach Gehör schreibt. Klein, ohne Punkte auf Umlauten. */
const KNOWN = `actimel activia almighurt alnatura alpro alpia arla balisto bahlsen barilla bauer becel bifi bionade bounty brandt bresso buitoni burger capri chio choco chips coca cola coppenrath crunchips danone
dallmayr dickmanns dove duplo edeka ehrmann emmi exquisa fanta ferrero froop frosta fritz funny gerolsteiner griesson hanuta haribo hengstenberg hipp hochland homann iglo innocent intersnack jacobs jules kaufland
kellogg kellogs kinder kitkat knoppers knorr kolln kuhne landliebe langnese lavazza leerdammer leibniz lidl lindt lorenz lotus maggi magnum maltesers manner maoam mars mcennedy meggle merci meica milbona milka
milram miracoli monster muller mumm nescafe nesquik nestle nutella oatly ostmann oreo pepsi philadelphia pick pombar pringles prinzenrolle raffaello ravioli redbull rewe ritter rockstar rotkappchen rugenwalder
seitenbacher sinalco skittles snickers spezi sprite storck teekanne thomy toblerone toffifee trolli tuc twix vemondo vittel volvic wagner wasa weihenstephan wiesenhof yakult yogurette zott
baguette bolognese broccoli bruschetta burrata camembert cappuccino carbonara chia chorizo ciabatta couscous croissant cornflakes creme curry focaccia frikadelle gnocchi gorgonzola guacamole gyros haferdrink hummus
joghurt ketchup lachs lasagne latte macchiato mayonnaise mozzarella muesli musli nougat paprika parmesan pesto pistazien porridge prosciutto protein quark quinoa ratatouille ricotta risotto sandwich skyr spaghetti
tagliatelle thunfisch tiramisu tofu tortellini tortilla vanille worcester zucchini zwieback`.split(/\s+/);

const spoken = new Map<string, string[]>();
for (const word of KNOWN) spoken.set(sound(word), [...(spoken.get(sound(word)) ?? []), word]);

/** Das bekannte Wort, das genauso klingt und ähnlich lang ist, sonst das Wort selbst. */
export function heard(word: string) {
  if (word.length < 3 || KNOWN.includes(word)) return word;
  const alike = (spoken.get(sound(word)) ?? []).filter((known) => Math.abs(known.length - word.length) <= 3 && (sound(word).length > 2 || known.length === word.length));
  return alike.sort((a, b) => Math.abs(a.length - word.length) - Math.abs(b.length - word.length))[0] ?? word;
}
