/**
 * Brings the painted beach to life with one WebGL pass: each pixel is drawn from a spot a few pixels
 * away in the painting, so things move without anything being cut out (and no holes appear).
 *
 * - The surf washes up the sand and draws back, about every seven seconds, quick up and slow down,
 *   leaving the sand it covered darker until it dries. The breaking waves roll with it. The water
 *   never moves sideways (the user asked for that to go).
 * - The sun's path on the sea glitters.
 * - The palm crowns and the plants at the edges sway in the breeze, a ripple running out along the
 *   fronds; the trunks stay put.
 * - The clouds drift very slowly, the gulls beat their wings now and then, the boat rocks.
 *
 * Every position below is in pixels of the painting (assets/beach/beach.webp, 1775 × 886). A new
 * painting needs them measured again.
 */

export const BEACH_SIZE = { width: 1775, height: 886 } as const;

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uTex;
uniform vec2 uImg;     // painting size
uniform vec2 uView;    // canvas size in device pixels
uniform vec2 uOffset;  // painting's top left on the canvas
uniform float uScale;  // canvas pixels per painting pixel
uniform float uTime;   // seconds
uniform float uWind;   // 1 = a breeze; more in the bonus storm

const float HORIZON = 297.0;
const vec2 SUN = vec2(1135.0, 20.0);
const float SUN_PATH_X = 1115.0;

vec4 paint(vec2 p) { return texture2D(uTex, clamp(p, vec2(0.5), uImg - 0.5) / uImg); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 turn(vec2 r, float a) { float c = cos(a), s = sin(a); return vec2(c * r.x - s * r.y, s * r.x + c * r.y) - r; }
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

// How far the region round a pivot takes part: none at the pivot, all of it out to reach, fading after.
float around(float d, float inner, float reach) {
  return smoothstep(inner, reach * 0.7, d) * (1.0 - smoothstep(reach, reach * 1.25, d));
}

// A palm crown in the breeze: it turns about the top of the trunk, more towards the tips, with a
// flutter running out along the fronds. Nothing near the trunk moves.
vec2 palm(vec2 p, vec2 pivot, vec2 trunkEnd, float reach, float phase, float t) {
  vec2 r = p - pivot;
  float d = length(r);
  float w = around(d, 30.0, reach);
  w *= smoothstep(20.0, 60.0, segment(p, pivot + normalize(trunkEnd - pivot) * 50.0, trunkEnd));
  float gust = 0.65 * sin(t * 0.52 + phase) + 0.35 * sin(t * 1.27 + phase * 1.7);
  float a = (0.016 * gust + 0.006 * sin(t * 3.1 - d * 0.028 + phase)) * uWind;
  return turn(r, a) * w;
}

// A leafy plant growing from its base.
vec2 plant(vec2 p, vec2 base, float reach, float phase, float t, float leafy) {
  vec2 r = p - base;
  float w = around(length(r), 12.0, reach) * (1.0 - smoothstep(-10.0, 20.0, r.y)) * mix(0.35, 1.0, leafy);
  float a = (0.016 * sin(t * 0.8 + phase) + 0.006 * sin(t * 2.6 - length(r) * 0.04 + phase)) * uWind;
  return turn(r, a) * w;
}

// A gull: wing tips beat for a few seconds, then it glides, drifting up and down.
vec2 gull(vec2 p, vec2 c, float span, float phase, float t) {
  vec2 r = p - c;
  float w = 1.0 - smoothstep(0.55, 1.0, length(r / vec2(span * 1.3, span * 0.75)));
  float beating = smoothstep(0.1, 0.5, sin(t * 0.45 + phase));
  float tip = clamp(abs(r.x) / span, 0.0, 1.0);
  float flap = sin(t * 7.0 + phase) * beating * tip * tip * span * 0.07;
  return vec2(0.0, flap + sin(t * 0.7 + phase) * 1.6) * w;
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);
  vec2 p = (q - uOffset) / uScale;
  float t = uTime;
  vec4 here = paint(p);

  // What this pixel shows, roughly: water, leaves, sky or cloud, sand.
  float water = smoothstep(0.08, 0.25, here.b - here.r);
  float leafy = smoothstep(0.05, 0.2, here.g - max(here.r, here.b));
  float skyish = max(smoothstep(0.15, 0.3, here.b - here.r), step(0.72, min(here.r, min(here.g, here.b))));
  float sandy = smoothstep(0.12, 0.3, here.r - here.b) * step(0.45, here.r);

  vec2 d = vec2(0.0);

  // Palms and plants. Below the horizon only the fronds themselves sway: the sea and surf under
  // them stay where they are.
  float frondsOnly = mix(1.0, leafy, smoothstep(HORIZON - 4.0, HORIZON + 6.0, p.y));
  vec2 palmL = palm(p, vec2(152.0, 168.0), vec2(42.0, 520.0), 410.0, 0.0, t) * frondsOnly;
  vec2 palmR = palm(p, vec2(1682.0, 178.0), vec2(1748.0, 540.0), 400.0, 2.1, t) * frondsOnly;
  d += palmL + palmR;
  d += plant(p, vec2(95.0, 640.0), 190.0, 0.7, t, leafy);
  d += plant(p, vec2(55.0, 890.0), 210.0, 2.4, t, leafy);
  d += plant(p, vec2(1705.0, 690.0), 210.0, 4.0, t, leafy);
  // Palm fronds and trunks: the surf and glints leave them alone.
  float trunks = max(1.0 - smoothstep(38.0, 58.0, segment(p, vec2(140.0, 200.0), vec2(42.0, 520.0))),
                     1.0 - smoothstep(30.0, 50.0, segment(p, vec2(1690.0, 220.0), vec2(1748.0, 540.0))));
  float inPalm = max(clamp(length(palmL) + length(palmR), 0.0, 1.0), trunks);
  float nearPalm = max(1.0 - smoothstep(380.0, 470.0, length(p - vec2(152.0, 168.0))),
                       1.0 - smoothstep(370.0, 460.0, length(p - vec2(1682.0, 178.0))));

  // Clouds drift a few pixels over a minute or two. Not near the sun's rays, the island, the boat
  // or the palms, which would smear.
  float cloudBand = 1.0 - smoothstep(250.0, 290.0, p.y);
  cloudBand *= smoothstep(160.0, 420.0, length(p - SUN));
  cloudBand *= smoothstep(0.85, 1.15, length((p - vec2(385.0, 258.0)) / vec2(300.0, 62.0)));
  cloudBand *= smoothstep(0.85, 1.15, length((p - vec2(1300.0, 255.0)) / vec2(70.0, 70.0)));
  cloudBand *= 1.0 - nearPalm;
  d.x += (4.0 * sin(t * 0.05) + 1.5 * sin(t * 0.13 + p.y * 0.02)) * cloudBand * skyish;

  d += gull(p, vec2(644.0, 74.0), 15.0, 0.0, t);
  d += gull(p, vec2(716.0, 72.0), 38.0, 1.9, t);
  d += gull(p, vec2(848.0, 120.0), 32.0, 3.7, t);
  d += gull(p, vec2(1336.0, 77.0), 16.0, 5.2, t);

  // The boat rocks about its waterline.
  {
    vec2 r = p - vec2(1300.0, 299.0);
    float w = (1.0 - smoothstep(0.7, 1.0, length(r / vec2(68.0, 110.0)))) * (1.0 - smoothstep(2.0, 12.0, r.y));
    d += (turn(r, 0.022 * sin(t * 1.15)) + vec2(0.0, 1.1 * sin(t * 1.15 + 1.3))) * w;
  }

  // The sea: the shoreline curves from about 455 at the sides to 488 in the middle.
  float edge = 488.0 - 33.0 * pow(min(abs(p.x - 900.0) / 800.0, 1.2), 2.0);
  float sea = smoothstep(HORIZON + 2.0, HORIZON + 14.0, p.y) * (1.0 - smoothstep(edge - 70.0, edge - 25.0, p.y));

  // The surf: each wash runs up the sand quickly and draws back slowly, all along the shore at
  // once (nothing in the water moves sideways). Breaking waves roll in time with it.
  float storm = uWind - 1.0;
  float phase = fract(t / 7.2);
  float rush = phase < 0.32 ? sin(phase / 0.32 * 1.5708) : 0.5 + 0.5 * cos((phase - 0.32) / 0.68 * 3.1416);
  float reach = (12.0 + 6.0 * storm) * rush;
  float wash = smoothstep(edge - 115.0, edge - 5.0, p.y) * (1.0 - smoothstep(edge + 5.0, edge + 34.0, p.y));
  d.y += reach * wash * (1.0 - inPalm);
  float breakers = smoothstep(355.0, 385.0, p.y) * (1.0 - smoothstep(415.0, 440.0, p.y)) * (1.0 - inPalm);
  d.y += (2.5 * rush - 1.0) * breakers;

  vec4 colour = paint(p - d);

  // Sand the surf has just left is darker until it dries.
  float wetBand = smoothstep(edge - 4.0, edge + 2.0, p.y) * (1.0 - smoothstep(edge + 8.0, edge + 18.0, p.y));
  float wet = smoothstep(0.32, 0.45, phase) * (1.0 - smoothstep(0.55, 1.0, phase));
  float sandNow = smoothstep(0.12, 0.3, colour.r - colour.b) * step(0.45, colour.r);
  colour.rgb *= 1.0 - 0.1 * wetBand * wet * sandNow * (1.0 - inPalm);

  // Glitter: tiny glints on the bright water, thick along the sun's path.
  float column = exp(-pow((p.x - SUN_PATH_X) / (30.0 + 0.6 * (p.y - HORIZON)), 2.0));
  vec2 cellSize = vec2(6.0, 4.0);
  vec2 cell = floor(p / cellSize);
  float h = hash(cell);
  vec2 spot = (vec2(hash(cell + 7.3), hash(cell + 3.1)) * 0.6 + 0.2) * cellSize;
  float glint = 1.0 - smoothstep(0.3, 1.6, length(mod(p, cellSize) - spot));
  float twinkle = pow(max(0.0, sin(t * (1.8 + h * 2.6) + h * 50.0)), 28.0);
  float lum = dot(colour.rgb, vec3(0.3, 0.59, 0.11));
  float glints = twinkle * glint * step(0.62, h) * sea * water * (1.0 - inPalm)
               * (column * 1.1 + 0.18) * smoothstep(0.5, 0.85, lum + column * 0.35);
  colour.rgb += vec3(1.0, 0.97, 0.86) * glints;

  // The sun's glare breathes a little.
  float glare = exp(-pow(length(p - SUN) / 230.0, 2.0));
  colour.rgb += vec3(1.0, 0.92, 0.65) * glare * 0.045 * (0.5 + 0.5 * sin(t * 0.7));

  gl_FragColor = vec4(colour.rgb, 1.0);
}
`;

export interface BeachShader {
  /** The bonus storm: the wind picks up and the surf gets bigger, smoothly. */
  setStormy(stormy: boolean): void;
  stop(): void;
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('no shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed');
  return shader;
}

/**
 * Starts animating `image` on `canvas`, covering it like a centred background image. Returns null
 * if WebGL isn't available (the plain picture stays). Calls `onFirstFrame` once something is drawn.
 */
export function startBeachShader(canvas: HTMLCanvasElement, image: HTMLImageElement, onFirstFrame: () => void, onLost: () => void): BeachShader | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!gl) return null;

  let program: WebGLProgram;
  try {
    program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link failed');
  } catch (error) {
    console.warn('Beach animation unavailable:', error);
    return null;
  }
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = { img: at('uImg'), view: at('uView'), offset: at('uOffset'), scale: at('uScale'), time: at('uTime'), wind: at('uWind') };
  gl.uniform2f(u.img, BEACH_SIZE.width, BEACH_SIZE.height);

  let frame = 0;
  let stopped = false;
  let first = true;
  let wind = 1;
  let windTarget = 1;
  const start = performance.now();

  const fit = () => {
    // Device pixels, but no more than the painting has to give and at most 1.5× for battery's sake.
    const density = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * density));
    const h = Math.max(1, Math.round(canvas.clientHeight * density));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const scale = Math.max(w / BEACH_SIZE.width, h / BEACH_SIZE.height);
    gl.uniform2f(u.view, w, h);
    gl.uniform1f(u.scale, scale);
    gl.uniform2f(u.offset, (w - BEACH_SIZE.width * scale) / 2, (h - BEACH_SIZE.height * scale) / 2);
  };

  const draw = (now: number) => {
    if (stopped) return;
    fit();
    wind += (windTarget - wind) * 0.02;
    gl.uniform1f(u.time, ((now - start) / 1000) % 3600);
    gl.uniform1f(u.wind, wind);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (first) {
      first = false;
      onFirstFrame();
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);

  const lost = (event: Event) => {
    event.preventDefault();
    stopped = true;
    cancelAnimationFrame(frame);
    onLost();
  };
  canvas.addEventListener('webglcontextlost', lost);

  return {
    setStormy(stormy) {
      windTarget = stormy ? 2.2 : 1;
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', lost);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
