import { MOST } from "./tropfen";

/**
 * Marmorpapier, wie früher vorn und hinten in Tagebüchern: Tinte schwimmt auf Wasser, jeder neue Tropfen schiebt die alten beiseite.
 * Für jeden Bildpunkt geht es rückwärts durch die Tropfen, der neueste zuerst: Liegt er darin, ist die Farbe gefunden.
 * Sonst zeigt die Umkehrung der Verdrängung (die Fläche bleibt gleich), wo dieser Punkt vor dem Tropfen lag.
 */
export const MARBLE = `precision highp float;
uniform vec2 size;
uniform float time;
uniform vec4 spot[${MOST}];
uniform vec4 deep[${MOST}];
uniform vec4 full[${MOST}];
uniform vec3 pale[${MOST}];
uniform vec3 paper, line;
uniform vec4 finger;

float band(float x, float from, float to, float soft) {
  return smoothstep(from - soft, from + soft, x) * (1.0 - smoothstep(to - soft, to + soft, x));
}

void main() {
  vec2 p = (gl_FragCoord.xy / size * 2.0 - 1.0) * vec2(size.x / size.y, 1.0);
  float pixel = 2.0 / size.y;

  // Der Finger zieht die Tinte mit, nach außen immer schwächer.
  vec2 away = p - finger.xy;
  p -= finger.zw * exp(-dot(away, away) / 0.14);

  // Das Wasser steht nie ganz still.
  p += 0.060 * vec2(sin(p.y * 2.3 + time * 0.21 + 1.3), sin(p.x * 1.9 - time * 0.17));
  p += 0.024 * vec2(sin(p.y * 5.7 - time * 0.26), sin(p.x * 5.1 + time * 0.22 + 2.0));
  p += 0.007 * vec2(sin(p.y * 13.0 + time * 0.3), sin(p.x * 14.0 - time * 0.3 + 1.0));

  vec3 color = vec3(0);
  float open = 1.0;
  float shade = 0.0;
  // Wie stark das Papier an dieser Stelle zusammengeschoben ist. Je enger, desto weicher zeichnen, sonst flimmert es.
  float squeeze = 1.0;
  for (int i = 0; i < ${MOST}; i++) {
    vec4 s = spot[i];
    if (s.z < 0.002) continue;
    vec2 q = p - s.xy;
    float dist = max(length(q), 0.0001);
    // Genau in der Mitte hat ein Winkel keinen Wert.
    float angle = atan(q.y, abs(q.x) < 0.00001 ? 0.00001 : q.x) + s.w;
    float radius = s.z * (1.0 + deep[i].w * (sin(angle * full[i].w) + 0.35 * sin(angle * (full[i].w + 3.0) - time * 0.5)));
    float t = dist / radius;
    float soft = 1.4 * pixel * min(squeeze, 2.5) / radius;
    if (t < 1.0 + soft) {
      // Ringe wie bei Tinte, die mehrmals an dieselbe Stelle tropft. Der Abstand ist bei jedem Tropfen etwas anders.
      float w = t + 0.035 * sin(angle * 2.0 + s.w * 3.0) * (1.0 - t) + 0.05 * sin(s.w * 7.0) * t * (1.0 - t);
      vec3 ink = mix(full[i].rgb, deep[i].rgb, 0.22 * t);
      ink = mix(ink, pale[i], band(w, 0.70, 0.765, soft));
      ink = mix(ink, deep[i].rgb, band(w, 0.44, 0.58, soft));
      ink = mix(ink, pale[i], band(w, 0.30, 0.325, soft));
      ink = mix(ink, deep[i].rgb, 1.0 - smoothstep(0.13 - soft, 0.13 + soft, w));
      ink = mix(ink, deep[i].rgb, smoothstep(0.93 - soft, 0.93 + soft, w));
      ink *= 1.0 - shade;
      float cover = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, t);
      color += open * cover * ink;
      open *= 1.0 - cover;
      if (open < 0.01) break;
    }
    // Der Tropfen liegt obenauf und wirft einen weichen Schatten.
    shade = max(shade, 0.30 * exp(-(dist - radius) * 26.0));
    float around = max(t * t - 1.0, 0.02);
    p = s.xy + q * sqrt(around) / t;
    squeeze *= t / sqrt(around);
  }

  // Das leere Blatt: feine Linien. Sie weichen den Tropfen aus und zeigen, wie sie das Wasser verschieben.
  float wave = length(p - vec2(-0.35, 0.2)) * 15.0 + 0.8 * sin(p.x * 3.0 + p.y * 2.0);
  float thin = abs(fract(wave) - 0.5);
  float soft = 15.0 * pixel * squeeze;
  float blank = mix(smoothstep(0.03, 0.03 + soft, thin), 0.88, smoothstep(0.12, 0.4, soft));
  color += open * mix(line, paper, blank) * (1.0 - 0.6 * shade);

  gl_FragColor = vec4(color, 1.0);
}`;

export const papers = { light: ["#f7f7fb", "#c9c9d6"], dark: ["#101016", "#3a3a48"] } as const;
