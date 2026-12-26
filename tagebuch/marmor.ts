import { MOST } from "./tropfen";

/**
 * Leuchtende Tropfen auf Wasser bei Nacht, im Stil der Form auf „Heute“. Jeder neue Tropfen schiebt die alten beiseite.
 * Für jeden Bildpunkt geht es rückwärts durch die Tropfen, der neueste zuerst: Liegt er darin, ist die Farbe gefunden.
 * Sonst zeigt die Umkehrung der Verdrängung, wo dieser Punkt vor dem Tropfen lag.
 */
export const MARBLE = `precision highp float;
uniform vec2 size;
uniform float time;
uniform vec4 spot[${MOST}];
uniform vec4 deep[${MOST}];
uniform vec4 full[${MOST}];
uniform vec3 pale[${MOST}];
uniform vec4 finger;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float band(float x, float from, float to, float soft) {
  return smoothstep(from - soft, from + soft, x) * (1.0 - smoothstep(to - soft, to + soft, x));
}

void main() {
  vec2 p = (gl_FragCoord.xy / size * 2.0 - 1.0) * vec2(size.x / size.y, 1.0);
  float pixel = 2.0 / size.y;
  vec2 screen = p;

  // Der Finger zieht die Tropfen mit, nach außen immer schwächer.
  vec2 away = p - finger.xy;
  p -= finger.zw * exp(-dot(away, away) / 0.14);

  // Das Wasser steht nie ganz still.
  p += 0.060 * vec2(sin(p.y * 2.3 + time * 0.21 + 1.3), sin(p.x * 1.9 - time * 0.17));
  p += 0.024 * vec2(sin(p.y * 5.7 - time * 0.26), sin(p.x * 5.1 + time * 0.22 + 2.0));
  p += 0.007 * vec2(sin(p.y * 13.0 + time * 0.3), sin(p.x * 14.0 - time * 0.3 + 1.0));

  vec3 color = vec3(0);
  float open = 1.0;
  float shade = 0.0;
  vec3 glow = vec3(0);
  // Wie stark das Wasser an dieser Stelle zusammengeschoben ist. Je enger, desto weicher zeichnen, sonst flimmert es.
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
      // Gewölbtes Glas: innen dunkel, außen hell, das Licht kommt von oben links.
      vec2 side = q / dist;
      vec3 normal = normalize(vec3(side * t * t * 1.05, sqrt(max(1.0 - t * t, 0.0)) + 0.12));
      vec2 inside = q / s.z * 1.5 + normal.xy * 0.35 + s.w;
      float flow = noise(inside + noise(inside * 1.4 + time * 0.12) * 1.8 - time * 0.08);
      vec3 ink = mix(deep[i].rgb, full[i].rgb, smoothstep(0.15, 0.85, 0.75 * t + 0.35 * flow));
      ink = mix(ink, pale[i], pow(min(t, 1.0), 5.0) * 0.75);
      // Die Ringe sind Licht im Glas, mit weichem Rand.
      float w = t + 0.03 * sin(angle * 2.0 + s.w * 3.0) * (1.0 - t);
      float haze = max(soft, 0.045);
      ink = mix(ink, pale[i], 0.62 * band(w, 0.62, 0.66, haze));
      ink = mix(ink, pale[i], 0.42 * band(w, 0.33, 0.36, haze));
      vec3 light = normalize(vec3(-0.5, 0.75, 0.75));
      ink *= 0.88 + 0.28 * dot(normal, light);
      ink += pow(max(dot(normal, normalize(light + vec3(0, 0, 1))), 0.0), 60.0) * 0.45;
      float rim = smoothstep(0.80, 0.93, t) * (1.0 - smoothstep(0.93, 1.0, t));
      ink += rim * smoothstep(-0.2, 1.0, dot(side, vec2(0.55, -0.83))) * pale[i] * 0.5;
      ink += rim * smoothstep(0.2, 1.0, dot(side, vec2(-0.55, 0.83))) * 0.3;
      ink *= 1.0 - shade;
      float cover = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, t);
      color += open * cover * ink;
      open *= 1.0 - cover;
      if (open < 0.01) break;
    }
    // Der Tropfen liegt obenauf: Auf andere wirft er einen weichen Schatten, auf das Wasser seinen Schein.
    shade = max(shade, 0.34 * exp(-(dist - radius) * 22.0));
    glow += mix(full[i].rgb, pale[i], 0.25) * exp(-(dist - radius) * 11.0) * 0.36;
    // Nur ein sanfter Schubs, damit die Nachbarn rund bleiben.
    float around = max(t * t - 0.3, 0.02);
    p = s.xy + q * sqrt(around) / t;
    squeeze *= t / sqrt(around);
  }

  // Nachthimmel wie auf der Karte „Rückblick“, unten ein Rest Abendrot. Leise Wellen weichen den Tropfen aus.
  float height = screen.y * 0.5 + 0.5;
  vec3 night = mix(vec3(0.200, 0.130, 0.390), vec3(0.106, 0.098, 0.325), smoothstep(0.0, 0.55, height));
  night += vec3(0.42, 0.17, 0.16) * exp(-height * 6.0) * 0.6;
  float wave = sin(length(p - vec2(-0.35, 0.2)) * 34.0 + 1.6 * sin(p.x * 3.0 + p.y * 2.0));
  night += vec3(0.30, 0.32, 0.62) * 0.085 * wave * wave * wave / squeeze;
  color += open * (night + glow * (1.0 - 0.5 * min(glow, 1.0)));

  gl_FragColor = vec4(color, 1.0);
}`;
