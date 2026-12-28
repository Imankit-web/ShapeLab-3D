/* ShapeLab 3D — Exact Geometric Multi-Step Paper Folding & Unfolding Engine
 * Coordinates live in normalized square [-1, 1] x [-1, 1] (y up).
 */

function reflectPointAcrossLine(pt, line) {
  // line = { px, py, nx, ny } where (nx, ny) is unit normal pointing AWAY from kept region (toward folded-over half)
  const dx = pt.x - line.px;
  const dy = pt.y - line.py;
  const dist = dx * line.nx + dy * line.ny;
  return { x: pt.x - 2 * dist * line.nx, y: pt.y - 2 * dist * line.ny };
}

function clipPolygonHalfPlane(poly, line) {
  // Keep side where (p - line.p) · normal <= 0
  const out = [];
  const inside = (p) => (p.x - line.px) * line.nx + (p.y - line.py) * line.ny <= 1e-6;
  const intersect = (a, b) => {
    const da = (a.x - line.px) * line.nx + (a.y - line.py) * line.ny;
    const db = (b.x - line.px) * line.nx + (b.y - line.py) * line.ny;
    const t = da / (da - db);
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ia = inside(a), ib = inside(b);
    if (ia && ib) out.push(b);
    else if (ia && !ib) out.push(intersect(a, b));
    else if (!ia && ib) { out.push(intersect(a, b)); out.push(b); }
  }
  return out;
}

export function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const hit = ((yi > pt.y) !== (yj > pt.y)) && (pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

// Each fold specifies a human label and exact unit normal (pointing from kept side toward removed/folded side)
export const FOLD_DEFS = {
  horiz_bottom: { label: 'Horizontal (Up)',    px: 0, py: 0, nx: 0,  ny: -1 }, // fold bottom onto top (keep y>=0)
  horiz_top:    { label: 'Horizontal (Down)',  px: 0, py: 0, nx: 0,  ny:  1 }, // fold top onto bottom (keep y<=0)
  vert_left:    { label: 'Vertical (Right)',   px: 0, py: 0, nx: -1, ny:  0 }, // fold left onto right (keep x>=0)
  vert_right:   { label: 'Vertical (Left)',    px: 0, py: 0, nx:  1, ny:  0 }, // fold right onto left (keep x<=0)
  diag_main:    { label: 'Diagonal (↘)',       px: 0, py: 0, nx: -Math.SQRT1_2, ny: -Math.SQRT1_2 }, // keep x+y>=0
  diag_anti:    { label: 'Diagonal (↙)',       px: 0, py: 0, nx:  Math.SQRT1_2, ny: -Math.SQRT1_2 }, // keep y-x>=0
  diag_q_ne:    { label: 'Quarter Diag (NE)',  px: 0.5, py: 0.5, nx: -Math.SQRT1_2, ny: -Math.SQRT1_2 }, // fold corner of NE quadrant
  diag_q_nw:    { label: 'Quarter Diag (NW)',  px: -0.5, py: 0.5, nx: Math.SQRT1_2, ny: -Math.SQRT1_2 },
};

export const FOLD_PRESETS = {
  horizontal:  { name: 'Horizontal Fold',       folds: ['horiz_bottom'] },
  vertical:    { name: 'Vertical Fold',         folds: ['vert_left'] },
  quarter:     { name: 'Quarter Fold',          folds: ['horiz_bottom', 'vert_left'] },
  diagonal:    { name: 'Diagonal Fold',         folds: ['diag_main'] },
  doubleDiag:  { name: 'Double Diagonal Fold',  folds: ['diag_main', 'diag_anti'] },
  horizDiag:   { name: 'Horizontal + Diagonal', folds: ['horiz_bottom', 'diag_anti'] },
  vertDiag:    { name: 'Vertical + Diagonal',   folds: ['vert_left', 'diag_main'] },
  quarterDiag: { name: 'Quarter + Diagonal',    folds: ['horiz_bottom', 'vert_left', 'diag_q_ne'] },
};

export class PaperFoldEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.folds = [];          // array of fold keys executed in order
    this.redoFolds = [];      // undone fold keys
    this.unfoldIndex = 0;     // 0 = fully folded, folds.length = fully unfolded
    this.holes = [];          // { x, y, shape } placed on currently folded sheet
    this.rotationDeg = 0;
  }

  loadPreset(presetKey) {
    const p = FOLD_PRESETS[presetKey];
    if (!p) return;
    this.reset();
    this.folds = [...p.folds];
    this.unfoldIndex = 0;
  }

  getActivePolygon(upToCount = this.folds.length - this.unfoldIndex) {
    let poly = [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }];
    for (let i = 0; i < upToCount; i++) {
      const def = FOLD_DEFS[this.folds[i]];
      if (def) poly = clipPolygonHalfPlane(poly, def);
    }
    return poly;
  }

  addFold(foldKey) {
    if (!FOLD_DEFS[foldKey]) return false;
    this.unfoldIndex = 0;
    const testPoly = clipPolygonHalfPlane(this.getActivePolygon(), FOLD_DEFS[foldKey]);
    if (testPoly.length < 3) return false; // crease misses paper
    this.folds.push(foldKey);
    this.redoFolds = [];
    return true;
  }

  undoFold() {
    if (!this.folds.length) return false;
    this.redoFolds.push(this.folds.pop());
    this.unfoldIndex = Math.min(this.unfoldIndex, this.folds.length);
    return true;
  }

  redoFold() {
    if (!this.redoFolds.length) return false;
    this.folds.push(this.redoFolds.pop());
    this.unfoldIndex = 0;
    return true;
  }

  rotate90() {
    this.rotationDeg = (this.rotationDeg + 90) % 360;
    const rot = (p) => ({ x: -p.y, y: p.x });
    this.holes = this.holes.map((h) => ({ ...h, ...rot(h) }));
  }

  addHole(x, y, shape = 'circle') {
    if (this.unfoldIndex > 0) return false;
    const poly = this.getActivePolygon();
    if (!pointInPolygon({ x, y }, poly)) return false;
    this.holes.push({ x, y, shape });
    return true;
  }

  stepUnfold() {
    if (this.unfoldIndex < this.folds.length) {
      this.unfoldIndex++;
      return true;
    }
    return false;
  }

  unfoldAll() {
    this.unfoldIndex = this.folds.length;
  }

  refoldAll() {
    this.unfoldIndex = 0;
  }

  getVisibleHoles() {
    // Reflect holes across each unfolded crease in reverse order
    let current = this.holes.map((h) => ({ x: h.x, y: h.y, shape: h.shape }));
    const total = this.folds.length;
    for (let step = 0; step < this.unfoldIndex; step++) {
      const def = FOLD_DEFS[this.folds[total - 1 - step]];
      if (!def) continue;
      const next = [...current];
      for (const h of current) {
        const ref = reflectPointAcrossLine(h, def);
        // Only add mirror copy if inside original square sheet bounds and not duplicate
        if (Math.abs(ref.x) <= 1.02 && Math.abs(ref.y) <= 1.02) {
          if (!next.some((q) => Math.hypot(q.x - ref.x, q.y - ref.y) < 0.03)) {
            next.push({ x: ref.x, y: ref.y, shape: h.shape });
          }
        }
      }
      current = next;
    }
    return current;
  }
}

export function renderPaperSVG(engine, size = 270) {
  const pad = 16;
  const inner = size - pad * 2;
  const toX = (x) => pad + ((x + 1) / 2) * inner;
  const toY = (y) => pad + ((1 - y) / 2) * inner;

  const activePoly = engine.getActivePolygon();
  const activePts = activePoly.map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ');

  // Draw crease lines for folds currently folded
  const foldedCount = engine.folds.length - engine.unfoldIndex;
  let creases = '';
  for (let i = 0; i < engine.folds.length; i++) {
    const def = FOLD_DEFS[engine.folds[i]];
    if (!def) continue;
    const tx = -def.ny, ty = def.nx;
    const x1 = toX(def.px - tx * 1.5), y1 = toY(def.py - ty * 1.5);
    const x2 = toX(def.px + tx * 1.5), y2 = toY(def.py + ty * 1.5);
    const isActive = i < foldedCount;
    creases += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isActive ? '#4F46E5' : '#94A3B8'}" stroke-width="${isActive ? 2 : 1.3}" stroke-dasharray="6,4" clip-path="url(#sheet-clip)"/>`;
  }

  const holes = engine.getVisibleHoles();
  const holeMarkup = holes.map((h) => {
    const cx = toX(h.x), cy = toY(h.y);
    if (h.shape === 'square') return `<rect x="${cx - 8}" y="${cy - 8}" width="16" height="16" fill="#FFFFFF" stroke="#4F46E5" stroke-width="2"/>`;
    if (h.shape === 'diamond') return `<polygon points="${cx},${cy - 10} ${cx + 10},${cy} ${cx},${cy + 10} ${cx - 10},${cy}" fill="#FFFFFF" stroke="#4F46E5" stroke-width="2"/>`;
    if (h.shape === 'triangle') return `<polygon points="${cx},${cy - 10} ${cx + 9.5},${cy + 7} ${cx - 9.5},${cy + 7}" fill="#FFFFFF" stroke="#4F46E5" stroke-width="2"/>`;
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="9" fill="#FFFFFF" stroke="#4F46E5" stroke-width="2"/>`;
  }).join('');

  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="cursor:${engine.unfoldIndex === 0 ? 'crosshair' : 'default'}">
    <defs><clipPath id="sheet-clip"><rect x="${pad}" y="${pad}" width="${inner}" height="${inner}" rx="8"/></clipPath></defs>
    <rect x="${pad}" y="${pad}" width="${inner}" height="${inner}" rx="8" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1.5"/>
    <polygon points="${activePts}" fill="#E0E7FF" stroke="#6366F1" stroke-width="2"/>
    ${creases}
    ${holeMarkup}
  </svg>`;
}
