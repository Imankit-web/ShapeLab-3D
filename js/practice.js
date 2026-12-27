/* ShapeLab 3D — UCEED Practice Hub (9 Interactive Visual Quiz Modes) */
import * as THREE from 'three';
import { createMiniViewport, disposeObjectTree, makeFaceTexture, addEdgeLines, projectVoxelsTo2D, voxelGridToSVG } from './mini-viewport.js';

const DEG = Math.PI / 180;

export class PracticeHub {
  constructor(app) {
    this.app = app;
    this.stage = document.getElementById('practice-stage');
    this.scoreEl = document.getElementById('practice-score');
    this.activeMode = 'rotation';
    this.score = 0;
    this.streak = 0;
    this.viewports = [];
    this.timers = [];

    document.querySelectorAll('#practice-tabs .hub-pill').forEach((btn) => {
      btn.addEventListener('click', () => this.open(btn.dataset.mode));
    });
  }

  _updateScore(correct) {
    if (correct) { this.score += 10; this.streak++; }
    else this.streak = 0;
    if (this.scoreEl) this.scoreEl.textContent = `Score: ${this.score} · Streak: ${this.streak}`;
  }

  cleanup() {
    for (const vp of this.viewports) vp.dispose();
    this.viewports = [];
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }

  _vp(el, opts) {
    const vp = createMiniViewport(el, opts);
    this.viewports.push(vp);
    return vp;
  }

  open(mode = this.activeMode) {
    this.cleanup();
    this.activeMode = mode;
    document.querySelectorAll('#practice-tabs .hub-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    const map = {
      rotation: () => this._renderMentalRotation(),
      counting: () => this._renderBlockCounting(),
      missing: () => this._renderMissingViews(),
      folding: () => this._renderCubeFolding(),
      assembly: () => this._renderShapeAssembly(),
      cross: () => this._renderCrossSectionID(),
      shadow: () => this._renderShadowID(),
      perspective: () => this._renderPerspectiveID(),
      camview: () => this._renderCamViewID(),
    };
    (map[mode] || map.rotation)();
  }

  /* 1. MENTAL ROTATION */
  _renderMentalRotation() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Mental Rotation</h2><p>Drag to rotate both sculptures. Are they the <strong>exact same 3D object</strong> or a <strong>mirror reflection</strong>?</p></div>
        <button class="outline-btn small" id="pr-rot-new">New Pair</button>
      </div>
      <div class="lab-dual">
        <div class="canvas-card"><div class="canvas-card-head"><strong>Reference Object</strong></div><div class="canvas-box sm" id="pr-rot-l"></div></div>
        <div class="canvas-card"><div class="canvas-card-head"><strong>Test Object</strong><span>Drag to orbit</span></div><div class="canvas-box sm" id="pr-rot-r"></div></div>
      </div>
      <div class="ctrl-row">
        <button class="primary-btn" id="pr-rot-same">Same Object (Rotated)</button>
        <button class="primary-btn warn" id="pr-rot-mir">Mirror Image</button>
        <button class="outline-btn" id="pr-rot-align">Align Both</button>
      </div>
      <div class="feedback-banner" id="pr-rot-fb">Look at the amber anchor block and check which way the side arm turns.</div>
    `;

    const vpL = this._vp(document.getElementById('pr-rot-l'), { camPos: [5.4, 4.2, 5.6] });
    const vpR = this._vp(document.getElementById('pr-rot-r'), { camPos: [5.4, 4.2, 5.6] });
    let state = { isMirror: false, answered: false, testG: null, refG: null };

    const buildPoly = (coords, color, mirrorX) => {
      const g = new THREE.Group();
      const box = new THREE.BoxGeometry(0.95, 0.95, 0.95);
      const pts = coords.map(([x, y, z]) => [mirrorX ? -x : x, y, z]);
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p[2], 0) / pts.length;
      pts.forEach(([x, y, z], i) => {
        const m = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: i === 0 ? 0xF59E0B : color, roughness: 0.45 }));
        m.position.set(x - cx, y - cy, z - cz);
        addEdgeLines(m); g.add(m);
      });
      return g;
    };

    const next = () => {
      if (state.refG) { vpL.scene.remove(state.refG); disposeObjectTree(state.refG); }
      if (state.testG) { vpR.scene.remove(state.testG); disposeObjectTree(state.testG); }
      const arm = 2 + Math.floor(Math.random() * 2);
      const h = 1 + Math.floor(Math.random() * 2);
      const s = Math.random() < 0.5 ? 1 : -1;
      const coords = [[0, 0, 0]];
      for (let i = 1; i <= arm; i++) coords.push([i, 0, 0]);
      for (let j = 1; j <= h; j++) coords.push([0, j, 0]);
      coords.push([arm, 0, s], [0, h, -s]);
      const isMirror = Math.random() < 0.5;
      const refG = buildPoly(coords, 0x6366F1, false);
      const testG = buildPoly(coords, 0x10B981, isMirror);
      testG.rotation.set((1 + Math.floor(Math.random() * 3)) * Math.PI / 2, (1 + Math.floor(Math.random() * 3)) * Math.PI / 2, 0);
      vpL.scene.add(refG); vpR.scene.add(testG);
      vpL.camera.position.set(5.4, 4.2, 5.6); vpL.controls.update();
      vpR.camera.position.set(5.4, 4.2, 5.6); vpR.controls.update();
      state = { isMirror, answered: false, refG, testG };
      const fb = document.getElementById('pr-rot-fb'); fb.className = 'feedback-banner';
      fb.textContent = 'Are these two 3D sculptures identical after rotation, or mirror images?';
    };

    const answer = (guessSame) => {
      if (state.answered) return;
      state.answered = true;
      const ok = guessSame !== state.isMirror;
      this._updateScore(ok);
      const fb = document.getElementById('pr-rot-fb');
      fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
      fb.innerHTML = ok
        ? `<strong>Correct!</strong> They are ${state.isMirror ? 'mirror reflections (chiral opposites).' : 'the exact same object rotated in 3D.'}`
        : `<strong>Not quite.</strong> They are actually ${state.isMirror ? 'mirror images — no 3D rotation can match them.' : 'identical after rotating in 3D.'}`;
    };

    document.getElementById('pr-rot-same').addEventListener('click', () => answer(true));
    document.getElementById('pr-rot-mir').addEventListener('click', () => answer(false));
    document.getElementById('pr-rot-align').addEventListener('click', () => {
      if (state.testG) state.testG.rotation.set(0, 0, 0);
      vpR.camera.position.copy(vpL.camera.position); vpR.controls.update();
    });
    document.getElementById('pr-rot-new').addEventListener('click', next);
    next();
  }

  /* 2. BLOCK COUNTING */
  _renderBlockCounting() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Block Counting</h2><p>Count <strong>all unit cubes</strong> in this 3D stack — including hidden cubes supporting the upper layers! Try answering first, then orbit to verify.</p></div>
        <button class="outline-btn small" id="pr-cnt-new">New Stack</button>
      </div>
      <div class="canvas-card"><div class="canvas-card-head"><strong>3D Block Stack</strong><span>Orbit to inspect hidden cubes</span></div><div class="canvas-box sm" id="pr-cnt-3d"></div></div>
      <div class="options-grid" id="pr-cnt-opts"></div>
      <div class="feedback-banner" id="pr-cnt-fb">Remember: every stacked cube sits on another cube down to the ground!</div>
    `;
    const vp = this._vp(document.getElementById('pr-cnt-3d'), { camPos: [5.4, 4.4, 5.4], grid: true });
    let grp = null; let answered = false;

    const next = () => {
      answered = false;
      if (grp) { vp.scene.remove(grp); disposeObjectTree(grp); }
      grp = new THREE.Group();
      const heights = [
        [3, 2, 1],
        [2, 2, 1],
        [1, 0, 0],
      ];
      // Randomize slightly per question
      const maxH = 2 + Math.floor(Math.random() * 2);
      const gridH = Array.from({ length: 3 }, (_, z) => Array.from({ length: 3 }, (_, x) => {
        if (x === 2 && z === 2 && Math.random() < 0.7) return 0;
        if (x === 0 && z === 0) return maxH + 1;
        return Math.floor(Math.random() * maxH) + (x + z <= 2 ? 1 : 0);
      }));
      let total = 0; const layerCounts = [];
      const colors = [0x6366F1, 0x3B82F6, 0x10B981, 0xF59E0B];
      const box = new THREE.BoxGeometry(0.98, 0.98, 0.98);
      for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) {
        const h = gridH[z][x];
        total += h;
        for (let y = 0; y < h; y++) {
          layerCounts[y] = (layerCounts[y] || 0) + 1;
          const m = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: colors[y % colors.length], roughness: 0.45 }));
          m.position.set(x - 1, y + 0.5, z - 1);
          addEdgeLines(m); grp.add(m);
        }
      }
      vp.scene.add(grp);
      vp.camera.position.set(6.8, 5.8, 6.8); vp.controls.target.set(0, 1.3, 0); vp.controls.update();

      const opts = new Set([total]);
      [-2, -1, 1, 2, 3].forEach((d) => { if (opts.size < 4 && total + d > 2) opts.add(total + d); });
      const arr = [...opts].sort((a, b) => a - b);
      document.getElementById('pr-cnt-opts').innerHTML = arr.map((v) => `<button class="opt-number-btn" data-v="${v}">${v}</button>`).join('');
      document.getElementById('pr-cnt-opts').querySelectorAll('.opt-number-btn').forEach((b) => b.addEventListener('click', () => {
        if (answered) return; answered = true;
        const ok = +b.dataset.v === total;
        b.classList.add(ok ? 'correct' : 'wrong');
        document.getElementById('pr-cnt-opts').querySelector(`[data-v="${total}"]`).classList.add('correct');
        this._updateScore(ok);
        const fb = document.getElementById('pr-cnt-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = `<strong>${ok ? 'Correct!' : 'Try again next time.'}</strong> Total = <strong>${total} cubes</strong> (by layer: ${layerCounts.map((c, i) => `L${i + 1}: ${c}`).join(' + ')}).`;
      }));
      const fb = document.getElementById('pr-cnt-fb'); fb.className = 'feedback-banner';
      fb.textContent = 'Count by column or by horizontal layer (bottom to top) to avoid missing hidden blocks.';
    };
    document.getElementById('pr-cnt-new').addEventListener('click', next);
    next();
  }

  /* 3. MISSING VIEWS */
  _renderMissingViews() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Missing Orthographic View</h2><p>Study the 3D object and the two given views, then select the correct missing projection.</p></div>
        <div class="ctrl-row">
          <button class="outline-btn small" id="pr-mv-snap">Reveal Missing Angle</button>
          <button class="outline-btn small" id="pr-mv-new">New Question</button>
        </div>
      </div>
      <div class="lab-dual">
        <div class="canvas-card"><div class="canvas-card-head"><strong>3D Object</strong><span>Drag to inspect</span></div><div class="canvas-box xs" id="pr-mv-3d"></div></div>
        <div class="lab-trio" id="pr-mv-trio"></div>
      </div>
      <div class="options-grid" id="pr-mv-opts"></div>
      <div class="feedback-banner" id="pr-mv-fb">Darker indigo cells are closer to the viewing camera.</div>
    `;
    const vp = this._vp(document.getElementById('pr-mv-3d'), { camPos: [4.5, 4, 4.5], ortho: true, orthoSize: 5 });
    let grp = null; let missing = 'top'; let answered = false;
    const flipH = (g) => g.map((r) => [...r].reverse());
    const flipV = (g) => [...g].reverse().map((r) => [...r]);
    const mutate = (g) => { const c = g.map((r) => [...r]); for (let r = 0; r < 3; r++) for (let x = 0; x < 3; x++) if (c[r][x] < 0) { c[r][x] = 1; return c; } c[0][0] = -1; return c; };

    const next = () => {
      answered = false;
      if (grp) { vp.scene.remove(grp); disposeObjectTree(grp); }
      const presets = [
        [[0,0,0],[1,0,0],[2,0,0],[0,1,0],[0,2,0],[2,0,1],[1,0,2]],
        [[0,0,0],[1,0,0],[1,0,1],[1,0,2],[0,1,0],[1,1,1],[2,0,0]],
        [[0,0,2],[1,0,2],[2,0,2],[2,0,1],[2,0,0],[0,1,2],[2,1,0],[2,2,0]],
        [[0,0,0],[0,0,1],[1,0,1],[2,0,1],[1,1,1],[1,2,1],[2,0,2]],
      ];
      const voxels = presets[Math.floor(Math.random() * presets.length)];
      const views = ['front', 'side', 'top'];
      missing = views[Math.floor(Math.random() * 3)];

      grp = new THREE.Group();
      const box = new THREE.BoxGeometry(0.96, 0.96, 0.96);
      voxels.forEach(([x, y, z]) => {
        const m = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: [0x6366F1, 0x10B981, 0xF59E0B][y] || 0x6366F1 }));
        m.position.set(x - 1, y - 1, z - 1); addEdgeLines(m); grp.add(m);
      });
      vp.scene.add(grp);
      vp.camera.position.set(4.5, 4, 4.5); vp.controls.update();

      const correct = projectVoxelsTo2D(voxels, missing);
      const seen = new Set([JSON.stringify(correct)]);
      const cands = [correct];
      for (const d of [flipH(correct), flipV(correct), mutate(correct), mutate(flipH(correct)), flipH(flipV(correct))]) {
        if (cands.length >= 4) break;
        const k = JSON.stringify(d);
        if (!seen.has(k)) { seen.add(k); cands.push(d); }
      }
      cands.sort(() => Math.random() - 0.5);
      const ansIdx = cands.findIndex((c) => JSON.stringify(c) === JSON.stringify(correct));

      const labels = { front: 'Front', side: 'Side', top: 'Top' };
      document.getElementById('pr-mv-trio').innerHTML = views.map((v) => `
        <div class="proj-card ${v === missing ? 'missing' : ''}">
          <div class="canvas-card-head"><strong>${labels[v]}</strong></div>
          ${v === missing ? '<div class="proj-qmark">?</div>' : voxelGridToSVG(projectVoxelsTo2D(voxels, v), labels[v], 82)}
        </div>`).join('');

      document.getElementById('pr-mv-opts').innerHTML = cands.map((c, i) => `
        <button class="opt-card" data-i="${i}"><span class="opt-letter">${'ABCD'[i]}</span>${voxelGridToSVG(c, `Opt ${i}`, 84)}</button>`).join('');
      document.getElementById('pr-mv-opts').querySelectorAll('.opt-card').forEach((b) => b.addEventListener('click', () => {
        if (answered) return; answered = true;
        const ok = +b.dataset.i === ansIdx;
        b.classList.add(ok ? 'correct' : 'wrong');
        document.getElementById('pr-mv-opts').querySelectorAll('.opt-card')[ansIdx].classList.add('correct');
        this._updateScore(ok);
        const fb = document.getElementById('pr-mv-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = ok ? `<strong>Correct!</strong> Option ${'ABCD'[ansIdx]} matches the ${missing} view.` : `<strong>Incorrect.</strong> Option ${'ABCD'[ansIdx]} is the true ${missing} projection.`;
      }));
    };
    document.getElementById('pr-mv-snap').addEventListener('click', () => {
      if (missing === 'front') vp.camera.position.set(0, 0, 6);
      else if (missing === 'side') vp.camera.position.set(6, 0, 0);
      else vp.camera.position.set(0, 6, 0.001);
      vp.controls.update();
    });
    document.getElementById('pr-mv-new').addEventListener('click', next);
    next();
  }

  /* 4. CUBE FOLDING QUIZ */
  _renderCubeFolding() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Cube Folding Quiz</h2><p>Which face ends up <strong>OPPOSITE</strong> the highlighted face when this 2D net folds into a cube? Drag the slider after guessing to verify!</p></div>
        <button class="outline-btn small" id="pr-cf-new">New Net</button>
      </div>
      <div class="canvas-card"><div class="canvas-card-head"><strong>Interactive Net</strong><span id="pr-cf-pct">0% folded</span></div><div class="canvas-box sm" id="pr-cf-3d"></div></div>
      <div class="quiz-bar"><span id="pr-cf-q"></span><div class="ctrl-row" id="pr-cf-opts"></div></div>
      <div class="slider-bar"><label>Reveal Fold:</label><input type="range" id="pr-cf-range" min="0" max="1" step="0.01" value="0" /></div>
      <div class="feedback-banner" id="pr-cf-fb">Rule of thumb: in a straight strip of 3 faces, the two outer faces are always opposite!</div>
    `;
    const vp = this._vp(document.getElementById('pr-cf-3d'), { camPos: [2.8, 3.8, 3.4] });
    const COLS = { A: '#EEF2FF', B: '#DBEAFE', C: '#D1FAE5', D: '#FEF3C7', E: '#EDE9FE', F: '#FFEDD5' };
    const NETS = [
      { opp: [['A', 'D'], ['B', 'C'], ['E', 'F']], root: { l: 'A', ch: [{ l: 'B', d: 'N', ch: [] }, { l: 'C', d: 'S', ch: [{ l: 'D', d: 'S', ch: [] }] }, { l: 'E', d: 'W', ch: [] }, { l: 'F', d: 'E', ch: [] }] } },
      { opp: [['A', 'E'], ['B', 'C'], ['D', 'F']], root: { l: 'A', ch: [{ l: 'B', d: 'W', ch: [] }, { l: 'C', d: 'E', ch: [] }, { l: 'D', d: 'S', ch: [{ l: 'E', d: 'S', ch: [{ l: 'F', d: 'S', ch: [] }] }] }] } },
    ];
    let rootG = null; const hinges = []; let answered = false;

    const applyFold = (t) => {
      hinges.forEach((x) => { x.h.rotation.set(0, 0, 0); x.h.rotation[x.axis] = x.sign * t * (Math.PI / 2); });
      if (rootG) rootG.position.y = t * 0.5;
      document.getElementById('pr-cf-pct').textContent = `${Math.round(t * 100)}% folded`;
      document.getElementById('pr-cf-range').value = t;
    };

    const next = () => {
      answered = false;
      if (rootG) { vp.scene.remove(rootG); disposeObjectTree(rootG); }
      hinges.length = 0; rootG = new THREE.Group();
      const def = NETS[Math.floor(Math.random() * NETS.length)];
      const pair = def.opp[Math.floor(Math.random() * def.opp.length)];
      const target = pair[0]; const ans = pair[1];
      const mk = (l) => {
        const tex = makeFaceTexture(l, l === target ? '#6366F1' : COLS[l], l === target ? '#FFFFFF' : '#1E293B');
        const side = new THREE.MeshStandardMaterial({ color: 0xCBD5E1 });
        const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
        return new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.98), [side, side, top, top, side, side]);
      };
      const attach = (node, p, isR) => {
        if (isR) { p.add(mk(node.l)); node.ch.forEach((c) => attach(c, p, false)); return; }
        const h = new THREE.Group(); const o = new THREE.Group();
        let axis = 'x'; let sign = 1;
        if (node.d === 'N') { h.position.z = -0.5; o.position.z = -0.5; axis = 'x'; sign = 1; }
        else if (node.d === 'S') { h.position.z = 0.5; o.position.z = 0.5; axis = 'x'; sign = -1; }
        else if (node.d === 'E') { h.position.x = 0.5; o.position.x = 0.5; axis = 'z'; sign = 1; }
        else { h.position.x = -0.5; o.position.x = -0.5; axis = 'z'; sign = -1; }
        o.add(mk(node.l)); h.add(o); p.add(h); hinges.push({ h, axis, sign });
        node.ch.forEach((c) => attach(c, o, false));
      };
      attach(def.root, rootG, true);
      vp.scene.add(rootG);
      applyFold(0);

      document.getElementById('pr-cf-q').innerHTML = `Which face is <strong>OPPOSITE</strong> to face <strong>${target}</strong> (indigo)?`;
      const choices = ['A', 'B', 'C', 'D', 'E', 'F'].filter((x) => x !== target);
      document.getElementById('pr-cf-opts').innerHTML = choices.map((c) => `<button class="soft-btn" data-c="${c}">${c}</button>`).join('');
      document.getElementById('pr-cf-opts').querySelectorAll('.soft-btn').forEach((b) => b.addEventListener('click', () => {
        if (answered) return; answered = true;
        const ok = b.dataset.c === ans;
        this._updateScore(ok);
        applyFold(1);
        const fb = document.getElementById('pr-cf-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = ok ? `<strong>Correct!</strong> Face ${ans} is directly opposite Face ${target}.` : `<strong>Oops!</strong> Opposite of ${target} is Face <strong>${ans}</strong>. Orbit the folded cube to see why.`;
      }));
    };
    document.getElementById('pr-cf-range').addEventListener('input', (e) => applyFold(+e.target.value));
    document.getElementById('pr-cf-new').addEventListener('click', next);
    next();
  }

  /* 5. SHAPE ASSEMBLY CHALLENGE */
  _renderShapeAssembly() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Shape Assembly Challenge</h2><p>Move each piece into the matching dashed target silhouette using the X / Y / Z nudge buttons.</p></div>
        <span class="score-badge" id="pr-as-pct">Match: 0%</span>
      </div>
      <div class="canvas-card"><div class="canvas-card-head"><strong>Assembly Space</strong><span>Drag to orbit</span></div><div class="canvas-box sm" id="pr-as-3d"></div></div>
      <div class="ctrl-row" id="pr-as-parts"></div>
      <div class="ctrl-row">
        <button class="soft-btn mv" data-mv="x,-0.5">X −</button><button class="soft-btn mv" data-mv="x,0.5">X +</button>
        <button class="soft-btn mv" data-mv="y,-0.5">Y −</button><button class="soft-btn mv" data-mv="y,0.5">Y +</button>
        <button class="soft-btn mv" data-mv="z,-0.5">Z −</button><button class="soft-btn mv" data-mv="z,0.5">Z +</button>
        <button class="primary-btn small" id="pr-as-check" style="margin-left:auto">Check Fit</button>
        <button class="outline-btn small" id="pr-as-hint">Snap 1 Piece</button>
      </div>
      <div class="feedback-banner" id="pr-as-fb">Select a piece and guide it into the wireframe outline.</div>
    `;
    const vp = this._vp(document.getElementById('pr-as-3d'), { camPos: [5.5, 4.5, 6], grid: true });
    const pieces = [
      { name: 'Left Pillar', size: [1, 2, 1], color: 0x6366F1, target: [-1, 1, 0], start: [-2.5, 1, 2] },
      { name: 'Right Pillar', size: [1, 2, 1], color: 0x10B981, target: [1, 1, 0], start: [2.5, 1, 2] },
      { name: 'Top Lintel', size: [3, 1, 1], color: 0xF59E0B, target: [0, 2.5, 0], start: [0, 0.5, -2.5] },
    ];
    let sel = 0;
    pieces.forEach((p) => {
      const geo = new THREE.BoxGeometry(...p.size);
      const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x6366F1, transparent: true, opacity: 0.6 }));
      ghost.position.set(...p.target); vp.scene.add(ghost);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.45 }));
      m.position.set(...p.start); addEdgeLines(m); vp.scene.add(m);
      p.mesh = m;
    });
    const renderParts = () => {
      document.getElementById('pr-as-parts').innerHTML = pieces.map((p, i) => `<button class="soft-btn ${i === sel ? 'active' : ''}" data-i="${i}">${p.name}</button>`).join('');
      document.getElementById('pr-as-parts').querySelectorAll('.soft-btn').forEach((b) => b.addEventListener('click', () => { sel = +b.dataset.i; renderParts(); }));
    };
    const updatePct = () => {
      const ok = pieces.filter((p) => p.mesh.position.distanceTo(new THREE.Vector3(...p.target)) < 0.08).length;
      const pct = Math.round((ok / pieces.length) * 100);
      document.getElementById('pr-as-pct').textContent = `Match: ${pct}%`;
      return pct;
    };
    this.stage.querySelectorAll('.mv').forEach((b) => b.addEventListener('click', () => {
      const [ax, d] = b.dataset.mv.split(','); pieces[sel].mesh.position[ax] += +d; updatePct();
    }));
    document.getElementById('pr-as-hint').addEventListener('click', () => {
      const u = pieces.find((p) => p.mesh.position.distanceTo(new THREE.Vector3(...p.target)) > 0.08);
      if (u) { u.mesh.position.set(...u.target); updatePct(); }
    });
    document.getElementById('pr-as-check').addEventListener('click', () => {
      const pct = updatePct();
      const fb = document.getElementById('pr-as-fb');
      if (pct === 100) { this._updateScore(true); fb.className = 'feedback-banner good'; fb.innerHTML = '<strong>Perfect Fit!</strong> All 3 components align inside the archway.'; }
      else { fb.className = 'feedback-banner bad'; fb.textContent = `Currently ${pct}% aligned. Keep moving remaining pieces into place.`; }
    });
    renderParts(); updatePct();
  }

  /* 6. CROSS-SECTION ID */
  _renderCrossSectionID() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Cross-section Identification</h2><p>What 2D shape is created where the indigo plane slices through this 3D solid?</p></div>
        <button class="outline-btn small" id="pr-cs-new">New Question</button>
      </div>
      <div class="canvas-card"><div class="canvas-card-head"><strong>3D Solid &amp; Cutting Plane</strong></div><div class="canvas-box sm" id="pr-cs-3d"></div></div>
      <div class="options-grid" id="pr-cs-opts"></div>
      <div class="feedback-banner" id="pr-cs-fb">Imagine peering straight down onto the flat sliced face!</div>
    `;
    const vp = this._vp(document.getElementById('pr-cs-3d'), { camPos: [3.4, 2.7, 3.6] });
    const QUESTIONS = [
      { solid: 'cylinder', ang: 0, pos: 0, ans: 'Circle', opts: ['Circle', 'Ellipse', 'Rectangle', 'Triangle'], exp: 'Cutting a cylinder perpendicular to its axis always yields a Circle.' },
      { solid: 'cylinder', ang: 42, pos: 0, ans: 'Ellipse', opts: ['Circle', 'Ellipse', 'Square', 'Pentagon'], exp: 'Tilting the cutting plane stretches a circular slice into an Ellipse.' },
      { solid: 'cube', ang: 0, pos: 0, ans: 'Square', opts: ['Square', 'Triangle', 'Circle', 'Pentagon'], exp: 'A horizontal cut through a cube matches its square base.' },
      { solid: 'cube', ang: 35, pos: 0, ans: 'Rectangle', opts: ['Rectangle', 'Triangle', 'Circle', 'Hexagon'], exp: 'An angled plane through opposite faces elongates the square into a Rectangle.' },
      { solid: 'cone', ang: 0, pos: -0.1, ans: 'Circle', opts: ['Circle', 'Triangle', 'Square', 'Ellipse'], exp: 'A horizontal slice parallel to a cone’s base produces a smaller Circle.' },
      { solid: 'sphere', ang: 25, pos: 0.2, ans: 'Circle', opts: ['Circle', 'Ellipse', 'Square', 'Triangle'], exp: 'ANY flat cut through a sphere always creates a Circle!' },
    ];
    let mesh = null; let plane = null; let qIdx = 0; let answered = false;

    const load = (i) => {
      qIdx = i % QUESTIONS.length; answered = false;
      const q = QUESTIONS[qIdx];
      if (mesh) { vp.scene.remove(mesh); disposeObjectTree(mesh); }
      if (plane) { vp.scene.remove(plane); disposeObjectTree(plane); }
      const built = this.app.objMgr._buildGeometryForType(q.solid, 1.6);
      mesh = new THREE.Mesh(built.geometry, new THREE.MeshStandardMaterial({ color: 0x6366F1, transparent: true, opacity: 0.72, roughness: 0.45 }));
      addEdgeLines(mesh);
      const rad = q.ang * DEG; const n = new THREE.Vector3(Math.sin(rad), Math.cos(rad), 0).normalize();
      plane = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1), new THREE.MeshBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
      plane.add(new THREE.LineSegments(new THREE.EdgesGeometry(plane.geometry), new THREE.LineBasicMaterial({ color: 0xD97706 })));
      plane.position.copy(n).multiplyScalar(q.pos);
      plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      vp.scene.add(mesh, plane);

      document.getElementById('pr-cs-opts').innerHTML = q.opts.map((o) => `<button class="opt-text-btn" data-o="${o}">${o}</button>`).join('');
      document.getElementById('pr-cs-opts').querySelectorAll('.opt-text-btn').forEach((b) => b.addEventListener('click', () => {
        if (answered) return; answered = true;
        const ok = b.dataset.o === q.ans;
        b.classList.add(ok ? 'correct' : 'wrong');
        document.getElementById('pr-cs-opts').querySelector(`[data-o="${q.ans}"]`).classList.add('correct');
        this._updateScore(ok);
        const fb = document.getElementById('pr-cs-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = `<strong>${ok ? 'Correct!' : `Answer: ${q.ans}.`}</strong> ${q.exp}`;
      }));
    };
    document.getElementById('pr-cs-new').addEventListener('click', () => load(qIdx + 1));
    load(Math.floor(Math.random() * QUESTIONS.length));
  }

  /* 7. SHADOW IDENTIFICATION */
  _renderShadowID() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Shadow Identification</h2><p>The amber sphere shows the light source position. Which direction will the object's ground shadow fall?</p></div>
        <button class="outline-btn small" id="pr-sh-new">New Question</button>
      </div>
      <div class="canvas-card"><div class="canvas-card-head"><strong>3D Object &amp; Light Position</strong></div><div class="canvas-box sm" id="pr-sh-3d"></div></div>
      <div class="options-grid" id="pr-sh-opts"></div>
      <div class="feedback-banner" id="pr-sh-fb">A shadow always falls directly opposite the light source!</div>
    `;
    const vp = this._vp(document.getElementById('pr-sh-3d'), { camPos: [5.5, 4.5, 5.5], shadows: true, grid: true });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ color: 0x0F172A, opacity: 0.3 }));
    fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; vp.scene.add(fl);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 1.2), new THREE.MeshStandardMaterial({ color: 0x6366F1 }));
    box.position.y = 1.0; box.castShadow = true; vp.scene.add(box);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), new THREE.MeshBasicMaterial({ color: 0xF59E0B }));
    vp.scene.add(bulb);

    const CASES = [
      { label: 'Front-Left (−X, +Z)', pos: [-4, 4, 4], ans: 'Toward Back-Right (+X, −Z)', opts: ['Toward Front-Right', 'Toward Back-Right (+X, −Z)', 'Toward Back-Left', 'Straight Down'] },
      { label: 'Back-Right (+X, −Z)', pos: [4, 3.5, -4], ans: 'Toward Front-Left (−X, +Z)', opts: ['Toward Front-Left (−X, +Z)', 'Toward Back-Right', 'Toward Front-Right', 'No Shadow'] },
      { label: 'Right (+X)', pos: [5, 3, 0], ans: 'Toward Left (−X)', opts: ['Toward Right (+X)', 'Toward Left (−X)', 'Toward Back (−Z)', 'Toward Front (+Z)'] },
    ];
    let idx = 0; let answered = false;

    const load = (i) => {
      idx = i % CASES.length; answered = false;
      const c = CASES[idx];
      bulb.position.set(...c.pos);
      vp.keyLight.position.set(...c.pos);
      fl.visible = false; // hide shadow until answered!
      document.getElementById('pr-sh-opts').innerHTML = c.opts.map((o) => `<button class="opt-text-btn" data-o="${o}">${o}</button>`).join('');
      document.getElementById('pr-sh-opts').querySelectorAll('.opt-text-btn').forEach((b) => b.addEventListener('click', () => {
        if (answered) return; answered = true;
        fl.visible = true;
        const ok = b.dataset.o === c.ans;
        b.classList.add(ok ? 'correct' : 'wrong');
        document.getElementById('pr-sh-opts').querySelector(`[data-o="${c.ans}"]`).classList.add('correct');
        this._updateScore(ok);
        const fb = document.getElementById('pr-sh-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = `<strong>${ok ? 'Correct!' : 'Shadow revealed!'}</strong> Light is at ${c.label}, so the shadow stretches <strong>${c.ans}</strong>.`;
      }));
    };
    document.getElementById('pr-sh-new').addEventListener('click', () => load(idx + 1));
    load(0);
  }

  /* 8. PERSPECTIVE IDENTIFICATION */
  _renderPerspectiveID() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Perspective Identification</h2><p>Identify the camera viewpoint / perspective type shown below.</p></div>
        <button class="outline-btn small" id="pr-pe-new">New Question</button>
      </div>
      <div class="canvas-card"><div class="canvas-card-head"><strong>Perspective Snapshot</strong></div><div class="canvas-box sm" id="pr-pe-3d"></div></div>
      <div class="options-grid" id="pr-pe-opts"></div>
      <div class="feedback-banner" id="pr-pe-fb">Look at how the vertical and horizontal edges converge!</div>
    `;
    const vp = this._vp(document.getElementById('pr-pe-3d'), { camPos: [0, 1.2, 5.5], grid: true });
    vp.controls.enableRotate = false;
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.0), new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.5 }));
    b.position.y = 1.1; addEdgeLines(b); vp.scene.add(b);

    const Q = [
      { pos: [0, 1.1, 5.8], tgt: [0, 1.1, 0], ans: '1-Point Perspective', opts: ['1-Point Perspective', '2-Point Perspective', "Bird's-Eye View", "Worm's-Eye View"] },
      { pos: [4.2, 1.1, 4.2], tgt: [0, 1.1, 0], ans: '2-Point Perspective', opts: ['1-Point Perspective', '2-Point Perspective', "Bird's-Eye View", 'Top Orthographic'] },
      { pos: [0.4, 7.6, 1.8], tgt: [0, 0.5, 0], ans: "Bird's-Eye View", opts: ['1-Point Perspective', 'Low Angle', "Bird's-Eye View", 'Eye-Level'] },
      { pos: [2.8, -0.3, 2.8], tgt: [0, 1.8, 0], ans: "Worm's-Eye View", opts: ["Bird's-Eye View", 'High Angle', "Worm's-Eye View", 'Front View'] },
    ];
    let idx = 0; let answered = false;
    const load = (i) => {
      idx = i % Q.length; answered = false;
      const q = Q[idx];
      vp.camera.position.set(...q.pos); vp.controls.target.set(...q.tgt); vp.controls.update();
      document.getElementById('pr-pe-opts').innerHTML = q.opts.map((o) => `<button class="opt-text-btn" data-o="${o}">${o}</button>`).join('');
      document.getElementById('pr-pe-opts').querySelectorAll('.opt-text-btn').forEach((btn) => btn.addEventListener('click', () => {
        if (answered) return; answered = true;
        const ok = btn.dataset.o === q.ans;
        btn.classList.add(ok ? 'correct' : 'wrong');
        document.getElementById('pr-pe-opts').querySelector(`[data-o="${q.ans}"]`).classList.add('correct');
        this._updateScore(ok);
        const fb = document.getElementById('pr-pe-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = `<strong>${ok ? 'Correct!' : `Answer: ${q.ans}.`}</strong> You can test this exact viewpoint in Visualisation Tools → Perspective Guides.`;
      }));
    };
    document.getElementById('pr-pe-new').addEventListener('click', () => load(idx + 1));
    load(0);
  }

  /* 9. CAMERA VIEW IDENTIFICATION */
  _renderCamViewID() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div><h2>Camera View Identification</h2><p>Which side of the 3D object produces this flat projection?</p></div>
        <button class="outline-btn small" id="pr-cv-new">New Question</button>
      </div>
      <div class="lab-dual">
        <div class="canvas-card"><div class="canvas-card-head"><strong>3D Object</strong><span>Colors mark Front/Side/Top orientation</span></div><div class="canvas-box xs" id="pr-cv-3d"></div></div>
        <div class="proj-card"><div class="canvas-card-head"><strong>Target Flat Projection</strong></div><div class="svg-stage" id="pr-cv-svg"></div></div>
      </div>
      <div class="options-grid" id="pr-cv-opts"></div>
      <div class="feedback-banner" id="pr-cv-fb">Compare the block heights and columns carefully.</div>
    `;
    const vp = this._vp(document.getElementById('pr-cv-3d'), { camPos: [4.5, 3.8, 4.5], ortho: true, orthoSize: 5 });
    const voxels = [[0,0,0],[1,0,0],[2,0,0],[0,1,0],[0,2,0],[2,0,1],[1,0,2]];
    const box = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    voxels.forEach(([x, y, z]) => {
      const m = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: [0x6366F1, 0x10B981, 0xF59E0B][y] || 0x6366F1 }));
      m.position.set(x - 1, y - 1, z - 1); addEdgeLines(m); vp.scene.add(m);
    });
    const VIEWS = [
      { key: 'front', label: 'Front View (+Z)' },
      { key: 'side', label: 'Right Side View (+X)' },
      { key: 'top', label: 'Top View (+Y)' },
      { key: 'back', label: 'Back View (−Z)' },
    ];
    let idx = 0; let answered = false;
    const load = (i) => {
      idx = i % VIEWS.length; answered = false;
      const v = VIEWS[idx];
      document.getElementById('pr-cv-svg').innerHTML = voxelGridToSVG(projectVoxelsTo2D(voxels, v.key), v.label, 140);
      document.getElementById('pr-cv-opts').innerHTML = VIEWS.map((o) => `<button class="opt-text-btn" data-o="${o.label}">${o.label}</button>`).join('');
      document.getElementById('pr-cv-opts').querySelectorAll('.opt-text-btn').forEach((b) => b.addEventListener('click', () => {
        if (answered) return; answered = true;
        const ok = b.dataset.o === v.label;
        b.classList.add(ok ? 'correct' : 'wrong');
        document.getElementById('pr-cv-opts').querySelector(`[data-o="${v.label}"]`).classList.add('correct');
        this._updateScore(ok);
        const fb = document.getElementById('pr-cv-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.innerHTML = `<strong>${ok ? 'Correct!' : `Answer: ${v.label}.`}</strong> Darker indigo blocks are closer to the camera.`;
      }));
    };
    document.getElementById('pr-cv-new').addEventListener('click', () => load(idx + 1));
    load(0);
  }
}
