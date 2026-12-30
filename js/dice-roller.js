/* ShapeLab 3D — UCEED Dice Rolling Question Simulator (Deterministic Edge-Pivot Rolling Engine + Path Editor) */
import * as THREE from 'three';
import { makeFaceTexture } from './mini-viewport.js';

const CELL = 1.0;
const DIE_SIZE = 0.90;
const HALF = DIE_SIZE / 2;

// Pure deterministic face-state engine (standard right-handed die: opposite faces sum to 7)
export const STD_INITIAL_FACES = { top: 1, bottom: 6, front: 2, back: 5, right: 3, left: 4 };

export const DIR_META = {
  R: { label: 'Right', dx: 1, dz: 0, axis: 'z', angle: -Math.PI / 2, arrow: '→' },
  L: { label: 'Left', dx: -1, dz: 0, axis: 'z', angle: Math.PI / 2, arrow: '←' },
  F: { label: 'Forward', dx: 0, dz: 1, axis: 'x', angle: Math.PI / 2, arrow: '↓' },
  B: { label: 'Backward', dx: 0, dz: -1, axis: 'x', angle: -Math.PI / 2, arrow: '↑' },
};

export function rollFacesState(f, dir) {
  if (dir === 'R') return { ...f, top: f.left, right: f.top, bottom: f.right, left: f.bottom };
  if (dir === 'L') return { ...f, top: f.right, left: f.top, bottom: f.left, right: f.bottom };
  if (dir === 'F') return { ...f, top: f.back, front: f.top, bottom: f.front, back: f.bottom };
  if (dir === 'B') return { ...f, top: f.front, back: f.top, bottom: f.back, front: f.bottom };
  return { ...f };
}

export function tracePathStates(initialFaces, start, moves) {
  const states = [{ col: start.col, row: start.row, faces: { ...initialFaces }, move: null }];
  let curF = { ...initialFaces };
  let col = start.col;
  let row = start.row;
  for (const dir of moves) {
    const m = DIR_META[dir];
    if (!m) continue;
    col += m.dx;
    row += m.dz;
    curF = rollFacesState(curF, dir);
    states.push({ col, row, faces: { ...curF }, move: dir });
  }
  return states;
}

export function validatePathContinuity(start, moves, cols, rows) {
  let c = start.col;
  let r = start.row;
  const visited = [{ col: c, row: r }];
  for (let i = 0; i < moves.length; i++) {
    const m = DIR_META[moves[i]];
    if (!m) return { valid: false, reason: `Invalid move "${moves[i]}" at step ${i + 1}.` };
    c += m.dx;
    r += m.dz;
    if (c < 0 || c >= cols || r < 0 || r >= rows) {
      return { valid: false, reason: `Step ${i + 1} (${m.label}) leaves the ${cols}×${rows} board.` };
    }
    visited.push({ col: c, row: r });
  }
  return { valid: true, visited, end: { col: c, row: r } };
}

// Builds a standard die mesh whose local BoxGeometry faces match `initialFaces`
// BoxGeometry face order: 0:+X(Right), 1:-X(Left), 2:+Y(Top), 3:-Y(Bottom), 4:+Z(Front), 5:-Z(Back)
function makeDieMeshFromFaces(faces, highlightFace = null) {
  const geo = new THREE.BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE);
  const order = ['right', 'left', 'top', 'bottom', 'front', 'back'];
  const mats = order.map((k) => {
    const val = faces[k];
    const pip = Number.isInteger(val) && val >= 1 && val <= 6 ? val : 0;
    const isHi = highlightFace === k;
    const bg = isHi ? '#DCFCE7' : '#FFFFFF';
    const fg = pip === 1 ? '#DC2626' : (isHi ? '#065F46' : '#0F172A');
    const tex = makeFaceTexture(String(val), bg, fg, pip);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.04 });
  });
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: 0x1E293B, transparent: true, opacity: 0.5 })
  ));
  return mesh;
}

function makeTextTile(text, bg, fg, border) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = border;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);
  ctx.fillStyle = fg;
  ctx.font = 'bold 62px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 130);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function randChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateQuestion(difficulty = 'easy', qNum = 1) {
  const cols = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 5 : 6;
  const rows = cols;
  const len = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 5 : 7;

  // Walk randomly within bounds avoiding immediate backtracking
  const opposite = { R: 'L', L: 'R', F: 'B', B: 'F' };
  const start = { col: 0, row: difficulty === 'easy' ? 1 : 0 };
  const moves = [];
  let c = start.col;
  let r = start.row;
  let prev = null;
  for (let i = 0; i < len; i++) {
    const valid = ['R', 'L', 'F', 'B'].filter((d) => {
      const m = DIR_META[d];
      const nc = c + m.dx;
      const nr = r + m.dz;
      return nc >= 0 && nc < cols && nr >= 0 && nr < rows && d !== opposite[prev];
    });
    if (!valid.length) break;
    const pick = randChoice(valid);
    moves.push(pick);
    c += DIR_META[pick].dx;
    r += DIR_META[pick].dz;
    prev = pick;
  }

  // Randomize initial orientation on medium/hard via valid rolls (preserves opposite sum = 7!)
  let initFaces = { ...STD_INITIAL_FACES };
  if (difficulty !== 'easy') {
    const preRolls = difficulty === 'medium' ? 1 : 3;
    for (let i = 0; i < preRolls; i++) initFaces = rollFacesState(initFaces, randChoice(['R', 'L', 'F', 'B']));
  }

  const kinds = difficulty === 'easy'
    ? ['top', 'opposite']
    : difficulty === 'medium'
      ? ['top', 'front', 'right']
      : ['top', 'front', 'right', 'left'];
  const askKind = randChoice(kinds);
  const trace = tracePathStates(initFaces, start, moves);
  const finalFaces = trace[trace.length - 1].faces;

  let prompt = '';
  let answer = '';
  let highlightKey = askKind === 'opposite' ? 'top' : askKind;
  if (askKind === 'top') {
    prompt = `A standard die (opposite faces sum to 7) starts at START with Top=${initFaces.top}, Front=${initFaces.front}, Right=${initFaces.right}. Follow the arrow path to END — which number will be on TOP?`;
    answer = String(finalFaces.top);
  } else if (askKind === 'front') {
    prompt = `Roll the die one square at a time along the marked path to END. Which number faces the FRONT (+Z) at END?`;
    answer = String(finalFaces.front);
  } else if (askKind === 'right') {
    prompt = `Roll the die along the highlighted path from START to END. Which number will be visible on the RIGHT (+X) side?`;
    answer = String(finalFaces.right);
  } else if (askKind === 'left') {
    prompt = `After following every arrow from START to END, which number ends up on the LEFT (−X) side of the die?`;
    answer = String(finalFaces.left);
  } else {
    prompt = `Roll the standard die from START to END. Which number is OPPOSITE the final TOP face (${finalFaces.top})?`;
    answer = String(finalFaces.bottom);
    highlightKey = 'bottom';
  }

  const optsSet = new Set([answer]);
  while (optsSet.size < 4) optsSet.add(String(1 + Math.floor(Math.random() * 6)));
  const options = shuffle([...optsSet]);

  return {
    qNum,
    difficulty,
    category: askKind === 'opposite' ? 'Opposite Faces' : askKind === 'top' ? 'Final Top Face' : `Final ${askKind.charAt(0).toUpperCase() + askKind.slice(1)} Face`,
    cols,
    rows,
    start,
    moves,
    initFaces,
    askKind,
    highlightKey,
    prompt,
    options,
    answer,
    trace,
  };
}

export function renderDiceRollingMode(container, addViewport) {
  let difficulty = 'easy';
  let qCounter = 1;
  let question = generateQuestion(difficulty, qCounter);
  let stepIdx = 0; // 0 = START, trace.length - 1 = END
  let isPlaying = false;
  let isPaused = false;
  let speed = 1.0;
  let selectedOpt = null;
  let submitted = false;
  let solutionOpen = false;
  let customMode = false;

  // Animation state
  let anim = null; // { pivot, dir, t0, duration, fromIdx, toIdx }

  container.innerHTML = `
    <div class="dr-shell">
      <div class="dr-qbar">
        <div class="dr-qmeta">
          <span class="dir-label-pill" id="dr-qnum">Question 1</span>
          <span class="dir-label-pill" id="dr-qcat" style="background:var(--surface-muted);color:var(--text)">Final Top Face</span>
          <span class="dir-label-pill" id="dr-qdiff" style="background:var(--success-soft);color:var(--success)">Easy</span>
        </div>
        <div class="ctrl-row">
          <select id="dr-diff-sel" class="select-input" style="width:auto;padding:4px 8px">
            <option value="easy" selected>Easy (Short)</option>
            <option value="medium">Medium (Turns)</option>
            <option value="hard">Hard (Long)</option>
          </select>
          <button class="soft-btn" id="dr-toggle-editor">Path Editor</button>
          <button class="primary-btn small" id="dr-new-q">New Question</button>
        </div>
      </div>

      <div class="ai-q-text" id="dr-prompt"></div>

      <div class="lab-grid">
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="canvas-card">
            <div class="canvas-card-head">
              <strong id="dr-board-title">3D Rolling Grid Board (4 × 4)</strong>
              <span id="dr-step-lbl">Step 0 / 3 · At START</span>
            </div>
            <div style="position:relative">
              <div class="canvas-box" id="dr-vp" style="height:370px"></div>
              <div class="av-orient-hud" id="dr-hud">Top: 1 · Front: 2 · Right: 3</div>
            </div>
          </div>

          <div class="slider-bar">
            <button class="primary-btn small" id="dr-play">▶ Play</button>
            <button class="soft-btn" id="dr-pause">Pause</button>
            <button class="soft-btn" id="dr-step-b">← Back</button>
            <button class="soft-btn" id="dr-step-f">Step →</button>
            <button class="outline-btn small" id="dr-reset">Reset</button>
            <label style="margin-left:auto">Speed: <strong id="dr-spd-v">1.0×</strong></label>
            <input type="range" id="dr-spd" min="0.4" max="2.5" step="0.1" value="1" style="max-width:95px" />
          </div>

          <div class="canvas-card" id="dr-editor-card" style="display:none">
            <div class="canvas-card-head">
              <strong>Interactive Path Editor</strong>
              <span id="dr-path-valid" style="color:var(--success)">Valid path</span>
            </div>
            <div style="padding:10px;display:flex;flex-direction:column;gap:8px">
              <div class="ctrl-row">
                <span class="mini-hint" style="margin:0;font-weight:600">Append Move:</span>
                <button class="soft-btn dr-ed-mv" data-d="R">Right →</button>
                <button class="soft-btn dr-ed-mv" data-d="L">Left ←</button>
                <button class="soft-btn dr-ed-mv" data-d="F">Forward ↓</button>
                <button class="soft-btn dr-ed-mv" data-d="B">Backward ↑</button>
                <button class="outline-btn small" id="dr-ed-undo">Pop Last</button>
                <button class="outline-btn small" id="dr-ed-clear">Clear Path</button>
              </div>
              <div class="ctrl-row">
                <label class="mini-hint" style="margin:0">Board:</label>
                <select id="dr-ed-size" class="select-input" style="width:auto;padding:3px 7px">
                  <option value="4">4×4</option>
                  <option value="5">5×5</option>
                  <option value="6">6×6</option>
                </select>
                <label class="mini-hint" style="margin:0">Start (col,row):</label>
                <input type="number" id="dr-ed-sc" min="0" max="5" value="0" class="scale-num-input" style="width:46px" />
                <input type="number" id="dr-ed-sr" min="0" max="5" value="1" class="scale-num-input" style="width:46px" />
                <button class="primary-btn small" id="dr-ed-apply">Apply Start</button>
              </div>
            </div>
          </div>
        </div>

        <div class="controls-card">
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Choose Your Answer</span><span class="mini-hint" style="margin:0">Drag board to orbit</span></div>
            <div class="ai-opts-grid" id="dr-opts"></div>
            <div class="ctrl-row" style="margin-top:8px">
              <button class="primary-btn" id="dr-submit" style="flex:1">Submit Answer</button>
              <button class="outline-btn" id="dr-see-sol">See Solution</button>
            </div>
            <div class="feedback-banner info" id="dr-fb" style="margin-top:6px">Inspect the starting die, trace the arrows mentally, then submit!</div>
          </div>

          <div class="ctrl-group">
            <div class="ctrl-label"><span>Current 6-Face State</span><strong id="dr-pos-lbl">Cell (0, 1)</strong></div>
            <div class="face-chip-grid" id="dr-faces"></div>
          </div>

          <div class="ctrl-group">
            <div class="ctrl-label"><span>Path Sequence &amp; History</span></div>
            <div class="history-log" id="dr-seq-log"></div>
          </div>

          <div class="ctrl-group" id="dr-sol-card" style="display:none">
            <div class="ctrl-label"><span>Step-by-Step Solution</span></div>
            <div id="dr-sol-steps" style="display:flex;flex-direction:column;gap:4px;max-height:170px;overflow-y:auto;font-size:11.5px"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const vp = addViewport(document.getElementById('dr-vp'), { camPos: [3.7, 4.4, 4.5], shadows: true, target: [0, 0.0, 0] });
  const boardGroup = new THREE.Group();
  const pathGroup = new THREE.Group();
  const dieRoot = new THREE.Group();
  vp.scene.add(boardGroup, pathGroup, dieRoot);

  let dieMesh = null;

  const cellToWorld = (col, row) => ({
    x: col * CELL - (question.cols - 1) * CELL * 0.5,
    z: row * CELL - (question.rows - 1) * CELL * 0.5,
  });

  const rebuildSceneBoard = () => {
    while (boardGroup.children.length > 0) boardGroup.remove(boardGroup.children[0]);
    while (pathGroup.children.length > 0) pathGroup.remove(pathGroup.children[0]);

    const { cols, rows, start, moves } = question;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(cols * CELL + 0.35, 0.16, rows * CELL + 0.35),
      new THREE.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.78 })
    );
    base.position.y = -0.10;
    base.receiveShadow = true;
    boardGroup.add(base);

    const check = validatePathContinuity(start, moves, cols, rows);
    const visited = check.valid ? check.visited : [start];
    const endCell = visited[visited.length - 1];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const w = cellToWorld(c, r);
        const isStart = c === start.col && r === start.row;
        const isEnd = c === endCell.col && r === endCell.row && moves.length > 0;
        const onPath = visited.some((v) => v.col === c && v.row === r);
        let tile;
        if (isStart) {
          tile = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.04, 0.96),
            new THREE.MeshStandardMaterial({ map: makeTextTile('START', '#EEF2FF', '#4338CA', '#6366F1'), roughness: 0.7 })
          );
        } else if (isEnd) {
          tile = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.04, 0.96),
            new THREE.MeshStandardMaterial({ map: makeTextTile('END', '#ECFDF5', '#065F46', '#10B981'), roughness: 0.7 })
          );
        } else {
          const alt = (r + c) % 2 === 0;
          const colHex = onPath ? 0xDBEAFE : (alt ? 0xF8FAFC : 0xE2E8F0);
          tile = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.04, 0.96),
            new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.85 })
          );
        }
        tile.position.set(w.x, 0, w.z);
        tile.receiveShadow = true;
        boardGroup.add(tile);
      }
    }

    // Crisp elevated directional arrows along path
    let pc = start.col;
    let pr = start.row;
    moves.forEach((d, idx) => {
      const m = DIR_META[d];
      if (!m) return;
      const from = cellToWorld(pc, pr);
      pc += m.dx; pr += m.dz;
      const to = cellToWorld(pc, pr);
      const midX = (from.x + to.x) / 2;
      const midZ = (from.z + to.z) / 2;
      const arrowCol = idx < stepIdx ? 0x10B981 : 0x4F46E5;
      const ah = new THREE.ArrowHelper(
        new THREE.Vector3(m.dx, 0, m.dz).normalize(),
        new THREE.Vector3(midX - m.dx * 0.28, 0.06, midZ - m.dz * 0.28),
        0.56,
        arrowCol,
        0.22,
        0.16
      );
      pathGroup.add(ah);
    });

    placeDieAtStep(stepIdx);
  };

  const placeDieAtStep = (idx) => {
    const st = question.trace[Math.max(0, Math.min(question.trace.length - 1, idx))];
    while (dieRoot.children.length > 0) dieRoot.remove(dieRoot.children[0]);
    const hi = submitted && idx === question.trace.length - 1 ? question.highlightKey : null;
    dieMesh = makeDieMeshFromFaces(st.faces, hi);
    const w = cellToWorld(st.col, st.row);
    dieMesh.position.set(w.x, HALF + 0.02, w.z);
    dieRoot.add(dieMesh);
  };

  const refreshUI = () => {
    const st = question.trace[stepIdx] || question.trace[0];
    document.getElementById('dr-qnum').textContent = `Question ${question.qNum}`;
    document.getElementById('dr-qcat').textContent = question.category;
    const diffEl = document.getElementById('dr-qdiff');
    diffEl.textContent = question.difficulty.charAt(0).toUpperCase() + question.difficulty.slice(1);
    diffEl.style.background = question.difficulty === 'easy' ? 'var(--success-soft)' : question.difficulty === 'medium' ? 'var(--warning-soft)' : 'var(--danger-soft)';
    diffEl.style.color = question.difficulty === 'easy' ? 'var(--success)' : question.difficulty === 'medium' ? 'var(--warning)' : 'var(--danger)';
    document.getElementById('dr-prompt').textContent = customMode
      ? 'Custom Path Mode — watch the die physically roll along your arrows and inspect all 6 faces!'
      : question.prompt;
    document.getElementById('dr-board-title').textContent = `3D Rolling Grid Board (${question.cols} × ${question.rows})`;
    document.getElementById('dr-step-lbl').textContent = `Step ${stepIdx} / ${question.moves.length}${stepIdx === 0 ? ' · START' : stepIdx === question.moves.length ? ' · END' : ''}`;
    document.getElementById('dr-pos-lbl').textContent = `Cell (${st.col}, ${st.row})`;
    document.getElementById('dr-hud').textContent = `Top: ${st.faces.top} · Front: ${st.faces.front} · Right: ${st.faces.right}`;

    // 6-face state chips
    const order = [['top', 'Top'], ['bottom', 'Bottom'], ['front', 'Front'], ['back', 'Back'], ['right', 'Right'], ['left', 'Left']];
    document.getElementById('dr-faces').innerHTML = order.map(([k, lbl]) => {
      const hi = submitted && stepIdx === question.trace.length - 1 && question.highlightKey === k;
      return `<div class="face-chip ${hi ? 'active' : ''}"><div style="font-size:10px;opacity:0.75">${lbl}</div><div style="font-size:17px">${st.faces[k]}</div></div>`;
    }).join('');

    // Sequence log
    document.getElementById('dr-seq-log').innerHTML = question.moves.length
      ? question.moves.map((m, i) => `<span style="font-weight:${i + 1 === stepIdx ? '700' : '400'};color:${i < stepIdx ? 'var(--success)' : 'var(--text)'}">${i + 1}.${DIR_META[m].arrow}${DIR_META[m].label}</span>`).join('  ')
      : 'No moves yet.';

    // Options
    const optsEl = document.getElementById('dr-opts');
    optsEl.innerHTML = question.options.map((o, i) => {
      let cls = 'opt-text-btn';
      if (submitted) {
        if (o === question.answer) cls += ' correct';
        else if (o === selectedOpt) cls += ' wrong';
      } else if (o === selectedOpt) {
        cls += ' active';
      }
      return `<button class="${cls}" data-opt="${o}"><strong>${String.fromCharCode(65 + i)}.</strong> ${o}</button>`;
    }).join('');
    optsEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      if (submitted) return;
      selectedOpt = b.dataset.opt;
      refreshUI();
    }));

    // Solution panel
    const solCard = document.getElementById('dr-sol-card');
    solCard.style.display = solutionOpen ? 'flex' : 'none';
    if (solutionOpen) {
      document.getElementById('dr-sol-steps').innerHTML = question.trace.map((t, i) => {
        const prefix = i === 0 ? 'START' : `Step ${i} (${DIR_META[t.move].arrow} ${DIR_META[t.move].label})`;
        const isEnd = i === question.trace.length - 1;
        return `<div class="info-kv" style="${i === stepIdx ? 'color:var(--accent);font-weight:700' : ''}"><span>${prefix}${isEnd ? ' · END' : ''}</span><strong>Top ${t.faces.top} · F ${t.faces.front} · R ${t.faces.right}</strong></div>`;
      }).join('');
    }
  };

  // Exact physical edge-pivot roll animation
  const startStepAnim = (fromIdx, toIdx) => {
    if (anim) return;
    if (toIdx < 0 || toIdx >= question.trace.length || fromIdx === toIdx) return;
    const isForward = toIdx > fromIdx;
    const dir = isForward
      ? question.moves[fromIdx]
      : { R: 'L', L: 'R', F: 'B', B: 'F' }[question.moves[toIdx]];
    const m = DIR_META[dir];
    const fromState = question.trace[fromIdx];
    const w = cellToWorld(fromState.col, fromState.row);

    // Build pivot exactly at the bottom edge of the cube in direction `dir`
    const pivot = new THREE.Group();
    pivot.position.set(w.x + m.dx * HALF, 0.02, w.z + m.dz * HALF);
    dieRoot.add(pivot);
    const rollingMesh = makeDieMeshFromFaces(fromState.faces);
    rollingMesh.position.set(-m.dx * HALF, HALF, -m.dz * HALF);
    pivot.add(rollingMesh);
    if (dieMesh) dieRoot.remove(dieMesh);

    anim = { pivot, m, t0: performance.now(), duration: Math.max(180, 460 / speed), toIdx };
  };

  vp.setOnFrame(() => {
    if (!anim) return;
    const t = Math.min(1, (performance.now() - anim.t0) / anim.duration);
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    anim.pivot.rotation[anim.m.axis] = anim.m.angle * ease;
    if (t >= 1) {
      const doneTo = anim.toIdx;
      dieRoot.remove(anim.pivot);
      anim = null;
      stepIdx = doneTo;
      rebuildSceneBoard();
      refreshUI();
      if (isPlaying && !isPaused) {
        if (stepIdx < question.trace.length - 1) startStepAnim(stepIdx, stepIdx + 1);
        else isPlaying = false;
      }
    }
  });

  const resetPlayback = () => {
    isPlaying = false;
    isPaused = false;
    if (anim) { dieRoot.remove(anim.pivot); anim = null; }
    stepIdx = 0;
    rebuildSceneBoard();
    refreshUI();
  };

  // Wire buttons
  document.getElementById('dr-play').addEventListener('click', () => {
    if (stepIdx >= question.trace.length - 1) stepIdx = 0;
    isPlaying = true;
    isPaused = false;
    if (!anim) startStepAnim(stepIdx, stepIdx + 1);
  });
  document.getElementById('dr-pause').addEventListener('click', () => {
    isPaused = !isPaused;
    document.getElementById('dr-pause').textContent = isPaused ? 'Resume' : 'Pause';
    if (!isPaused && isPlaying && !anim && stepIdx < question.trace.length - 1) startStepAnim(stepIdx, stepIdx + 1);
  });
  document.getElementById('dr-step-f').addEventListener('click', () => {
    isPlaying = false;
    if (!anim && stepIdx < question.trace.length - 1) startStepAnim(stepIdx, stepIdx + 1);
  });
  document.getElementById('dr-step-b').addEventListener('click', () => {
    isPlaying = false;
    if (!anim && stepIdx > 0) startStepAnim(stepIdx, stepIdx - 1);
  });
  document.getElementById('dr-reset').addEventListener('click', resetPlayback);
  document.getElementById('dr-spd').addEventListener('input', (e) => {
    speed = parseFloat(e.target.value);
    document.getElementById('dr-spd-v').textContent = `${speed.toFixed(1)}×`;
  });

  document.getElementById('dr-diff-sel').addEventListener('change', (e) => {
    difficulty = e.target.value;
  });
  document.getElementById('dr-new-q').addEventListener('click', () => {
    difficulty = document.getElementById('dr-diff-sel').value || difficulty;
    customMode = false;
    isPlaying = false; isPaused = false; anim = null;
    submitted = false; selectedOpt = null; solutionOpen = false;
    qCounter++;
    question = generateQuestion(difficulty, qCounter);
    stepIdx = 0;
    document.getElementById('dr-fb').className = 'feedback-banner info';
    document.getElementById('dr-fb').textContent = 'Inspect the starting die, trace the arrows mentally, then submit!';
    rebuildSceneBoard();
    refreshUI();
  });

  document.getElementById('dr-submit').addEventListener('click', () => {
    if (!selectedOpt) {
      document.getElementById('dr-fb').textContent = 'Select an option first!';
      return;
    }
    submitted = true;
    const ok = selectedOpt === question.answer;
    const fb = document.getElementById('dr-fb');
    fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
    fb.textContent = ok
      ? `Correct! The answer is ${question.answer}. Click Play or See Solution to watch the exact path.`
      : `Incorrect — the mathematically verified answer is ${question.answer}. Click See Solution to step through every roll.`;
    placeDieAtStep(stepIdx);
    refreshUI();
  });

  document.getElementById('dr-see-sol').addEventListener('click', () => {
    solutionOpen = !solutionOpen;
    submitted = true;
    stepIdx = question.trace.length - 1;
    rebuildSceneBoard();
    refreshUI();
  });

  // Path Editor wiring
  document.getElementById('dr-toggle-editor').addEventListener('click', () => {
    const card = document.getElementById('dr-editor-card');
    const show = card.style.display === 'none';
    card.style.display = show ? 'flex' : 'none';
    if (show) {
      document.getElementById('dr-ed-size').value = String(question.cols);
      document.getElementById('dr-ed-sc').value = question.start.col;
      document.getElementById('dr-ed-sr').value = question.start.row;
    }
  });
  const applyEditorMoves = (newMoves) => {
    const chk = validatePathContinuity(question.start, newMoves, question.cols, question.rows);
    const lbl = document.getElementById('dr-path-valid');
    if (!chk.valid) {
      lbl.textContent = chk.reason;
      lbl.style.color = 'var(--danger)';
      return;
    }
    lbl.textContent = `Valid path (${newMoves.length} moves)`;
    lbl.style.color = 'var(--success)';
    customMode = true;
    question.moves = newMoves;
    question.trace = tracePathStates(question.initFaces, question.start, question.moves);
    const fin = question.trace[question.trace.length - 1].faces;
    question.answer = String(fin.top);
    resetPlayback();
  };
  container.querySelectorAll('.dr-ed-mv').forEach((b) => b.addEventListener('click', () => {
    applyEditorMoves([...question.moves, b.dataset.d]);
  }));
  document.getElementById('dr-ed-undo').addEventListener('click', () => applyEditorMoves(question.moves.slice(0, -1)));
  document.getElementById('dr-ed-clear').addEventListener('click', () => applyEditorMoves([]));
  document.getElementById('dr-ed-apply').addEventListener('click', () => {
    const sz = parseInt(document.getElementById('dr-ed-size').value, 10);
    const sc = Math.max(0, Math.min(sz - 1, parseInt(document.getElementById('dr-ed-sc').value, 10) || 0));
    const sr = Math.max(0, Math.min(sz - 1, parseInt(document.getElementById('dr-ed-sr').value, 10) || 0));
    question.cols = sz; question.rows = sz;
    question.start = { col: sc, row: sr };
    applyEditorMoves([]);
  });

  // Expose pure state handle for QA verification
  window.__diceRoller = {
    getState: () => ({ question, stepIdx, submitted, selectedOpt }),
    stepToEnd: () => { stepIdx = question.trace.length - 1; rebuildSceneBoard(); refreshUI(); },
  };

  rebuildSceneBoard();
  refreshUI();
}
