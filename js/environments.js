/* ShapeLab 3D — Lightweight interior, exterior and block-study environments for perspective work.
   1 unit = 1 metre. Everything is aligned to the X/Y/Z axes so vanishing points are exact. */
import * as THREE from 'three';

function kit() {
  const mats = new Map();
  const mat = (color, extra) => {
    const k = `${color}|${JSON.stringify(extra || {})}`;
    if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }));
    return mats.get(k);
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1E293B, transparent: true, opacity: 0.45 });
  const add = (parent, geo, color, x, y, z, { edges = true, extra } = {}) => {
    const m = new THREE.Mesh(geo, mat(color, extra));
    m.position.set(x, y, z);
    if (edges) {
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat);
      l.raycast = () => {};
      m.add(l);
    }
    parent.add(m);
    return m;
  };
  /* Box given by size and the position of its bottom centre. */
  const box = (parent, w, h, d, color, x, y, z, opts) => add(parent, new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, opts);
  return { add, box };
}

function object(parent, name, x = 0, z = 0, ry = 0) {
  const g = new THREE.Group();
  g.userData.name = name;
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

export function buildInterior() {
  const { add, box } = kit();
  const group = new THREE.Group();
  const selectables = [];
  const walls = [];
  const W = 8, H = 3, D = 10;
  const sel = (g) => { selectables.push(g); return g; };

  const shell = (name, w, h, color, pos, normal, rotY, rotX = 0) => {
    const g = new THREE.Group();
    g.userData.name = name;
    const plane = add(g, new THREE.PlaneGeometry(w, h), color, 0, 0, 0, { extra: { side: THREE.DoubleSide } });
    plane.rotation.set(rotX, rotY, 0);
    plane.position.set(...pos);
    group.add(g);
    walls.push({ group: g, point: new THREE.Vector3(...pos), normal: new THREE.Vector3(...normal) });
    return g;
  };
  shell('Floor', W, D, 0xD9B98C, [0, 0, 0], [0, 1, 0], 0, -Math.PI / 2);
  shell('Ceiling', W, D, 0xF8FAFC, [0, H, 0], [0, -1, 0], 0, Math.PI / 2);
  const back = shell('Back wall', W, H, 0xE0E7FF, [0, H / 2, -D / 2], [0, 0, 1], 0);
  const front = shell('Front wall', W, H, 0xE0E7FF, [0, H / 2, D / 2], [0, 0, -1], Math.PI);
  const left = shell('Left wall', D, H, 0xFEF3C7, [-W / 2, H / 2, 0], [1, 0, 0], Math.PI / 2);
  const right = shell('Right wall', D, H, 0xFEF3C7, [W / 2, H / 2, 0], [-1, 0, 0], -Math.PI / 2);

  // Floor boards give strong depth cues.
  for (let x = -3.5; x <= 3.5; x += 0.5) box(walls[0].group, 0.012, 0.002, D, 0x8B6B43, x, 0.001, 0, { edges: false });

  const door = new THREE.Group(); door.userData.name = 'Door'; back.add(door); sel(door);
  box(door, 1.0, 2.1, 0.08, 0x92400E, 2.4, 0, -D / 2 + 0.05);
  box(door, 0.08, 0.08, 0.08, 0xEAB308, 2.05, 1.0, -D / 2 + 0.13);

  const windowAt = (wall, name, x, y, z, alongZ) => {
    const g = new THREE.Group(); g.userData.name = name; wall.add(g); sel(g);
    const s = (w, h, d, c, dx, dy, dz) => box(g, alongZ ? d : w, h, alongZ ? w : d, c, x + (alongZ ? dz : dx), y + dy, z + (alongZ ? dx : dz));
    s(1.6, 1.2, 0.04, 0xBAE6FD, 0, 0, 0);
    for (const dy of [0, 0.575, 1.15]) s(1.7, 0.06, 0.08, 0xFFFFFF, 0, dy, 0);
    for (const dx of [-0.82, 0, 0.82]) s(0.06, 1.2, 0.08, 0xFFFFFF, dx, 0, 0);
  };
  windowAt(back, 'Window (back wall)', -1.4, 1.0, -D / 2 + 0.03, false);
  windowAt(left, 'Window (left wall)', -W / 2 + 0.03, 1.0, -1.6, true);
  windowAt(left, 'Window (left wall)', -W / 2 + 0.03, 1.0, 2.0, true);
  windowAt(front, 'Window (front wall)', 1.6, 1.0, D / 2 - 0.03, false);

  const rug = sel(object(group, 'Rug', 0, -0.6));
  box(rug, 2.8, 0.012, 2.4, 0xA5B4FC, 0, 0.003, 0);

  const table = sel(object(group, 'Table', 0, -0.6));
  box(table, 1.8, 0.08, 1.1, 0xB45309, 0, 0.72, 0);
  for (const x of [-0.8, 0.8]) for (const z of [-0.45, 0.45]) box(table, 0.09, 0.72, 0.09, 0x78350F, x, 0, z);
  add(table, new THREE.CylinderGeometry(0.11, 0.08, 0.26, 20), 0x10B981, 0.35, 0.93, 0.1);
  box(table, 0.34, 0.06, 0.26, 0xDC2626, -0.35, 0.8, -0.05);

  const chair = (name, x, z, ry) => {
    const c = sel(object(group, name, x, z, ry));
    box(c, 0.5, 0.07, 0.5, 0x6366F1, 0, 0.43, 0);
    box(c, 0.5, 0.55, 0.06, 0x6366F1, 0, 0.5, 0.22);
    for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) box(c, 0.05, 0.43, 0.05, 0x3730A3, dx, 0, dz);
  };
  chair('Chair (near)', 0, 0.35, 0);
  chair('Chair (far)', 0, -1.55, Math.PI);
  chair('Chair (left)', -1.3, -0.6, -Math.PI / 2);
  chair('Chair (right)', 1.3, -0.6, Math.PI / 2);

  const cupboard = sel(object(group, 'Cupboard', 3.55, -2.6));
  box(cupboard, 0.7, 2.1, 1.4, 0xA16207, 0, 0, 0);
  for (const z of [-0.08, 0.08]) box(cupboard, 0.03, 0.3, 0.03, 0xF8FAFC, -0.37, 0.95, z);
  box(cupboard, 0.01, 2.0, 0.015, 0x422006, -0.355, 0.05, 0);

  const shelf = sel(object(group, 'Bookshelf', -3.75, -3.9));
  for (let y = 0; y <= 1.6; y += 0.4) box(shelf, 0.4, 0.04, 1.3, 0x92400E, 0, y, 0);
  for (const z of [-0.65, 0.65]) box(shelf, 0.4, 1.64, 0.04, 0x92400E, 0, 0, z);
  [0xDC2626, 0x2563EB, 0x059669, 0xD97706, 0x7C3AED].forEach((c, i) => box(shelf, 0.28, 0.3, 0.12, c, 0, 0.44 + (i % 3) * 0.4, -0.45 + i * 0.2));

  const sofa = sel(object(group, 'Sofa', -3.3, 0.9));
  box(sofa, 0.95, 0.4, 2.2, 0x0D9488, 0, 0.05, 0);
  box(sofa, 0.25, 0.55, 2.2, 0x0F766E, -0.35, 0.45, 0);
  for (const z of [-1.0, 1.0]) box(sofa, 0.95, 0.2, 0.2, 0x0F766E, 0, 0.45, z);

  const lamp = sel(object(group, 'Floor lamp', 3.3, 1.6));
  add(lamp, new THREE.CylinderGeometry(0.22, 0.22, 0.04, 20), 0x334155, 0, 0.02, 0);
  add(lamp, new THREE.CylinderGeometry(0.025, 0.025, 1.6, 10), 0x334155, 0, 0.82, 0);
  add(lamp, new THREE.CylinderGeometry(0.17, 0.27, 0.34, 20), 0xFDE68A, 0, 1.75, 0);

  const bounds = new THREE.Box3(new THREE.Vector3(-W / 2, 0, -D / 2), new THREE.Vector3(W / 2, H, D / 2));
  const guideBoxes = [bounds, new THREE.Box3(new THREE.Vector3(-0.9, 0, -1.15), new THREE.Vector3(0.9, 0.8, -0.05)),
    new THREE.Box3(new THREE.Vector3(3.2, 0, -3.3), new THREE.Vector3(3.9, 2.1, -1.9))];
  return {
    name: 'Interior room', group, walls, selectables, bounds, guideBoxes,
    home: { pos: [0, 1.6, 4.6], dist: 5.5, focal: 24 },
    anchor: new THREE.Vector3(0, 1.2, -0.9),
  };
}

export function buildExterior() {
  const { add, box } = kit();
  const group = new THREE.Group();
  const selectables = [];
  const sel = (g) => { selectables.push(g); return g; };

  const ground = object(group, 'Ground');
  box(ground, 90, 0.02, 120, 0xBBD9A0, 0, -0.05, -20, { edges: false });
  box(ground, 8, 0.02, 120, 0x475569, 0, -0.025, -20, { edges: false });
  for (const x of [-5, 5]) box(ground, 2, 0.08, 120, 0xCBD5E1, x, -0.02, -20);
  for (let z = 38; z > -76; z -= 4) box(ground, 0.15, 0.005, 2, 0xF8FAFC, 0, 0, z, { edges: false });
  for (let x = -3.4; x <= 3.4; x += 0.85) box(ground, 0.45, 0.005, 2.4, 0xF8FAFC, x, 0.002, 7, { edges: false });

  const winGeo = new THREE.BoxGeometry(0.06, 0.8, 0.9);
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1E3A8A, roughness: 0.3 });
  const building = (name, x, z, w, h, d, color) => {
    const g = sel(object(group, name, x, z));
    box(g, w, h, d, color, 0, 0, 0);
    const face = x < 0 ? w / 2 : -w / 2;
    const cols = Math.floor(d / 1.6), rows = Math.floor((h - 0.8) / 1.6);
    const wins = new THREE.InstancedMesh(winGeo, winMat, cols * rows);
    const m = new THREE.Matrix4();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      wins.setMatrixAt(i * rows + j, m.makeTranslation(face, 1.4 + j * 1.6, -d / 2 + (i + 0.5) * (d / cols)));
    }
    g.add(wins);
  };
  building('Office block', -10, -4, 6, 11, 8, 0x93C5FD);
  building('Apartment block', -10, -17, 6, 8, 10, 0xFCA5A5);
  building('Tower', -11, -33, 7, 17, 9, 0xC4B5FD);
  building('Shop row', 10, -20, 6, 5, 12, 0xFDBA74);
  building('Corner building', 10.5, -37, 7, 10, 10, 0x99F6E4);

  const house = (name, x, z, color) => {
    const g = sel(object(group, name, x, z));
    box(g, 4, 2.8, 4.4, color, 0, 0, 0);
    const shape = new THREE.Shape([new THREE.Vector2(-2.2, 0), new THREE.Vector2(2.2, 0), new THREE.Vector2(0, 1.5)]);
    const roof = new THREE.ExtrudeGeometry(shape, { depth: 4.6, bevelEnabled: false });
    roof.translate(0, 0, -2.3);
    add(g, roof, 0xB91C1C, 0, 2.8, 0);
    const s = x < 0 ? 1 : -1;
    box(g, 0.06, 1.9, 0.9, 0x78350F, s * 2.02, 0, 0.9);
    box(g, 0.06, 0.9, 1.1, 0xBAE6FD, s * 2.02, 1.1, -1.0);
  };
  house('House (yellow)', 9.5, 1, 0xFDE68A);
  house('House (white)', 9.5, -7, 0xF1F5F9);
  house('House (green)', -9.5, 7, 0xBBF7D0);

  for (const [x, z] of [[-6.4, 2], [6.4, -3], [-6.4, -10], [6.4, -12], [-6.4, -24], [6.4, -28], [6.4, 9]]) {
    const g = sel(object(group, 'Tree', x, z));
    add(g, new THREE.CylinderGeometry(0.14, 0.2, 1.6, 10), 0x92400E, 0, 0.8, 0);
    add(g, new THREE.IcosahedronGeometry(0.95, 1), 0x15803D, 0, 2.3, 0, { edges: false, extra: { flatShading: true } });
  }
  for (let z = 10; z >= -38; z -= 8) for (const x of [-4.3, 4.3]) {
    const g = sel(object(group, 'Streetlight', x, z));
    add(g, new THREE.CylinderGeometry(0.06, 0.09, 4, 8), 0x334155, 0, 2, 0);
    box(g, 0.9, 0.08, 0.12, 0x334155, x < 0 ? 0.4 : -0.4, 3.95, 0);
    box(g, 0.3, 0.12, 0.24, 0xFDE68A, x < 0 ? 0.8 : -0.8, 3.83, 0);
  }
  const car = sel(object(group, 'Car', 2, -5));
  box(car, 1.7, 0.55, 3.6, 0xDC2626, 0, 0.35, 0);
  box(car, 1.55, 0.55, 1.8, 0xF87171, 0, 0.9, 0.2);
  for (const x of [-0.85, 0.85]) for (const z of [-1.15, 1.15]) {
    const w = add(car, new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18), 0x1E293B, x, 0.34, z);
    w.rotation.z = Math.PI / 2;
  }
  const bench = sel(object(group, 'Bench', -5.3, -1.5));
  box(bench, 0.55, 0.08, 1.8, 0xB45309, 0, 0.45, 0);
  box(bench, 0.08, 0.5, 1.8, 0xB45309, -0.28, 0.55, 0);
  for (const z of [-0.75, 0.75]) box(bench, 0.45, 0.45, 0.08, 0x334155, 0, 0, z);
  const hydrant = sel(object(group, 'Fire hydrant', 4.6, 4));
  add(hydrant, new THREE.CylinderGeometry(0.16, 0.2, 0.7, 12), 0xEAB308, 0, 0.35, 0);
  add(hydrant, new THREE.SphereGeometry(0.17, 12, 10), 0xEAB308, 0, 0.72, 0);

  return {
    name: 'Street', group, walls: [], selectables,
    bounds: new THREE.Box3(new THREE.Vector3(-14, 0, -42), new THREE.Vector3(14, 17, 12)),
    guideBoxes: [
      new THREE.Box3(new THREE.Vector3(-13, 0, -8), new THREE.Vector3(-7, 11, 0)),
      new THREE.Box3(new THREE.Vector3(7, 0, -26), new THREE.Vector3(13, 5, -14)),
      new THREE.Box3(new THREE.Vector3(-4, 0, -40), new THREE.Vector3(4, 0, 10)),
    ],
    home: { pos: [0, 1.6, 16], dist: 18, focal: 28 },
    anchor: new THREE.Vector3(0, 2.5, -8),
  };
}

export function buildBlockStudy() {
  const { box } = kit();
  const group = new THREE.Group();
  const block = object(group, 'Block');
  box(block, 2, 2.2, 2, 0x6366F1, 0, 0, 0);
  const grid = new THREE.GridHelper(18, 18, 0xCBD5E1, 0xE2E8F0);
  group.add(grid);
  return {
    name: 'Single block', group, walls: [], selectables: [block],
    bounds: new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 3, 3)),
    guideBoxes: [new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2.2, 1))],
    home: { pos: [0, 1.5, 6.5], dist: 6.5, focal: 35 },
    anchor: new THREE.Vector3(0, 1.1, 0),
  };
}

export const ENVIRONMENTS = { interior: buildInterior, exterior: buildExterior, block: buildBlockStudy };
