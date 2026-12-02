// Pure geometry for the drawings (no DOM), so hit-testing can be unit tested.
// Shapes live in a 100 x 100 box:
//   ['c', cx, cy, r]                  circle
//   ['e', cx, cy, rx, ry, rot]        ellipse, rotated `rot` degrees about its centre
//   ['r', x, y, w, h, rx, rot]        rounded rectangle, rotated about its centre
//   ['p', x1, y1, x2, y2, ...]        polygon
// A region is a list of shapes that are coloured together.

function rotate(x, y, cx, cy, deg) {
  if (!deg) return [x - cx, y - cy];
  const a = (-deg * Math.PI) / 180;
  const dx = x - cx;
  const dy = y - cy;
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const len = vx * vx + vy * vy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
  return Math.hypot(px - ax - t * vx, py - ay - t * vy);
}

/** Approximate signed distance from a point to a shape's edge: negative inside, positive outside. */
export function shapeDistance(s, x, y) {
  switch (s[0]) {
    case 'c': return Math.hypot(x - s[1], y - s[2]) - s[3];
    case 'e': {
      const [dx, dy] = rotate(x, y, s[1], s[2], s[5] || 0);
      const k = Math.hypot(dx / s[3], dy / s[4]);
      return (k - 1) * Math.min(s[3], s[4]);
    }
    case 'r': {
      const [, rx0, ry0, w, h, rr = 0, rot = 0] = s;
      const [dx, dy] = rotate(x, y, rx0 + w / 2, ry0 + h / 2, rot);
      const r = Math.min(rr, w / 2, h / 2);
      const qx = Math.abs(dx) - (w / 2 - r);
      const qy = Math.abs(dy) - (h / 2 - r);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    }
    case 'p': {
      const pts = s.slice(1);
      let inside = false;
      let d = Infinity;
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
        const [xi, yi, xj, yj] = [pts[i], pts[i + 1], pts[j], pts[j + 1]];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        d = Math.min(d, segmentDistance(x, y, xi, yi, xj, yj));
      }
      return inside ? -d : d;
    }
    default: return Infinity;
  }
}

/** Signed distance to a region (the union of its shapes). */
export function regionDistance(shapes, x, y) {
  return Math.min(...shapes.map((s) => shapeDistance(s, x, y)));
}

/**
 * Which region a tap at (x, y) colours: the topmost region under the point;
 * otherwise (a tap on an outline or just outside) the nearest region within
 * `tolerance`; otherwise -1. `regions` are listed bottom to top.
 */
export function regionAt(regions, x, y, tolerance = 9) {
  let best = -1;
  let bestD = Infinity;
  for (let i = regions.length - 1; i >= 0; i--) {
    const d = regionDistance(regions[i], x, y);
    if (d <= 0) return i;
    if (d < bestD) { bestD = d; best = i; }
  }
  return bestD <= tolerance ? best : -1;
}

/** Axis-aligned box { x0, y0, x1, y1 } around one shape (rotations included). */
export function shapeBounds(s) {
  const box = (pts) => ({
    x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])),
    x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])),
  });
  const turned = (cx, cy, hw, hh, deg) => {
    const a = ((deg || 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(a));
    const n = Math.abs(Math.sin(a));
    const ex = hw * c + hh * n;
    const ey = hw * n + hh * c;
    return { x0: cx - ex, y0: cy - ey, x1: cx + ex, y1: cy + ey };
  };
  switch (s[0]) {
    case 'c': return { x0: s[1] - s[3], y0: s[2] - s[3], x1: s[1] + s[3], y1: s[2] + s[3] };
    case 'e': {
      // Exact extent of a rotated ellipse.
      const a = ((s[5] || 0) * Math.PI) / 180;
      const ex = Math.hypot(s[3] * Math.cos(a), s[4] * Math.sin(a));
      const ey = Math.hypot(s[3] * Math.sin(a), s[4] * Math.cos(a));
      return { x0: s[1] - ex, y0: s[2] - ey, x1: s[1] + ex, y1: s[2] + ey };
    }
    case 'r': return turned(s[1] + s[3] / 2, s[2] + s[4] / 2, s[3] / 2, s[4] / 2, s[6]);
    case 'p': {
      const pts = [];
      for (let i = 1; i < s.length; i += 2) pts.push([s[i], s[i + 1]]);
      return box(pts);
    }
    default: return { x0: 50, y0: 50, x1: 50, y1: 50 };
  }
}

/**
 * How deep a finger can get into each region where it is on top: the radius of
 * the largest circle that fits in the visible part of the region (in drawing
 * units), sampled every `step` units. Also returns, per region, the point where
 * that circle sits. Used to make parts too small for a finger optional.
 */
export function regionDepths(regions, step = 1) {
  const depth = regions.map(() => 0);
  const at = regions.map(() => null);
  for (let y = step / 2; y < 100; y += step) {
    for (let x = step / 2; x < 100; x += step) {
      let top = -1;
      let d = Infinity;
      // Distance to the nearest region drawn above this one bounds the depth too.
      let above = Infinity;
      for (let i = regions.length - 1; i >= 0; i--) {
        const di = regionDistance(regions[i], x, y);
        if (di <= 0) { top = i; d = -di; break; }
        above = Math.min(above, di);
      }
      if (top < 0) continue;
      const r = Math.min(d, above);
      if (r > depth[top]) { depth[top] = r; at[top] = { x, y }; }
    }
  }
  return { depth, at };
}

/** Share of the 100 x 100 box that a region covers on top (for "regions are big enough" checks). */
export function visibleArea(regions, index, step = 1) {
  let hits = 0;
  let total = 0;
  for (let y = step / 2; y < 100; y += step) {
    for (let x = step / 2; x < 100; x += step) {
      total++;
      let top = -1;
      for (let i = regions.length - 1; i >= 0; i--) if (regionDistance(regions[i], x, y) <= 0) { top = i; break; }
      if (top === index) hits++;
    }
  }
  return hits / total;
}

/** SVG markup for one shape. */
export function shapeSvg(s) {
  switch (s[0]) {
    case 'c': return `<circle cx="${s[1]}" cy="${s[2]}" r="${s[3]}"/>`;
    case 'e': return `<ellipse cx="${s[1]}" cy="${s[2]}" rx="${s[3]}" ry="${s[4]}"${s[5] ? ` transform="rotate(${s[5]} ${s[1]} ${s[2]})"` : ''}/>`;
    case 'r': {
      const [, x, y, w, h, r = 0, rot = 0] = s;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${rot ? ` transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"` : ''}/>`;
    }
    case 'p': return `<polygon points="${s.slice(1).join(' ')}"/>`;
    default: return '';
  }
}
