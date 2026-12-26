/* ShapeLab 3D — Interactive UCEED Practice Mode (6 dedicated simulators) */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function createMiniViewport(container, { camPos = [5, 4, 5], bg = 0x0b0f17, ortho = false } = {}) {
  const w = Math.max(container.clientWidth || 320, 200);
  const h = Math.max(container.clientHeight || 260, 180);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);

  let camera;
  if (ortho) {
    const a = w / h;
    camera = new THREE.OrthographicCamera(-3 * a, 3 * a, 3, -3, -50, 50);
  } else {
    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
  }
  camera.position.set(...camPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;

  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  const dl = new THREE.DirectionalLight(0xffffff, 1.3);
  dl.position.set(6, 10, 8);
  scene.add(dl);
  const fl = new THREE.DirectionalLight(0x8bb8ff, 0.5);
  fl.position.set(-6, -4, -6);
  scene.add(fl);

  let disposed = false;
  let rafId = 0;
  let onFrame = null;
  const loop = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);
    controls.update();
    if (onFrame) onFrame();
    renderer.render(scene, camera);
  };
  loop();

  const onResize = () => {
    if (disposed) return;
    const nw = container.clientWidth;
    const nh = container.clientHeight;
    if (nw <= 0 || nh <= 0) return;
    const a = nw / nh;
    if (ortho) {
      camera.left = -3 * a; camera.right = 3 * a;
      camera.top = 3; camera.bottom = -3;
    } else {
      camera.aspect = a;
    }
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  ro?.observe(container);

  return {
    scene, camera, renderer, controls,
    setOnFrame(fn) { onFrame = fn; },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

function disposeSceneMeshes(obj) {
  obj.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) {
      if (Array.isArray(c.material)) c.material.forEach((m) => { m.map?.dispose(); m.dispose(); });
      else { c.material.map?.dispose(); c.material.dispose(); }
    }
  });
}

function makeFaceTexture(label, bgColor, textColor = '#0f172a', arrowDir = 0) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(15,23,42,0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);

  // Subtle top orientation tick
  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(arrowDir);
  ctx.fillStyle = textColor;
  ctx.globalAlpha = 0.25;
  ctx.beginPath(); ctx.moveTo(0, -104); ctx.lineTo(-18, -76); ctx.lineTo(18, -76); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.fillStyle = textColor;
  ctx.font = 'bold 116px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class UCEEDLab {
  constructor(app) {
    this.app = app;
    this.modal = document.getElementById('uceed-modal');
    this.content = document.getElementById('uceed-content');
    this.activeTab = 'rotation';
    this.viewports = [];
    this.score = 0;
    this.streak = 0;
    this._animTimers = [];

    this._bindTabs();
  }

  _bindTabs() {
    document.querySelectorAll('.uceed-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        this.switchTab(mode);
      });
    });
    document.getElementById('btn-uceed-close')?.addEventListener('click', () => this.close());
    document.getElementById('btn-uceed-exit')?.addEventListener('click', () => this.close());
  }

  open(tab = 'rotation') {
    this.modal.style.display = 'flex';
    this.app.uceedActive = true;
    this.switchTab(tab);
  }

  close() {
    this._cleanup();
    this.modal.style.display = 'none';
    this.app.uceedActive = false;
  }

  _cleanup() {
    for (const vp of this.viewports) vp.dispose();
    this.viewports = [];
    for (const t of this._animTimers) clearInterval(t);
    this._animTimers = [];
  }

  switchTab(mode) {
    this._cleanup();
    this.activeTab = mode;
    document.querySelectorAll('.uceed-tab').forEach((btn) => {
      btn.classList.toggle('uceed-tab-active', btn.dataset.mode === mode);
    });
    switch (mode) {
      case 'rotation': this._renderMentalRotation(); break;
      case 'folding': this._renderCubeFolding(); break;
      case 'assembly': this._renderAssembly(); break;
      case 'missing': this._renderMissingView(); break;
      case 'analysis': this._renderSurfaceAnalysis(); break;
      case 'cutting': this._renderCuttingFolding(); break;
    }
  }

  _updateScoreBadge() {
    const el = document.getElementById('uceed-score');
    if (el) el.textContent = `Score: ${this.score}  |  Streak: ${this.streak}`;
  }

  /* =========================================================
   * A. MENTAL ROTATION
   * ========================================================= */
  _renderMentalRotation() {
    this.content.innerHTML = `
      <div class="uc-layout">
        <div class="uc-top">
          <div>
            <h3>Mental Rotation Challenge</h3>
            <p class="uc-desc">Orbit both 3D sculptures. Are they the <strong>exact same object</strong> (just rotated) or a <strong>mirror reflection</strong> (chiral twin)?</p>
          </div>
          <div class="uc-score-pill" id="uceed-score">Score: ${this.score}  |  Streak: ${this.streak}</div>
        </div>
        <div class="uc-dual-views">
          <div class="uc-canvas-card">
            <div class="uc-card-label">Reference Object</div>
            <div class="uc-canvas-box" id="uc-rot-left"></div>
          </div>
          <div class="uc-canvas-card">
            <div class="uc-card-label">Test Object (Drag to Rotate)</div>
            <div class="uc-canvas-box" id="uc-rot-right"></div>
          </div>
        </div>
        <div class="uc-actions">
          <button class="uceed-btn uceed-btn-primary" id="uc-rot-same">Same Object (Rotated)</button>
          <button class="uceed-btn uc-btn-warn" id="uc-rot-mirror">Mirror / Different</button>
          <button class="uceed-btn" id="uc-rot-align">Show Aligned</button>
          <button class="uceed-btn" id="uc-rot-new">New Pair</button>
        </div>
        <div class="uc-status" id="uc-rot-status">Inspect carefully — try rotating the test object mentally before dragging!</div>
      </div>
    `;

    const vpL = createMiniViewport(document.getElementById('uc-rot-left'), { camPos: [4.2, 3.4, 4.4] });
    const vpR = createMiniViewport(document.getElementById('uc-rot-right'), { camPos: [4.2, 3.4, 4.4] });
    this.viewports.push(vpL, vpR);

    let state = { isMirror: false, answered: false, targetGroup: null, refGroup: null };

    const buildPolycube = (coords, color, mirrorX = false) => {
      const g = new THREE.Group();
      const box = new THREE.BoxGeometry(0.96, 0.96, 0.96);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x0f172a });
      const edgesGeo = new THREE.EdgesGeometry(box);

      // center coordinates
      const xs = coords.map((c) => (mirrorX ? -c[0] : c[0]));
      const ys = coords.map((c) => c[1]);
      const zs = coords.map((c) => c[2]);
      const cx = xs.reduce((a, b) => a + b, 0) / coords.length;
      const cy = ys.reduce((a, b) => a + b, 0) / coords.length;
      const cz = zs.reduce((a, b) => a + b, 0) / coords.length;

      coords.forEach((c, i) => {
        const m = new THREE.Mesh(box, mat.clone());
        if (i === 0) m.material.color.set(0xfbbf24); // subtle anchor cube
        m.position.set((mirrorX ? -c[0] : c[0]) - cx, c[1] - cy, c[2] - cz);
        const line = new THREE.LineSegments(edgesGeo, edgeMat);
        m.add(line);
        g.add(m);
      });
      return g;
    };

    const generatePair = () => {
      if (state.refGroup) { vpL.scene.remove(state.refGroup); disposeSceneMeshes(state.refGroup); }
      if (state.targetGroup) { vpR.scene.remove(state.targetGroup); disposeSceneMeshes(state.targetGroup); }

      // Always generate a genuinely asymmetric chiral sculpture
      const armLen = 2 + Math.floor(Math.random() * 2);
      const towerH = 1 + Math.floor(Math.random() * 2);
      const sideSign = Math.random() < 0.5 ? 1 : -1;
      const coords = [[0, 0, 0]];
      for (let i = 1; i <= armLen; i++) coords.push([i, 0, 0]);
      for (let j = 1; j <= towerH; j++) coords.push([0, j, 0]);
      coords.push([armLen, 0, sideSign]);
      coords.push([0, towerH, -sideSign]);

      const isMirror = Math.random() < 0.5;
      const refG = buildPolycube(coords, 0x6ee7b7, false);
      const testG = buildPolycube(coords, 0x7c8df0, isMirror);

      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          (1 + Math.floor(Math.random() * 3)) * Math.PI / 2,
          (1 + Math.floor(Math.random() * 3)) * Math.PI / 2,
          Math.floor(Math.random() * 4) * Math.PI / 2
        )
      );
      testG.quaternion.copy(q);

      vpL.scene.add(refG);
      vpR.scene.add(testG);
      vpL.camera.position.set(5.8, 4.4, 6.0); vpL.controls.target.set(0, 0, 0); vpL.controls.update();
      vpR.camera.position.set(5.8, 4.4, 6.0); vpR.controls.target.set(0, 0, 0); vpR.controls.update();

      state = { isMirror, answered: false, targetGroup: testG, refGroup: refG };
      const st = document.getElementById('uc-rot-status');
      st.textContent = 'Are these two 3D sculptures identical after rotation, or mirror images?';
      st.className = 'uc-status';
    };

    const answer = (guessSame) => {
      if (state.answered) return;
      state.answered = true;
      const correct = guessSame !== state.isMirror;
      if (correct) { this.score += 10; this.streak++; }
      else { this.streak = 0; }
      this._updateScoreBadge();
      const st = document.getElementById('uc-rot-status');
      st.textContent = correct
        ? `Correct! They are ${state.isMirror ? 'mirror reflections (chiral opposites).' : 'the exact same object rotated in 3D.'}`
        : `Not quite — they are actually ${state.isMirror ? 'mirror reflections, so no 3D rotation can match them.' : 'identical after 3D rotation!'}`;
      st.className = `uc-status ${correct ? 'good' : 'bad'}`;
    };

    document.getElementById('uc-rot-same').addEventListener('click', () => answer(true));
    document.getElementById('uc-rot-mirror').addEventListener('click', () => answer(false));
    document.getElementById('uc-rot-align').addEventListener('click', () => {
      if (!state.targetGroup) return;
      state.targetGroup.quaternion.set(0, 0, 0, 1);
      vpR.camera.position.copy(vpL.camera.position);
      vpR.controls.target.set(0, 0, 0);
      vpR.controls.update();
      const st = document.getElementById('uc-rot-status');
      st.textContent = state.isMirror
        ? 'Aligned! Notice how the side branch points the OPPOSITE way — it is a mirror image.'
        : 'Aligned! Every single block matches identically.';
      st.className = 'uc-status info';
    });
    document.getElementById('uc-rot-new').addEventListener('click', generatePair);
    generatePair();
  }

  /* =========================================================
   * B. CUBE FOLDING SIMULATOR
   * ========================================================= */
  _renderCubeFolding() {
    this.content.innerHTML = `
      <div class="uc-layout">
        <div class="uc-top">
          <div>
            <h3>Cube Folding Simulator</h3>
            <p class="uc-desc">Drag the <strong>Fold Progress</strong> slider from 0% (2D net) to 100% (3D cube) and identify opposite/adjacent faces!</p>
          </div>
          <div class="uc-score-pill" id="uceed-score">Score: ${this.score}  |  Streak: ${this.streak}</div>
        </div>
        <div class="uc-canvas-card wide">
          <div class="uc-canvas-box tall" id="uc-fold-view"></div>
        </div>
        <div class="uc-slider-row">
          <label for="uc-fold-range">Fold Progress: <strong id="uc-fold-pct">0%</strong></label>
          <input type="range" id="uc-fold-range" min="0" max="1" step="0.01" value="0" />
          <button class="uceed-btn uceed-btn-primary" id="uc-fold-anim">Animate Fold</button>
        </div>
        <div class="uc-actions">
          <span class="uc-inline-label">Net Layout:</span>
          <button class="uceed-btn net-btn active" data-net="cross">Cross</button>
          <button class="uceed-btn net-btn" data-net="t">T-Shape</button>
          <button class="uceed-btn net-btn" data-net="l">L-Shape</button>
          <button class="uceed-btn net-btn" data-net="stairs">Staircase</button>
          <span class="uc-sep"></span>
          <button class="uceed-btn" id="uc-fold-pairs">Highlight Opposite Pairs</button>
        </div>
        <div class="uc-quiz-bar" id="uc-fold-quiz"></div>
        <div class="uc-status" id="uc-fold-status">Click a net layout or drag the slider to fold into a 3D cube.</div>
      </div>
    `;

    const vp = createMiniViewport(document.getElementById('uc-fold-view'), { camPos: [3.2, 3.6, 3.8] });
    this.viewports.push(vp);

    const COLORS = {
      A: '#f87171', B: '#60a5fa', C: '#6ee7b7',
      D: '#fbbf24', E: '#a78bfa', F: '#fb923c',
    };

    // Each net defines a tree of hinges starting from base face lying in XZ plane (normal +Y)
    // dir: 'N' (-Z), 'S' (+Z), 'E' (+X), 'W' (-X) relative to parent face local space
    const NETS = {
      cross: {
        name: 'Cross Net',
        root: { label: 'A', children: [
          { label: 'B', dir: 'N', children: [] },
          { label: 'C', dir: 'S', children: [{ label: 'D', dir: 'S', children: [] }] },
          { label: 'E', dir: 'W', children: [] },
          { label: 'F', dir: 'E', children: [] },
        ]},
        opposites: [['A', 'D'], ['B', 'C'], ['E', 'F']],
      },
      t: {
        name: 'T-Shape Net',
        root: { label: 'A', children: [
          { label: 'B', dir: 'W', children: [] },
          { label: 'C', dir: 'E', children: [] },
          { label: 'D', dir: 'S', children: [
            { label: 'E', dir: 'S', children: [
              { label: 'F', dir: 'S', children: [] },
            ]},
          ]},
        ]},
        opposites: [['A', 'E'], ['B', 'C'], ['D', 'F']],
      },
      l: {
        name: 'L-Shape Net',
        root: { label: 'A', children: [
          { label: 'B', dir: 'N', children: [{ label: 'F', dir: 'E', children: [] }] },
          { label: 'C', dir: 'S', children: [{ label: 'D', dir: 'S', children: [] }] },
          { label: 'E', dir: 'W', children: [] },
        ]},
        opposites: [['A', 'D'], ['B', 'C'], ['E', 'F']],
      },
      stairs: {
        name: 'Staircase Net',
        root: { label: 'A', children: [
          { label: 'B', dir: 'N', children: [{ label: 'C', dir: 'E', children: [] }] },
          { label: 'D', dir: 'E', children: [{ label: 'E', dir: 'S', children: [{ label: 'F', dir: 'E', children: [] }] }] },
        ]},
        opposites: [['A', 'F'], ['B', 'E'], ['C', 'D']],
      },
    };

    const S = 1.0;
    const hinges = [];
    let rootGroup = null;
    let currentNetKey = 'cross';
    let foldT = 0;

    const makeFaceMesh = (label) => {
      const geo = new THREE.BoxGeometry(S * 0.98, 0.04, S * 0.98);
      const tex = makeFaceTexture(label, COLORS[label]);
      const sideMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
      const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
      const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, topMat, sideMat, sideMat]);
      mesh.userData.faceLabel = label;
      return mesh;
    };

    const buildNet = (key) => {
      currentNetKey = key;
      if (rootGroup) { vp.scene.remove(rootGroup); disposeSceneMeshes(rootGroup); }
      hinges.length = 0;
      rootGroup = new THREE.Group();
      const def = NETS[key];

      const attachNode = (node, parentGroup, isRoot = false) => {
        if (isRoot) {
          const m = makeFaceMesh(node.label);
          parentGroup.add(m);
          node.children.forEach((ch) => attachNode(ch, parentGroup, false));
          return;
        }
        const hinge = new THREE.Group();
        let axis = 'x';
        let sign = 1;
        if (node.dir === 'N') { hinge.position.set(0, 0, -S / 2); axis = 'x'; sign = 1; }
        else if (node.dir === 'S') { hinge.position.set(0, 0, S / 2); axis = 'x'; sign = -1; }
        else if (node.dir === 'E') { hinge.position.set(S / 2, 0, 0); axis = 'z'; sign = 1; }
        else if (node.dir === 'W') { hinge.position.set(-S / 2, 0, 0); axis = 'z'; sign = -1; }

        const offset = new THREE.Group();
        if (node.dir === 'N') offset.position.set(0, 0, -S / 2);
        else if (node.dir === 'S') offset.position.set(0, 0, S / 2);
        else if (node.dir === 'E') offset.position.set(S / 2, 0, 0);
        else if (node.dir === 'W') offset.position.set(-S / 2, 0, 0);

        const m = makeFaceMesh(node.label);
        offset.add(m);
        hinge.add(offset);
        parentGroup.add(hinge);
        hinges.push({ hinge, axis, sign });

        node.children.forEach((ch) => attachNode(ch, offset, false));
      };

      attachNode(def.root, rootGroup, true);
      vp.scene.add(rootGroup);
      applyFold(foldT);
      renderQuiz();
    };

    const applyFold = (t) => {
      foldT = t;
      const angle = t * (Math.PI / 2);
      for (const h of hinges) {
        h.hinge.rotation.set(0, 0, 0);
        h.hinge.rotation[h.axis] = h.sign * angle;
      }
      if (rootGroup) rootGroup.position.y = t * 0.5;
      document.getElementById('uc-fold-pct').textContent = `${Math.round(t * 100)}%`;
      document.getElementById('uc-fold-range').value = t;
    };

    const renderQuiz = () => {
      const def = NETS[currentNetKey];
      const pair = def.opposites[Math.floor(Math.random() * def.opposites.length)];
      const target = pair[0];
      const ans = pair[1];
      const opts = ['A', 'B', 'C', 'D', 'E', 'F'].filter((l) => l !== target);
      const qEl = document.getElementById('uc-fold-quiz');
      qEl.innerHTML = `
        <span class="uc-quiz-prompt">Quick Check: When folded into a cube, which face is <strong>OPPOSITE</strong> to face <strong style="color:${COLORS[target]}">${target}</strong>?</span>
        <div class="uc-quiz-opts">
          ${opts.map((o) => `<button class="uceed-btn uc-opt-btn" data-opt="${o}" style="border-color:${COLORS[o]}">${o}</button>`).join('')}
        </div>
      `;
      qEl.querySelectorAll('.uc-opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.opt;
          const ok = picked === ans;
          if (ok) { this.score += 10; this.streak++; }
          else this.streak = 0;
          this._updateScoreBadge();
          const st = document.getElementById('uc-fold-status');
          st.textContent = ok
            ? `Correct! Face ${target} is directly opposite Face ${ans}. Try folding to 100% to verify!`
            : `Oops — Face ${picked} is adjacent to ${target}. Opposite of ${target} is Face ${ans}!`;
          st.className = `uc-status ${ok ? 'good' : 'bad'}`;
        });
      });
    };

    document.getElementById('uc-fold-range').addEventListener('input', (e) => {
      applyFold(parseFloat(e.target.value));
    });

    document.getElementById('uc-fold-anim').addEventListener('click', () => {
      const goingUp = foldT < 0.5;
      const start = foldT;
      const target = goingUp ? 1 : 0;
      let step = 0;
      const total = 45;
      const timer = setInterval(() => {
        step++;
        const k = step / total;
        const ease = k < 0.5 ? 2 * k * k : -1 + (4 - 2 * k) * k;
        applyFold(start + (target - start) * ease);
        if (step >= total) clearInterval(timer);
      }, 16);
      this._animTimers.push(timer);
    });

    document.getElementById('uc-fold-pairs').addEventListener('click', () => {
      const def = NETS[currentNetKey];
      const st = document.getElementById('uc-fold-status');
      st.textContent = `Opposite face pairs for ${def.name}: ${def.opposites.map((p) => `(${p[0]} ↔ ${p[1]})`).join('  ')}. Every other pair shares an edge (adjacent).`;
      st.className = 'uc-status info';
    });

    this.content.querySelectorAll('.net-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.content.querySelectorAll('.net-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        buildNet(btn.dataset.net);
      });
    });

    buildNet('cross');
  }

  /* =========================================================
   * C. 3D OBJECT ASSEMBLY
   * ========================================================= */
  _renderAssembly() {
    this.content.innerHTML = `
      <div class="uc-layout">
        <div class="uc-top">
          <div>
            <h3>3D Object Assembly</h3>
            <p class="uc-desc">Select each block and move it into the <strong>translucent target silhouette</strong> to assemble the structure!</p>
          </div>
          <div class="uc-score-pill" id="uc-asm-pct">Match: 0%</div>
        </div>
        <div class="uc-canvas-card wide">
          <div class="uc-canvas-box tall" id="uc-asm-view"></div>
        </div>
        <div class="uc-actions" id="uc-asm-parts"></div>
        <div class="uc-actions">
          <span class="uc-inline-label">Move Selected:</span>
          <button class="uceed-btn" data-mv="x,-1">X -</button>
          <button class="uceed-btn" data-mv="x,1">X +</button>
          <button class="uceed-btn" data-mv="y,-1">Y -</button>
          <button class="uceed-btn" data-mv="y,1">Y +</button>
          <button class="uceed-btn" data-mv="z,-1">Z -</button>
          <button class="uceed-btn" data-mv="z,1">Z +</button>
          <span class="uc-sep"></span>
          <button class="uceed-btn uceed-btn-primary" id="uc-asm-check">Verify</button>
          <button class="uceed-btn" id="uc-asm-hint">Auto-Place 1</button>
          <button class="uceed-btn" id="uc-asm-new">New Target</button>
        </div>
        <div class="uc-status" id="uc-asm-status">Pick a block button above, then nudge X / Y / Z until it snaps inside the wireframe ghost.</div>
      </div>
    `;

    const vp = createMiniViewport(document.getElementById('uc-asm-view'), { camPos: [6, 5.2, 6.5] });
    vp.scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1b2230));
    this.viewports.push(vp);

    const CHALLENGES = [
      {
        name: 'Archway',
        pieces: [
          { name: 'Left Pillar', size: [1, 2, 1], color: 0x60a5fa, target: [-1, 1, 0], start: [-3, 1, 2] },
          { name: 'Right Pillar', size: [1, 2, 1], color: 0xf87171, target: [1, 1, 0], start: [3, 1, 2] },
          { name: 'Top Lintel', size: [3, 1, 1], color: 0xfbbf24, target: [0, 2.5, 0], start: [0, 0.5, -3] },
        ],
      },
      {
        name: 'Stepped Tower',
        pieces: [
          { name: 'Base Block', size: [3, 1, 1], color: 0x6ee7b7, target: [0, 0.5, 0], start: [-2, 0.5, 3] },
          { name: 'Mid Block', size: [2, 1, 1], color: 0x7c8df0, target: [-0.5, 1.5, 0], start: [2.5, 0.5, 2.5] },
          { name: 'Top Cube', size: [1, 1, 1], color: 0xf472b6, target: [-1, 2.5, 0], start: [0, 0.5, -3] },
        ],
      },
      {
        name: 'Corner Monument',
        pieces: [
          { name: 'Floor Slab', size: [2, 1, 2], color: 0x38bdf8, target: [0, 0.5, 0], start: [2.5, 0.5, 2.5] },
          { name: 'Tall Pillar', size: [1, 2, 1], color: 0xfb923c, target: [-0.5, 2, -0.5], start: [-3, 1, -2] },
          { name: 'Side Step', size: [1, 1, 1], color: 0xa78bfa, target: [0.5, 1.5, -0.5], start: [-3, 0.5, 2] },
        ],
      },
    ];

    let curIdx = 0;
    let items = [];
    let selectedIdx = 0;
    let group = null;

    const loadChallenge = (idx) => {
      curIdx = idx % CHALLENGES.length;
      if (group) { vp.scene.remove(group); disposeSceneMeshes(group); }
      group = new THREE.Group();
      items = [];
      const ch = CHALLENGES[curIdx];

      ch.pieces.forEach((p, i) => {
        const geo = new THREE.BoxGeometry(...p.size);
        const ghost = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.55 })
        );
        ghost.position.set(...p.target);
        group.add(ghost);

        const ghostFill = new THREE.Mesh(
          geo,
          new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.08, depthWrite: false })
        );
        ghostFill.position.set(...p.target);
        group.add(ghostFill);

        const mat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.4 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(...p.start);
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x0f172a })));
        group.add(mesh);

        items.push({ ...p, mesh });
      });

      vp.scene.add(group);
      selectedIdx = 0;
      renderPartButtons();
      updateMatch();
      const st = document.getElementById('uc-asm-status');
      st.textContent = `Target: ${ch.name}. Align all ${ch.pieces.length} pieces inside the green target silhouette.`;
      st.className = 'uc-status';
    };

    const renderPartButtons = () => {
      const wrap = document.getElementById('uc-asm-parts');
      wrap.innerHTML = '<span class="uc-inline-label">Pieces:</span>' + items.map((it, i) =>
        `<button class="uceed-btn part-btn ${i === selectedIdx ? 'active' : ''}" data-i="${i}" style="border-left:4px solid #${it.color.toString(16).padStart(6, '0')}">${it.name}</button>`
      ).join('');
      wrap.querySelectorAll('.part-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedIdx = Number(btn.dataset.i);
          renderPartButtons();
        });
      });
    };

    const updateMatch = () => {
      let ok = 0;
      for (const it of items) {
        const d = it.mesh.position.distanceTo(new THREE.Vector3(...it.target));
        if (d < 0.05) ok++;
      }
      const pct = Math.round((ok / items.length) * 100);
      document.getElementById('uc-asm-pct').textContent = `Match: ${pct}%`;
      return pct;
    };

    this.content.querySelectorAll('[data-mv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [axis, dir] = btn.dataset.mv.split(',');
        const it = items[selectedIdx];
        if (!it) return;
        it.mesh.position[axis] += Number(dir) * 0.5;
        updateMatch();
      });
    });

    document.getElementById('uc-asm-check').addEventListener('click', () => {
      const pct = updateMatch();
      const st = document.getElementById('uc-asm-status');
      if (pct === 100) {
        this.score += 15; this.streak++;
        st.textContent = '100% Perfect Assembly! Every piece fits the target silhouette.';
        st.className = 'uc-status good';
      } else {
        st.textContent = `Currently ${pct}% aligned. Keep moving unaligned pieces by 0.5 steps into the wireframe.`;
        st.className = 'uc-status bad';
      }
    });

    document.getElementById('uc-asm-hint').addEventListener('click', () => {
      const unplaced = items.find((it) => it.mesh.position.distanceTo(new THREE.Vector3(...it.target)) > 0.05);
      if (!unplaced) return;
      unplaced.mesh.position.set(...unplaced.target);
      updateMatch();
      document.getElementById('uc-asm-status').textContent = `Snapped "${unplaced.name}" to its target slot.`;
    });

    document.getElementById('uc-asm-new').addEventListener('click', () => loadChallenge(curIdx + 1));
    loadChallenge(0);
  }

  /* =========================================================
   * D. MISSING VIEW (ORTHOGRAPHIC PROJECTIONS)
   * ========================================================= */
  _renderMissingView() {
    this.content.innerHTML = `
      <div class="uc-layout">
        <div class="uc-top">
          <div>
            <h3>Missing Orthographic View</h3>
            <p class="uc-desc">Analyze the 3D block object and the two given orthographic views. Pick the correct <strong>missing projection</strong>!</p>
          </div>
          <div class="uc-score-pill" id="uceed-score">Score: ${this.score}  |  Streak: ${this.streak}</div>
        </div>
        <div class="uc-missing-grid">
          <div class="uc-canvas-card">
            <div class="uc-card-label">3D Object (Drag to Inspect)</div>
            <div class="uc-canvas-box" id="uc-miss-3d"></div>
          </div>
          <div class="uc-proj-trio" id="uc-miss-views"></div>
        </div>
        <div class="uc-options-grid" id="uc-miss-opts"></div>
        <div class="uc-actions">
          <button class="uceed-btn" id="uc-miss-snap">Snap 3D to Missing View</button>
          <button class="uceed-btn uceed-btn-primary" id="uc-miss-new">New Challenge</button>
        </div>
        <div class="uc-status" id="uc-miss-status">Select the option (A–D) that matches the missing view.</div>
      </div>
    `;

    const vp = createMiniViewport(document.getElementById('uc-miss-3d'), { camPos: [4.5, 4, 4.5], ortho: true });
    this.viewports.push(vp);

    let state = { voxels: [], missing: 'top', answerIdx: 0, objGroup: null, answered: false };

    const project2D = (voxels, view) => {
      // Map 3D voxel [x,y,z] (in 0..2) to 2D cell [u,v] (in 0..2) with depth height coloring
      const grid = Array.from({ length: 3 }, () => Array(3).fill(-1));
      for (const [x, y, z] of voxels) {
        let u, v, d;
        if (view === 'front') { u = x; v = 2 - y; d = z; }      // looking from +Z
        else if (view === 'side') { u = 2 - z; v = 2 - y; d = x; } // looking from +X
        else { u = x; v = z; d = y; }                           // top looking from +Y
        if (d > grid[v][u]) grid[v][u] = d;
      }
      return grid;
    };

    const gridToSVG = (grid, label = '') => {
      const shades = ['#1e293b', '#60a5fa', '#93c5fd', '#dbeafe'];
      let cells = '';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const d = grid[r][c];
          const fill = d >= 0 ? shades[Math.min(d + 1, 3)] : '#0f172a';
          cells += `<rect x="${c * 28 + 8}" y="${r * 28 + 8}" width="26" height="26" rx="3" fill="${fill}" stroke="#334155" stroke-width="1.5"/>`;
        }
      }
      return `<svg viewBox="0 0 100 100" width="96" height="96" aria-label="${label}">${cells}</svg>`;
    };

    const flipH = (g) => g.map((row) => [...row].reverse());
    const flipV = (g) => [...g].reverse().map((row) => [...row]);
    const mutateOne = (g) => {
      const copy = g.map((row) => [...row]);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          if (copy[r][c] < 0) { copy[r][c] = 1; return copy; }
        }
      }
      copy[0][0] = -1;
      return copy;
    };
    const keyOf = (g) => JSON.stringify(g);

    const newChallenge = () => {
      if (state.objGroup) { vp.scene.remove(state.objGroup); disposeSceneMeshes(state.objGroup); }

      // Random asymmetric 5-7 voxel cluster in 3x3x3
      const presets = [
        [[0,0,0],[1,0,0],[2,0,0],[0,1,0],[0,2,0],[2,0,1],[1,0,2]],
        [[0,0,0],[1,0,0],[1,0,1],[1,0,2],[0,1,0],[1,1,1],[2,0,0]],
        [[0,0,2],[1,0,2],[2,0,2],[2,0,1],[2,0,0],[0,1,2],[2,1,0],[2,2,0]],
        [[0,0,0],[0,0,1],[1,0,1],[2,0,1],[1,1,1],[1,2,1],[2,0,2]],
      ];
      const voxels = presets[Math.floor(Math.random() * presets.length)];
      const views = ['front', 'side', 'top'];
      const missing = views[Math.floor(Math.random() * 3)];

      const g = new THREE.Group();
      const box = new THREE.BoxGeometry(0.98, 0.98, 0.98);
      const edges = new THREE.EdgesGeometry(box);
      const colors = [0x60a5fa, 0x6ee7b7, 0xfbbf24];
      voxels.forEach(([x, y, z]) => {
        const m = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: colors[y] || 0x6ee7b7, roughness: 0.4 }));
        m.position.set(x - 1, y - 1, z - 1);
        m.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x0f172a })));
        g.add(m);
      });
      vp.scene.add(g);
      vp.camera.position.set(4.5, 4, 4.5); vp.controls.target.set(0, 0, 0); vp.controls.update();

      const correctGrid = project2D(voxels, missing);
      const candidates = [correctGrid];
      const seen = new Set([keyOf(correctGrid)]);
      const distractors = [flipH(correctGrid), flipV(correctGrid), mutateOne(correctGrid), mutateOne(flipH(correctGrid)), flipH(flipV(correctGrid))];
      for (const d of distractors) {
        if (candidates.length >= 4) break;
        const k = keyOf(d);
        if (!seen.has(k)) { seen.add(k); candidates.push(d); }
      }
      // shuffle
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      const answerIdx = candidates.findIndex((c) => keyOf(c) === keyOf(correctGrid));

      state = { voxels, missing, answerIdx, objGroup: g, answered: false };

      const labels = { front: 'Front (+Z)', side: 'Right Side (+X)', top: 'Top (+Y)' };
      document.getElementById('uc-miss-views').innerHTML = views.map((v) => `
        <div class="uc-proj-card ${v === missing ? 'uc-proj-missing' : ''}">
          <div class="uc-card-label">${labels[v]}</div>
          ${v === missing ? '<div class="uc-qmark">?</div>' : gridToSVG(project2D(voxels, v), labels[v])}
        </div>
      `).join('');

      document.getElementById('uc-miss-opts').innerHTML = candidates.map((c, i) => `
        <button class="uc-opt-card" data-idx="${i}">
          <span class="uc-opt-letter">${'ABCD'[i]}</span>
          ${gridToSVG(c, `Option ${'ABCD'[i]}`)}
        </button>
      `).join('');

      this.content.querySelectorAll('.uc-opt-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (state.answered) return;
          state.answered = true;
          const idx = Number(btn.dataset.idx);
          const ok = idx === state.answerIdx;
          btn.classList.add(ok ? 'opt-correct' : 'opt-wrong');
          this.content.querySelectorAll('.uc-opt-card')[state.answerIdx].classList.add('opt-correct');
          if (ok) { this.score += 10; this.streak++; }
          else this.streak = 0;
          this._updateScoreBadge();
          const st = document.getElementById('uc-miss-status');
          st.textContent = ok
            ? `Correct! Option ${'ABCD'[state.answerIdx]} is the exact ${missing} orthographic projection.`
            : `Not quite — Option ${'ABCD'[state.answerIdx]} is the true ${missing} projection. Click "Snap 3D to Missing View" to verify!`;
          st.className = `uc-status ${ok ? 'good' : 'bad'}`;
        });
      });

      const st = document.getElementById('uc-miss-status');
      st.textContent = `Identify the missing ${missing.toUpperCase()} view from A–D. Darker blue = closer to camera.`;
      st.className = 'uc-status';
    };

    document.getElementById('uc-miss-snap').addEventListener('click', () => {
      if (state.missing === 'front') vp.camera.position.set(0, 0, 6);
      else if (state.missing === 'side') vp.camera.position.set(6, 0, 0);
      else vp.camera.position.set(0, 6, 0.001);
      vp.controls.target.set(0, 0, 0);
      vp.controls.update();
    });
    document.getElementById('uc-miss-new').addEventListener('click', newChallenge);
    newChallenge();
  }

  /* =========================================================
   * E. SURFACE & FACE ANALYSIS (with Hidden vs Visible Surfaces!)
   * ========================================================= */
  _renderSurfaceAnalysis() {
    this.content.innerHTML = `
      <div class="uc-layout">
        <div class="uc-top">
          <div>
            <h3>Surface & Face Analysis</h3>
            <p class="uc-desc">Orbit to count <strong>visible vs. hidden surfaces</strong> in real time! Check Euler's formula <code>V - E + F = 2</code>.</p>
          </div>
          <div class="uc-score-pill" id="uc-an-euler">V - E + F = 2</div>
        </div>
        <div class="uc-canvas-card wide">
          <div class="uc-canvas-box tall" id="uc-an-view"></div>
        </div>
        <div class="uc-stats-strip" id="uc-an-stats"></div>
        <div class="uc-actions">
          <span class="uc-inline-label">Solid:</span>
          <button class="uceed-btn an-shape active" data-s="cube">Cube</button>
          <button class="uceed-btn an-shape" data-s="triangularPrism">Tri Prism</button>
          <button class="uceed-btn an-shape" data-s="hexagonalPrism">Hex Prism</button>
          <button class="uceed-btn an-shape" data-s="squarePyramid">Sq Pyramid</button>
          <button class="uceed-btn an-shape" data-s="tetrahedron">Tetrahedron</button>
          <button class="uceed-btn an-shape" data-s="octahedron">Octahedron</button>
          <button class="uceed-btn an-shape" data-s="dodecahedron">Dodecahedron</button>
          <button class="uceed-btn an-shape" data-s="icosahedron">Icosahedron</button>
          <span class="uc-sep"></span>
          <button class="uceed-btn uceed-btn-primary" id="uc-an-hidden">Toggle Hidden Surface X-Ray</button>
        </div>
        <div class="uc-status" id="uc-an-status">Green = Visible to Camera &nbsp;|&nbsp; Red X-Ray = Hidden (Back-facing) Surfaces</div>
      </div>
    `;

    const vp = createMiniViewport(document.getElementById('uc-an-view'), { camPos: [3.4, 2.8, 3.6] });
    this.viewports.push(vp);

    const TOPO = {
      cube: { name: 'Cube', V: 8, E: 12, F: 6, build: () => new THREE.BoxGeometry(1.8, 1.8, 1.8) },
      triangularPrism: { name: 'Triangular Prism', V: 6, E: 9, F: 5, build: () => new THREE.CylinderGeometry(1.1, 1.1, 1.8, 3) },
      hexagonalPrism: { name: 'Hexagonal Prism', V: 12, E: 18, F: 8, build: () => new THREE.CylinderGeometry(1.05, 1.05, 1.8, 6) },
      squarePyramid: { name: 'Square Pyramid', V: 5, E: 8, F: 5, build: () => { const g = new THREE.ConeGeometry(1.25, 1.9, 4); g.rotateY(Math.PI / 4); return g; } },
      tetrahedron: { name: 'Tetrahedron', V: 4, E: 6, F: 4, build: () => new THREE.TetrahedronGeometry(1.3, 0) },
      octahedron: { name: 'Octahedron', V: 6, E: 12, F: 8, build: () => new THREE.OctahedronGeometry(1.25, 0) },
      dodecahedron: { name: 'Dodecahedron', V: 20, E: 30, F: 12, build: () => new THREE.DodecahedronGeometry(1.15, 0) },
      icosahedron: { name: 'Icosahedron', V: 12, E: 30, F: 20, build: () => new THREE.IcosahedronGeometry(1.2, 0) },
    };

    let solidGroup = null;
    let faceGroups = [];
    let showHidden = false;
    let currentKey = 'cube';

    const loadSolid = (key) => {
      currentKey = key;
      if (solidGroup) { vp.scene.remove(solidGroup); disposeSceneMeshes(solidGroup); }
      solidGroup = new THREE.Group();
      faceGroups = [];
      const def = TOPO[key];
      const geo = def.build().toNonIndexed();
      geo.computeVertexNormals();
      const pos = geo.attributes.position;
      const nrm = geo.attributes.normal;

      // Group coplanar triangles into individual logical faces for coloring
      for (let i = 0; i < pos.count; i += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(pos, i);
        const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
        const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
        const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
        const d = n.dot(a);
        let fg = faceGroups.find((f) => f.normal.dot(n) > 0.99 && Math.abs(f.d - d) < 0.02);
        if (!fg) {
          fg = { normal: n.clone(), d, verts: [], centroid: new THREE.Vector3(), count: 0 };
          faceGroups.push(fg);
        }
        fg.verts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        fg.centroid.add(a).add(b).add(c);
        fg.count += 3;
      }

      faceGroups.forEach((fg) => {
        fg.centroid.divideScalar(fg.count);
        const fGeo = new THREE.BufferGeometry();
        fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fg.verts, 3));
        fGeo.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({
          color: 0x6ee7b7,
          roughness: 0.4,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
        });
        const mesh = new THREE.Mesh(fGeo, mat);
        fg.mesh = mesh;
        solidGroup.add(mesh);
      });

      solidGroup.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(geo, 15),
        new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 })
      ));
      geo.dispose();
      vp.scene.add(solidGroup);
      updateVisibilityColors();
    };

    const updateVisibilityColors = () => {
      const def = TOPO[currentKey];
      const camPos = vp.camera.position;
      let vis = 0;
      let hid = 0;
      const toCam = new THREE.Vector3();
      for (const fg of faceGroups) {
        toCam.subVectors(camPos, fg.centroid);
        const visible = fg.normal.dot(toCam) > 0.001;
        if (visible) vis++; else hid++;
        if (showHidden) {
          fg.mesh.material.color.set(visible ? 0x6ee7b7 : 0xff5c5c);
          fg.mesh.material.opacity = visible ? 0.35 : 0.7;
          fg.mesh.material.depthWrite = false;
        } else {
          fg.mesh.material.color.set(visible ? 0x6ee7b7 : 0x334155);
          fg.mesh.material.opacity = 1;
          fg.mesh.material.depthWrite = true;
        }
      }
      document.getElementById('uc-an-euler').textContent = `V(${def.V}) - E(${def.E}) + F(${def.F}) = ${def.V - def.E + def.F}`;
      document.getElementById('uc-an-stats').innerHTML = `
        <div class="uc-stat"><span>Faces</span><strong>${def.F}</strong></div>
        <div class="uc-stat"><span>Edges</span><strong>${def.E}</strong></div>
        <div class="uc-stat"><span>Vertices</span><strong>${def.V}</strong></div>
        <div class="uc-stat good"><span>Visible Faces</span><strong>${vis}</strong></div>
        <div class="uc-stat bad"><span>Hidden Faces</span><strong>${hid}</strong></div>
      `;
    };

    vp.setOnFrame(updateVisibilityColors);

    this.content.querySelectorAll('.an-shape').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.content.querySelectorAll('.an-shape').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        loadSolid(btn.dataset.s);
      });
    });

    document.getElementById('uc-an-hidden').addEventListener('click', (e) => {
      showHidden = !showHidden;
      e.target.textContent = showHidden ? 'Hide X-Ray (Solid)' : 'Toggle Hidden Surface X-Ray';
      updateVisibilityColors();
    });

    loadSolid('cube');
  }

  /* =========================================================
   * F. CUTTING & FOLDING (Cross-Section Simulator + Paper Fold & Punch)
   * ========================================================= */
  _renderCuttingFolding() {
    this.content.innerHTML = `
      <div class="uc-layout">
        <div class="uc-top">
          <div>
            <h3>Cutting & Paper Folding Simulator</h3>
            <p class="uc-desc">Explore real <strong>3D Cross-Sections</strong> or try the classic UCEED <strong>Paper Fold & Punch</strong> challenge!</p>
          </div>
          <div class="seg">
            <button class="seg-btn seg-active" id="uc-cf-tab-slice">Cross-Section Slicer</button>
            <button class="seg-btn" id="uc-cf-tab-paper">Paper Fold & Punch</button>
          </div>
        </div>
        <div id="uc-cf-body"></div>
      </div>
    `;

    const body = document.getElementById('uc-cf-body');
    const renderSlicer = () => {
      this._cleanup();
      body.innerHTML = `
        <div class="uc-dual-views">
          <div class="uc-canvas-card">
            <div class="uc-card-label">3D Solid & Cutting Plane</div>
            <div class="uc-canvas-box" id="uc-cf-3d"></div>
          </div>
          <div class="uc-canvas-card">
            <div class="uc-card-label">Resulting 2D Cross-Section: <strong id="uc-cf-shape">Square</strong></div>
            <div class="uc-svg-box" id="uc-cf-svg"></div>
          </div>
        </div>
        <div class="uc-slider-row">
          <label>Slice Height: <strong id="uc-cf-hval">0.00</strong></label>
          <input type="range" id="uc-cf-height" min="-0.85" max="0.85" step="0.05" value="0" />
          <label>Tilt Angle: <strong id="uc-cf-aval">0°</strong></label>
          <input type="range" id="uc-cf-angle" min="0" max="90" step="5" value="0" />
        </div>
        <div class="uc-actions">
          <span class="uc-inline-label">Solid:</span>
          <button class="uceed-btn cf-solid active" data-s="cube">Cube</button>
          <button class="uceed-btn cf-solid" data-s="cylinder">Cylinder</button>
          <button class="uceed-btn cf-solid" data-s="cone">Cone</button>
          <button class="uceed-btn cf-solid" data-s="sphere">Sphere</button>
          <button class="uceed-btn cf-solid" data-s="triangularPrism">Tri Prism</button>
          <button class="uceed-btn cf-solid" data-s="hexagonalPrism">Hex Prism</button>
        </div>
      `;

      const vp = createMiniViewport(document.getElementById('uc-cf-3d'), { camPos: [3.2, 2.8, 3.2] });
      this.viewports.push(vp);

      let mesh = null;
      const planeHelper = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 3.2),
        new THREE.MeshBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
      );
      planeHelper.add(new THREE.LineSegments(new THREE.EdgesGeometry(planeHelper.geometry), new THREE.LineBasicMaterial({ color: 0xff6b6b })));
      vp.scene.add(planeHelper);

      const load = (type) => {
        if (mesh) { vp.scene.remove(mesh); disposeSceneMeshes(mesh); }
        const built = this.app.objMgr._buildGeometryForType(type, 1.5);
        mesh = new THREE.Mesh(built.geometry, new THREE.MeshStandardMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.65, roughness: 0.4, side: THREE.DoubleSide }));
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(built.geometry, 20), new THREE.LineBasicMaterial({ color: 0xe2e8f0 })));
        vp.scene.add(mesh);
        updateCut();
      };

      const updateCut = () => {
        if (!mesh) return;
        const h = parseFloat(document.getElementById('uc-cf-height').value);
        const deg = parseFloat(document.getElementById('uc-cf-angle').value);
        document.getElementById('uc-cf-hval').textContent = h.toFixed(2);
        document.getElementById('uc-cf-aval').textContent = `${deg}°`;

        const rad = THREE.MathUtils.degToRad(deg);
        const normal = new THREE.Vector3(Math.sin(rad), Math.cos(rad), 0).normalize();
        planeHelper.position.copy(normal).multiplyScalar(h);
        planeHelper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

        const sec = this.app.objMgr.computeCrossSection({ mesh }, [normal.x, normal.y, normal.z], h);
        const lbl = document.getElementById('uc-cf-shape');
        const svgWrap = document.getElementById('uc-cf-svg');
        if (!sec || sec.points2D.length < 3) {
          lbl.textContent = 'No Intersection';
          svgWrap.innerHTML = '<div class="prop-empty">Plane misses solid</div>';
          return;
        }
        lbl.textContent = `${sec.shapeLabel} (Area: ${sec.area.toFixed(2)})`;
        const maxR = Math.max(...sec.points2D.map((p) => Math.hypot(p.x, p.y)), 0.1);
        const scale = 88 / maxR;
        const ptsStr = sec.points2D.map((p) => `${(110 + p.x * scale).toFixed(1)},${(110 - p.y * scale).toFixed(1)}`).join(' ');
        svgWrap.innerHTML = `<svg viewBox="0 0 220 220" width="210" height="210">
          <rect x="0" y="0" width="220" height="220" rx="8" fill="#0b0f17" stroke="#2a3240"/>
          <polygon points="${ptsStr}" fill="rgba(255,107,107,0.35)" stroke="#ff6b6b" stroke-width="2.5"/>
        </svg>`;
      };

      document.getElementById('uc-cf-height').addEventListener('input', updateCut);
      document.getElementById('uc-cf-angle').addEventListener('input', updateCut);
      body.querySelectorAll('.cf-solid').forEach((b) => {
        b.addEventListener('click', () => {
          body.querySelectorAll('.cf-solid').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          load(b.dataset.s);
        });
      });
      load('cube');
    };

    const renderPaper = () => {
      this._cleanup();
      body.innerHTML = `
        <div class="uc-paper-wrap">
          <div class="uc-canvas-card wide">
            <div class="uc-card-label" id="uc-paper-lbl">Click inside the highlighted quadrant to punch holes, then click Unfold!</div>
            <div class="uc-svg-box" style="padding:16px">
              <svg id="uc-paper-svg" viewBox="0 0 240 240" width="240" height="240" style="cursor:crosshair"></svg>
            </div>
          </div>
          <div class="uc-actions">
            <span class="uc-inline-label">Fold:</span>
            <button class="uceed-btn pf-mode active" data-m="half">Half Fold (1x)</button>
            <button class="uceed-btn pf-mode" data-m="quarter">Quarter Fold (2x)</button>
            <button class="uceed-btn pf-mode" data-m="diag">Diagonal Fold</button>
            <span class="uc-sep"></span>
            <button class="uceed-btn uceed-btn-primary" id="uc-paper-unfold">Unfold Paper</button>
            <button class="uceed-btn" id="uc-paper-clear">Clear Holes</button>
          </div>
          <div class="uc-status" id="uc-paper-status">Active region = folded layers. Watch symmetry mirror across every crease!</div>
        </div>
      `;

      let mode = 'quarter';
      let holes = [{ x: 170, y: 70 }];
      let unfolded = false;
      const svg = document.getElementById('uc-paper-svg');

      const draw = () => {
        let allHoles = [];
        for (const h of holes) {
          allHoles.push({ x: h.x, y: h.y });
          if (unfolded) {
            if (mode === 'half') {
              allHoles.push({ x: 240 - h.x, y: h.y });
            } else if (mode === 'quarter') {
              allHoles.push({ x: 240 - h.x, y: h.y }, { x: h.x, y: 240 - h.y }, { x: 240 - h.x, y: 240 - h.y });
            } else if (mode === 'diag') {
              allHoles.push({ x: h.y, y: h.x });
            }
          }
        }
        let foldOverlay = '';
        if (mode === 'half') {
          foldOverlay = `<line x1="120" y1="0" x2="120" y2="240" stroke="#6ee7b7" stroke-dasharray="6,4" stroke-width="2"/>`;
          if (!unfolded) foldOverlay += `<rect x="0" y="0" width="120" height="240" fill="rgba(11,15,23,0.72)"/>`;
        } else if (mode === 'quarter') {
          foldOverlay = `<line x1="120" y1="0" x2="120" y2="240" stroke="#6ee7b7" stroke-dasharray="6,4" stroke-width="2"/>
                         <line x1="0" y1="120" x2="240" y2="120" stroke="#6ee7b7" stroke-dasharray="6,4" stroke-width="2"/>`;
          if (!unfolded) {
            foldOverlay += `<rect x="0" y="0" width="120" height="240" fill="rgba(11,15,23,0.72)"/>
                            <rect x="120" y="120" width="120" height="120" fill="rgba(11,15,23,0.72)"/>`;
          }
        } else {
          foldOverlay = `<line x1="0" y1="0" x2="240" y2="240" stroke="#6ee7b7" stroke-dasharray="6,4" stroke-width="2"/>`;
          if (!unfolded) foldOverlay += `<polygon points="0,0 0,240 240,240" fill="rgba(11,15,23,0.72)"/>`;
        }

        svg.innerHTML = `
          <rect x="10" y="10" width="220" height="220" rx="6" fill="#dbeafe" stroke="#60a5fa" stroke-width="2"/>
          ${foldOverlay}
          ${allHoles.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="10" fill="#0f172a" stroke="#ff6b6b" stroke-width="2"/>`).join('')}
        `;
        document.getElementById('uc-paper-lbl').textContent = unfolded
          ? `Unfolded Sheet — ${allHoles.length} total hole(s) created from ${holes.length} punch(es)!`
          : `Folded (${mode}) — Click inside the light blue region to punch a hole.`;
      };

      svg.addEventListener('click', (e) => {
        if (unfolded) return;
        const r = svg.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * 240;
        const y = ((e.clientY - r.top) / r.height) * 240;
        if (x < 18 || x > 222 || y < 18 || y > 222) return;
        if (mode === 'half' && x < 120) return;
        if (mode === 'quarter' && (x < 120 || y > 120)) return;
        if (mode === 'diag' && y > x) return;
        holes.push({ x, y });
        draw();
      });

      body.querySelectorAll('.pf-mode').forEach((btn) => {
        btn.addEventListener('click', () => {
          body.querySelectorAll('.pf-mode').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          mode = btn.dataset.m;
          unfolded = false;
          document.getElementById('uc-paper-unfold').textContent = 'Unfold Paper';
          draw();
        });
      });

      document.getElementById('uc-paper-unfold').addEventListener('click', (e) => {
        unfolded = !unfolded;
        e.target.textContent = unfolded ? 'Re-Fold Paper' : 'Unfold Paper';
        draw();
      });
      document.getElementById('uc-paper-clear').addEventListener('click', () => {
        holes = [];
        unfolded = false;
        document.getElementById('uc-paper-unfold').textContent = 'Unfold Paper';
        draw();
      });
      mode = 'half';
      draw();
    };

    document.getElementById('uc-cf-tab-slice').addEventListener('click', () => {
      document.getElementById('uc-cf-tab-slice').classList.add('seg-active');
      document.getElementById('uc-cf-tab-paper').classList.remove('seg-active');
      renderSlicer();
    });
    document.getElementById('uc-cf-tab-paper').addEventListener('click', () => {
      document.getElementById('uc-cf-tab-paper').classList.add('seg-active');
      document.getElementById('uc-cf-tab-slice').classList.remove('seg-active');
      renderPaper();
    });
    renderSlicer();
  }
}
