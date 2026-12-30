/* ShapeLab 3D — Interactive 3D Dice Board (Dice Rolling Questions + Multi-Dice Tabletop) */
import * as THREE from 'three';
import { makeFaceTexture } from './mini-viewport.js';
import { renderDiceRollingMode } from './dice-roller.js';

const DEG = Math.PI / 180;

// Standard right-handed die local face normals (+X,+Y,+Z,-X,-Y,-Z) mapped to BoxGeometry material indices
// BoxGeometry face order: 0:+X(Right), 1:-X(Left), 2:+Y(Top), 3:-Y(Bottom), 4:+Z(Front), 5:-Z(Back)
// Opposite pairs sum to 7: 1↔6, 2↔5, 3↔4
const DEFAULT_LABELS = ['3', '4', '1', '6', '2', '5'];
const LOCAL_NORMALS = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];

const WORLD_DIRS = [
  { key: 'top', label: 'Top (+Y)', vec: new THREE.Vector3(0, 1, 0) },
  { key: 'bottom', label: 'Bottom (−Y)', vec: new THREE.Vector3(0, -1, 0) },
  { key: 'front', label: 'Front (+Z)', vec: new THREE.Vector3(0, 0, 1) },
  { key: 'back', label: 'Back (−Z)', vec: new THREE.Vector3(0, 0, -1) },
  { key: 'right', label: 'Right (+X)', vec: new THREE.Vector3(1, 0, 0) },
  { key: 'left', label: 'Left (−X)', vec: new THREE.Vector3(-1, 0, 0) },
];

const OPPOSITE_MAP = { top: 'bottom', bottom: 'top', front: 'back', back: 'front', right: 'left', left: 'right' };

const DICE_PRESETS = {
  pips: { name: 'Standard Pips (1–6)', labels: ['3', '4', '1', '6', '2', '5'], usePips: true, bg: '#FFFFFF', fg: '#0F172A' },
  nums: { name: 'Numbers (1–6)', labels: ['3', '4', '1', '6', '2', '5'], usePips: false, bg: '#FFFFFF', fg: '#1E293B' },
  letters: { name: 'Letters (A–F)', labels: ['C', 'D', 'A', 'F', 'B', 'E'], usePips: false, bg: '#EEF2FF', fg: '#4338CA' },
  colors: { name: 'Symbols (★ ▲ ● ■ ◆ ♥)', labels: ['●', '■', '★', '♥', '▲', '◆'], usePips: false, bg: '#FFFBEB', fg: '#B45309' },
};

function makeDieMaterials(die) {
  const preset = DICE_PRESETS[die.style] || DICE_PRESETS.pips;
  const labels = die.labels || preset.labels;
  return labels.map((lbl, idx) => {
    const pip = die.style === 'pips' && /^[1-6]$/.test(lbl) ? parseInt(lbl, 10) : 0;
    const isPipOne = pip === 1;
    const tex = makeFaceTexture(lbl, die.bg || preset.bg, isPipOne ? '#DC2626' : preset.fg, pip);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.04 });
    mat.userData.faceIdx = idx;
    return mat;
  });
}

function createDieMesh(die) {
  const geo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
  const mats = makeDieMaterials(die);
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(die.x, 0.46, die.z);
  mesh.quaternion.fromArray(die.quat);

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: 0x1E293B, transparent: true, opacity: 0.45 })
  );
  outline.name = '__outline__';
  mesh.add(outline);

  return mesh;
}

function createSelectionRing() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.72, 28),
    new THREE.MeshBasicMaterial({ color: 0x6366F1, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.018;
  ring.visible = false;
  return ring;
}

function readFaces(die) {
  const q = new THREE.Quaternion().fromArray(die.quat);
  const out = {};
  WORLD_DIRS.forEach(({ key, vec }) => {
    let bestIdx = 0;
    let bestDot = -2;
    LOCAL_NORMALS.forEach((n, i) => {
      const wn = n.clone().applyQuaternion(q);
      const d = wn.dot(vec);
      if (d > bestDot) { bestDot = d; bestIdx = i; }
    });
    out[key] = die.labels[bestIdx];
  });
  return out;
}

function snapQuatOrthogonal(q) {
  // Snap each local basis axis to nearest signed world cardinal axis so cube state never drifts
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const ex = new THREE.Vector3().setFromMatrixColumn(m, 0);
  const ey = new THREE.Vector3().setFromMatrixColumn(m, 1);
  const snapAxis = (v) => {
    const ax = Math.abs(v.x), ay = Math.abs(v.y), az = Math.abs(v.z);
    if (ax >= ay && ax >= az) return new THREE.Vector3(Math.sign(v.x) || 1, 0, 0);
    if (ay >= ax && ay >= az) return new THREE.Vector3(0, Math.sign(v.y) || 1, 0);
    return new THREE.Vector3(0, 0, Math.sign(v.z) || 1);
  };
  const sx = snapAxis(ex);
  let sy = snapAxis(ey);
  if (Math.abs(sx.dot(sy)) > 0.5) sy = new THREE.Vector3(0, 1, 0);
  const sz = new THREE.Vector3().crossVectors(sx, sy).normalize();
  const cleanM = new THREE.Matrix4().makeBasis(sx, sy, sz);
  return new THREE.Quaternion().setFromRotationMatrix(cleanM).normalize();
}

function randomOrthoQuat() {
  const q = new THREE.Quaternion();
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  for (let i = 0; i < 6; i++) {
    const a = axes[Math.floor(Math.random() * 3)];
    const k = Math.floor(Math.random() * 4);
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(a, k * (Math.PI / 2)));
  }
  return snapQuatOrthogonal(q);
}

function getVisibleFacesFromCamera(die, camPos) {
  const q = new THREE.Quaternion().fromArray(die.quat);
  const toCam = camPos.clone().sub(new THREE.Vector3(die.x, 0.46, die.z)).normalize();
  const visible = [];
  WORLD_DIRS.forEach(({ key, label, vec }) => {
    if (vec.dot(toCam) > 0.08) {
      visible.push({ key, label, val: readFaces(die)[key] });
    }
  });
  return visible;
}

export function renderDiceBoard(stage, addViewport, initialMode = 'rolling') {
  stage.innerHTML = `
    <div class="lab-header">
      <div>
        <h2>3D Dice Board</h2>
        <p>Switch between <strong>Dice Rolling Questions</strong> (UCEED edge-pivot path simulator) and the <strong>Multi-Dice Tabletop</strong> sandbox.</p>
      </div>
      <div class="seg-row">
        <button class="seg-btn ${initialMode === 'rolling' ? 'active' : ''}" id="db-mode-rolling">Dice Rolling Questions</button>
        <button class="seg-btn ${initialMode === 'tabletop' ? 'active' : ''}" id="db-mode-tabletop">Multi-Dice Tabletop</button>
      </div>
    </div>
    <div id="db-mode-body"></div>
  `;
  const bodyEl = document.getElementById('db-mode-body');
  const mount = (mode) => {
    document.getElementById('db-mode-rolling').classList.toggle('active', mode === 'rolling');
    document.getElementById('db-mode-tabletop').classList.toggle('active', mode === 'tabletop');
    if (mode === 'rolling') renderDiceRollingMode(bodyEl, addViewport);
    else renderMultiDiceTabletop(bodyEl, addViewport);
  };
  document.getElementById('db-mode-rolling').addEventListener('click', () => mount('rolling'));
  document.getElementById('db-mode-tabletop').addEventListener('click', () => mount('tabletop'));
  mount(initialMode);
}

function renderMultiDiceTabletop(stage, addViewport) {
  stage.innerHTML = `
    <div class="lab-header" style="margin-bottom:8px">
      <div>
        <h3 style="font-size:15px">Multi-Dice Tabletop</h3>
        <p style="font-size:12px">Place, move, rotate, and roll multiple 3D dice. Every turn tracks exact mathematical orientation of all 6 faces.</p>
      </div>
      <div class="ctrl-row">
        <button class="primary-btn small" id="db-roll-all">Roll All Dice</button>
        <button class="outline-btn small" id="db-undo">Undo</button>
        <button class="outline-btn small" id="db-redo">Redo</button>
        <button class="outline-btn small" id="db-reset">Reset Board</button>
      </div>
    </div>

    <div class="ctrl-row" style="justify-content:space-between">
      <div class="ctrl-row">
        <button class="soft-btn" id="db-add-pips">+ Standard Die</button>
        <button class="soft-btn" id="db-add-letters">+ Letter Die (A–F)</button>
        <button class="soft-btn" id="db-add-colors">+ Symbol Die</button>
        <button class="soft-btn" id="db-dup">Duplicate</button>
        <button class="soft-btn danger" id="db-del">Remove</button>
      </div>
      <div class="ctrl-row">
        <span class="mini-hint" style="margin:0;font-weight:600">View:</span>
        <button class="soft-btn db-cam" data-v="iso">Iso</button>
        <button class="soft-btn db-cam" data-v="top">Top</button>
        <button class="soft-btn db-cam" data-v="side">Side</button>
        <button class="soft-btn db-cam" data-v="front">Front</button>
      </div>
    </div>

    <div class="lab-grid">
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="canvas-card">
          <div class="canvas-card-head">
            <strong>Interactive Tabletop</strong>
            <span id="db-totals">2 dice · Top sum: 2 · Visible sum: —</span>
          </div>
          <div class="canvas-box" id="db-vp"></div>
        </div>

        <div class="slider-bar">
          <label for="db-size">Board Size:</label>
          <select id="db-size" class="select-input" style="width:auto;padding:4px 8px">
            <option value="4">4 × 4</option>
            <option value="6" selected>6 × 6</option>
            <option value="8">8 × 8</option>
            <option value="10">10 × 10</option>
          </select>
          <label class="toggle-item"><input type="checkbox" id="db-grid" checked /> Grid</label>
          <label class="toggle-item"><input type="checkbox" id="db-snap" checked /> Snap to Grid</label>
          <label for="db-rot-step" style="margin-left:auto">Turn Step:</label>
          <select id="db-rot-step" class="select-input" style="width:auto;padding:4px 8px">
            <option value="90" selected>90°</option>
            <option value="180">180°</option>
            <option value="270">270°</option>
          </select>
        </div>

        <div class="canvas-card">
          <div class="canvas-card-head">
            <strong>Multiple Dice Challenges</strong>
            <div class="ctrl-row" id="db-chal-tabs">
              <button class="soft-btn active" data-ch="rot">Rotation Seq.</button>
              <button class="soft-btn" data-ch="opp">Opposite</button>
              <button class="soft-btn" data-ch="match">Match Dice</button>
              <button class="soft-btn" data-ch="sum">Visible Total</button>
              <button class="soft-btn" data-ch="recreate">Recreate</button>
            </div>
          </div>
          <div style="padding:12px;display:flex;flex-direction:column;gap:8px">
            <div id="db-chal-prompt" style="font-size:13px;font-weight:600;color:var(--text)"></div>
            <div class="ctrl-row" id="db-chal-opts"></div>
            <div class="feedback-banner info" id="db-chal-fb">Pick a challenge above and test your spatial reasoning directly on the dice board!</div>
          </div>
        </div>
      </div>

      <div class="controls-card">
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Selected Die</span><strong id="db-sel-lbl">Die 1</strong></div>
          <div class="ctrl-row" id="db-dice-chips"></div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label"><span>Rotate Die (Exact Animated Turn)</span></div>
          <div class="dir-nudge-grid">
            <div class="dir-nudge-pair"><button class="soft-btn db-rot" data-ax="x" data-dir="1">X+</button><button class="soft-btn db-rot" data-ax="x" data-dir="-1">X−</button></div>
            <div class="dir-nudge-pair"><button class="soft-btn db-rot" data-ax="y" data-dir="1">Y CW</button><button class="soft-btn db-rot" data-ax="y" data-dir="-1">Y CCW</button></div>
            <div class="dir-nudge-pair"><button class="soft-btn db-rot" data-ax="z" data-dir="1">Z+</button><button class="soft-btn db-rot" data-ax="z" data-dir="-1">Z−</button></div>
          </div>
          <div class="ctrl-row" style="margin-top:4px">
            <button class="primary-btn small" id="db-roll-one">Roll Selected</button>
            <button class="outline-btn small" id="db-reset-one">Reset Orientation</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label"><span>Move on Board</span><strong id="db-pos-lbl">(0, 0)</strong></div>
          <div class="dir-nudge-grid">
            <div class="dir-nudge-pair"><button class="soft-btn db-mv" data-ax="x" data-d="-1">← X</button><button class="soft-btn db-mv" data-ax="x" data-d="1">X →</button></div>
            <div class="dir-nudge-pair"><button class="soft-btn db-mv" data-ax="z" data-d="-1">↑ Back</button><button class="soft-btn db-mv" data-ax="z" data-d="1">Front ↓</button></div>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label"><span>6-Face Orientation Analysis</span></div>
          <div class="face-chip-grid" id="db-face-analysis"></div>
          <div class="feedback-banner info" id="db-face-rel" style="margin-top:4px;font-size:11.5px">Click any face above to highlight its opposite &amp; adjacent faces.</div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label"><span>Custom Face Labels (R, L, Top, Bot, F, B)</span></div>
          <div class="ctrl-row">
            <input type="text" id="db-custom-lbls" class="select-input" value="3,4,1,6,2,5" style="flex:1;padding:5px 8px;font-size:12px" />
            <button class="soft-btn" id="db-apply-lbls">Apply</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const vp = addViewport(document.getElementById('db-vp'), { camPos: [5.4, 5.2, 5.8], shadows: true, target: [0, 0.3, 0] });
  vp.scene.add(new THREE.AxesHelper(2.0));
  const selRing = createSelectionRing();
  vp.scene.add(selRing);

  let boardSize = 6;
  let boardGroup = new THREE.Group();
  vp.scene.add(boardGroup);
  let gridHelper = null;

  const rebuildBoard = () => {
    while (boardGroup.children.length > 0) boardGroup.remove(boardGroup.children[0]);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(boardSize + 0.6, 0.18, boardSize + 0.6),
      new THREE.MeshStandardMaterial({ color: 0xE2D3C1, roughness: 0.85 })
    );
    top.position.y = -0.09;
    top.receiveShadow = true;
    boardGroup.add(top);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(boardSize + 1.0, 0.14, boardSize + 1.0),
      new THREE.MeshStandardMaterial({ color: 0x78350F, roughness: 0.75 })
    );
    frame.position.y = -0.14;
    boardGroup.add(frame);

    gridHelper = new THREE.GridHelper(boardSize, boardSize, 0x94A3B8, 0xCBD5E1);
    gridHelper.position.y = 0.008;
    gridHelper.visible = document.getElementById('db-grid').checked;
    boardGroup.add(gridHelper);
  };
  rebuildBoard();

  let nextId = 1;
  let dice = [];
  let meshes = new Map();
  let selectedId = null;
  let inspectFaceKey = 'top';
  let history = [];
  let hIdx = -1;
  let activeChallenge = 'rot';
  let anims = [];

  const serialize = () => dice.map((d) => ({ ...d, labels: [...d.labels], quat: [...d.quat] }));
  const pushHistory = () => {
    history = history.slice(0, hIdx + 1);
    history.push(JSON.stringify(serialize()));
    if (history.length > 40) history.shift();
    hIdx = history.length - 1;
  };

  const syncMeshes = () => {
    for (const [, m] of meshes) { vp.scene.remove(m); m.geometry.dispose(); }
    meshes.clear();
    dice.forEach((d) => {
      const m = createDieMesh(d);
      m.userData.dieId = d.id;
      vp.scene.add(m);
      meshes.set(d.id, m);
    });
  };

  const restoreHistory = (json) => {
    dice = JSON.parse(json);
    if (!dice.find((d) => d.id === selectedId)) selectedId = dice[0]?.id ?? null;
    syncMeshes();
    refreshUI();
  };

  const addDie = (style = 'pips', pos = null, record = true) => {
    const preset = DICE_PRESETS[style] || DICE_PRESETS.pips;
    const id = nextId++;
    const x = pos ? pos[0] : (dice.length % 2 === 0 ? -1 : 1) * Math.min(2, Math.floor(dice.length / 2) + 1);
    const z = pos ? pos[1] : 0;
    const d = { id, name: `Die ${id}`, style, labels: [...preset.labels], x, z, quat: [0, 0, 0, 1] };
    dice.push(d);
    selectedId = id;
    const m = createDieMesh(d);
    m.userData.dieId = id;
    vp.scene.add(m);
    meshes.set(id, m);
    if (record) pushHistory();
    refreshUI();
  };

  const loadStarter = () => {
    dice = []; nextId = 1; anims = [];
    addDie('pips', [-1, 0], false);
    addDie('pips', [1, 0], false);
    // Give second die an interesting valid rotation
    const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    dice[1].quat = q2.toArray();
    selectedId = dice[0].id;
    syncMeshes();
    pushHistory();
    refreshUI();
  };

  const animateDieQuat = (die, targetQuat, duration = 260, spins = 0) => {
    const mesh = meshes.get(die.id);
    if (!mesh) return;
    const startQ = mesh.quaternion.clone();
    const endQ = snapQuatOrthogonal(targetQuat);
    const t0 = performance.now();
    const spinAxis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    anims = anims.filter((a) => a.id !== die.id);
    anims.push({ id: die.id, startQ, endQ, t0, duration, spins, spinAxis, die });
  };

  vp.setOnFrame(() => {
    const now = performance.now();
    if (anims.length) {
      for (let i = anims.length - 1; i >= 0; i--) {
        const a = anims[i];
        const t = Math.min(1, (now - a.t0) / a.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        const mesh = meshes.get(a.id);
        if (!mesh) { anims.splice(i, 1); continue; }
        if (t < 1) {
          mesh.quaternion.copy(a.startQ).slerp(a.endQ, ease);
          if (a.spins > 0) {
            const extraAngle = (1 - ease) * a.spins * Math.PI * 2;
            mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(a.spinAxis, extraAngle));
            mesh.position.y = 0.46 + Math.sin(t * Math.PI) * 1.1;
          }
        } else {
          mesh.quaternion.copy(a.endQ);
          mesh.position.y = 0.46;
          a.die.quat = a.endQ.toArray();
          anims.splice(i, 1);
          pushHistory();
          refreshUI();
        }
      }
    }
    updateTotals();
  });

  const rotateDie = (die, axis, dir) => {
    const deg = parseInt(document.getElementById('db-rot-step').value, 10) || 90;
    const vec = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    const curQ = new THREE.Quaternion().fromArray(die.quat);
    const delta = new THREE.Quaternion().setFromAxisAngle(vec, dir * deg * DEG);
    const targetQ = snapQuatOrthogonal(curQ.premultiply(delta));
    die.quat = targetQ.toArray();
    animateDieQuat(die, targetQ, 220, 0);
    refreshUI();
  };

  const rollDie = (die) => {
    const targetQ = randomOrthoQuat();
    die.quat = targetQ.toArray();
    animateDieQuat(die, targetQ, 560, 2);
  };

  const updateTotals = () => {
    const lbl = document.getElementById('db-totals');
    if (!lbl) return;
    let topSum = 0;
    let visSum = 0;
    let numeric = true;
    dice.forEach((d) => {
      const f = readFaces(d);
      const tv = parseInt(f.top, 10);
      if (!Number.isNaN(tv)) topSum += tv; else numeric = false;
      getVisibleFacesFromCamera(d, vp.camera.position).forEach((vf) => {
        const vv = parseInt(vf.val, 10);
        if (!Number.isNaN(vv)) visSum += vv;
      });
    });
    lbl.textContent = numeric
      ? `${dice.length} dice · Top sum: ${topSum} · Camera-visible sum: ${visSum}`
      : `${dice.length} dice · Mixed/custom labels`;
  };

  const refreshUI = () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (sel) {
      selRing.visible = true;
      selRing.position.set(sel.x, 0.018, sel.z);
    } else {
      selRing.visible = false;
    }

    const chips = document.getElementById('db-dice-chips');
    chips.innerHTML = dice.map((d) => `<button class="soft-btn ${d.id === selectedId ? 'active' : ''}" data-pick="${d.id}">${d.name}</button>`).join('');
    chips.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      selectedId = parseInt(b.dataset.pick, 10);
      refreshUI();
    }));

    document.getElementById('db-sel-lbl').textContent = sel ? sel.name : 'None';
    if (sel) {
      document.getElementById('db-pos-lbl').textContent = `(${sel.x.toFixed(1)}, ${sel.z.toFixed(1)})`;
      document.getElementById('db-custom-lbls').value = sel.labels.join(',');
      const f = readFaces(sel);
      const oppKey = OPPOSITE_MAP[inspectFaceKey];
      document.getElementById('db-face-analysis').innerHTML = WORLD_DIRS.map(({ key, label }) => {
        const cls = key === inspectFaceKey ? 'active' : key === oppKey ? 'opposite' : '';
        return `<div class="face-chip ${cls}" data-fk="${key}"><div style="font-size:10px;opacity:0.75">${label.split(' ')[0]}</div><div style="font-size:17px">${f[key]}</div></div>`;
      }).join('');
      document.querySelectorAll('#db-face-analysis .face-chip').forEach((el) => el.addEventListener('click', () => {
        inspectFaceKey = el.dataset.fk;
        refreshUI();
      }));
      const adj = WORLD_DIRS.filter((w) => w.key !== inspectFaceKey && w.key !== oppKey).map((w) => f[w.key]).join(', ');
      document.getElementById('db-face-rel').innerHTML = `<strong>${inspectFaceKey.toUpperCase()} (${f[inspectFaceKey]})</strong> ↔ Opposite: <strong>${oppKey.toUpperCase()} (${f[oppKey]})</strong> · Adjacent: <strong>${adj}</strong>`;
    } else {
      document.getElementById('db-face-analysis').innerHTML = '';
    }
    updateTotals();
    if (activeChallenge === 'recreate') checkRecreate();
  };

  /* ---------- Multiple Dice Challenges ---------- */
  let challengeAnswer = null;
  let recreateTarget = null;

  const checkRecreate = () => {
    if (!recreateTarget) return;
    const sel = dice.find((d) => d.id === selectedId);
    if (!sel) return;
    const f = readFaces(sel);
    const fb = document.getElementById('db-chal-fb');
    if (f.top === recreateTarget.top && f.front === recreateTarget.front) {
      fb.className = 'feedback-banner good';
      fb.textContent = `Matched! Top is ${f.top} and Front is ${f.front} — exact orientation achieved!`;
    }
  };

  const loadChallenge = (kind) => {
    activeChallenge = kind;
    const promptEl = document.getElementById('db-chal-prompt');
    const optsEl = document.getElementById('db-chal-opts');
    const fbEl = document.getElementById('db-chal-fb');
    optsEl.innerHTML = '';
    fbEl.className = 'feedback-banner info';

    const sel = dice.find((d) => d.id === selectedId) || dice[0];
    if (!sel) { promptEl.textContent = 'Add a die first!'; return; }
    const f = readFaces(sel);

    const makeOpts = (arr, correctVal, explain) => {
      challengeAnswer = correctVal;
      arr.forEach((opt) => {
        const btn = document.createElement('button');
        btn.className = 'opt-text-btn';
        btn.style.padding = '7px 14px';
        btn.textContent = opt;
        btn.addEventListener('click', () => {
          optsEl.querySelectorAll('button').forEach((x) => x.classList.remove('correct', 'wrong'));
          if (String(opt) === String(challengeAnswer)) {
            btn.classList.add('correct');
            fbEl.className = 'feedback-banner good';
            fbEl.textContent = `Correct! ${explain}`;
          } else {
            btn.classList.add('wrong');
            fbEl.className = 'feedback-banner bad';
            fbEl.textContent = `Not quite — try rotating the die on the board to verify!`;
          }
        });
        optsEl.appendChild(btn);
      });
    };

    if (kind === 'rot') {
      promptEl.textContent = `${sel.name} starts with Top=${f.top}, Front=${f.front}, Back=${f.back}. If rotated +90° around X (clicking X+), which face moves onto the Top?`;
      const ans = f.back;
      const pool = [...new Set(sel.labels)];
      makeOpts(pool, ans, `By the right-hand rule, X+ rotates Back (${f.back}) up onto Top while Front (${f.front}) tilts downward.`);
      fbEl.textContent = 'Tip: Click X+ on the selected die to verify your answer in 3D!';
    } else if (kind === 'opp') {
      promptEl.textContent = `On ${sel.name}, which face is directly opposite to Top (${f.top})?`;
      makeOpts([...new Set(sel.labels)], f.bottom, `Opposite faces are 180° apart: ${f.top} ↔ ${f.bottom}.`);
      fbEl.textContent = 'Click any face in the 6-Face Analysis panel to confirm.';
    } else if (kind === 'match') {
      if (dice.length < 2) {
        promptEl.textContent = 'Add at least 2 dice to compare their orientations!';
        return;
      }
      const f1 = readFaces(dice[0]);
      const f2 = readFaces(dice[1]);
      const same = Object.keys(f1).every((k) => f1[k] === f2[k]);
      promptEl.textContent = `Do ${dice[0].name} and ${dice[1].name} currently share the EXACT same 3D orientation (all 6 faces aligned)?`;
      makeOpts(['Yes, identical', 'No, different'], same ? 'Yes, identical' : 'No, different',
        same ? 'All 6 faces match direction-for-direction!' : `Die 1 Top=${f1.top}/Front=${f1.front}, Die 2 Top=${f2.top}/Front=${f2.front}.`);
      fbEl.textContent = 'Orbit around the board or check the 6-Face Analysis for each die.';
    } else if (kind === 'sum') {
      let visSum = 0;
      dice.forEach((d) => getVisibleFacesFromCamera(d, vp.camera.position).forEach((vf) => {
        const vv = parseInt(vf.val, 10);
        if (!Number.isNaN(vv)) visSum += vv;
      }));
      promptEl.textContent = `From the CURRENT camera angle, what is the total sum of all visible faces across all ${dice.length} dice?`;
      const choices = [...new Set([visSum, visSum + 1, Math.max(1, visSum - 2), visSum + 3])].sort((a, b) => a - b);
      makeOpts(choices, visSum, `The faces pointing toward the camera add up to ${visSum}.`);
      fbEl.textContent = 'Rotate the camera to see how visible faces change!';
    } else if (kind === 'recreate') {
      const targetQ = randomOrthoQuat();
      const tf = readFaces({ ...sel, quat: targetQ.toArray() });
      recreateTarget = { top: tf.top, front: tf.front };
      promptEl.textContent = `Rotate ${sel.name} until its TOP face is "${tf.top}" AND its FRONT face is "${tf.front}"!`;
      fbEl.textContent = `Target: Top=${tf.top}, Front=${tf.front}. Use the X / Y / Z turn buttons.`;
    }
  };

  // Raycast click to select die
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
    const hits = raycaster.intersectObjects([...meshes.values()], false);
    if (hits.length) {
      selectedId = hits[0].object.userData.dieId;
      refreshUI();
    }
  });

  // Wire controls
  document.getElementById('db-add-pips').addEventListener('click', () => addDie('pips'));
  document.getElementById('db-add-letters').addEventListener('click', () => addDie('letters'));
  document.getElementById('db-add-colors').addEventListener('click', () => addDie('colors'));
  document.getElementById('db-dup').addEventListener('click', () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (!sel) return;
    const id = nextId++;
    const copy = { ...sel, id, name: `Die ${id}`, x: Math.min(boardSize / 2 - 0.6, sel.x + 1.1), z: sel.z, quat: [...sel.quat], labels: [...sel.labels] };
    dice.push(copy);
    selectedId = id;
    syncMeshes();
    pushHistory();
    refreshUI();
  });
  document.getElementById('db-del').addEventListener('click', () => {
    if (dice.length <= 1) return;
    dice = dice.filter((d) => d.id !== selectedId);
    selectedId = dice[0]?.id ?? null;
    syncMeshes();
    pushHistory();
    refreshUI();
  });

  stage.querySelectorAll('.db-rot').forEach((b) => b.addEventListener('click', () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (sel) rotateDie(sel, b.dataset.ax, parseInt(b.dataset.dir, 10));
  }));
  stage.querySelectorAll('.db-mv').forEach((b) => b.addEventListener('click', () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (!sel) return;
    const snap = document.getElementById('db-snap').checked;
    const step = snap ? 1.0 : 0.4;
    const lim = boardSize / 2 - 0.5;
    sel[b.dataset.ax] = Math.max(-lim, Math.min(lim, sel[b.dataset.ax] + parseFloat(b.dataset.d) * step));
    const m = meshes.get(sel.id);
    if (m) m.position.set(sel.x, 0.46, sel.z);
    pushHistory();
    refreshUI();
  }));

  document.getElementById('db-roll-one').addEventListener('click', () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (sel) rollDie(sel);
  });
  document.getElementById('db-roll-all').addEventListener('click', () => dice.forEach((d) => rollDie(d)));
  document.getElementById('db-reset-one').addEventListener('click', () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (!sel) return;
    sel.quat = [0, 0, 0, 1];
    animateDieQuat(sel, new THREE.Quaternion(0, 0, 0, 1), 220, 0);
    refreshUI();
  });

  document.getElementById('db-size').addEventListener('change', (e) => {
    boardSize = parseInt(e.target.value, 10);
    rebuildBoard();
  });
  document.getElementById('db-grid').addEventListener('change', (e) => {
    if (gridHelper) gridHelper.visible = e.target.checked;
  });
  document.getElementById('db-apply-lbls').addEventListener('click', () => {
    const sel = dice.find((d) => d.id === selectedId);
    if (!sel) return;
    const parts = document.getElementById('db-custom-lbls').value.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length !== 6) return;
    sel.labels = parts;
    sel.style = parts.every((x) => /^[1-6]$/.test(x)) ? 'pips' : 'nums';
    syncMeshes();
    pushHistory();
    refreshUI();
  });

  stage.querySelectorAll('.db-cam').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.v;
    if (v === 'top') vp.camera.position.set(0, 9.2, 0.01);
    else if (v === 'side') vp.camera.position.set(8.2, 2.2, 0);
    else if (v === 'front') vp.camera.position.set(0, 2.2, 8.2);
    else vp.camera.position.set(5.4, 5.2, 5.8);
    vp.controls.target.set(0, 0.3, 0);
    vp.controls.update();
  }));

  document.getElementById('db-undo').addEventListener('click', () => {
    if (hIdx > 0) { hIdx--; restoreHistory(history[hIdx]); }
  });
  document.getElementById('db-redo').addEventListener('click', () => {
    if (hIdx < history.length - 1) { hIdx++; restoreHistory(history[hIdx]); }
  });
  document.getElementById('db-reset').addEventListener('click', loadStarter);

  stage.querySelectorAll('#db-chal-tabs .soft-btn').forEach((b) => b.addEventListener('click', () => {
    stage.querySelectorAll('#db-chal-tabs .soft-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    loadChallenge(b.dataset.ch);
  }));

  loadStarter();
  loadChallenge('rot');
}
