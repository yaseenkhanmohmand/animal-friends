// Original flat drawings for every animal, the foods and a few small icons.
// Animals are made of big regions (lists of simple shapes, see shapes.js) plus
// small details (eyes, smile, spots). The same drawing renders two ways:
//   'fill': flat colours, no outlines (the picture used across the app);
//   'line': thick dark outlines with white (or chosen) colours (the colouring game).
// Style follows docs/art-direction.md: rounded chunky shapes, big heads, two dark
// oval eyes with one highlight, small closed smile, no teeth, no round flat snouts.
import { shapeSvg } from './shapes.js';

const INK = '#2A2B3D';
const K = {
  sun: '#F7C55A', sunD: '#E7A940', orange: '#EE9A4D', orangeD: '#D9803A', cream: '#FFF4DE', white: '#FFFFFF',
  coral: '#F2866B', coralD: '#DB6C52', coralL: '#F8B9A6',
  leaf: '#7CC49A', leafD: '#5FA87E', leafL: '#C4E6D0',
  sky: '#78B8E6', skyD: '#5A9DD0', skyL: '#BCDCF3',
  lilac: '#B79CE0', lilacD: '#9B7FCB', lilacL: '#DED1F3',
  brown: '#B58457', brownD: '#93683F', tan: '#E2BE8E',
  grey: '#AEB6C6', greyD: '#8E97AA', greyL: '#DADFE8',
  navy: '#454A6B', teal: '#6CC3B5', tealD: '#4FAE9F', tealL: '#B3E2D9', pink: '#F4AFA5',
};

/* ---------- Detail helpers ---------- */
// Details are drawn over the regions. `line: true` details also show on the
// colouring page; `deco: true` ones (stripes, spots, hooves) show filled in colour
// and as plain outlines on the colouring page, so they are real shapes there too
// without being separate (too small) regions to fill.
const eye = (x, y, s = 1) => [
  { f: INK, s: ['e', x, y, 2.3 * s, 2.9 * s], line: true, eye: [x, y, s] },
  { f: '#fff', s: ['c', x - 0.8 * s, y - 1.1 * s, 0.8 * s], line: true, glint: true },
];
const eyes = (x1, x2, y, s = 1) => [...eye(x1, y, s), ...eye(x2, y, s)];
const smile = (x, y, w) => ({ d: `M${x - w / 2} ${y}Q${x} ${y + w * 0.5} ${x + w / 2} ${y}`, line: true });
const nose = (x, y, rx = 2.6, ry = 1.9) => ({ f: INK, s: ['e', x, y, rx, ry], line: true });
const cheeks = (x1, x2, y, r = 2.8) => [{ f: K.pink, s: ['c', x1, y, r], o: 0.6 }, { f: K.pink, s: ['c', x2, y, r], o: 0.6 }];
const dots = (f, list) => list.map((c) => ({ f, s: c }));
const deco = (f, list) => list.map((c) => ({ f, s: c, deco: true }));
const R = (n, f, ...s) => ({ n, f, s });
// Mirror a shape across x = 50 (for symmetrical stripes and ears).
const flip = (s) => {
  if (s[0] === 'r') return ['r', 100 - s[1] - s[3], s[2], s[3], s[4], s[5] || 0, -(s[6] || 0)];
  if (s[0] === 'e') return ['e', 100 - s[1], s[2], s[3], s[4], -(s[5] || 0)];
  if (s[0] === 'c') return ['c', 100 - s[1], s[2], s[3]];
  return ['p', ...s.slice(1).map((v, i) => (i % 2 ? v : 100 - v))];
};
const pair = (...list) => [...list, ...list.map(flip)];
// A blunt horn (or beak): base centre (x, y), length, base width, pointing `deg` from straight up
// (negative leans left). The tip is a round cap, never a point.
const horn = (x, y, len, w, deg) => {
  const a = (deg * Math.PI) / 180;
  const [ux, uy, px, py] = [Math.sin(a), -Math.cos(a), Math.cos(a), Math.sin(a)];
  const r = w * 0.26;
  const cx = x + ux * (len - r), cy = y + uy * (len - r);
  const pts = [x - px * w / 2, y - py * w / 2];
  for (let k = 0; k <= 6; k++) {
    const t = Math.PI - (k * Math.PI) / 6;
    pts.push(cx + r * (Math.cos(t) * px + Math.sin(t) * ux), cy + r * (Math.cos(t) * py + Math.sin(t) * uy));
  }
  pts.push(x + px * w / 2, y + py * w / 2);
  return ['p', ...pts.map((v) => +v.toFixed(1))];
};
// A soft tube (tails) as a chain of circles of radius r along a smooth curve through `pts`.
const tube = (pts, r) => {
  const out = [];
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (r * 0.55)));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push(['c', +f(p0[0], p1[0], p2[0], p3[0]).toFixed(1), +f(p0[1], p1[1], p2[1], p3[1]).toFixed(1), r]);
    }
  }
  const last = pts[pts.length - 1];
  out.push(['c', last[0], last[1], r]);
  return out;
};

/* ---------- The front-facing sitting pose shared by many animals ---------- */
const HEAD = ['c', 50, 36, 20];
const BODY = ['e', 50, 70, 22, 19];
const BELLY = ['e', 50, 75, 12.5, 11.8];
const PAWS = [['e', 38, 88, 9, 5], ['e', 62, 88, 9, 5], ['e', 31, 68, 5.5, 10, 18], ['e', 69, 68, 5.5, 10, -18]];
const MUZZLE = ['e', 50, 44, 10, 7.5];
const FACE = [...eyes(43, 57, 34), nose(50, 41), smile(50, 45.5, 6), ...cheeks(36.5, 63.5, 43)];

const mane = [['c', 50, 36, 26]];
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2;
  mane.push(['c', +(50 + 25 * Math.cos(a)).toFixed(1), +(36 + 25 * Math.sin(a)).toFixed(1), 7.5]);
}
const wool = [['c', 59, 57, 22], ['c', 39, 55, 12], ['c', 46, 40, 12.5], ['c', 61, 35, 13], ['c', 76, 41, 12.5], ['c', 84, 55, 12], ['c', 78, 70, 12], ['c', 62, 75, 12], ['c', 45, 72, 12], ['c', 92, 58, 6]];
// The horse's mane: a row of scallops along the top of the neck.
const horseMane = [[54, 47], [51, 41.7], [48, 36.5], [45, 31.3], [42, 26.1], [39, 21.5]].map(([x, y]) => ['c', x, y, 5.6]);
// Four sturdy legs for the side-on animals: x positions, top, width; all end on the baseline (y 91).
const legs4 = (xs, top, w, dip = 2) => xs.map((x, i) => ['r', x, top + (i === 1 || i === 2 ? dip : 0), w, 91 - top - (i === 1 || i === 2 ? dip : 0), w / 2]);
const hooves = (xs, w, f = '#4F536B') => deco(f, xs.map((x) => ['r', x, 85.5, w, 5.5, 2.6]));

export const DRAWINGS = {
  lion: {
    regions: [
      R('tail', K.sunD, ['r', 66, 74, 22, 4.5, 2.2, -35], ['c', 86, 67, 5]),
      R('body', K.sun, BODY), R('belly', K.cream, BELLY), R('paws', K.sunD, ...PAWS),
      R('mane', K.orange, ...mane), R('ears', K.sun, ['c', 35, 17, 6.5], ['c', 65, 17, 6.5]),
      R('head', K.sun, HEAD), R('muzzle', K.cream, MUZZLE),
    ],
    details: [...FACE],
  },
  elephant: {
    regions: [
      R('tail', K.greyD, ['r', 84, 44, 5, 20, 2.5, -25], ['e', 92, 64, 5, 6.5, -20]),
      R('legs', '#A3B6CF', ...legs4([32, 46, 62, 76], 62, 11.5)),
      R('body', '#B4C6DC', ['e', 58, 54, 28, 20]),
      R('ear', '#8EA3C1', ['e', 42, 41, 14.5, 19]),
      R('trunk', '#B4C6DC', ...tube([[19, 46], [17.5, 58], [15.5, 69], [10.5, 73], [6, 69.5]], 5.2)),
      R('head', '#B4C6DC', ['c', 27, 40, 18]),
    ],
    details: [...eye(21, 37, 1.05), smile(23, 50, 5.5), { f: K.pink, s: ['c', 15, 45, 2.6], o: 0.6 }],
  },
  monkey: {
    regions: [
      R('tail', K.brownD, ...tube([[64, 86], [78, 85], [86, 76], [88, 62], [85, 50], [78, 45], [72, 49], [74, 55]], 3.6)),
      R('body', K.brown, BODY), R('belly', K.tan, BELLY), R('paws', K.brownD, ...PAWS),
      R('ears', K.brown, ['c', 28, 37, 7.5], ['c', 72, 37, 7.5]),
      R('head', K.brown, HEAD),
      R('face', K.tan, ['e', 50, 42, 14, 11.5], ['c', 44, 33, 7], ['c', 56, 33, 7]),
    ],
    details: [...dots(K.tan, [['c', 28, 37, 4], ['c', 72, 37, 4]]), ...eyes(44, 56, 34), nose(50, 41, 1.6, 1.2), smile(50, 45.5, 8), ...cheeks(39, 61, 43, 2.4)],
  },
  giraffe: {
    regions: [
      R('legs', K.sunD, ...legs4([40.5, 52.5, 65, 77], 56, 9.5)),
      R('tail', K.sunD, ['r', 84, 46, 5, 18, 2.5, -15], ['e', 89.5, 64, 4.8, 6.5, -10]),
      R('body', K.sun, ['e', 64, 55, 22, 13.5]),
      R('neck', K.sun, ['r', 29, 18, 13, 43, 6.5, -24]),
      R('spots', '#DE9A4C', ['c', 57, 50, 5], ['c', 70, 58, 5], ['c', 50, 60, 4.6], ['c', 71, 46, 4.6], ['c', 81, 53, 4.4], ['c', 40, 42, 4.6]),
      R('horns', K.orangeD, ['r', 14, 7, 6, 13, 3, -12], ['r', 26.5, 7, 6, 13, 3, 12], ['c', 15.6, 8.4, 4.2], ['c', 31.4, 8.4, 4.2], ['e', 37.5, 21, 6.5, 3.8, 25]),
      R('head', K.sun, ['e', 22, 25.5, 14, 10, -12], ['e', 12, 30.5, 8, 6.5, -12]),
    ],
    details: [...hooves([40.5, 52.5, 65, 77], 9.5, K.brownD), ...eye(21, 22.5), smile(11, 31.5, 5), ...cheeks(27, 27, 29.5, 2.4)],
  },
  tiger: {
    regions: [
      R('tail', K.orange, ...tube([[64, 84], [78, 85], [88, 80], [93, 70], [93, 62]], 5.2)),
      R('body', K.orange, ['e', 50, 71, 26, 19.5]), R('belly', K.cream, ['e', 50, 75, 14, 12]),
      R('paws', K.orangeD, ['e', 36, 88.5, 10, 5.2], ['e', 64, 88.5, 10, 5.2], ['e', 27, 68, 6.5, 10.5, 18], ['e', 73, 68, 6.5, 10.5, -18]),
      R('ears', K.orange, ...pair(['c', 29, 19.5, 8.5])),
      R('ruff', K.cream, ...pair(['c', 31, 44, 8.5], ['c', 36, 52, 7.5])),
      R('head', K.orange, HEAD), R('muzzle', K.cream, ['e', 50, 44, 11, 7.5]),
    ],
    details: [
      ...dots(K.cream, pair(['c', 29.5, 20.5, 4.5])),
      ...deco('#55506A', [['r', 48.4, 16.5, 3.2, 9, 1.6], ...pair(['r', 40.5, 18.5, 3, 7.5, 1.5, -22], ['r', 30.5, 30, 7, 3, 1.5, 12], ['r', 22.5, 61, 8.5, 3, 1.5, -18], ['r', 21.5, 67.5, 9.5, 3, 1.5, -18], ['r', 23, 74, 8.5, 3, 1.5, -18]),
        ['r', 74.3, 80, 3.4, 10, 1.7, 8], ['r', 84.8, 76.5, 3.4, 10, 1.7, 55], ['r', 88, 68.3, 10, 3.4, 1.7, -10]]),
      ...FACE,
    ],
  },
  bear: {
    regions: [
      R('body', K.brown, BODY), R('belly', K.tan, BELLY), R('paws', K.brownD, ...PAWS),
      R('ears', K.brown, ['c', 33, 19, 7.5], ['c', 67, 19, 7.5]),
      R('head', K.brown, HEAD), R('muzzle', K.tan, ['e', 50, 44, 9.5, 7]),
    ],
    details: [...dots(K.tan, [['c', 33, 19, 4], ['c', 67, 19, 4]]), ...eyes(43, 57, 34), nose(50, 41.5, 2.6, 1.8), smile(50, 45.5, 5.5), ...cheeks(36.5, 63.5, 43)],
  },
  panda: {
    regions: [
      R('body', K.white, ['e', 48, 72, 25, 18.5]),
      R('bamboo', K.leaf, ['r', 71, 24, 9, 68, 4.5], ['e', 85, 26, 10, 4.8, -30], ['e', 86, 40, 9.5, 4.6, 18], ['e', 66, 21, 8, 4.4, 35]),
      R('paws', K.navy, ['e', 35, 89, 10.5, 5], ['e', 60, 89, 10.5, 5], ['e', 27, 69, 6.5, 10.5, 22], ['e', 71, 62, 7.5, 6.5, -20]),
      R('ears', K.navy, ['c', 31, 19, 7.5], ['c', 65, 19, 7.5]),
      R('head', K.white, ['c', 48, 37, 20]),
      R('muzzle', K.cream, ['e', 48, 45, 8.5, 6]),
    ],
    details: [
      ...deco(K.leafD, [['r', 70, 48, 11, 3, 1.5], ['r', 70, 76, 11, 3, 1.5]]),
      ...deco(K.navy, [['e', 40, 36, 5, 6.5, 25], ['e', 56, 36, 5, 6.5, -25]]),
      { f: '#fff', s: ['c', 40.5, 35.5, 2.3], line: true, glint: true }, { f: '#fff', s: ['c', 55.5, 35.5, 2.3], line: true, glint: true },
      { f: INK, s: ['e', 40.8, 35.8, 1.4, 1.7], line: true, eye: [40.5, 35.5, 0.9, '#fff'] }, { f: INK, s: ['e', 55.2, 35.8, 1.4, 1.7], line: true, eye: [55.5, 35.5, 0.9, '#fff'] },
      nose(48, 42.5, 2.4, 1.7), smile(48, 46.5, 5), ...cheeks(33, 63, 44),
    ],
  },
  cow: {
    regions: [
      R('tail', '#4F536B', ['r', 87.5, 46, 4, 22, 2, -16], ['e', 92, 70, 5, 6.5]),
      R('legs', '#DDD5C8', ...legs4([37, 50, 65, 78], 60, 10.5)),
      R('body', K.white, ['e', 62, 55, 27, 17]),
      R('spots', '#4F536B', ['e', 59, 47, 9, 6, 15], ['e', 77, 59, 7.5, 6.5, -10], ['e', 49, 62, 5.5, 5]),
      R('head', K.white, ['e', 27, 39, 16.5, 15], ['e', 10, 31, 7, 3.8, -22], ['e', 44, 31, 7, 3.8, 22]),
      R('muzzle', '#F7E6CB', ['e', 27, 47.5, 9, 6.5]),
    ],
    details: [
      ...hooves([37, 50, 65, 78], 10.5),
      ...deco(K.sun, [['e', 19.5, 24.5, 3.4, 5, -22], ['e', 34.5, 24.5, 3.4, 5, 22]]),
      ...deco('#4F536B', [['e', 34, 34, 6, 5.5, 20]]),
      ...eyes(21, 33, 37.5), nose(27, 45.5, 2.4, 1.7), smile(27, 49.5, 5.5), ...cheeks(15, 39, 45, 2.4),
    ],
  },
  koala: {
    regions: [
      R('body', K.grey, BODY), R('belly', K.greyL, BELLY), R('paws', K.greyD, ...PAWS),
      R('ears', K.grey, ...pair(['c', 25, 30, 12.5], ['c', 15.5, 23, 5.5], ['c', 14, 32.5, 5.5], ['c', 18.5, 41, 5], ['c', 21, 16.5, 5])),
      R('head', K.grey, ['e', 50, 40, 23, 18.5]),
      R('nose', K.navy, ['e', 50, 44, 5.5, 7]),
    ],
    details: [...dots(K.greyL, pair(['c', 25, 30, 7.5])), ...eyes(39.5, 60.5, 37), { f: '#fff', s: ['e', 48.3, 41, 1.4, 2], o: 0.35 }, smile(50, 54, 5), ...cheeks(34, 66, 47)],
  },
  sheep: {
    regions: [
      R('legs', '#6A6D84', ...legs4([41.5, 53, 64.5, 76], 70, 9.5, 1)),
      R('wool', K.cream, ...wool),
      R('ears', '#D9C1A0', ['e', 12, 42, 8, 4.8, -22], ['e', 41, 41, 8, 4.8, 22]),
      R('head', '#E8D6BD', ['e', 26.5, 51, 12.5, 14.5]),
      R('tuft', K.cream, ['c', 26.5, 37.5, 7.5], ['c', 19.5, 40, 5], ['c', 33.5, 40, 5]),
    ],
    details: [...eyes(21.5, 31.5, 50), smile(26.5, 58, 5), ...cheeks(18, 35, 55, 2.2)],
  },
  horse: {
    regions: [
      R('tail', '#6B4A35', ['e', 90, 64, 7.5, 15, -12], ['e', 87, 53, 5.5, 8, -40]),
      R('legs', '#A1764D', ...legs4([38, 51, 66, 79], 58, 10.5)),
      R('body', K.brown, ['e', 64, 55, 25, 15], ['r', 34, 25, 16, 32, 8, -30]),
      R('mane', '#6B4A35', ...horseMane, ['c', 33, 14.5, 4.6]),
      R('head', K.brown, ['c', 30, 27, 13.5], ['e', 18, 38, 12, 9, -35], ['e', 26, 11, 3.8, 7.5, -15], ['e', 35.5, 12, 3.8, 7.5, 18]),
      R('muzzle', K.tan, ['e', 13, 42, 8.5, 6.8, -35]),
    ],
    details: [
      ...hooves([38, 51, 66, 79], 10.5),
      ...dots(K.tan, [['e', 26, 12, 1.6, 4, -15], ['e', 35.5, 13, 1.6, 4, 18]]),
      ...eye(29, 24, 1.1), smile(13.5, 45, 5), ...cheeks(24, 24, 34, 2.4),
    ],
  },
  chicken: {
    regions: [
      R('tail', '#D9905A', ['e', 77, 46, 7, 15, 25], ['e', 84, 54, 6, 12, 50]),
      R('beak', K.sun, ['r', 42.5, 74, 5, 15, 2.5], ['r', 55.5, 74, 5, 15, 2.5], ['e', 44, 89, 7, 3.2], ['e', 59, 89, 7, 3.2], ['e', 21, 41, 7.5, 5.2, 8]),
      R('body', '#EFC28F', ['e', 55, 61, 25, 18.5]),
      R('wing', '#D9905A', ['e', 60, 62, 12.5, 9, -10]),
      R('head', '#EFC28F', ['c', 35, 38, 13.5]),
      R('comb', K.coral, ['c', 29, 25, 5], ['c', 35.5, 23, 5.5], ['c', 42, 25.5, 5], ['e', 26, 49, 3.2, 4.5]),
    ],
    details: [...eye(32, 35), ...cheeks(39, 39, 42, 2.2)],
  },
  duck: {
    regions: [
      R('tail', K.sunD, ['e', 82, 59, 9, 5, -35]),
      R('feet', K.orange, ['e', 45, 87, 8.5, 4], ['e', 63, 87, 8.5, 4], ['r', 43, 78, 4, 9, 2], ['r', 61, 78, 4, 9, 2]),
      R('body', K.sun, ['e', 56, 67, 26, 14]),
      R('wing', K.sunD, ['e', 62, 63, 13, 8, -8]),
      R('head', K.sun, ['c', 34, 41, 13], ['r', 29, 44, 11, 18, 5.5]),
      R('beak', K.orange, ['e', 19, 45, 9, 4.6]),
    ],
    details: [...eye(31, 38), ...cheeks(37, 37, 46, 2.2)],
  },
  dog: {
    regions: [
      R('tail', K.brown, ['r', 18, 58, 9, 24, 4.5, -38]),
      R('body', K.tan, BODY), R('belly', K.cream, BELLY), R('paws', K.brown, ...PAWS),
      R('head', K.tan, HEAD),
      R('ears', K.brown, ['e', 29, 41, 7.5, 16, 10], ['e', 71, 41, 7.5, 16, -10]),
      R('muzzle', K.cream, ['e', 50, 44, 10, 7]),
    ],
    details: [...dots(K.brown, [['e', 57.5, 32, 5, 5]]), ...FACE],
  },
  cat: {
    regions: [
      R('tail', '#E09A62', ...tube([[60, 87], [74, 86], [81, 76], [80, 62], [74, 53], [70, 45], [73, 39], [79, 39]], 4.2)),
      R('body', '#F3B37E', ['e', 50, 71, 17.5, 19]), R('belly', K.cream, ['e', 50, 75, 10.5, 11.5]),
      R('paws', '#E09A62', ['e', 41, 88.5, 8, 4.8], ['e', 59, 88.5, 8, 4.8], ['e', 36, 69, 4.8, 9.5, 12], ['e', 64, 69, 4.8, 9.5, -12]),
      R('ears', '#F3B37E', ...pair(['p', 32, 27, 33.5, 5, 47, 18], ['c', 34.2, 8, 3.2])),
      R('head', '#F3B37E', ['c', 50, 37, 19]),
      R('muzzle', K.cream, ['e', 50, 44, 8.5, 6]),
    ],
    details: [
      ...dots('#F7CFC0', pair(['p', 35.5, 22, 35.8, 11, 42.5, 19])),
      ...deco('#D88A50', [['r', 48.6, 19, 2.8, 7, 1.4], ...pair(['r', 41.5, 20.5, 2.6, 5.5, 1.3, -25])]),
      ...eyes(43, 57, 35), nose(50, 41.5, 2, 1.4), smile(50, 45, 5), ...cheeks(37, 63, 43),
      { d: 'M28 41L38 43M28 46L38 45M72 41L62 43M72 46L62 45', w: 1, line: true },
    ],
  },
  rabbit: {
    regions: [
      R('tail', K.white, ['c', 71, 82, 6.5]),
      R('body', '#E2C9AC', ['e', 50, 72, 20, 17]), R('belly', K.white, ['e', 50, 75, 11, 11]),
      R('paws', '#CCAD8C', ['e', 39, 89, 9, 4.5], ['e', 61, 89, 9, 4.5], ['e', 35, 71, 5, 8, 15], ['e', 65, 71, 5, 8, -15]),
      R('ears', '#E2C9AC', ['e', 42, 15, 6, 15, -10], ['e', 58, 15, 6, 15, 10]),
      R('head', '#E2C9AC', ['c', 50, 40, 18]),
      R('muzzle', K.white, ['e', 50, 47, 7.5, 5.5]),
    ],
    details: [...dots(K.pink, [['e', 42, 15, 2.8, 10, -10], ['e', 58, 15, 2.8, 10, 10]]), ...eyes(43, 57, 38), nose(50, 45, 1.8, 1.3), smile(50, 48.5, 4.5), ...cheeks(37.5, 62.5, 45)],
  },
  mouse: {
    regions: [
      R('paws', '#9EA4B4', ['e', 41, 89, 8.5, 4.6], ['e', 59, 89, 8.5, 4.6], ['e', 37.5, 73, 4.2, 7, 18], ['e', 62.5, 73, 4.2, 7, -18],
        ...tube([[60, 86], [74, 84], [83, 74], [84, 62], [79, 55], [73, 57], [74, 63]], 2.6)),
      R('body', '#B8BDCB', ['e', 50, 75, 15.5, 15]), R('belly', K.greyL, ['e', 50, 78, 9.5, 9.5]),
      R('ears', '#B8BDCB', ['c', 27, 25, 14.5], ['c', 73, 25, 14.5]),
      R('head', '#B8BDCB', ['c', 50, 44, 16]),
    ],
    details: [...dots(K.pink, [['c', 27, 25, 9], ['c', 73, 25, 9]]), ...eyes(44.5, 55.5, 42), nose(50, 48.5, 1.8, 1.3), smile(50, 51.5, 4), ...cheeks(39, 61, 48, 2.2)],
  },
  frog: {
    regions: [
      R('legs', K.leafD, ['e', 25, 79, 13, 8, -20], ['e', 75, 79, 13, 8, 20]),
      R('body', K.leaf, ['e', 50, 68, 27, 19]), R('belly', K.leafL, ['e', 50, 72, 16, 13]),
      R('feet', K.leafD, ['e', 38, 88.5, 9, 5], ['e', 62, 88.5, 9, 5]),
      R('head', K.leaf, ['e', 50, 48, 26, 15]),
      R('eyes', K.leaf, ['c', 36, 35, 9], ['c', 64, 35, 9]),
    ],
    details: [...eyes(36, 64, 35, 1.2), { d: 'M37 53Q50 61 63 53', line: true }, ...cheeks(31, 69, 52)],
  },
  owl: {
    regions: [
      R('tufts', K.lilacD, ['e', 32, 23, 5.5, 8, -30], ['e', 68, 23, 5.5, 8, 30]),
      R('body', K.lilac, ['e', 50, 56, 26, 32]),
      R('wings', K.lilacD, ['e', 25, 62, 8.5, 19, 12], ['e', 75, 62, 8.5, 19, -12]),
      R('belly', K.cream, ['e', 50, 67, 16, 18]),
      R('face', K.lilacL, ['c', 40, 40, 10.5], ['c', 60, 40, 10.5]),
      R('feet', K.sun, ['e', 41, 88.5, 8, 4.8], ['e', 59, 88.5, 8, 4.8]),
    ],
    details: [
      { d: 'M42 62Q45 65 48 62M52 62Q55 65 58 62M46 70Q49 73 52 70M38 70Q41 73 44 70M56 70Q59 73 62 70', w: 1.4, c: K.lilac, line: false },
      ...eyes(40, 60, 40, 1.3), { f: K.sun, s: ['e', 50, 48.5, 3, 4], deco: true },
    ],
  },
  penguin: {
    regions: [
      R('flippers', K.navy, ['e', 27, 58, 6.5, 15, 20], ['e', 73, 58, 6.5, 15, -20]),
      R('body', K.navy, ['e', 50, 55, 23, 32]),
      R('belly', K.white, ['e', 50, 63, 16, 23]),
      R('face', K.white, ['e', 50, 37, 14, 11]),
      R('feet', K.orange, ['e', 40, 88.5, 9, 4.8], ['e', 60, 88.5, 9, 4.8]),
    ],
    details: [...eyes(44, 56, 35), { f: K.orange, s: ['e', 50, 43, 3.6, 2.8], deco: true }, ...cheeks(40, 60, 42, 2.2)],
  },
  fish: {
    regions: [
      R('tail', K.orangeD, ['e', 83, 43, 11, 7, -40], ['e', 83, 61, 11, 7, 40], ['c', 75, 52, 6]),
      R('top fin', K.orangeD, ['e', 54, 31, 13, 8, -18]),
      R('bottom fin', K.orangeD, ['e', 53, 72, 10, 7, 25]),
      R('body', K.orange, ['e', 48, 52, 28, 19]),
      R('stripes', K.white, ['r', 52.5, 35, 8, 34, 4], ['r', 33.5, 37.5, 7.5, 29, 3.75]),
    ],
    details: [...eye(26, 48, 1.1), smile(23, 56, 4.5), ...cheeks(31, 31, 56, 2)],
  },
  whale: {
    regions: [
      R('tail', K.skyD, ['r', 70, 50, 17, 9, 4.5, -18], ['e', 88, 44, 9, 5, -55], ['e', 92, 57, 9, 5, 20]),
      R('body', K.sky, ['e', 50, 58, 34, 21]),
      R('belly', K.skyL, ['e', 46, 70, 25, 9]),
      R('flipper', K.skyD, ['e', 45, 72, 9.5, 4.8, 30]),
    ],
    details: [...dots(K.skyL, [['c', 30, 23, 3], ['c', 24, 19, 2.5], ['c', 36, 19, 2.5], ['r', 29, 26, 2.4, 11, 1.2]]), ...eye(26, 55), smile(23, 62, 6), ...cheeks(31, 31, 61, 2.4)],
  },
  crocodile: {
    regions: [
      R('tail', K.leaf, ['r', 70, 60, 28, 10, 5, -36]),
      R('legs', K.leafD, ...legs4([31, 44, 60, 72], 72, 10)),
      R('body', K.leaf, ['e', 54, 70, 27, 13.5]),
      R('belly', K.leafL, ['e', 53, 78, 19, 5.5]),
      R('bumps', K.leafD, ['c', 45, 63, 4.6], ['c', 56, 61.5, 4.8], ['c', 67, 63, 4.6]),
      R('head', K.leaf, ['r', 2, 60, 36, 15, 7.5], ['c', 33, 64, 11], ['c', 29, 53, 7]),
    ],
    details: [...eye(29, 52, 1.05), { d: 'M7 69Q22 72.5 38 68', line: true }, nose(7, 63.5, 1.3, 1), ...cheeks(35, 35, 69, 2.2)],
  },
  bee: {
    regions: [
      R('wings', K.skyL, ['e', 46, 38, 11, 8, -25], ['e', 63, 38, 10, 7, 25]),
      R('body', K.sun, ['e', 56, 60, 24, 17]),
      R('stripes', K.navy, ['e', 46, 60, 4.4, 15], ['e', 57, 60, 4.6, 16.5], ['e', 68, 60, 4.2, 14.5]),
      R('head', K.sunD, ['c', 30, 58, 12.5]),
    ],
    details: [{ d: 'M26 47Q23 38 18 36M33 46Q34 37 39 34', w: 1.6, line: true }, ...eye(26, 56), smile(25, 62, 4.5), ...cheeks(33, 33, 62, 2)],
  },
  trex: {
    regions: [
      R('tail', K.leaf, ['r', 58, 66, 40, 13, 6.5, 30]),
      R('legs', K.leafD, ['r', 40, 64, 12.5, 24, 6.25], ['r', 59, 64, 12.5, 24, 6.25], ['e', 45, 88.5, 9, 3.5], ['e', 66, 88.5, 9, 3.5], ['e', 36, 54, 6, 3.2, 35]),
      R('body', K.leaf, ['e', 54, 55, 18, 19, -15], ['r', 33, 33, 16, 14, 7, 35]),
      R('belly', K.leafL, ['e', 46, 60, 8, 13, -15]),
      R('head', K.leaf, ['e', 30, 30, 19, 13, -5]),
    ],
    details: [...dots(K.leafD, [['c', 62, 45, 3], ['c', 66, 53, 2.5], ['c', 40, 21, 2.5], ['c', 72, 72, 2.5]]), ...eye(25, 26, 1.1), smile(19, 36, 7), nose(13, 27, 1.2, 0.9), ...cheeks(30, 30, 35, 2.4)],
  },
  triceratops: {
    regions: [
      R('tail', K.sky, ['e', 87, 63, 13, 7.5, 22]),
      R('legs', K.skyD, ...legs4([41, 53, 67, 79], 62, 11)),
      R('body', K.sky, ['e', 63, 58, 25, 16.5]),
      R('frill', K.skyD, ['c', 39, 43, 18]),
      R('frill middle', K.skyL, ['c', 39, 43, 9.5]),
      R('head', K.sky, ['e', 26, 56, 15.5, 13]),
      R('horns', '#E9D3A7', horn(22, 46, 18, 8.5, -24), horn(31, 45, 18, 8.5, -10), horn(12, 50, 10, 7.5, -30)),
    ],
    details: [...eye(24, 53, 1.1), smile(15, 62, 6), ...cheeks(31, 31, 60, 2.4)],
  },
  stegosaurus: {
    regions: [
      R('plates', K.coral, ['e', 35, 45, 6, 8.5, -32], ['e', 46, 37.5, 7, 10.5, -16], ['e', 58, 34.5, 7.5, 11, 0], ['e', 70, 37.5, 7, 10.5, 16], ['e', 80.5, 45, 6, 8.5, 32],
        ['r', 86.5, 42.5, 5, 10, 2.5, 20], ['r', 89, 50.5, 5, 10, 2.5, 70]),
      R('tail', K.sun, ['r', 72, 52, 22, 10, 5, -14]),
      R('legs', K.sunD, ...legs4([35, 46, 64, 75], 62, 10.5)),
      R('body', K.sun, ['e', 57, 60, 27, 16], ['r', 18, 56, 22, 10, 5, -12]),
      R('belly', K.cream, ['e', 56, 69, 18, 6]),
      R('head', K.sun, ['e', 19, 64, 11, 9]),
    ],
    details: [...eye(17, 61.5, 1), smile(11.5, 67, 4.5), ...cheeks(23, 23, 67, 2)],
  },
  brachiosaurus: {
    regions: [
      R('tail', K.lilac, ['r', 74, 59, 24, 11, 5.5, 22]),
      R('legs', K.lilacD, ['r', 46, 64, 10, 24, 5], ['r', 56, 66, 10, 22, 5], ['r', 70, 66, 10, 22, 5], ['r', 80, 64, 10, 24, 5]),
      R('body', K.lilac, ['e', 64, 61, 22, 14]),
      R('belly', K.lilacL, ['e', 62, 68, 14, 5.5]),
      R('neck', K.lilac, ['r', 30, 14, 11, 52, 5.5, -22]),
      R('head', K.lilac, ['e', 22, 14, 10.5, 7, -10]),
    ],
    details: [...dots(K.lilacD, [['c', 64, 54, 2.6], ['c', 72, 57, 2.2], ['c', 38, 34, 2]]), ...eye(20, 12, 0.95), smile(14, 17, 4.5), ...cheeks(24, 24, 17, 1.8)],
  },
  velociraptor: {
    // Lime green (not the T-rex's mint), slim and leaning forward, a long narrow snout
    // (no nostrils), a long tapered tail and a small feather crest.
    regions: [
      R('tail', '#9CC66A', horn(64, 55, 33, 15, 76)),
      R('legs', '#7DAA50', ['e', 47, 65, 7.5, 9, -10], ['r', 42.5, 70, 8, 19, 4, 4], ['e', 45, 89.5, 6.5, 3.2],
        ['e', 60, 64, 9.5, 11, -10], ['r', 55, 68, 9, 21, 4.5, 8], ['e', 58, 89.5, 7, 3.2], ['e', 35, 57.5, 6, 3.2, 40]),
      R('body', '#9CC66A', ['e', 55, 55, 19, 12, -8], ['r', 29, 40, 23, 12, 6, 38]),
      R('crest', K.sun, ['e', 31.5, 26, 5.8, 3.6, -30], ['e', 37, 28.5, 5.4, 3.4, -5], ['e', 27, 25.5, 4.6, 3.2, -65]),
      R('head', '#9CC66A', ['e', 29, 34.5, 12, 9.8, -5], horn(25, 38.5, 21, 8.6, -100)),
    ],
    details: [
      ...deco('#7DAA50', [['r', 56.5, 46, 3.6, 7, 1.8, 18], ['r', 65, 47, 3.6, 6.5, 1.8, 32], ['r', 73.5, 47.5, 3.4, 6, 1.7, 48]]),
      ...eye(29.5, 31.5, 1.1), { d: 'M9 41.5Q16 44 25 42.5', line: true }, ...cheeks(34, 34, 38, 2.2),
    ],
  },
  ankylosaurus: {
    regions: [
      R('legs', K.brownD, ...legs4([27, 40, 59, 72], 68, 11)),
      R('shell', '#D9965B', ['r', 70, 62, 24, 11, 5.5, 12], ['e', 50, 62, 33, 20]),
      R('club', '#A9693A', ['c', 92, 70, 7.5]),
      R('belly', K.tan, ['e', 50, 77, 25, 6.5]),
      R('head', '#D9965B', ['e', 14, 69, 11, 9.5]),
    ],
    details: [...deco('#B97A45', [['c', 32, 52, 4], ['c', 44, 46, 4.2], ['c', 57, 46, 4.2], ['c', 69, 52, 4], ['c', 38, 62, 3.6], ['c', 51, 59, 3.8], ['c', 63, 62, 3.6]]), ...eye(11, 66.5, 1), smile(7, 72, 4.5), ...cheeks(17, 17, 72, 2)],
  },
  spinosaurus: {
    regions: [
      R('sail', K.tealD, ['e', 60, 51, 25, 23], ['c', 44, 38, 7], ['c', 54, 31, 7.5], ['c', 66, 30, 7.5], ['c', 77, 37, 7]),
      R('tail', K.teal, ['r', 66, 64, 32, 11, 5.5, 22]),
      R('legs', '#5DB3A6', ['r', 49, 64, 12, 24, 6], ['r', 63, 66, 11.5, 22, 5.75], ['e', 54, 88.5, 8.5, 3.5], ['e', 68, 88.5, 8.5, 3.5], ['e', 39, 63, 5.5, 3, 40]),
      R('body', K.teal, ['e', 57, 59, 19, 14, -10]),
      R('belly', K.tealL, ['e', 50, 64, 9, 8.5]),
      R('head', K.teal, ['c', 33, 45, 10], ['r', 6, 43, 28, 9, 4.5, 5]),
    ],
    details: [
      { d: 'M47 44L42 35M53 40L52 29M60 38L64 28M67 40L74 32', w: 2, c: K.teal, line: false },
      { d: 'M47 44L42 35M53 40L52 29M60 38L64 28M67 40L74 32', w: 1.2, line: true, lineOnly: true },
      ...eye(32, 42, 1), { d: 'M9 49Q22 52 33 50', line: true }, ...cheeks(37, 37, 50, 2),
    ],
  },
  pteranodon: {
    regions: [
      R('wings', '#AFAEEA', ['e', 26, 46, 22, 9, -12], ['e', 30, 56, 14, 7, -25], ['e', 74, 46, 22, 9, 12], ['e', 70, 56, 14, 7, 25]),
      R('legs', '#8584C8', ['r', 41, 70, 8, 18, 4], ['r', 51, 70, 8, 18, 4], ['e', 43.5, 88.5, 7, 3.6], ['e', 56.5, 88.5, 7, 3.6]),
      R('body', '#9C9BDB', ['e', 50, 60, 11, 16]),
      R('crest', K.lilacD, ['e', 62, 27, 11, 4.6, -28]),
      R('head', '#9C9BDB', ['c', 50, 35, 10.5]),
      R('beak', K.sun, horn(46, 37.5, 30, 6.8, -101)),
    ],
    details: [...eye(51, 32, 1.05), ...cheeks(55, 55, 38, 2)],
  },
};

// Shrink a drawing about the middle of the common baseline (50, 91), so wide or tall
// animals sit inside the same frame as the others. Shapes, eyes and paths all move together.
function shrink(d, k) {
  const P = (x, y) => [+(50 + (x - 50) * k).toFixed(2), +(91 + (y - 91) * k).toFixed(2)];
  const S = (v) => +(v * k).toFixed(2);
  const shape = (s) => {
    if (s[0] === 'c') return ['c', ...P(s[1], s[2]), S(s[3])];
    if (s[0] === 'e') return ['e', ...P(s[1], s[2]), S(s[3]), S(s[4]), s[5] || 0];
    if (s[0] === 'r') return ['r', ...P(s[1], s[2]), S(s[3]), S(s[4]), S(s[5] || 0), s[6] || 0];
    const pts = [];
    for (let i = 1; i < s.length; i += 2) pts.push(...P(s[i], s[i + 1]));
    return ['p', ...pts];
  };
  d.regions = d.regions.map((r) => ({ ...r, s: r.s.map(shape) }));
  d.details = d.details.map((det) => {
    const o = { ...det };
    if (o.s) o.s = shape(o.s);
    if (o.d) o.d = o.d.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, x, y) => P(+x, +y).join(' '));
    if (o.eye) o.eye = [...P(o.eye[0], o.eye[1]), S(o.eye[2]), ...o.eye.slice(3)];
    if (o.w) o.w = S(o.w);
    return o;
  });
}
for (const id of ['whale', 'triceratops', 'ankylosaurus', 'horse', 'rabbit']) shrink(DRAWINGS[id], 0.92);

/**
 * The drawing as an SVG string. `mode` 'fill' (flat colours) or 'line' (outlines;
 * `colours[i]` fills region i, else white). Options: `{ eyes: 'closed' }` draws the
 * eyes shut (a calm "no thank you" face for the feeding game).
 */
export function drawingSvg(id, mode = 'fill', colours = [], opts = {}) {
  const d = DRAWINGS[id];
  if (!d) return '';
  const line = mode === 'line';
  const closed = opts && opts.eyes === 'closed';
  let out = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="art${line ? ' art-line' : ''}">`;
  d.regions.forEach((r, i) => {
    const shapes = r.s.map(shapeSvg).join('');
    if (line) {
      const fill = colours[i] || '#FFFFFF';
      out += `<g class="rg" data-r="${i}" fill="${fill}"><g stroke="${INK}" stroke-width="3.2" stroke-linejoin="round">${shapes}</g><g>${shapes}</g></g>`;
    } else {
      out += `<g fill="${r.f}" stroke="${r.f}" stroke-width="1.6" stroke-linejoin="round">${shapes}</g>`;
    }
  });
  for (const det of d.details) {
    if (line && !det.line && !det.deco) continue;
    if (!line && det.lineOnly) continue;
    if (closed && det.glint) continue;
    if (closed && det.eye) {
      const [x, y, s, c = INK] = det.eye;
      const w = 2.6 * Math.max(s, 0.8);
      out += `<path d="M${x - w} ${y}Q${x} ${y + w * 0.9} ${x + w} ${y}" fill="none" stroke="${c}" stroke-width="${(1.7 * Math.max(s, 0.8)).toFixed(2)}" stroke-linecap="round"/>`;
      continue;
    }
    if (det.d) out += `<path d="${det.d}" fill="none" stroke="${det.c || INK}" stroke-width="${det.w || 1.7}" stroke-linecap="round"/>`;
    else if (line && det.deco) out += `<g fill="none" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round">${shapeSvg(det.s)}</g>`;
    else out += `<g fill="${det.f}"${det.o ? ` opacity="${det.o}"` : ''}>${shapeSvg(det.s)}</g>`;
  }
  return `${out}</svg>`;
}

/** The regions of a drawing (lists of shapes, bottom to top), for hit-testing. */
export const regionsOf = (id) => (DRAWINGS[id] ? DRAWINGS[id].regions.map((r) => r.s) : []);

/* ---------- Foods ---------- */
const svg = (inner) => `<svg viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
export const FOOD_ART = {
  leaves: svg(`<path d="M28 92Q40 60 66 18" stroke="${K.brownD}" stroke-width="5" fill="none" stroke-linecap="round"/><g fill="${K.leafD}"><ellipse cx="22" cy="60" rx="17" ry="10" transform="rotate(-20 22 60)"/><ellipse cx="68" cy="50" rx="18" ry="10.5" transform="rotate(-25 68 50)"/></g><g fill="${K.leaf}"><ellipse cx="36" cy="36" rx="17" ry="10" transform="rotate(-50 36 36)"/><ellipse cx="72" cy="20" rx="14" ry="9" transform="rotate(-20 72 20)"/><ellipse cx="56" cy="74" rx="15" ry="9" transform="rotate(-10 56 74)"/></g><path d="M10 64Q22 60 34 56M54 54Q68 50 84 46M26 46Q36 36 46 26M60 23Q72 20 84 17M44 76Q56 74 69 72" stroke="${K.leafL}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/>`),
  grass: svg(`<g fill="#8CC05A">${[[22, 50, -22], [34, 30, -10], [62, 28, 9], [76, 46, 22]].map(([x, y, a]) => `<path d="M${x - 6} 90Q${x - 4} ${y + 18} ${x} ${y}Q${x + 4} ${y + 18} ${x + 6} 90Z" transform="rotate(${a} ${x} 90)" stroke="#8CC05A" stroke-width="4" stroke-linejoin="round"/>`).join('')}</g><g fill="#AAD574">${[[28, 40, -14], [48, 16, 0], [68, 36, 14], [42, 46, -6], [56, 44, 6]].map(([x, y, a]) => `<path d="M${x - 6} 90Q${x - 4} ${y + 18} ${x} ${y}Q${x + 4} ${y + 18} ${x + 6} 90Z" transform="rotate(${a} ${x} 90)" stroke="#AAD574" stroke-width="4" stroke-linejoin="round"/>`).join('')}</g><ellipse cx="50" cy="90" rx="36" ry="6" fill="#7DB04F"/>`),
  bamboo: svg(`<g fill="#C3D86E"><rect x="26" y="8" width="16" height="86" rx="6"/><rect x="56" y="22" width="16" height="72" rx="6"/></g><g fill="#93AE45"><rect x="24" y="34" width="20" height="5" rx="2.5"/><rect x="24" y="62" width="20" height="5" rx="2.5"/><rect x="54" y="46" width="20" height="5" rx="2.5"/><rect x="54" y="74" width="20" height="5" rx="2.5"/></g><g fill="${K.leaf}"><ellipse cx="84" cy="36" rx="14" ry="5.5" transform="rotate(-28 84 36)"/><ellipse cx="82" cy="50" rx="12" ry="5" transform="rotate(12 82 50)"/><ellipse cx="14" cy="26" rx="13" ry="5" transform="rotate(28 14 26)"/></g>`),
  bananas: svg(`<path d="M18 30C22 64 48 84 84 72C86 66 82 62 76 64C52 70 34 54 30 28Z" fill="${K.sun}" stroke="${K.sun}" stroke-width="4" stroke-linejoin="round"/><path d="M26 26l-6-10" stroke="${K.brownD}" stroke-width="6" stroke-linecap="round"/><path d="M34 48C42 60 54 66 70 66" stroke="${K.sunD}" stroke-width="3" fill="none" stroke-linecap="round"/>`),
  carrots: svg(`<path d="M30 30L78 72Q82 80 74 80Z" fill="${K.orange}" stroke="${K.orange}" stroke-width="10" stroke-linejoin="round"/><g fill="${K.leaf}"><ellipse cx="24" cy="18" rx="5" ry="13" transform="rotate(-40 24 18)"/><ellipse cx="16" cy="30" rx="5" ry="12" transform="rotate(-70 16 30)"/><ellipse cx="32" cy="14" rx="4.5" ry="11" transform="rotate(-10 32 14)"/></g><path d="M44 48l6-4M54 58l6-4M64 67l5-3" stroke="${K.orangeD}" stroke-width="3" stroke-linecap="round"/>`),
  corn: svg(`<ellipse cx="50" cy="44" rx="17" ry="32" fill="${K.sun}"/><g fill="${K.sunD}">${[30, 40, 50, 60].map((y) => [42, 50, 58].map((x) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('')).join('')}</g><path d="M50 92C30 84 24 64 28 50C38 62 44 74 50 92Z" fill="${K.leaf}"/><path d="M50 92C70 84 76 64 72 50C62 62 56 74 50 92Z" fill="${K.leafD}"/>`),
  berries: svg(`<path d="M50 88C30 74 20 56 24 42C28 30 42 30 50 36C58 30 72 30 76 42C80 56 70 74 50 88Z" fill="${K.coral}"/><g fill="${K.cream}">${[[38, 48], [50, 46], [62, 48], [44, 60], [56, 60], [50, 72]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.8" ry="2.6"/>`).join('')}</g><path d="M50 36L36 24L50 28L56 18L58 30L70 26Z" fill="${K.leaf}" stroke="${K.leaf}" stroke-width="3" stroke-linejoin="round"/>`),
  flowers: svg(`<path d="M50 60V92" stroke="${K.leafD}" stroke-width="5" stroke-linecap="round"/><ellipse cx="64" cy="80" rx="10" ry="5" transform="rotate(-30 64 80)" fill="${K.leaf}"/><g fill="${K.coralL}">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${50 + 15 * Math.cos((a - 90) * Math.PI / 180)}" cy="${38 + 15 * Math.sin((a - 90) * Math.PI / 180)}" r="11"/>`).join('')}</g><circle cx="50" cy="38" r="9" fill="${K.sun}"/>`),
  meat: svg(`<g fill="#EFE5D3"><rect x="50" y="56" width="34" height="11" rx="5.5" transform="rotate(42 67 61.5)"/><circle cx="86" cy="72" r="8.5"/><circle cx="76" cy="84" r="8.5"/></g><ellipse cx="38" cy="38" rx="27" ry="22" transform="rotate(42 38 38)" fill="${K.coralD}"/>`),
  fish: svg(`<path d="M70 50L92 34L90 66Z" fill="${K.skyD}" stroke="${K.skyD}" stroke-width="4" stroke-linejoin="round"/><ellipse cx="46" cy="50" rx="30" ry="17" fill="${K.sky}"/><circle cx="28" cy="46" r="3.2" fill="${INK}"/><path d="M50 38Q56 50 50 62" stroke="${K.skyL}" stroke-width="3" fill="none" stroke-linecap="round"/>`),
  bugs: svg(`<g fill="${K.leaf}"><circle cx="78" cy="62" r="11"/><circle cx="62" cy="58" r="12"/><circle cx="45" cy="60" r="12"/></g><circle cx="27" cy="52" r="14" fill="${K.leafD}"/><path d="M22 40L18 28M32 39L35 27" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/><circle cx="22" cy="50" r="2.6" fill="${INK}"/><circle cx="31" cy="50" r="2.6" fill="${INK}"/><path d="M22 57Q27 61 32 57" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`),
};

/* ---------- Small icons and scenery ---------- */
// Fern fronds: leaflets along three curved stems, smaller toward the curled tips.
const frond = (x0, y0, x1, y1, n, size) => {
  let out = '';
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1);
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t + 6 * 4 * t * (1 - t);
    const r = size * (1 - t * 0.6);
    const ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    for (const side of [-1, 1]) {
      out += `<ellipse cx="${(x + side * r * 0.9 * Math.cos((ang + 90) * Math.PI / 180)).toFixed(1)}" cy="${(y + side * r * 0.9 * Math.sin((ang + 90) * Math.PI / 180)).toFixed(1)}" rx="${(r * 0.45).toFixed(1)}" ry="${r.toFixed(1)}" transform="rotate(${(ang + side * 55 + 90).toFixed(0)} ${(x + side * r * 0.9 * Math.cos((ang + 90) * Math.PI / 180)).toFixed(1)} ${(y + side * r * 0.9 * Math.sin((ang + 90) * Math.PI / 180)).toFixed(1)})"/>`;
    }
  }
  return out;
};
const FERN = `<g fill="${K.leaf}">${frond(44, 92, 16, 30, 5, 9)}${frond(56, 92, 84, 30, 5, 9)}</g><g fill="#93D1AC">${frond(50, 92, 50, 8, 6, 10)}</g><g fill="#93D1AC"><circle cx="50" cy="9" r="4.5"/></g><g fill="${K.leaf}"><circle cx="16" cy="30" r="4"/><circle cx="84" cy="30" r="4"/></g>`;
export const ICON_ART = {
  star: svg(`<path d="M50 8l12.4 25.2 27.8 4-20.1 19.6 4.7 27.7L50 71.4 25.2 84.5l4.7-27.7L9.8 37.2l27.8-4z" fill="${K.sun}" stroke="${K.sun}" stroke-width="6" stroke-linejoin="round"/>`),
  paw: svg(`<g fill="currentColor"><ellipse cx="50" cy="64" rx="20" ry="17"/><circle cx="25" cy="40" r="8.5"/><circle cx="40" cy="28" r="9"/><circle cx="60" cy="28" r="9"/><circle cx="75" cy="40" r="8.5"/></g>`),
  hand: svg(`<g fill="${K.sun}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"><path d="M40 52V16a7 7 0 0 1 14 0v30l4-1a7 7 0 0 1 13 3l3-1a7 7 0 0 1 12 5v18c0 14-10 24-24 24H58c-9 0-15-4-20-11L24 64a7 7 0 0 1 10-10z"/></g><path d="M54 46v8M66 49v6M78 52v5" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".35"/>`),
  butterfly: svg(`<g fill="${K.lilac}"><ellipse cx="32" cy="36" rx="18" ry="22" transform="rotate(-20 32 36)"/><ellipse cx="68" cy="36" rx="18" ry="22" transform="rotate(20 68 36)"/></g><g fill="${K.coralL}"><ellipse cx="36" cy="66" rx="13" ry="15" transform="rotate(20 36 66)"/><ellipse cx="64" cy="66" rx="13" ry="15" transform="rotate(-20 64 66)"/></g><rect x="46" y="28" width="8" height="48" rx="4" fill="${K.navy}"/><path d="M48 30L40 16M52 30L60 16" stroke="${K.navy}" stroke-width="3" stroke-linecap="round"/>`),
  // "No thank you": soft head-shake marks (not a face), to sit beside an animal whose eyes are closed.
  bleh: svg(`<g fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".55"><path d="M22 30Q10 50 22 70"/><path d="M36 22Q20 50 36 78"/><path d="M78 30Q90 50 78 70"/><path d="M64 22Q80 50 64 78"/></g>`),
  eraser: svg(`<g transform="rotate(-35 50 50)"><rect x="18" y="34" width="64" height="32" rx="9" fill="${K.coralL}"/><rect x="18" y="34" width="24" height="32" rx="9" fill="${K.sky}"/><rect x="34" y="34" width="8" height="32" fill="${K.sky}"/></g><path d="M22 86h56" stroke="${K.greyD}" stroke-width="5" stroke-linecap="round"/>`),
  egg: svg(`<ellipse cx="50" cy="56" rx="30" ry="38" fill="#FFFDF8"/><circle cx="40" cy="40" r="4" fill="${K.coral}"/><circle cx="62" cy="32" r="3.5" fill="${K.sky}"/><circle cx="64" cy="62" r="4.5" fill="${K.sun}"/><circle cx="40" cy="70" r="3.5" fill="${K.leaf}"/><path d="M28 54l8-4 6 6 8-6 8 6 6-6 8 4" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/>`),
  bush: svg(`<g fill="${K.leaf}"><circle cx="30" cy="58" r="22"/><circle cx="70" cy="58" r="22"/></g><circle cx="50" cy="42" r="26" fill="#93D1AC"/><ellipse cx="50" cy="72" rx="40" ry="20" fill="${K.leafD}"/><circle cx="62" cy="30" r="4" fill="${K.coral}"/><circle cx="34" cy="50" r="4" fill="${K.sun}"/><circle cx="54" cy="62" r="4" fill="#FFFFFF"/>`),
  fern: svg(`${[[50, 92, 50, 8, 0], [44, 92, 16, 30, -1], [56, 92, 84, 30, 1]].map(([x0, y0, x1, y1]) => `<path d="M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + 6} ${x1} ${y1}" stroke="${K.leafD}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join('')}${FERN}<ellipse cx="50" cy="92" rx="26" ry="5" fill="${K.leafD}"/>`),
  book: svg(`<rect x="18" y="12" width="64" height="76" rx="10" fill="${K.sky}"/><rect x="18" y="12" width="15" height="76" rx="6" fill="${INK}" opacity=".18"/><path d="M57 32l5.4 11 12.2 1.8-8.8 8.6 2 12.1L57 59.8l-10.9 5.7 2.1-12.1-8.8-8.6 12.2-1.8z" fill="#fff"/>`),
  house: svg(`<path d="M10 46L50 14l40 32z" fill="${K.coral}" stroke="${K.coral}" stroke-width="6" stroke-linejoin="round"/><rect x="16" y="44" width="68" height="48" rx="6" fill="#FFFFFF"/><rect x="25" y="50" width="50" height="36" rx="6" fill="${K.sky}"/><g fill="${K.coralL}"><path d="M25 56a6 6 0 0 1 6-6h4c0 14-2 26-10 34z"/><path d="M75 56a6 6 0 0 0-6-6h-4c0 14 2 26 10 34z"/></g><rect x="22" y="84" width="56" height="5" rx="2.5" fill="${K.sunD}"/>`),
  feather: svg(`<path d="M84 10C52 12 22 40 18 78C16 86 22 90 28 86C58 70 80 44 84 10Z" fill="${K.coral}"/><path d="M80 16C66 34 46 56 20 88" stroke="#FFFFFF" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".8"/><path d="M58 30l-6 8M68 36l-8 6M44 46l-6 8M54 54l-8 6M36 62l-5 7" stroke="${K.coralD}" stroke-width="2.6" stroke-linecap="round"/><path d="M20 88l-8 8" stroke="${K.coralD}" stroke-width="5" stroke-linecap="round"/>`),

  // A soft cloud: overlapping puffs with a rounded underside (no flat base).
  cloud: svg(`<g fill="#FFFFFF"><circle cx="28" cy="58" r="17"/><circle cx="50" cy="44" r="23"/><circle cx="73" cy="56" r="17"/><ellipse cx="50" cy="66" rx="36" ry="14"/></g>`),
  // Dino Valley volcano: a soft rounded hill with warm lava on top and two puffs of smoke.
  volcano: svg(`<g fill="#FFFFFF" opacity=".9"><circle cx="58" cy="14" r="8"/><circle cx="70" cy="9" r="6.5"/><circle cx="48" cy="9" r="5"/></g><path d="M4 92C14 70 26 44 36 32Q50 24 64 32C74 44 86 70 96 92Z" fill="#C9A27A"/><path d="M36 32Q50 24 64 32L62 36Q56 42 50 40Q44 38 40 42Q38 38 36 32Z" fill="${K.coral}"/><path d="M40 42Q44 38 50 40Q56 42 62 36C60 46 58 54 54 58Q50 50 46 56Q44 48 40 42Z" fill="${K.coral}" opacity=".85"/><path d="M14 92C24 80 36 72 50 72S76 80 86 92Z" fill="#B58D66"/>`),
};

/* ---------- Footprints ---------- */
// Inner SVG markup for footprints in a 0 0 100 100 box, toes at the top (as in the
// footprints game). The hoof is a rounded U, so it never reads as a bean.
export const PRINT_ART = {
  hoof: '<path d="M27 40C27 22 34 14 40 14C44 14 46 18 46 24V54Q46 60 50 60Q54 60 54 54V24C54 18 56 14 60 14C66 14 73 22 73 40V58C73 76 63 88 50 88C37 88 27 76 27 58Z"/>',
};
