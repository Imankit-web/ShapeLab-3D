/* ShapeLab 3D — 3D Assembly Workshop (Smart Face/Edge/Corner/Grid Snapping, Exploded View & Challenges) */
import * as THREE from 'three';

const DEG = Math.PI / 180;

const PART_DEFS = {
  cube: { label: 'Cube', color: '#6366F1', size: [1, 1, 1], svg: '<rect x="11" y="11" width="18" height="18" rx="2" fill="currentColor" opacity="0.88"/>' },
  cuboid: { label: 'Cuboid', color: '#0EA5E9', size: [1.6, 0.8, 0.9], svg: '<rect x="6" y="13" width="28" height="14" rx="2" fill="currentColor" opacity="0.88"/>' },
  cylinder: { label: 'Cylinder', color: '#10B981', size: [0.9, 1.2, 0.9], svg: '<ellipse cx="20" cy="11" rx="10" ry="4" fill="currentColor"/><rect x="10" y="11" width="20" height="17" fill="currentColor" opacity="0.82"/><ellipse cx="20" cy="28" rx="10" ry="4" fill="currentColor"/>' },
  sphere: { label: 'Sphere', color: '#F59E0B', size: [0.95, 0.95, 0.95], svg: '<circle cx="20" cy="20" r="11" fill="currentColor" opacity="0.88"/>' },
  cone: { label: 'Cone', color: '#EF4444', size: [1.0, 1.2, 1.0], svg: '<polygon points="20,7 31,31 9,31" fill="currentColor" opacity="0.88"/>' },
  prism: { label: 'Tri Prism', color: '#8B5CF6', size: [1.0, 1.0, 1.2], svg: '<polygon points="16,9 29,29 7,29" fill="currentColor" opacity="0.88"/>' },
  pyramid: { label: 'Pyramid', color: '#EC4899', size: [1.1, 1.1, 1.1], svg: '<polygon points="20,7 32,27 20,33 8,27" fill="currentColor" opacity="0.88"/>' },
  wedge: { label: 'Wedge', color: '#14B8A6', size: [1.0, 0.8, 1.0], svg: '<polygon points="8,30 32,30 32,12" fill="currentColor" opacity="0.88"/>' },
  lblock: { label: 'L-Block', color: '#F97316', size: [1.4, 1.2, 0.8], svg: '<path d="M9,8 H19 V21 H31 V31 H9 Z" fill="currentColor" opacity="0.88"/>' },
  tblock: { label: 'T-Block', color: '#3B82F6', size: [1.6, 1.2, 0.8], svg: '<path d="M7,8 H33 V18 H25 V31 H15 V18 H7 Z" fill="currentColor" opacity="0.88"/>' },
};

const CHALLENGES = [
  {
    id: 'archway',
    name: 'Classic Archway',
    hint: 'Two vertical cuboids (pillars) spaced apart supporting a horizontal beam cuboid on top.',
    parts: [
      { type: 'cuboid', pos: [-0.65, 0.8, 0], rot: [0, 0, 90], color: '#6366F1' },
      { type: 'cuboid', pos: [0.65, 0.8, 0], rot: [0, 0, 90], color: '#6366F1' },
      { type: 'cuboid', pos: [0, 2.0, 0], rot: [0, 0, 0], color: '#F59E0B' },
    ],
  },
  {
    id: 'bridge',
    name: 'Stepped Tower',
    hint: 'A cube base flanked by a wedge, topped with a cylinder and cone finial.',
    parts: [
      { type: 'cube', pos: [0, 0.5, 0], rot: [0, 0, 0], color: '#0EA5E9' },
      { type: 'cylinder', pos: [0, 1.6, 0], rot: [0, 0, 0], color: '#10B981' },
      { type: 'cone', pos: [0, 2.8, 0], rot: [0, 0, 0], color: '#EF4444' },
      { type: 'wedge', pos: [-1.0, 0.4, 0], rot: [0, 0, 0], color: '#F59E0B' },
    ],
  },
  {
    id: 'tframe',
    name: 'T-Support Frame',
    hint: 'Combine an L-Block and T-Block beside a central cube.',
    parts: [
      { type: 'cube', pos: [0, 0.5, 0], rot: [0, 0, 0], color: '#6366F1' },
      { type: 'tblock', pos: [0, 1.6, 0], rot: [0, 0, 0], color: '#3B82F6' },
      { type: 'lblock', pos: [1.2, 0.6, 0], rot: [0, 0, 0], color: '#F97316' },
    ],
  },
];

function createPartGeometry(type) {
  if (type === 'cube') return new THREE.BoxGeometry(1, 1, 1);
  if (type === 'cuboid') return new THREE.BoxGeometry(1.6, 0.8, 0.9);
  if (type === 'cylinder') return new THREE.CylinderGeometry(0.45, 0.45, 1.2, 24);
  if (type === 'sphere') return new THREE.SphereGeometry(0.475, 22, 18);
  if (type === 'cone') return new THREE.ConeGeometry(0.5, 1.2, 22);
  if (type === 'prism') {
    const sh = new THREE.Shape();
    sh.moveTo(-0.5, -0.45); sh.lineTo(0.5, -0.45); sh.lineTo(0, 0.5); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.0, bevelEnabled: false });
    g.center();
    return g;
  }
  if (type === 'pyramid') return new THREE.ConeGeometry(0.68, 1.1, 4);
  if (type === 'wedge') {
    const sh = new THREE.Shape();
    sh.moveTo(-0.5, -0.4); sh.lineTo(0.5, -0.4); sh.lineTo(0.5, 0.4); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.0, bevelEnabled: false });
    g.center();
    return g;
  }
  if (type === 'lblock') {
    const sh = new THREE.Shape();
    sh.moveTo(-0.7, -0.6); sh.lineTo(0.7, -0.6); sh.lineTo(0.7, -0.1);
    sh.lineTo(-0.1, -0.1); sh.lineTo(-0.1, 0.6); sh.lineTo(-0.7, 0.6); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.75, bevelEnabled: false });
    g.center();
    return g;
  }
  if (type === 'tblock') {
    const sh = new THREE.Shape();
    sh.moveTo(-0.8, 0.6); sh.lineTo(0.8, 0.6); sh.lineTo(0.8, 0.1);
    sh.lineTo(0.3, 0.1); sh.lineTo(0.3, -0.6); sh.lineTo(-0.3, -0.6);
    sh.lineTo(-0.3, 0.1); sh.lineTo(-0.8, 0.1); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.75, bevelEnabled: false });
    g.center();
    return g;
  }
  return new THREE.BoxGeometry(1, 1, 1);
}

function makePartMesh(type, color) {
  const geo = createPartGeometry(type);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.05 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: 0x1E293B, transparent: true, opacity: 0.28 })
  );
  edges.name = '__edges__';
  mesh.add(edges);
  return mesh;
}

function getWorldBox(mesh) {
  mesh.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(mesh);
}

// Smart Snap Engine: detects nearby Face, Edge, Corner, or Grid candidates without auto-jumping unexpectedly
function findSnapCandidate(part, others, mode = 'face') {
  if (mode === 'off') return null;
  if (mode === 'grid') {
    const s = 0.5;
    const p = part.mesh.position;
    const target = new THREE.Vector3(Math.round(p.x / s) * s, Math.max(0.2, Math.round(p.y / s) * s), Math.round(p.z / s) * s);
    const d = target.distanceTo(p);
    if (d < 0.02) return null;
    return { kind: 'Grid (0.5)', pos: target, dist: d, targetId: null, targetName: 'Grid' };
  }

  const bA = getWorldBox(part.mesh);
  const sizeA = bA.getSize(new THREE.Vector3());
  const cA = bA.getCenter(new THREE.Vector3());
  let best = null;
  const MAX_DIST = 1.45;

  for (const other of others) {
    if (other.id === part.id || !other.visible) continue;
    const bB = getWorldBox(other.mesh);
    const sizeB = bB.getSize(new THREE.Vector3());
    const cB = bB.getCenter(new THREE.Vector3());

    if (mode === 'face') {
      const faces = [
        { name: '+X', pos: new THREE.Vector3(bB.max.x + sizeA.x / 2, cB.y, cB.z), faceCenter: new THREE.Vector3(bB.max.x, cB.y, cB.z), normal: [1, 0, 0] },
        { name: '−X', pos: new THREE.Vector3(bB.min.x - sizeA.x / 2, cB.y, cB.z), faceCenter: new THREE.Vector3(bB.min.x, cB.y, cB.z), normal: [-1, 0, 0] },
        { name: '+Y (Top)', pos: new THREE.Vector3(cB.x, bB.max.y + sizeA.y / 2, cB.z), faceCenter: new THREE.Vector3(cB.x, bB.max.y, cB.z), normal: [0, 1, 0] },
        { name: '−Y (Bot)', pos: new THREE.Vector3(cB.x, Math.max(sizeA.y / 2, bB.min.y - sizeA.y / 2), cB.z), faceCenter: new THREE.Vector3(cB.x, bB.min.y, cB.z), normal: [0, -1, 0] },
        { name: '+Z', pos: new THREE.Vector3(cB.x, cB.y, bB.max.z + sizeA.z / 2), faceCenter: new THREE.Vector3(cB.x, cB.y, bB.max.z), normal: [0, 0, 1] },
        { name: '−Z', pos: new THREE.Vector3(cB.x, cB.y, bB.min.z - sizeA.z / 2), faceCenter: new THREE.Vector3(cB.x, cB.y, bB.min.z), normal: [0, 0, -1] },
      ];
      for (const f of faces) {
        const d = cA.distanceTo(f.pos);
        if (d < MAX_DIST && (!best || d < best.dist)) {
          best = { kind: `Face ${f.name}`, pos: f.pos, dist: d, targetId: other.id, targetName: other.name, guideFrom: f.faceCenter, guideTo: f.pos };
        }
      }
    } else if (mode === 'edge') {
      const xs = [bB.min.x, bB.max.x];
      const zs = [bB.min.z, bB.max.z];
      for (const x of xs) {
        for (const z of zs) {
          const pos = new THREE.Vector3(x, cB.y, z);
          const d = cA.distanceTo(pos);
          if (d < MAX_DIST + 0.3 && (!best || d < best.dist)) {
            best = { kind: 'Edge Align', pos: new THREE.Vector3(x + Math.sign(x - cB.x) * sizeA.x / 2, cB.y, z), dist: d, targetId: other.id, targetName: other.name, guideFrom: pos, guideTo: cA };
          }
        }
      }
    } else if (mode === 'corner') {
      for (const x of [bB.min.x, bB.max.x]) {
        for (const y of [bB.min.y, bB.max.y]) {
          for (const z of [bB.min.z, bB.max.z]) {
            const corner = new THREE.Vector3(x, y, z);
            const pos = new THREE.Vector3(
              x + Math.sign(x - cB.x || 1) * (sizeA.x / 2),
              Math.max(sizeA.y / 2, y),
              z + Math.sign(z - cB.z || 1) * (sizeA.z / 2)
            );
            const d = cA.distanceTo(pos);
            if (d < MAX_DIST + 0.4 && (!best || d < best.dist)) {
              best = { kind: 'Corner Snap', pos, dist: d, targetId: other.id, targetName: other.name, guideFrom: corner, guideTo: pos };
            }
          }
        }
      }
    }
    void sizeB;
  }
  return best;
}

export function renderAssemblyWorkshop(stage, addViewport, viewports) {
  stage.innerHTML = `
    <div class="lab-header">
      <div>
        <h2>3D Assembly Workshop</h2>
        <p>Build real structures from modular components with <strong>Smart Face/Edge/Corner Snapping</strong>, exploded disassembly, step-by-step inspection, and target <strong>Assembly Challenges</strong>.</p>
      </div>
      <div class="ctrl-row">
        <button class="soft-btn active" id="aw-mode-free">Free Workshop</button>
        <button class="soft-btn" id="aw-mode-chal">Challenge Mode</button>
        <button class="outline-btn small" id="aw-undo">Undo</button>
        <button class="outline-btn small" id="aw-redo">Redo</button>
        <button class="outline-btn small" id="aw-reset">Reset</button>
      </div>
    </div>

    <div class="canvas-card" id="aw-chal-bar" style="display:none">
      <div class="canvas-card-head">
        <strong id="aw-chal-title">Challenge: Classic Archway</strong>
        <div class="ctrl-row">
          ${CHALLENGES.map((c, i) => `<button class="soft-btn aw-chal-btn ${i === 0 ? 'active' : ''}" data-c="${c.id}">${c.name}</button>`).join('')}
        </div>
      </div>
      <div class="aw-chal-grid">
        <div class="canvas-box xs" id="aw-target-vp"></div>
        <div style="padding:12px;display:flex;flex-direction:column;gap:8px;justify-content:center">
          <div style="font-size:13px;font-weight:600" id="aw-chal-hint"></div>
          <div class="stat-strip">
            <div class="stat-box"><span>Match Score</span><strong id="aw-match-pct" style="color:var(--accent)">0%</strong></div>
            <div class="stat-box"><span>Target Parts</span><strong id="aw-target-cnt">3</strong></div>
          </div>
          <div class="feedback-banner info" id="aw-chal-fb">Match the target shape types & positions in the main workspace below!</div>
        </div>
      </div>
    </div>

    <div class="lab-grid">
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="canvas-card">
          <div class="canvas-card-head">
            <strong>Workshop Viewport</strong>
            <span id="aw-summary">3 parts · Connected</span>
          </div>
          <div class="canvas-box" id="aw-vp"></div>
        </div>

        <div class="slider-bar">
          <label for="aw-explode">Exploded View:</label>
          <input type="range" id="aw-explode" min="0" max="2.4" step="0.05" value="0" />
          <strong id="aw-explode-v">0.00</strong>
          <button class="soft-btn" id="aw-disasm-step">Step Disassemble</button>
          <button class="soft-btn" id="aw-asm-all">Assemble All</button>
          <label style="margin-left:auto">Whole Rotate:</label>
          <input type="range" id="aw-whole-rot" min="-180" max="180" step="5" value="0" style="max-width:110px" />
        </div>

        <div class="aw-lib-card">
          <div class="panel-title" style="margin:0 0 8px">Component Library (Click to Add)</div>
          <div class="aw-lib-grid">
            ${Object.entries(PART_DEFS).map(([k, d]) => `
              <button class="aw-part-btn" data-t="${k}" style="color:${d.color}">
                <svg viewBox="0 0 40 40" width="32" height="32">${d.svg}</svg>
                <span>${d.label}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="controls-card">
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Smart Snap Mode</span><strong id="aw-snap-status" style="color:var(--accent)">Face</strong></div>
          <div class="ctrl-row" id="aw-snap-modes">
            ${[['face', 'Face'], ['edge', 'Edge'], ['corner', 'Corner'], ['grid', 'Grid'], ['off', 'Off']].map(([k, l]) =>
              `<button class="soft-btn ${k === 'face' ? 'active' : ''}" data-sm="${k}">${l}</button>`).join('')}
          </div>
          <div id="aw-snap-preview-bar" class="aw-snap-badge" style="display:none">
            <span id="aw-snap-msg">Snap available</span>
            <button class="primary-btn small" id="aw-snap-confirm">Snap &amp; Connect</button>
          </div>
        </div>

        <div class="ctrl-group" id="aw-inspector">
          <div class="ctrl-label"><span>Selected Component</span><strong id="aw-sel-name">None</strong></div>
          <div class="info-list" id="aw-sel-info"></div>
          <div class="ctrl-label" style="margin-top:4px"><span>Move (Step 0.25)</span></div>
          <div class="dir-nudge-grid">
            <div class="dir-nudge-pair"><button class="soft-btn aw-mv" data-ax="x" data-d="-0.25">−X</button><button class="soft-btn aw-mv" data-ax="x" data-d="0.25">+X</button></div>
            <div class="dir-nudge-pair"><button class="soft-btn aw-mv" data-ax="y" data-d="-0.25">−Y</button><button class="soft-btn aw-mv" data-ax="y" data-d="0.25">+Y</button></div>
            <div class="dir-nudge-pair"><button class="soft-btn aw-mv" data-ax="z" data-d="-0.25">−Z</button><button class="soft-btn aw-mv" data-ax="z" data-d="0.25">+Z</button></div>
          </div>
          <div class="ctrl-label" style="margin-top:4px"><span>Rotate (±90° / ±45°)</span></div>
          <div class="ctrl-row">
            <button class="soft-btn aw-rot" data-ax="x" data-d="90">X+90°</button>
            <button class="soft-btn aw-rot" data-ax="y" data-d="45">Y+45°</button>
            <button class="soft-btn aw-rot" data-ax="y" data-d="90">Y+90°</button>
            <button class="soft-btn aw-rot" data-ax="z" data-d="90">Z+90°</button>
          </div>
          <div class="inline-control" style="margin-top:4px">
            <label for="aw-color">Color</label>
            <input type="color" id="aw-color" value="#6366F1" />
            <button class="soft-btn" id="aw-dup" style="margin-left:auto">Duplicate</button>
            <button class="soft-btn" id="aw-del" style="color:var(--danger)">Delete</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label"><span>Assembly Components</span><strong id="aw-cnt">0</strong></div>
          <div id="aw-comp-list" style="display:flex;flex-direction:column;gap:5px;max-height:190px;overflow-y:auto"></div>
        </div>
      </div>
    </div>
  `;

  const vp = addViewport(document.getElementById('aw-vp'), { camPos: [5.4, 4.4, 5.8], shadows: true, grid: true, target: [0, 1.0, 0] });
  const assemblyRoot = new THREE.Group();
  vp.scene.add(assemblyRoot);
  vp.scene.add(new THREE.AxesHelper(2.2));

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.ShadowMaterial({ opacity: 0.16 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  vp.scene.add(ground);

  // Ghost preview + guide line for smart snap
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x10B981, transparent: true, opacity: 0.34, wireframe: false });
  const ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ghostMat);
  ghostMesh.visible = false;
  assemblyRoot.add(ghostMesh);

  const guideLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineDashedMaterial({ color: 0x10B981, dashSize: 0.14, gapSize: 0.08 })
  );
  guideLine.visible = false;
  assemblyRoot.add(guideLine);

  let nextId = 1;
  let parts = [];
  let selectedId = null;
  let snapMode = 'face';
  let currentSnap = null;
  let explodeDist = 0;
  let history = [];
  let hIdx = -1;
  let challengeMode = false;
  let activeChallenge = CHALLENGES[0];
  let targetVp = null;
  let disassembledCount = 0;

  const serialize = () => parts.map((p) => ({
    id: p.id, name: p.name, type: p.type, color: p.color,
    pos: p.basePos.toArray(), rot: [p.rot.x, p.rot.y, p.rot.z],
    visible: p.visible, snappedTo: p.snappedTo || null,
  }));

  const pushHist = () => {
    history = history.slice(0, hIdx + 1);
    history.push(JSON.stringify(serialize()));
    if (history.length > 40) history.shift();
    hIdx = history.length - 1;
  };

  const restoreState = (json) => {
    const arr = JSON.parse(json);
    parts.forEach((p) => assemblyRoot.remove(p.mesh));
    parts = [];
    arr.forEach((d) => {
      const m = makePartMesh(d.type, d.color);
      m.position.set(...d.pos);
      m.rotation.set(d.rot[0] * DEG, d.rot[1] * DEG, d.rot[2] * DEG);
      m.visible = d.visible;
      assemblyRoot.add(m);
      parts.push({
        id: d.id, name: d.name, type: d.type, color: d.color,
        basePos: new THREE.Vector3(...d.pos),
        rot: { x: d.rot[0], y: d.rot[1], z: d.rot[2] },
        visible: d.visible, snappedTo: d.snappedTo, mesh: m,
      });
      nextId = Math.max(nextId, d.id + 1);
    });
    if (!parts.find((p) => p.id === selectedId)) selectedId = parts[0]?.id ?? null;
    applyExplode();
    refreshUI();
  };

  const addPart = (type, pos = null, rot = [0, 0, 0], color = null, record = true) => {
    const def = PART_DEFS[type];
    const col = color || def.color;
    const id = nextId++;
    const mesh = makePartMesh(type, col);
    const p = pos ? new THREE.Vector3(...pos) : new THREE.Vector3((Math.random() - 0.5) * 1.4, def.size[1] / 2, (Math.random() - 0.5) * 1.4);
    mesh.position.copy(p);
    mesh.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
    assemblyRoot.add(mesh);
    const part = { id, name: `${def.label} ${id}`, type, color: col, basePos: p, rot: { x: rot[0], y: rot[1], z: rot[2] }, visible: true, snappedTo: null, mesh };
    parts.push(part);
    selectedId = id;
    if (record) pushHist();
    applyExplode();
    refreshUI();
    return part;
  };

  const loadDefaultStarter = () => {
    parts.forEach((p) => assemblyRoot.remove(p.mesh));
    parts = [];
    nextId = 1;
    explodeDist = 0;
    document.getElementById('aw-explode').value = 0;
    document.getElementById('aw-explode-v').textContent = '0.00';
    addPart('cuboid', [-0.65, 0.8, 0], [0, 0, 90], '#6366F1', false);
    addPart('cuboid', [0.65, 0.8, 0], [0, 0, 90], '#6366F1', false);
    const top = addPart('cuboid', [0, 2.0, 0], [0, 0, 0], '#F59E0B', false);
    top.snappedTo = 'Cuboid 1 & 2';
    parts[0].snappedTo = 'Ground';
    parts[1].snappedTo = 'Ground';
    selectedId = top.id;
    pushHist();
    refreshUI();
  };

  const applyExplode = () => {
    if (!parts.length) return;
    const centroid = new THREE.Vector3();
    parts.forEach((p) => centroid.add(p.basePos));
    centroid.divideScalar(parts.length);

    parts.forEach((p, idx) => {
      const dir = p.basePos.clone().sub(centroid);
      if (dir.lengthSq() < 0.001) dir.set(0, 1, 0);
      else dir.normalize();
      const extraStep = idx >= parts.length - disassembledCount ? 1.5 : 0;
      p.mesh.position.copy(p.basePos).addScaledVector(dir, explodeDist + extraStep);
      p.mesh.rotation.set(p.rot.x * DEG, p.rot.y * DEG, p.rot.z * DEG);
      p.mesh.visible = p.visible;
    });
  };

  const updateSnapPreview = () => {
    const sel = parts.find((p) => p.id === selectedId);
    if (!sel || explodeDist > 0.01) {
      ghostMesh.visible = false; guideLine.visible = false;
      document.getElementById('aw-snap-preview-bar').style.display = 'none';
      currentSnap = null;
      return;
    }
    currentSnap = findSnapCandidate(sel, parts, snapMode);
    if (!currentSnap) {
      ghostMesh.visible = false; guideLine.visible = false;
      document.getElementById('aw-snap-preview-bar').style.display = 'none';
      return;
    }
    ghostMesh.geometry.dispose();
    ghostMesh.geometry = createPartGeometry(sel.type);
    ghostMesh.position.copy(currentSnap.pos);
    ghostMesh.rotation.copy(sel.mesh.rotation);
    ghostMesh.visible = true;

    if (currentSnap.guideFrom && currentSnap.guideTo) {
      guideLine.geometry.setFromPoints([currentSnap.guideFrom, currentSnap.guideTo]);
      guideLine.computeLineDistances();
      guideLine.visible = true;
    } else guideLine.visible = false;

    document.getElementById('aw-snap-preview-bar').style.display = 'flex';
    document.getElementById('aw-snap-msg').textContent = `${currentSnap.kind} → ${currentSnap.targetName}`;
  };

  const scoreChallenge = () => {
    if (!challengeMode || !activeChallenge) return;
    const req = activeChallenge.parts;
    let matched = 0;
    const used = new Set();
    for (const rp of req) {
      let found = false;
      for (let i = 0; i < parts.length; i++) {
        if (used.has(i) || parts[i].type !== rp.type) continue;
        const d = parts[i].basePos.distanceTo(new THREE.Vector3(...rp.pos));
        if (d < 0.75) { used.add(i); found = true; break; }
      }
      if (found) matched++;
    }
    const pct = Math.round((matched / req.length) * 100);
    document.getElementById('aw-match-pct').textContent = `${pct}%`;
    document.getElementById('aw-target-cnt').textContent = req.length;
    const fb = document.getElementById('aw-chal-fb');
    if (pct === 100) {
      fb.className = 'feedback-banner good';
      fb.textContent = `Complete! Your assembly matches "${activeChallenge.name}" (100%).`;
    } else {
      fb.className = 'feedback-banner info';
      fb.textContent = `${matched} of ${req.length} components aligned with the target structure.`;
    }
  };

  const refreshUI = () => {
    // Highlight selected edge lines
    parts.forEach((p) => {
      const e = p.mesh.getObjectByName('__edges__');
      if (e) {
        e.material.color.set(p.id === selectedId ? 0x6366F1 : 0x1E293B);
        e.material.opacity = p.id === selectedId ? 0.95 : 0.25;
      }
    });

    const sel = parts.find((p) => p.id === selectedId);
    document.getElementById('aw-sel-name').textContent = sel ? sel.name : 'None';
    document.getElementById('aw-cnt').textContent = parts.length;
    const snappedCnt = parts.filter((p) => p.snappedTo).length;
    document.getElementById('aw-summary').textContent = `${parts.length} part(s) · ${snappedCnt} connected`;

    if (sel) {
      const box = getWorldBox(sel.mesh).getSize(new THREE.Vector3());
      document.getElementById('aw-color').value = sel.color;
      document.getElementById('aw-sel-info').innerHTML = `
        <div class="info-kv"><span>Dimensions</span><strong>${box.x.toFixed(2)} × ${box.y.toFixed(2)} × ${box.z.toFixed(2)}</strong></div>
        <div class="info-kv"><span>Position</span><strong>(${sel.basePos.x.toFixed(2)}, ${sel.basePos.y.toFixed(2)}, ${sel.basePos.z.toFixed(2)})</strong></div>
        <div class="info-kv"><span>Rotation</span><strong>(${sel.rot.x}°, ${sel.rot.y}°, ${sel.rot.z}°)</strong></div>
        <div class="info-kv"><span>Connection</span><strong>${sel.snappedTo || 'Free'}</strong></div>
      `;
    } else {
      document.getElementById('aw-sel-info').innerHTML = '<div class="mini-hint">Click any component in the scene to inspect or snap it.</div>';
    }

    document.getElementById('aw-comp-list').innerHTML = parts.map((p) => `
      <div class="comp-row ${p.id === selectedId ? 'selected' : ''}">
        <div class="comp-left" data-id="${p.id}">
          <span class="comp-dot" style="background:${p.color}"></span>
          <span>${p.name}</span>
        </div>
        <button class="soft-btn" style="padding:2px 7px;font-size:10.5px" data-vis="${p.id}">${p.visible ? 'Hide' : 'Show'}</button>
      </div>
    `).join('');

    stage.querySelectorAll('#aw-comp-list .comp-left').forEach((el) => el.addEventListener('click', () => {
      selectedId = parseInt(el.dataset.id, 10);
      refreshUI();
    }));
    stage.querySelectorAll('#aw-comp-list [data-vis]').forEach((btn) => btn.addEventListener('click', () => {
      const p = parts.find((x) => x.id === parseInt(btn.dataset.vis, 10));
      if (p) { p.visible = !p.visible; p.mesh.visible = p.visible; refreshUI(); }
    }));

    updateSnapPreview();
    scoreChallenge();
  };

  // Raycast click to pick part in viewport
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };
  vp.renderer.domElement.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
  vp.renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
    const r = vp.renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, vp.camera);
    const hits = raycaster.intersectObjects(parts.filter((p) => p.visible).map((p) => p.mesh), false);
    if (hits.length) {
      const hit = parts.find((p) => p.mesh === hits[0].object);
      if (hit) { selectedId = hit.id; refreshUI(); }
    }
  });

  // Challenge target viewport builder
  const renderChallengeTarget = () => {
    if (!targetVp) targetVp = addViewport(document.getElementById('aw-target-vp'), { camPos: [4.2, 3.3, 4.5], grid: true, target: [0, 1.1, 0] });
    while (targetVp.scene.children.length > 0) targetVp.scene.remove(targetVp.scene.children[0]);
    targetVp.scene.add(new THREE.AmbientLight(0xFFFFFF, 0.72));
    const dl = new THREE.DirectionalLight(0xFFFFFF, 1.2); dl.position.set(6, 10, 8); targetVp.scene.add(dl);
    targetVp.scene.add(new THREE.GridHelper(6, 6, 0xCBD5E1, 0xE2E8F0));
    activeChallenge.parts.forEach((rp) => {
      const m = makePartMesh(rp.type, rp.color);
      m.position.set(...rp.pos);
      m.rotation.set(rp.rot[0] * DEG, rp.rot[1] * DEG, rp.rot[2] * DEG);
      targetVp.scene.add(m);
    });
    document.getElementById('aw-chal-title').textContent = `Challenge: ${activeChallenge.name}`;
    document.getElementById('aw-chal-hint').textContent = activeChallenge.hint;
    scoreChallenge();
  };

  // Wire controls
  stage.querySelectorAll('.aw-part-btn').forEach((b) => b.addEventListener('click', () => addPart(b.dataset.t)));
  stage.querySelectorAll('#aw-snap-modes .soft-btn').forEach((b) => b.addEventListener('click', () => {
    stage.querySelectorAll('#aw-snap-modes .soft-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    snapMode = b.dataset.sm;
    document.getElementById('aw-snap-status').textContent = b.textContent;
    updateSnapPreview();
  }));
  document.getElementById('aw-snap-confirm').addEventListener('click', () => {
    const sel = parts.find((p) => p.id === selectedId);
    if (!sel || !currentSnap) return;
    sel.basePos.copy(currentSnap.pos);
    sel.snappedTo = currentSnap.targetName;
    pushHist();
    applyExplode();
    refreshUI();
  });

  stage.querySelectorAll('.aw-mv').forEach((b) => b.addEventListener('click', () => {
    const sel = parts.find((p) => p.id === selectedId);
    if (!sel) return;
    const ax = b.dataset.ax;
    const d = parseFloat(b.dataset.d);
    sel.basePos[ax] = +(sel.basePos[ax] + d).toFixed(2);
    sel.snappedTo = null;
    pushHist();
    applyExplode();
    refreshUI();
  }));

  stage.querySelectorAll('.aw-rot').forEach((b) => b.addEventListener('click', () => {
    const sel = parts.find((p) => p.id === selectedId);
    if (!sel) return;
    const ax = b.dataset.ax;
    sel.rot[ax] = (sel.rot[ax] + parseInt(b.dataset.d, 10)) % 360;
    pushHist();
    applyExplode();
    refreshUI();
  }));

  document.getElementById('aw-color').addEventListener('input', (e) => {
    const sel = parts.find((p) => p.id === selectedId);
    if (!sel) return;
    sel.color = e.target.value;
    sel.mesh.material.color.set(sel.color);
    refreshUI();
  });
  document.getElementById('aw-dup').addEventListener('click', () => {
    const sel = parts.find((p) => p.id === selectedId);
    if (!sel) return;
    addPart(sel.type, [sel.basePos.x + 1.1, sel.basePos.y, sel.basePos.z], [sel.rot.x, sel.rot.y, sel.rot.z], sel.color);
  });
  document.getElementById('aw-del').addEventListener('click', () => {
    const idx = parts.findIndex((p) => p.id === selectedId);
    if (idx < 0) return;
    assemblyRoot.remove(parts[idx].mesh);
    parts.splice(idx, 1);
    selectedId = parts[0]?.id ?? null;
    pushHist();
    applyExplode();
    refreshUI();
  });

  document.getElementById('aw-explode').addEventListener('input', (e) => {
    explodeDist = parseFloat(e.target.value);
    document.getElementById('aw-explode-v').textContent = explodeDist.toFixed(2);
    applyExplode();
    updateSnapPreview();
  });
  document.getElementById('aw-disasm-step').addEventListener('click', () => {
    disassembledCount = Math.min(parts.length, disassembledCount + 1);
    applyExplode();
  });
  document.getElementById('aw-asm-all').addEventListener('click', () => {
    disassembledCount = 0;
    explodeDist = 0;
    document.getElementById('aw-explode').value = 0;
    document.getElementById('aw-explode-v').textContent = '0.00';
    applyExplode();
    updateSnapPreview();
  });
  document.getElementById('aw-whole-rot').addEventListener('input', (e) => {
    assemblyRoot.rotation.y = parseInt(e.target.value, 10) * DEG;
  });

  document.getElementById('aw-undo').addEventListener('click', () => {
    if (hIdx > 0) { hIdx--; restoreState(history[hIdx]); }
  });
  document.getElementById('aw-redo').addEventListener('click', () => {
    if (hIdx < history.length - 1) { hIdx++; restoreState(history[hIdx]); }
  });
  document.getElementById('aw-reset').addEventListener('click', () => {
    disassembledCount = 0;
    assemblyRoot.rotation.y = 0;
    document.getElementById('aw-whole-rot').value = 0;
    loadDefaultStarter();
  });

  document.getElementById('aw-mode-free').addEventListener('click', () => {
    challengeMode = false;
    document.getElementById('aw-mode-free').classList.add('active');
    document.getElementById('aw-mode-chal').classList.remove('active');
    document.getElementById('aw-chal-bar').style.display = 'none';
  });
  document.getElementById('aw-mode-chal').addEventListener('click', () => {
    challengeMode = true;
    document.getElementById('aw-mode-chal').classList.add('active');
    document.getElementById('aw-mode-free').classList.remove('active');
    document.getElementById('aw-chal-bar').style.display = 'flex';
    renderChallengeTarget();
  });
  stage.querySelectorAll('.aw-chal-btn').forEach((b) => b.addEventListener('click', () => {
    stage.querySelectorAll('.aw-chal-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    activeChallenge = CHALLENGES.find((c) => c.id === b.dataset.c) || CHALLENGES[0];
    renderChallengeTarget();
  }));

  loadDefaultStarter();
}
