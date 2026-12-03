/**
 * Tidal squeeze: a moon on a slightly oval orbit is stretched more when close to its planet and
 * less when far, so its tidal bulge grows and shrinks every orbit; that flexing heats it. A
 * resonance with an outer moon keeps the orbit oval. Without it, tides round the orbit out and
 * the heating stops.
 */

export type Moon = {
  id: string;
  name: string;
  planet: string;
  partner: string;
  /** The resonance: the partner's period over the moon's (2 for both cases here). */
  ratio: number;
  /** A third moon in the chain, if any, with its period ratio to the moon. */
  third?: { name: string; ratio: number };
  /** A moon in the chain inside this one's orbit, if any, with its period ratio to the moon. */
  inner?: { name: string; ratio: number };
  /** Eccentricity the resonance keeps up. */
  forcedE: number;
  /** Heat given out today (W), with the orbit at its forced eccentricity. */
  heat: number;
  radiusKm: number;
  periodDays: number;
};

export const MOONS: Moon[] = [
  {
    id: "io",
    name: "Io",
    planet: "Jupiter",
    partner: "Europa",
    ratio: 2,
    third: { name: "Ganymede", ratio: 4 },
    forcedE: 0.0041,
    // About 2.5 W per square metre over the whole surface.
    heat: 1e14,
    radiusKm: 1821.6,
    periodDays: 1.769
  },
  {
    id: "europa",
    name: "Europa",
    planet: "Jupiter",
    partner: "Ganymede",
    ratio: 2,
    inner: { name: "Io", ratio: 0.5 },
    forcedE: 0.0094,
    // Never measured: models of its ice shell and rocky interior give roughly 10¹¹–10¹² W.
    heat: 1e12,
    radiusKm: 1560.8,
    periodDays: 3.551
  },
  {
    id: "enceladus",
    name: "Enceladus",
    planet: "Saturn",
    partner: "Dione",
    ratio: 2,
    forcedE: 0.0047,
    // Cassini's measurement over the south polar region, about 16 GW (Howett et al. 2011).
    heat: 1.6e10,
    radiusKm: 252.1,
    periodDays: 1.37
  }
];

/** Earth's average heat flow from inside, for comparison (W per square metre). */
export const EARTH_HEAT_FLOW = 0.09;

/** Tidal heating grows with the square of the eccentricity: no oval, no flexing, no heat. */
export function heatAt(moon: Moon, e: number): number {
  return moon.heat * (e / moon.forcedE) ** 2;
}

export function heatFlow(moon: Moon, e: number): number {
  const r = moon.radiusKm * 1000;
  return heatAt(moon, e) / (4 * Math.PI * r * r);
}

/** The bulge's height goes as 1/r³, so over an orbit it swings by about ±3e of its average size. */
export function bulgeSwing(e: number): number {
  return ((1 - e) ** -3 - (1 + e) ** -3) / 2;
}

/** Bulge height relative to its average, at distance r (in units of the orbit's average distance). */
export function bulgeAt(r: number): number {
  return r ** -3;
}

/** Eccentricity relaxing towards `target` with time constant `tau` (any time unit). */
export function relax(e: number, target: number, dt: number, tau: number): number {
  return target + (e - target) * Math.exp(-dt / tau);
}

/** Distance from the planet (units of the average distance) at orbital phase `p` (turns, 0 = closest). */
export function distanceAt(e: number, p: number): number {
  const m = 2 * Math.PI * (p - Math.floor(p));
  let E = m;
  for (let k = 0; k < 20; k += 1) {
    E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
  }
  return 1 - e * Math.cos(E);
}

/** Angle around the planet (radians) at orbital phase `p`, measured from the closest point. */
export function angleAt(e: number, p: number): number {
  const m = 2 * Math.PI * (p - Math.floor(p));
  let E = m;
  for (let k = 0; k < 20; k += 1) {
    E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
  }
  const turns = Math.floor(p);
  return 2 * Math.PI * turns + 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
}

// ─── The rhythm: how well the partner's tugs line up ─────────────────────────

/** Tugs counted when judging whether they keep landing in one place. */
export const TUGS_REMEMBERED = 10;

/**
 * How far round the orbit (radians) each tug lands from the one before, when the partner takes
 * `ratio` of the moon's orbits to go round once. Both start lined up at the moon's closest point.
 */
export function tugDrift(ratio: number): number {
  // Orbits of the inner moon between one line-up and the next.
  const between = ratio / (ratio - 1);
  const turns = between - Math.round(between);
  return 2 * Math.PI * turns;
}

/**
 * How strongly the tugs add up, 0–1: 1 when they always land on the same spot (a resonance such as
 * 2:1 or 3:2), near 0 when they are spread around the orbit and cancel.
 */
export function tugsLineUp(ratio: number): number {
  const d = tugDrift(ratio);
  const n = TUGS_REMEMBERED;
  if (Math.abs(Math.sin(d / 2)) < 1e-9) {
    return 1;
  }
  return Math.abs(Math.sin((n * d) / 2) / (n * Math.sin(d / 2)));
}

/** The resonance nearest to `ratio`, as "2:1" or "3:2", if the tugs line up there. */
export function resonanceName(ratio: number): string | null {
  for (const [p, q] of [
    [2, 1],
    [3, 2],
    [5, 3],
    [5, 2]
  ]) {
    if (Math.abs(ratio - p / q) < 0.06 && tugsLineUp(ratio) > 0.5) {
      return `${p}:${q}`;
    }
  }
  return null;
}

// ─── Your own moon ───────────────────────────────────────────────────────────

/** Io's distance from Jupiter (km): the unit for your moon's distance. */
export const IO_DISTANCE_KM = 421_700;

/**
 * Heat flow (W per square metre) from an Io-sized moon of Jupiter at `distance` (in Io's distances)
 * on an orbit of eccentricity `e`, kept oval by a resonance. Tidal heating goes as e² and as
 * distance to the −7.5.
 */
export function yourMoonFlow(distance: number, e: number): number {
  const io = MOONS[0];
  return heatFlow(io, io.forcedE) * (e / io.forcedE) ** 2 * distance ** -7.5;
}

export function yourMoonHeat(distance: number, e: number): number {
  const r = MOONS[0].radiusKm * 1000;
  return yourMoonFlow(distance, e) * 4 * Math.PI * r * r;
}

export type Inside = "frozen" | "ocean" | "volcanoes";

/**
 * What the heat does, roughly: Io's 2.4 W/m² melts rock into volcanoes; Europa's and Enceladus's
 * few hundredths of a watt keep an ocean under the ice; much less and the inside freezes.
 */
export function insideAt(flow: number): Inside {
  if (flow >= 0.5) return "volcanoes";
  if (flow >= 0.01) return "ocean";
  return "frozen";
}

// ─── Inside the moon: temperature and melting ────────────────────────────────

/** What each real moon is made of, from the surface down (thicknesses in km). */
export type Build = {
  /** Surface temperature (K). */
  surfaceK: number;
  /** Water (ice or ocean) on top of the rock, km; 0 for Io. */
  waterKm: number;
  /** Iron core radius as a share of the moon's radius; 0 if none. */
  coreFrac: number;
};

export const BUILDS: Record<string, Build> = {
  // Io: rock with an iron core about half its radius.
  io: { surfaceK: 110, waterKm: 0, coreFrac: 0.5 },
  // Europa: roughly 130 km of water over rock, and an iron core.
  europa: { surfaceK: 100, waterKm: 130, coreFrac: 0.4 },
  // Enceladus: about 60 km of water over a rocky core of radius 190 km.
  enceladus: { surfaceK: 75, waterKm: 60, coreFrac: 0 }
};

/** Ice conducts heat at about 3 W per metre per kelvin; water freezes near 273 K. */
const ICE_K = 3;
const WATER_MELT = 273;
/** Rock starts to melt near 1,400 K; Io's crust stays about 30 km thick, cooled by its volcanoes. */
const ROCK_MELT = 1400;
const IO_CRUST_KM = 30;
/** Heat flow (W/m²) above which rock under the crust starts to melt (as for "volcanoes"), and the magma layer at Io's 2.4 W/m². */
const MAGMA_START = 0.5;
const IO_MAGMA_KM = 50;

export type Layer = { kind: "ice" | "ocean" | "crust" | "magma" | "rock" | "core"; from: number; to: number };

/** The inside at one moment: layers by depth (km), and temperature (K) at any depth. */
export type Interior = {
  radiusKm: number;
  layers: Layer[];
  tempAt: (depthKm: number) => number;
  /** Thickness of the melted layer (ocean or magma), km, and of the solid lid above it. */
  meltKm: number;
  lidKm: number;
  melt: "ocean" | "magma";
};

/**
 * The inside of a moon whose interior holds `warmth` of the heat it has today (0 = cold start,
 * 1 = today's). It is drawn as the balance it would reach with heat flow q = warmth × today's:
 * - Icy moons: the ice shell is as thick as conduction needs to carry q out, k·ΔT/q; below it the
 *   water is liquid. Europa today: about 16 km of ice over a 115 km ocean.
 * - Io: a 30 km crust, and under it a magma layer once q passes 0.5 W/m², about 50 km at today's.
 * Deeper rock warms toward the centre as the moon heats. Illustrative, not a full thermal model.
 */
export function interiorAt(moon: Moon, warmth: number): Interior {
  const b = BUILDS[moon.id] ?? BUILDS.io;
  const R = moon.radiusKm;
  const q = Math.max(0, warmth) * heatFlow(moon, moon.forcedE);
  const w = Math.max(0, Math.min(1, warmth));
  const layers: Layer[] = [];
  let tempAt: (d: number) => number;
  let meltKm = 0;
  let lidKm = 0;
  const coreTop = R * (1 - b.coreFrac);
  if (b.waterKm > 0) {
    const L = b.waterKm;
    lidKm = q > 0 ? Math.min(L, (ICE_K * (WATER_MELT - b.surfaceK)) / q / 1000) : L;
    meltKm = L - lidKm;
    const iceBase = meltKm > 0 ? WATER_MELT : b.surfaceK + (q * L * 1000) / ICE_K;
    const rockTop = Math.min(WATER_MELT, iceBase);
    const centre = rockTop + 500 * w;
    layers.push({ kind: "ice", from: 0, to: lidKm });
    if (meltKm > 0) {
      layers.push({ kind: "ocean", from: lidKm, to: L });
    }
    layers.push({ kind: "rock", from: L, to: b.coreFrac > 0 ? coreTop : R });
    if (b.coreFrac > 0) {
      layers.push({ kind: "core", from: coreTop, to: R });
    }
    tempAt = (d) =>
      d <= lidKm ? b.surfaceK + ((iceBase - b.surfaceK) * d) / Math.max(1e-6, lidKm) : d <= L ? WATER_MELT : rockTop + ((centre - rockTop) * (d - L)) / (R - L);
    return { radiusKm: R, layers, tempAt, meltKm, lidKm, melt: "ocean" };
  }
  // Io: rock all the way down.
  lidKm = IO_CRUST_KM;
  const today = heatFlow(moon, moon.forcedE);
  meltKm = q > MAGMA_START ? Math.min(80, (IO_MAGMA_KM * (q - MAGMA_START)) / (today - MAGMA_START)) : 0;
  const crustBase = b.surfaceK + (ROCK_MELT - b.surfaceK) * Math.min(1, q / MAGMA_START);
  const centre = crustBase + 500 * w;
  layers.push({ kind: "crust", from: 0, to: lidKm });
  if (meltKm > 0) {
    layers.push({ kind: "magma", from: lidKm, to: lidKm + meltKm });
  }
  layers.push({ kind: "rock", from: lidKm + meltKm, to: coreTop }, { kind: "core", from: coreTop, to: R });
  tempAt = (d) =>
    d <= lidKm
      ? b.surfaceK + ((crustBase - b.surfaceK) * d) / lidKm
      : d <= lidKm + meltKm
        ? ROCK_MELT + 100
        : crustBase + ((centre - crustBase) * (d - lidKm - meltKm)) / (R - lidKm - meltKm);
  return { radiusKm: R, layers, tempAt, meltKm, lidKm, melt: "magma" };
}
