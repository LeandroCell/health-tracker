type Color = { rgb: [number, number, number]; alpha: number };

function parse(color: string): Color {
  const match = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(color);
  if (!match) throw new Error(`Farbe nicht lesbar: ${color}`);
  return { rgb: [Number(match[1]), Number(match[2]), Number(match[3])], alpha: Number(match[4] ?? 1) };
}

function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrast nach WCAG, von 1 bis 21. Der Hintergrund muss deckend sein. */
export function contrast(foreground: string, background: string): number {
  const front = parse(foreground);
  const back = parse(background);
  if (back.alpha !== 1) throw new Error(`Hintergrund ist nicht deckend: ${background}`);
  const mixed = front.rgb.map((c, i) => front.alpha * c + (1 - front.alpha) * back.rgb[i]!) as Color["rgb"];
  const [light, dark] = [luminance(mixed), luminance(back.rgb)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
