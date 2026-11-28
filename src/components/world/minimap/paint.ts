// Paints the town once onto a canvas (day or night), in the 200-unit map space. Every shape comes from zones.ts / islandGeo:
// the island, wall + gates, pagoda, palace, school, Ghar, houses, shrines, pond, trees, the brick lane and the waterfalls.
// Nothing here runs per frame: MapView calls it again only when the size or pixel ratio changes.
import { GATE_ANGLES, GHAR, HOUSES, ISLAND_RADIUS, PALACE, PAGODA, POND, SCHOOL, SHRINES, SPAWN, TIMELINE_PATH, TREES, WALL } from "../zones";
import { FALL_ANGLES } from "../nepal/islandGeo";
import { CENTER, MAP_R, SCALE, worldToMap } from "./mapMath";
import { ZONE_TARGETS } from "./mapData";

type Pal = { rim: string; island: string; wall: string; brick: string; roofs: string[]; gold: string; ink: string; pond: string; tree: string; lane: string; dots: string; paper: string | null };
const DAY: Pal = { rim: "#86a864", island: "#e6d3a1", wall: "#8a5a35", brick: "#a63f2a", roofs: ["#bf4b30", "#cf6342", "#dc7b52"], gold: "#e3b43c", ink: "#2b1d14", pond: "#5aa3c4", tree: "#5f8a47", lane: "#9a3a24", dots: "#2b1d14", paper: null };
const NIGHT: Pal = { rim: "#1d3a4a", island: "#2c3068", wall: "#5b4a86", brick: "#4d2a45", roofs: ["#643555", "#7b4262", "#925270"], gold: "#f6d36c", ink: "#f0cf7a", pond: "#2a5aa0", tree: "#244a45", lane: "#f08a5a", dots: "#f6d36c", paper: "#171a48" };

const P = (x: number, z: number) => worldToMap(x, z, 0, false);

/** Footprint in metres (centre + size); quarter turns swap the sides (same rule as the collision boxes). */
function foot(x: number, z: number, w: number, d: number, rot = 0) {
  const q = Math.abs(Math.sin(rot)) > 0.5;
  const [cx, cy] = P(x, z);
  return { cx, cy, W: (q ? d : w) * SCALE, D: (q ? w : d) * SCALE };
}

/** A tiered pagoda-style roof seen from above: brick body, stepped lighter squares, a gold finial. */
function roof(c: CanvasRenderingContext2D, p: Pal, cx: number, cy: number, W: number, D: number, tiers: number, goldTop = true, body?: string) {
  c.lineJoin = "round";
  c.lineWidth = 0.6;
  c.strokeStyle = p.ink;
  c.fillStyle = body ?? p.brick;
  c.fillRect(cx - W / 2, cy - D / 2, W, D);
  c.strokeRect(cx - W / 2, cy - D / 2, W, D);
  for (let i = 1; i <= tiers; i++) {
    const k = i / (tiers + 1);
    const w = W * (1 - k * 0.78);
    const d = D * (1 - k * 0.78);
    c.fillStyle = p.roofs[Math.min(i - 1, p.roofs.length - 1)];
    c.fillRect(cx - w / 2, cy - d / 2, w, d);
    c.lineWidth = 0.4;
    c.strokeRect(cx - w / 2, cy - d / 2, w, d);
  }
  if (goldTop) {
    c.fillStyle = p.gold;
    c.beginPath();
    c.arc(cx, cy, Math.max(0.9, Math.min(W, D) * 0.1), 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 0.35;
    c.stroke();
  }
}

function dotted(c: CanvasRenderingContext2D, pts: [number, number][], color: string, w = 1.3) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = "round";
  c.setLineDash([0.01, 3.1]);
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
  c.restore();
}

function glowDot(c: CanvasRenderingContext2D, k: number, x: number, y: number, r: number, color: string) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = 6 * k;
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Seeded speckles so the paper has grain without an image. */
function grain(c: CanvasRenderingContext2D, p: Pal, night: boolean) {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.fillStyle = night ? "rgba(246,211,108,0.35)" : "rgba(90,60,30,0.16)";
  for (let i = 0; i < (night ? 70 : 160); i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * MAP_R;
    c.fillRect(CENTER + Math.cos(a) * r, CENTER + Math.sin(a) * r, 0.5, 0.5);
  }
  void p;
}

export function paintMap(canvas: HTMLCanvasElement, px: number, dpr: number, night: boolean, opts: { route?: boolean } = {}) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const pal = night ? NIGHT : DAY;
  canvas.width = Math.round(px * dpr);
  canvas.height = Math.round(px * dpr);
  const k = (px * dpr) / 200;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 200, 200);
  c.save();
  c.beginPath();
  c.arc(CENTER, CENTER, MAP_R + 4, 0, Math.PI * 2);
  c.clip();
  if (pal.paper) {
    c.fillStyle = pal.paper;
    c.fillRect(0, 0, 200, 200);
  }
  grain(c, pal, night);

  // green rim + island
  c.fillStyle = pal.rim;
  c.beginPath();
  c.arc(CENTER, CENTER, MAP_R + 4, 0, Math.PI * 2);
  c.fill();
  const iR = ISLAND_RADIUS * SCALE;
  c.fillStyle = pal.island;
  c.beginPath();
  c.arc(CENTER, CENTER, iR, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = pal.ink;
  c.lineWidth = 0.9;
  c.stroke();

  // waterfalls spilling off the rim
  c.strokeStyle = night ? "#6fa8ff" : "#4f9bc4";
  c.lineCap = "round";
  for (const a of FALL_ANGLES) {
    for (let j = -1; j <= 1; j++) {
      const aa = a + j * 0.05;
      const [x0, y0] = P((WALL.inner - 1.4) * Math.sin(aa), (WALL.inner - 1.4) * Math.cos(aa));
      const [x1, y1] = P((WALL.outer + 1.6) * Math.sin(aa), (WALL.outer + 1.6) * Math.cos(aa));
      c.lineWidth = j === 0 ? 2.2 : 1.1;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
    }
  }

  // wall: four arcs between the gates
  const rMid = (WALL.inner + WALL.outer) / 2;
  const g = WALL.gateHalf / rMid;
  c.strokeStyle = pal.wall;
  c.lineWidth = (WALL.outer - WALL.inner) * SCALE + 1;
  c.lineCap = "butt";
  const gates = GATE_ANGLES.map((a) => (a + Math.PI * 2) % (Math.PI * 2)).sort((x, y) => x - y);
  gates.forEach((a, i) => {
    const next = i === gates.length - 1 ? gates[0] + Math.PI * 2 : gates[i + 1];
    // world angle a: x = r sin a, z = r cos a  ->  canvas angle (y down) = PI/2 - a
    c.beginPath();
    c.arc(CENTER, CENTER, rMid * SCALE, Math.PI / 2 - (next - g), Math.PI / 2 - (a + g));
    c.stroke();
  });

  // ink-dotted walk paths: each gate to the square, and the brick lane (red)
  const [sx, sy] = P(PAGODA.x, PAGODA.z + PAGODA.base / 2 + 3);
  for (const a of GATE_ANGLES) dotted(c, [P(WALL.inner * Math.sin(a), WALL.inner * Math.cos(a)), [sx, sy]], pal.dots, 1.2);
  dotted(c, TIMELINE_PATH.map(([x, z]) => P(x, z)), pal.lane, 1.8);
  if (opts.route) {
    const stops = ZONE_TARGETS.map((t) => [t.x, t.y] as [number, number]);
    dotted(c, [P(SPAWN[0], SPAWN[1]), ...stops], night ? "#ffe9a8" : "#d12a1a", 1.7);
  }

  // pond
  const pd = foot(POND.x, POND.z, POND.w, POND.d);
  c.fillStyle = pal.pond;
  c.beginPath();
  c.ellipse(pd.cx, pd.cy, pd.W / 2 + 0.6, pd.D / 2 + 0.6, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = night ? "#a8d0ff" : "#ffffff";
  c.lineWidth = 0.45;
  c.beginPath();
  c.ellipse(pd.cx, pd.cy, pd.W / 3, pd.D / 3, 0, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = pal.ink;
  c.lineWidth = 0.6;
  c.beginPath();
  c.ellipse(pd.cx, pd.cy, pd.W / 2 + 0.6, pd.D / 2 + 0.6, 0, 0, Math.PI * 2);
  c.stroke();

  // trees
  c.fillStyle = pal.tree;
  for (const [x, z, s] of TREES) {
    const [tx, ty] = P(x, z);
    c.beginPath();
    c.arc(tx, ty, 2.4 * s, 0, Math.PI * 2);
    c.fill();
  }

  // houses (the Ghar is gold), school, palace, shrines, pagoda
  for (const h of HOUSES) {
    if (h.ghar) continue;
    const b = foot(h.x, h.z, h.w, h.d, h.rot);
    roof(c, pal, b.cx, b.cy, b.W, b.D, Math.min(h.floors, 3));
  }
  const pal_ = foot(PALACE.x, PALACE.z, PALACE.w, PALACE.d);
  roof(c, pal, pal_.cx, pal_.cy, pal_.W, pal_.D, 2, false, night ? "#6a4a58" : "#c9a227");
  c.fillStyle = pal.gold;
  c.fillRect(pal_.cx - pal_.W * 0.38, pal_.cy - 0.5, pal_.W * 0.76, 1);
  const sc = foot(SCHOOL.x, SCHOOL.z, SCHOOL.d, SCHOOL.w);
  roof(c, pal, sc.cx, sc.cy, sc.W, sc.D, 3);
  const gh = foot(GHAR.x, GHAR.z, GHAR.w, GHAR.d);
  roof(c, pal, gh.cx, gh.cy, gh.W, gh.D, 2, true, night ? "#8a6a2a" : "#e9b62e");
  for (const s of SHRINES) {
    const [x, y] = P(s.x, s.z);
    const b = s.base * SCALE;
    roof(c, pal, x, y, b, b, s.tiers);
  }
  const [pcx, pcy] = P(PAGODA.x, PAGODA.z);
  const pb = PAGODA.base * SCALE;
  roof(c, pal, pcx, pcy, pb, pb, 3);

  // night: lamp dots at the gates, the pagoda and every house corner
  if (night) {
    for (const a of GATE_ANGLES) {
      const [x, y] = P(rMid * Math.sin(a), rMid * Math.cos(a));
      glowDot(c, k, x, y, 1.3, pal.gold);
    }
    glowDot(c, k, pcx, pcy, 1.8, "#ffe9a8");
    for (const h of HOUSES) {
      const b = foot(h.x, h.z, h.w, h.d, h.rot);
      glowDot(c, k, b.cx + b.W / 2, b.cy + b.D / 2, 0.9, pal.gold);
    }
  }
  c.restore();
}
