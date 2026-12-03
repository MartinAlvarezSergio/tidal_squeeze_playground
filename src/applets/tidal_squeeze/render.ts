import { bulgeAt, TUGS_REMEMBERED, type Interior, type Moon } from "./model";

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const CLOSE_W = 340;
export const CLOSE_H = 215;

const CX = 645;
const CY = 385;
export const ORBIT_PX = 125;
const THIRD_PX = 262;
const INNER_PX = 64;
/** Real eccentricities are tiny; the drawing stretches them this much so the oval shows. */
export const E_DRAWN = 34;

const INK = "rgba(235, 232, 226, 0.92)";
const MUTED = "rgba(235, 232, 226, 0.6)";
const TUG = "#ffd36b";

const FIELD = Array.from({ length: 150 }, (_, i) => {
  const h = (n: number): number => {
    const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return { x: h(1) * VIEW_W, y: h(2) * VIEW_H, r: 0.4 + 1.1 * h(3) ** 3, phase: 6.28 * h(4) };
});

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, colour = INK, size = 13, align: CanvasTextAlign = "center", weight = 600): void {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(5, 7, 13, 0.85)";
  ctx.strokeText(s, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
}

/** How brightly a moon glows for a given heat flow (W/m²), 0–1: Io's 2.4 near full, Europa's a third. */
export function glowFor(flow: number): number {
  return flow <= 0 ? 0 : Math.max(0, Math.min(1, (Math.log10(flow) + 2.5) / 3));
}

/** Cool rock to glowing orange as the heating rises (0–1). */
function heatColour(h: number): string {
  const t = Math.max(0, Math.min(1, h));
  const r = Math.round(200 + 55 * t);
  const g = Math.round(190 - 60 * t);
  const b = Math.round(150 - 110 * t);
  return `rgb(${r}, ${g}, ${b})`;
}

export type SystemView = {
  moon: Moon;
  /** Drawn eccentricity, and how many times the real one is stretched to get it. */
  eDrawn: number;
  stretch: number;
  /** Radius (px) of the moon's average orbit, and of the partner's (null: no partner drawn). */
  orbitPx: number;
  partnerPx: number | null;
  /** Moon's position: distance (units of its average) and angle (radians from the closest point). */
  r: number;
  angle: number;
  partnerAngle: number;
  thirdAngle: number;
  innerAngle: number;
  /** Glow, 0–1 (from glowFor). */
  heat: number;
  /** Where and how recently the partner last tugged: angle (radians) and seconds ago. */
  tug: { angle: number; age: number } | null;
  /** Where each tug lands relative to the last, and how well the tugs line up (0–1). */
  drift: number;
  lineUp: number;
  clock: number;
};

export function renderSystem(ctx: CanvasRenderingContext2D, v: SystemView): void {
  ctx.fillStyle = "#05070d";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const s of FIELD) {
    ctx.globalAlpha = 0.3 + 0.2 * Math.sin(v.clock * 0.8 + s.phase);
    ctx.fillStyle = "#cfd8ff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Orbits: the moon's oval (exaggerated), its partners' circles.
  const e = v.eDrawn;
  const a = v.orbitPx;
  const b = a * Math.sqrt(1 - e * e);
  ctx.strokeStyle = "rgba(255, 200, 150, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(CX - a * e, CY, a, b, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const r of [...(v.partnerPx ? [v.partnerPx] : []), ...(v.moon.third ? [THIRD_PX] : []), ...(v.moon.inner ? [INNER_PX] : [])]) {
    ctx.strokeStyle = "rgba(200, 215, 255, 0.22)";
    ctx.beginPath();
    ctx.arc(CX, CY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (e > 0.01) {
    const near = { x: CX + a * (1 - e), y: CY };
    text(ctx, "closest: biggest stretch", near.x + 10, near.y + 16, MUTED, 11, "left", 500);
    text(ctx, "farthest: least", CX - a * (1 + e) - 10, CY + 16, MUTED, 11, "right", 500);
  }

  // The planet.
  const planetGrad = ctx.createRadialGradient(CX - 10, CY - 10, 4, CX, CY, 36);
  planetGrad.addColorStop(0, v.moon.planet === "Jupiter" ? "#f3d9b0" : "#f0e2b8");
  planetGrad.addColorStop(1, v.moon.planet === "Jupiter" ? "#b4835a" : "#b9a06e");
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(CX, CY, 34, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, v.moon.planet, CX, CY + 50, MUTED, 13);

  const pos = (r: number, ang: number): { x: number; y: number } => ({ x: CX + r * Math.cos(ang), y: CY - r * Math.sin(ang) });

  if (v.partnerPx) {
    const pp = v.partnerPx;
    // Where the last few tugs landed: piled on one spot in a resonance, spread round the orbit otherwise.
    if (v.tug) {
      for (let k = TUGS_REMEMBERED - 1; k >= 0; k -= 1) {
        const at = pos(a * 1.16, v.tug.angle - k * v.drift);
        ctx.fillStyle = `rgba(255, 211, 107, ${0.9 - (0.75 * k) / TUGS_REMEMBERED})`;
        ctx.beginPath();
        ctx.arc(at.x, at.y, k === 0 ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The partner's tug: a flash along the line between them, fading.
    if (v.tug && v.tug.age < 0.9) {
      const alpha = 1 - v.tug.age / 0.9;
      const from = pos(pp, v.tug.angle);
      const to = pos(a, v.tug.angle);
      ctx.strokeStyle = `rgba(255, 211, 107, ${alpha})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    if (v.tug) {
      const label = v.lineUp > 0.8 ? `${v.moon.partner}'s tugs: same spot every time` : v.lineUp > 0.4 ? `${v.moon.partner}'s tugs: creeping round` : `${v.moon.partner}'s tugs: all over the place`;
      text(ctx, label, 362, VIEW_H - 54, TUG, 14, "left");
    }
    const partner = pos(pp, v.partnerAngle);
    ctx.fillStyle = "#cfd8ff";
    ctx.beginPath();
    ctx.arc(partner.x, partner.y, 8, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, v.moon.partner, partner.x, partner.y + 18, MUTED, 12);
  }
  if (v.moon.third) {
    const third = pos(THIRD_PX, v.thirdAngle);
    ctx.fillStyle = "#b8c4dc";
    ctx.beginPath();
    ctx.arc(third.x, third.y, 8, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, v.moon.third.name, third.x, third.y + 18, MUTED, 12);
  }
  if (v.moon.inner) {
    const inner = pos(INNER_PX, v.innerAngle);
    ctx.fillStyle = "#e8d48a";
    ctx.beginPath();
    ctx.arc(inner.x, inner.y, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, v.moon.inner.name, inner.x, inner.y + 15, MUTED, 11);
  }

  // The moon itself, measured from the orbit's focus: the planet.
  const m = pos(v.r * a, v.angle);
  const glow = ctx.createRadialGradient(m.x, m.y, 2, m.x, m.y, 30);
  glow.addColorStop(0, `rgba(255, 140, 60, ${0.6 * v.heat})`);
  glow.addColorStop(1, "rgba(255, 140, 60, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(m.x, m.y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = heatColour(v.heat);
  ctx.beginPath();
  ctx.arc(m.x, m.y, 10, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, v.moon.name, m.x, m.y - 20, INK, 14);

  text(ctx, v.stretch > 1 ? `Not to scale; ${v.moon.name}'s oval stretched ${Math.round(v.stretch)}× so you can see it.` : "Not to scale.", 362, VIEW_H - 28, MUTED, 12, "left", 500);
}

export type CloseView = {
  moon: Moon;
  /** Drawn distance, for the exaggerated stretch. */
  rDrawn: number;
  heat: number;
  /** Bulge size relative to average over recent time, oldest first (real values). */
  history: number[];
  /** The chart runs from −span to +span (fraction of the average). */
  span: number;
  /** What is inside, for the real moons: drawn as a cut-away coloured by temperature. */
  inside: Interior | null;
};

/** Temperature (K) to colour: dark blue when frozen hard, pale at water's melting point, glowing when rock is hot. */
const T_STOPS: [number, [number, number, number]][] = [
  [60, [40, 52, 110]],
  [150, [92, 125, 205]],
  [273, [215, 228, 242]],
  [500, [196, 168, 130]],
  [1000, [222, 122, 58]],
  [1500, [255, 196, 96]],
  [2000, [255, 240, 200]]
];

export function tempColour(T: number): string {
  if (T <= T_STOPS[0][0]) {
    return `rgb(${T_STOPS[0][1].join(",")})`;
  }
  for (let i = 1; i < T_STOPS.length; i += 1) {
    if (T <= T_STOPS[i][0]) {
      const [t0, c0] = T_STOPS[i - 1];
      const [t1, c1] = T_STOPS[i];
      const f = (T - t0) / (t1 - t0);
      return `rgb(${[0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)).join(",")})`;
    }
  }
  return `rgb(${T_STOPS[T_STOPS.length - 1][1].join(",")})`;
}

const OCEAN = "#2f7de1";
const MAGMA = "#ff5a1f";

/**
 * The moon cut in half, coloured by temperature, with any ocean or magma layer in its own colour.
 * Depth is drawn as √(depth / radius), so the thin outer layers are wide enough to see.
 */
function drawInside(ctx: CanvasRenderingContext2D, inside: Interior, cx: number, cy: number, R: number): void {
  const N = 90;
  for (let i = 0; i < N; i += 1) {
    const s = (i + 0.5) / N;
    const depth = inside.radiusKm * s * s;
    const layer = inside.layers.find((l) => depth >= l.from && depth <= l.to);
    ctx.fillStyle = layer?.kind === "ocean" ? OCEAN : layer?.kind === "magma" ? MAGMA : tempColour(inside.tempAt(depth));
    ctx.beginPath();
    ctx.arc(cx, cy, R * (1 - i / N), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Drawn radius (from the centre) of a depth, matching drawInside. */
const drawnRadius = (inside: Interior, depthKm: number, R: number): number => R * (1 - Math.sqrt(Math.max(0, depthKm) / inside.radiusKm));

export function renderClose(ctx: CanvasRenderingContext2D, v: CloseView): void {
  ctx.clearRect(0, 0, CLOSE_W, CLOSE_H);
  text(ctx, v.inside ? `Inside ${v.moon.name}` : `${v.moon.name} close up`, 6, 12, INK, 12, "left");
  text(ctx, v.inside ? "depth and stretch exaggerated" : "stretch exaggerated", 6, 27, MUTED, 10, "left", 500);

  // The moon, stretched towards the planet (to the left) by its tidal bulge.
  const cx = 82;
  const cy = 112;
  const R = 54;
  const stretch = 0.07 * bulgeAt(v.rDrawn);
  const glow = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.6);
  glow.addColorStop(0, `rgba(255, 140, 60, ${0.55 * v.heat})`);
  glow.addColorStop(1, "rgba(255, 140, 60, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.6, 0, Math.PI * 2);
  ctx.fill();
  // The unstretched outline goes underneath, so it only shows where the moon is squashed.
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1 + stretch, 1 - stretch / 2);
  if (v.inside) {
    drawInside(ctx, v.inside, 0, 0, R);
  } else {
    ctx.fillStyle = heatColour(v.heat);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  text(ctx, `← to ${v.moon.planet}`, cx, cy + R + 16, MUTED, 10, "center", 500);

  if (v.inside) {
    // Label the lid and the melted layer, if any, with lines to where they sit.
    const ins = v.inside;
    const labels: { depth: number; label: string; colour: string }[] = [
      { depth: ins.lidKm / 2, label: `${ins.melt === "ocean" ? "ice" : "crust"} ${Math.round(ins.lidKm)} km`, colour: INK }
    ];
    if (ins.meltKm > 0.5) {
      labels.push({
        depth: ins.lidKm + ins.meltKm / 2,
        label: `${ins.melt} ${Math.round(ins.meltKm)} km`,
        colour: ins.melt === "ocean" ? "#7fb6ff" : "#ff9a6b"
      });
    }
    labels.forEach((l, k) => {
      const r = drawnRadius(ins, l.depth, R);
      const a = -Math.PI / 4 + k * 0.32;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      const ty = cy - R + 2 + 16 * k;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx + R + 8, ty);
      ctx.stroke();
      text(ctx, l.label, cx + R + 11, ty, l.colour, 10, "left", 600);
    });
    // Colour key.
    const kx = 6;
    const ky = CLOSE_H - 10;
    const g = ctx.createLinearGradient(kx + 28, 0, kx + 108, 0);
    [60, 150, 273, 600, 1200, 2000].forEach((T, k, all) => g.addColorStop(k / (all.length - 1), tempColour(T)));
    ctx.fillStyle = g;
    ctx.fillRect(kx + 28, ky - 4, 80, 8);
    text(ctx, "cold", kx, ky, MUTED, 9, "left", 500);
    text(ctx, "hot", kx + 112, ky, MUTED, 9, "left", 500);
  }

  // Bulge size over the last few orbits.
  const left = 232;
  const right = CLOSE_W - 8;
  const top = 50;
  const bottom = 170;
  const span = v.span;
  text(ctx, "Bulge size", left, 42 - 4, INK, 11, "left");
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, (top + bottom) / 2);
  ctx.lineTo(right, (top + bottom) / 2);
  ctx.stroke();
  text(ctx, `+${Math.round(span * 100)}%`, left - 2, top, MUTED, 9, "right", 500);
  text(ctx, `−${Math.round(span * 100)}%`, left - 2, bottom, MUTED, 9, "right", 500);
  ctx.strokeStyle = "#ffb36b";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  v.history.forEach((h, i) => {
    const x = left + (i / Math.max(1, v.history.length - 1)) * (right - left);
    const y = (top + bottom) / 2 - ((h - 1) / span) * ((bottom - top) / 2);
    const yc = Math.max(top, Math.min(bottom, y));
    if (i === 0) ctx.moveTo(x, yc);
    else ctx.lineTo(x, yc);
  });
  ctx.stroke();
  text(ctx, "time →", right, bottom + 12, MUTED, 9, "right", 500);
}
