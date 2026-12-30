/* ShapeLab 3D — Visualisation Tools Hub (9 Focused Interactive Labs for UCEED) */
import * as THREE from 'three';
import { CSG } from './csg.js';
import { createMiniViewport, disposeObjectTree, makeFaceTexture, addEdgeLines } from './mini-viewport.js';
import { buildAnimalModel, ANIMAL_META, buildDirectionRing } from './animals.js';
import { RubiksCubeEngine } from './rubiks.js';
import { PaperFoldEngine, FOLD_PRESETS, FOLD_DEFS, renderPaperSVG } from './paper-fold.js';
import { renderAnimalVision } from './animal-vision.js';
import { renderPerspectiveTool } from './perspective-env.js';
import { renderAssemblyWorkshop } from './assembly-workshop.js';
import { renderDiceBoard } from './dice-board.js';

const DEG = Math.PI / 180;

export class VizTools {
  constructor(app) {
    this.app = app;
    this.stage = document.getElementById('viz-tool-stage');
    this.activeTool = 'dice';
    this.viewports = [];
    this.timers = [];
    this._rubiks = null;
    this._mounted = false;

    document.querySelectorAll('#viz-tool-tabs .hub-pill').forEach((btn) => {
      btn.addEventListener('click', () => this.open(btn.dataset.tool));
    });
  }

  open(tool = this.activeTool) {
    this.cleanup();
    this.activeTool = tool;
    this._mounted = true;
    document.querySelectorAll('#viz-tool-tabs .hub-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    const map = {
      dice: () => this._renderDice(),
      diceboard: () => renderDiceBoard(this.stage, (el, o) => this._vp(el, o)),
      rubiks: () => this._renderRubiks(),
      nets: () => this._renderCubeNets(),
      slicing: () => this._renderSlicing(),
      ortho: () => this._renderOrthoViews(),
      assembly: () => renderAssemblyWorkshop(this.stage, (el, o) => this._vp(el, o), this.viewports),
      paper: () => this._renderPaperFolding(),
      painted: () => this._renderPaintedCube(),
      animalvision: () => renderAnimalVision(this.stage, (el, o) => this._vp(el, o), this.viewports),
      perspective: () => renderPerspectiveTool(this.stage, (el, o) => this._vp(el, o), this.viewports),
    };
    (map[tool] || map.dice)();
  }

  cleanup() {
    if (this._rubiks) { this._rubiks.dispose(); this._rubiks = null; }
    for (const vp of this.viewports) vp.dispose();
    this.viewports = [];
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this._mounted = false;
  }

  _vp(el, opts) {
    const vp = createMiniViewport(el, opts);
    this.viewports.push(vp);
    return vp;
  }

  /* =========================================================
   * 0A. ADVANCED 3D VIEW MODES (Isometric, Dimetric, Trimetric + 4-View Compare)
   * ========================================================= */
  _renderViewModes() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Advanced 3D View Modes</h2>
          <p>Compare mathematically exact <strong>Isometric, Dimetric, and Trimetric</strong> projections alongside standard orthographic and perspective views.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn" id="vm-compare">4-View Compare</button>
          <button class="outline-btn small" id="vm-reset">Reset View</button>
        </div>
      </div>
      <div class="ctrl-row" id="vm-btns">
        ${[
          ['iso', 'Isometric'], ['dimetric', 'Dimetric'], ['trimetric', 'Trimetric'],
          ['persp', 'Perspective'], ['ortho', 'Orthographic'], ['threeQuarter', '3/4 View'],
          ['front', 'Front (+Z)'], ['back', 'Back (−Z)'], ['left', 'Left (−X)'], ['right', 'Right (+X)'],
          ['top', 'Top (+Y)'], ['bottom', 'Bottom (−Y)'], ['bird', "Bird's-Eye"], ['worm', "Worm's-Eye"],
        ].map(([k, l]) => `<button class="soft-btn ${k === 'iso' ? 'active' : ''}" data-v="${k}">${l}</button>`).join('')}
      </div>
      <div class="canvas-card" id="vm-single-card">
        <div class="canvas-card-head"><strong id="vm-title">Isometric View (Orthographic · 35.264° / 45°)</strong><span id="vm-dir">Equal visual scale on X, Y, Z</span></div>
        <div class="canvas-box" id="vm-vp"></div>
      </div>
      <div class="lab-quad" id="vm-quad" style="display:none">
        <div class="canvas-card"><div class="canvas-card-head"><strong>Isometric (35.26° / 45°)</strong></div><div class="canvas-box xs" id="vm-q1"></div></div>
        <div class="canvas-card"><div class="canvas-card-head"><strong>Dimetric (24.1° / 26.6°)</strong></div><div class="canvas-box xs" id="vm-q2"></div></div>
        <div class="canvas-card"><div class="canvas-card-head"><strong>Trimetric (28° / 58°)</strong></div><div class="canvas-box xs" id="vm-q3"></div></div>
        <div class="canvas-card"><div class="canvas-card-head"><strong>Perspective (3D)</strong></div><div class="canvas-box xs" id="vm-q4"></div></div>
      </div>
      <div class="feedback-banner info" id="vm-explain"><strong>Isometric View:</strong> All three principal axes (X, Y, Z) are foreshortened equally at 120° apart — ideal for engineering and UCEED block puzzles.</div>
    `;

    const buildSample = (vp) => {
      vp.scene.add(new THREE.AxesHelper(2.6));
      vp.scene.add(new THREE.GridHelper(8, 8, 0xCBD5E1, 0xE2E8F0));
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.8, 1.4), new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45 }));
      base.position.set(0, 0.4, 0); addEdgeLines(base);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.5, 0.8), new THREE.MeshStandardMaterial({ color: 0x10B981, roughness: 0.45 }));
      pillar.position.set(-0.55, 1.55, -0.25); addEdgeLines(pillar);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 20), new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.45 }));
      cyl.position.set(0.55, 1.25, 0.2); addEdgeLines(cyl);
      g.add(base, pillar, cyl);
      vp.scene.add(g);
    };

    const vecFrom = (az, el, d = 7.2) => [
      Math.cos(el * DEG) * Math.sin(az * DEG) * d,
      Math.sin(el * DEG) * d,
      Math.cos(el * DEG) * Math.cos(az * DEG) * d,
    ];
    const ISO_EL = Math.atan(1 / Math.SQRT2) * 180 / Math.PI;
    const INFO = {
      iso: { pos: vecFrom(45, ISO_EL), ortho: true, t: 'Isometric View (Orthographic · 35.264° / 45°)', d: 'All 3 principal axes share equal visual scale (120° apart).' },
      dimetric: { pos: vecFrom(26.565, 24.095), ortho: true, t: 'Dimetric View (Orthographic · 2:1 Ratio)', d: 'Two axes share equal foreshortening while the third differs — common in technical illustration.' },
      trimetric: { pos: vecFrom(58, 28), ortho: true, t: 'Trimetric View (Orthographic · 28° / 58°)', d: 'All three principal axes have distinct foreshortening scales.' },
      persp: { pos: [5.2, 3.8, 5.4], ortho: false, t: 'Perspective View (3D)', d: 'Parallel lines converge toward vanishing points, just like human eyes.' },
      ortho: { pos: [5.2, 3.8, 5.4], ortho: true, t: 'Orthographic View (Parallel)', d: 'Parallel edges stay parallel with zero foreshortening.' },
      threeQuarter: { pos: vecFrom(38, 22), ortho: false, t: 'Three-Quarter View', d: 'Classic product-sketch angle showing Front, Side, and Top together.' },
      front: { pos: [0, 0.9, 7.5], ortho: true, t: 'Front View (+Z)', d: 'Direct elevation looking toward −Z.' },
      back: { pos: [0, 0.9, -7.5], ortho: true, t: 'Back View (−Z)', d: 'Rear elevation looking toward +Z.' },
      left: { pos: [-7.5, 0.9, 0], ortho: true, t: 'Left Side View (−X)', d: 'Side elevation from the −X direction.' },
      right: { pos: [7.5, 0.9, 0], ortho: true, t: 'Right Side View (+X)', d: 'Side elevation from the +X direction.' },
      top: { pos: [0, 8, 0.01], ortho: true, t: 'Top View (+Y / Plan)', d: 'Overhead plan showing exact footprint.' },
      bottom: { pos: [0, -8, 0.01], ortho: true, t: 'Bottom View (−Y)', d: 'View from directly underneath the object.' },
      bird: { pos: vecFrom(20, 74), ortho: false, t: "Bird's-Eye View", d: 'High perspective angle looking steeply down.' },
      worm: { pos: vecFrom(32, -16), ortho: false, t: "Worm's-Eye View", d: 'Low perspective angle looking sharply upward.' },
    };

    let mainVp = null;
    const mountMain = (key) => {
      if (mainVp) { mainVp.dispose(); this.viewports = this.viewports.filter((v) => v !== mainVp); }
      const cfg = INFO[key];
      mainVp = this._vp(document.getElementById('vm-vp'), { camPos: cfg.pos, ortho: cfg.ortho, orthoSize: 4.8, target: [0, 0.85, 0] });
      buildSample(mainVp);
      document.getElementById('vm-title').textContent = cfg.t;
      document.getElementById('vm-explain').innerHTML = `<strong>${cfg.t.split(' (')[0]}:</strong> ${cfg.d}`;
    };
    mountMain('iso');

    this.stage.querySelectorAll('#vm-btns .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#vm-btns .soft-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      document.getElementById('vm-single-card').style.display = 'flex';
      document.getElementById('vm-quad').style.display = 'none';
      document.getElementById('vm-compare').classList.remove('active');
      mountMain(b.dataset.v);
    }));
    document.getElementById('vm-reset').addEventListener('click', () => mountMain('iso'));

    let quadMounted = false;
    document.getElementById('vm-compare').addEventListener('click', (e) => {
      const open = e.target.classList.toggle('active');
      document.getElementById('vm-single-card').style.display = open ? 'none' : 'flex';
      document.getElementById('vm-quad').style.display = open ? 'grid' : 'none';
      if (open && !quadMounted) {
        quadMounted = true;
        buildSample(this._vp(document.getElementById('vm-q1'), { camPos: INFO.iso.pos, ortho: true, orthoSize: 4.6, target: [0, 0.85, 0] }));
        buildSample(this._vp(document.getElementById('vm-q2'), { camPos: INFO.dimetric.pos, ortho: true, orthoSize: 4.6, target: [0, 0.85, 0] }));
        buildSample(this._vp(document.getElementById('vm-q3'), { camPos: INFO.trimetric.pos, ortho: true, orthoSize: 4.6, target: [0, 0.85, 0] }));
        buildSample(this._vp(document.getElementById('vm-q4'), { camPos: INFO.persp.pos, ortho: false, target: [0, 0.85, 0] }));
      }
    });
  }

  /* =========================================================
   * 0B. RUBIK'S CUBE ROTATION SIMULATOR (True 27-Cubie State!)
   * ========================================================= */
  _renderRubiks() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Rubik's Cube Rotation Simulator</h2>
          <p>True <strong>27-cubie</strong> state-tracked 3×3×3 cube. Layer turns update real sticker positions &amp; orientations; whole-cube rotations only reorient the cube without altering puzzle state.</p>
        </div>
        <div class="ctrl-row">
          <button class="outline-btn small" id="rk-undo">Undo</button>
          <button class="outline-btn small" id="rk-redo">Redo</button>
          <button class="soft-btn" id="rk-scramble">Scramble</button>
          <button class="outline-btn small" id="rk-reset">Reset</button>
        </div>
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>3×3×3 Rubik's Cube</strong><span id="rk-orient">Whole Cube: X 0° · Y 0° · Z 0°</span></div>
          <div class="canvas-box" id="rk-3d"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-label"><span>Layer Turns (Singmaster Notation)</span></div>
          <div class="notation-grid">
            ${['R',"R'",'L',"L'",'U',"U'",'D',"D'",'F',"F'",'B',"B'",'M',"M'",'E',"E'",'S',"S'"]
              .map((m) => `<button class="notation-btn" data-mv="${m}">${m}</button>`).join('')}
          </div>
          <div class="ctrl-label"><span>Whole-Cube Orientation (CW / CCW / 180° / 270°)</span></div>
          <div class="ctrl-row">
            <button class="soft-btn rk-w" data-ax="x" data-d="90">X +90°</button>
            <button class="soft-btn rk-w" data-ax="x" data-d="-90">X −90°</button>
            <button class="soft-btn rk-w" data-ax="x" data-d="180">X 180°</button>
            <button class="soft-btn rk-w" data-ax="y" data-d="90">Y +90°</button>
            <button class="soft-btn rk-w" data-ax="y" data-d="-90">Y −90°</button>
            <button class="soft-btn rk-w" data-ax="y" data-d="180">Y 180°</button>
            <button class="soft-btn rk-w" data-ax="y" data-d="270">Y 270°</button>
            <button class="soft-btn rk-w" data-ax="z" data-d="90">Z +90°</button>
            <button class="soft-btn rk-w" data-ax="z" data-d="-90">Z −90°</button>
            <button class="soft-btn rk-w" data-ax="z" data-d="270">Z 270°</button>
            <button class="outline-btn small" id="rk-orient-reset">Reset Orient</button>
          </div>
          <div class="ctrl-label"><span>Move History</span></div>
          <div class="history-log" id="rk-log">Solved state (0 moves)</div>
          <div class="info-list">
            <div class="info-kv"><span>Opposite Centers</span><strong>W↔Y · R↔O · G↔B</strong></div>
          </div>
        </div>
      </div>
      <div class="feedback-banner info">Tip: <strong>R/L/U/D/F/B</strong> turn the 6 outer faces; <strong>M/E/S</strong> turn the 3 middle slices. Apostrophe (<code>'</code>) means anticlockwise.</div>
    `;

    const vp = this._vp(document.getElementById('rk-3d'), { camPos: [5.4, 4.4, 5.6] });
    let cube = null;
    cube = new RubiksCubeEngine(vp.scene, () => {
      if (!cube) return;
      const el = document.getElementById('rk-orient');
      if (el) el.textContent = cube.getOrientationSummary();
      const log = document.getElementById('rk-log');
      if (log) log.textContent = cube.history.length ? cube.history.join(' ') : 'Solved state (0 moves)';
    });
    this._rubiks = cube;
    window.shapelab._rubiks = cube;

    this.stage.querySelectorAll('.notation-btn').forEach((b) => b.addEventListener('click', () => cube.applyMove(b.dataset.mv)));
    this.stage.querySelectorAll('.rk-w').forEach((b) => b.addEventListener('click', () => cube.rotateWhole(b.dataset.ax, +b.dataset.d)));
    document.getElementById('rk-undo').addEventListener('click', () => cube.undo());
    document.getElementById('rk-redo').addEventListener('click', () => cube.redo());
    document.getElementById('rk-scramble').addEventListener('click', () => cube.scramble(10));
    document.getElementById('rk-reset').addEventListener('click', () => cube.reset());
    document.getElementById('rk-orient-reset').addEventListener('click', () => {
      cube.displayGroup.rotation.set(0, 0, 0);
      const el = document.getElementById('rk-orient');
      if (el) el.textContent = cube.getOrientationSummary();
    });
  }

  /* =========================================================
   * 0C. DIFFERENT ANIMAL VIEWS & ORIENTATION SIMULATOR
   * ========================================================= */
  _renderAnimals() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Animal Views &amp; Orientation</h2>
          <p>Study how 3D animals appear from <strong>Front, Back, Left, Right, Top, Bottom, 3/4, and Isometric</strong> observation angles.</p>
        </div>
        <button class="primary-btn small" id="an-quiz-btn">Test View Quiz</button>
      </div>
      <div class="ctrl-row" id="an-species">
        ${Object.entries(ANIMAL_META).map(([k, v], i) => `<button class="soft-btn ${i === 0 ? 'active' : ''}" data-a="${k}">${v.name}</button>`).join('')}
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong id="an-title">Elephant — Three-Quarter View</strong><span>Drag to orbit freely</span></div>
          <div class="canvas-box" id="an-3d"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-label"><span>Camera Direction</span></div>
          <div class="ctrl-row" id="an-views">
            ${[
              ['front', 'Front (+Z)'], ['back', 'Back (−Z)'], ['left', 'Left (−X)'], ['right', 'Right (+X)'],
              ['top', 'Top (+Y)'], ['bottom', 'Bottom (−Y)'], ['threeQuarter', '3/4 View'], ['iso', 'Isometric'],
            ].map(([k, l]) => `<button class="soft-btn ${k === 'threeQuarter' ? 'active' : ''}" data-v="${k}">${l}</button>`).join('')}
          </div>
          <label class="toggle-item"><input type="checkbox" id="an-ring" checked /> Show Direction Labels</label>
          <div class="feedback-banner info" id="an-tip" style="margin-top:4px"></div>
          <div id="an-quiz-box" style="display:none">
            <div class="ctrl-label" style="margin-top:6px"><span id="an-q-prompt">Which side are you seeing?</span></div>
            <div class="ctrl-row" id="an-q-opts" style="margin-top:6px"></div>
            <div class="feedback-banner" id="an-q-fb" style="margin-top:6px"></div>
          </div>
        </div>
      </div>
    `;

    const vp = this._vp(document.getElementById('an-3d'), { camPos: [4.2, 2.8, 4.4], target: [0, 0.85, 0], grid: true });
    const dirRing = buildDirectionRing();
    vp.scene.add(dirRing);
    let model = null; let curAnimal = 'elephant'; let curView = 'threeQuarter';

    const CAM = {
      front: [0, 1.0, 5.2], back: [0, 1.0, -5.2], left: [-5.2, 1.0, 0], right: [5.2, 1.0, 0],
      top: [0, 6.2, 0.01], bottom: [0, -4.2, 0.01], threeQuarter: [4.2, 2.8, 4.4], iso: [4.6, 3.8, 4.6],
    };

    const loadAnimal = (type) => {
      curAnimal = type;
      if (model) { vp.scene.remove(model); disposeObjectTree(model); }
      model = buildAnimalModel(type);
      vp.scene.add(model);
      document.getElementById('an-tip').textContent = ANIMAL_META[type].tip;
      setView(curView);
    };

    const setView = (v) => {
      curView = v;
      vp.camera.position.set(...CAM[v]);
      vp.controls.target.set(0, 0.85, 0);
      vp.controls.update();
      document.getElementById('an-title').textContent = `${ANIMAL_META[curAnimal].name} — ${v === 'threeQuarter' ? 'Three-Quarter' : v.charAt(0).toUpperCase() + v.slice(1)} View`;
    };

    this.stage.querySelectorAll('#an-species .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#an-species .soft-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); loadAnimal(b.dataset.a);
    }));
    this.stage.querySelectorAll('#an-views .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#an-views .soft-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); setView(b.dataset.v);
    }));
    document.getElementById('an-ring').addEventListener('change', (e) => { dirRing.visible = e.target.checked; });

    document.getElementById('an-quiz-btn').addEventListener('click', () => {
      const box = document.getElementById('an-quiz-box');
      box.style.display = 'block';
      dirRing.visible = false;
      document.getElementById('an-ring').checked = false;
      const pool = ['front', 'back', 'left', 'right', 'top'];
      const ans = pool[Math.floor(Math.random() * pool.length)];
      setView(ans);
      document.getElementById('an-title').textContent = `${ANIMAL_META[curAnimal].name} — Identify This View!`;
      document.getElementById('an-q-fb').className = 'feedback-banner';
      document.getElementById('an-q-fb').textContent = 'Pick the direction matching the camera view.';
      document.getElementById('an-q-opts').innerHTML = pool.map((k) => `<button class="soft-btn" data-ans="${k}">${k.charAt(0).toUpperCase() + k.slice(1)}</button>`).join('');
      document.getElementById('an-q-opts').querySelectorAll('.soft-btn').forEach((btn) => btn.addEventListener('click', () => {
        const ok = btn.dataset.ans === ans;
        const fb = document.getElementById('an-q-fb');
        fb.className = `feedback-banner ${ok ? 'good' : 'bad'}`;
        fb.textContent = ok ? `Correct! That was the ${ans.toUpperCase()} view.` : `Not quite — that was the ${ans.toUpperCase()} view. ${ANIMAL_META[curAnimal].tip}`;
        dirRing.visible = true; document.getElementById('an-ring').checked = true;
      }));
    });
    loadAnimal('elephant');
  }

  /* =========================================================
   * 1. SHADOW & LIGHTING VISUALIZER (with Compare Mode)
   * ========================================================= */
  _renderShadows() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Shadow &amp; Lighting Visualizer</h2>
          <p>Move the real light source around the object to observe shadow direction, length, and shape on the ground and wall. Enable Compare Mode to view two light angles side by side.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn" id="sh-compare-btn">Compare Two Lights</button>
          <button class="outline-btn small" id="sh-reset">Reset</button>
        </div>
      </div>
      <div class="lab-grid" id="sh-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>3D Scene &amp; Cast Shadow</strong><span id="sh-readout">Angle 45° · Height 45°</span></div>
          <div class="canvas-box" id="sh-vp-a"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Solid</span></div>
            <div class="ctrl-row">
              <button class="soft-btn sh-shape active" data-s="cube">Cube</button>
              <button class="soft-btn sh-shape" data-s="cylinder">Cylinder</button>
              <button class="soft-btn sh-shape" data-s="cone">Cone</button>
              <button class="soft-btn sh-shape" data-s="squarePyramid">Pyramid</button>
              <button class="soft-btn sh-shape" data-s="lshape">L-Block</button>
            </div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Light Direction (Azimuth)</span><strong id="sh-az-v">45°</strong></div>
            <input type="range" id="sh-az" min="0" max="360" step="5" value="45" />
            <div class="ctrl-row">
              <button class="soft-btn" id="sh-ccw">↺ −30°</button>
              <button class="soft-btn" id="sh-cw">↻ +30°</button>
            </div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Light Height (Elevation)</span><strong id="sh-el-v">45°</strong></div>
            <input type="range" id="sh-el" min="12" max="85" step="1" value="45" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Light Distance</span><strong id="sh-dist-v">6.5</strong></div>
            <input type="range" id="sh-dist" min="3.5" max="11" step="0.5" value="6.5" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Intensity</span><strong id="sh-int-v">1.4</strong></div>
            <input type="range" id="sh-int" min="0.4" max="2.4" step="0.1" value="1.4" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Shadow Opacity</span><strong id="sh-op-v">0.28</strong></div>
            <input type="range" id="sh-op" min="0" max="0.6" step="0.02" value="0.28" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Presets</span></div>
            <div class="ctrl-row">
              <button class="soft-btn sh-pre" data-az="0" data-el="42">Front</button>
              <button class="soft-btn sh-pre" data-az="180" data-el="42">Back</button>
              <button class="soft-btn sh-pre" data-az="270" data-el="42">Left</button>
              <button class="soft-btn sh-pre" data-az="90" data-el="42">Right</button>
              <button class="soft-btn sh-pre" data-az="0" data-el="84">Top</button>
              <button class="soft-btn sh-pre" data-az="45" data-el="35">Diagonal</button>
            </div>
          </div>
          <label class="toggle-item"><input type="checkbox" id="sh-enable" checked /> Shadows Enabled</label>
          <label class="toggle-item"><input type="checkbox" id="sh-wall" checked /> Show Backdrop Wall</label>
        </div>
      </div>
      <div class="canvas-card" id="sh-compare-card" style="display:none">
        <div class="canvas-card-head"><strong>Comparison Light (Opposite / Low Sun: 225°, Elevation 22°)</strong><span>Notice how lower angle creates a much longer shadow</span></div>
        <div class="canvas-box sm" id="sh-vp-b"></div>
      </div>
      <div class="feedback-banner info" id="sh-insight">Lower elevation angles cast <strong>longer shadows</strong> away from the light source. A high overhead sun (84°) produces a short, compact shadow directly beneath the solid.</div>
    `;

    const buildShadowScene = (vp, shapeType) => {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.95 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      vp.scene.add(floor);
      vp.scene.add(new THREE.GridHelper(12, 12, 0xCBD5E1, 0xE2E8F0));

      const shadowMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.95 });
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), shadowMat);
      wall.position.set(0, 3, -3.5);
      wall.receiveShadow = true;
      vp.scene.add(wall);

      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ color: 0x0F172A, opacity: 0.28 })
      );
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.y = 0.004;
      overlay.receiveShadow = true;
      vp.scene.add(overlay);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xF59E0B })
      );
      const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.7 }));
      vp.scene.add(bulb, ray);

      let solid = null;
      const setSolid = (type) => {
        if (solid) { vp.scene.remove(solid); disposeObjectTree(solid); }
        solid = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45 });
        if (type === 'lshape') {
          const a = new THREE.Mesh(new THREE.BoxGeometry(1, 2.2, 1), mat);
          a.position.set(-0.5, 1.1, 0); a.castShadow = true; a.receiveShadow = true;
          const b = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 1), mat);
          b.position.set(0, 0.4, 0); b.castShadow = true; b.receiveShadow = true;
          solid.add(a, b);
        } else {
          const built = this.app.objMgr._buildGeometryForType(type, 1.6);
          built.geometry.computeBoundingBox();
          const m = new THREE.Mesh(built.geometry, mat);
          m.position.y = -built.geometry.boundingBox.min.y;
          m.castShadow = true; m.receiveShadow = true;
          solid.add(m);
        }
        vp.scene.add(solid);
      };
      setSolid(shapeType);

      const setLight = (azDeg, elDeg, dist, intensity, opacity, enabled) => {
        const az = azDeg * DEG, el = elDeg * DEG;
        const x = Math.cos(el) * Math.sin(az) * dist;
        const y = Math.sin(el) * dist;
        const z = Math.cos(el) * Math.cos(az) * dist;
        vp.keyLight.position.set(x, y, z);
        vp.keyLight.intensity = intensity;
        vp.keyLight.castShadow = enabled;
        overlay.material.opacity = opacity;
        bulb.position.set(x * 0.65, y * 0.65, z * 0.65);
        ray.geometry.setFromPoints([bulb.position.clone(), new THREE.Vector3(0, 0.7, 0)]);
      };
      return { setSolid, setLight, wall };
    };

    const vpA = this._vp(document.getElementById('sh-vp-a'), { camPos: [5.4, 4.4, 6.2], shadows: true, target: [0, 0.6, 0] });
    const sceneA = buildShadowScene(vpA, 'cube');
    let vpB = null; let sceneB = null;
    let curShape = 'cube';

    const update = () => {
      const az = +document.getElementById('sh-az').value;
      const el = +document.getElementById('sh-el').value;
      const dist = +document.getElementById('sh-dist').value;
      const inten = +document.getElementById('sh-int').value;
      const op = +document.getElementById('sh-op').value;
      const en = document.getElementById('sh-enable').checked;
      const wallOn = document.getElementById('sh-wall').checked;

      document.getElementById('sh-az-v').textContent = `${az}°`;
      document.getElementById('sh-el-v').textContent = `${el}°`;
      document.getElementById('sh-dist-v').textContent = dist.toFixed(1);
      document.getElementById('sh-int-v').textContent = inten.toFixed(1);
      document.getElementById('sh-op-v').textContent = op.toFixed(2);
      document.getElementById('sh-readout').textContent = `Angle ${az}° · Height ${el}° · Ratio ≈ ${(1 / Math.tan(el * DEG)).toFixed(2)}×`;
      sceneA.wall.visible = wallOn;
      sceneA.setLight(az, el, dist, inten, op, en);

      const ins = document.getElementById('sh-insight');
      const lenRatio = (1 / Math.tan(el * DEG)).toFixed(2);
      ins.innerHTML = `At <strong>${el}° elevation</strong>, a vertical edge of height 1 casts a shadow of length <strong>${lenRatio} units</strong> toward <strong>${(az + 180) % 360}°</strong>.`;
    };

    ['sh-az', 'sh-el', 'sh-dist', 'sh-int', 'sh-op', 'sh-enable', 'sh-wall'].forEach((id) => {
      document.getElementById(id).addEventListener('input', update);
    });
    document.getElementById('sh-cw').addEventListener('click', () => {
      const el = document.getElementById('sh-az'); el.value = (+el.value + 30) % 360; update();
    });
    document.getElementById('sh-ccw').addEventListener('click', () => {
      const el = document.getElementById('sh-az'); el.value = (+el.value + 330) % 360; update();
    });
    this.stage.querySelectorAll('.sh-pre').forEach((b) => b.addEventListener('click', () => {
      document.getElementById('sh-az').value = b.dataset.az;
      document.getElementById('sh-el').value = b.dataset.el;
      update();
    }));
    this.stage.querySelectorAll('.sh-shape').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.sh-shape').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      curShape = b.dataset.s;
      sceneA.setSolid(curShape);
      if (sceneB) sceneB.setSolid(curShape);
    }));
    document.getElementById('sh-compare-btn').addEventListener('click', (e) => {
      const card = document.getElementById('sh-compare-card');
      const open = card.style.display === 'none';
      card.style.display = open ? 'flex' : 'none';
      e.target.classList.toggle('active', open);
      if (open && !vpB) {
        vpB = this._vp(document.getElementById('sh-vp-b'), { camPos: [5.4, 4.4, 6.2], shadows: true, target: [0, 0.6, 0] });
        sceneB = buildShadowScene(vpB, curShape);
        sceneB.setLight(225, 22, 6.5, 1.4, 0.3, true);
      }
    });
    document.getElementById('sh-reset').addEventListener('click', () => {
      document.getElementById('sh-az').value = 45;
      document.getElementById('sh-el').value = 45;
      document.getElementById('sh-dist').value = 6.5;
      document.getElementById('sh-int').value = 1.4;
      document.getElementById('sh-op').value = 0.28;
      document.getElementById('sh-enable').checked = true;
      update();
    });
    update();
  }

  /* =========================================================
   * 2. ADVANCED SOLID CUTTING & SLICING SIMULATOR (Real CSG!)
   * ========================================================= */
  _renderSlicing() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Solid Cutting &amp; Slicing Simulator</h2>
          <p>Perform real geometric CSG cuts through solids, separate the resulting pieces, and examine the exact 2D cross-sectional shape and area.</p>
        </div>
        <button class="outline-btn small" id="sl-reset">Reset Solid</button>
      </div>
      <div class="lab-dual">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>3D Solid &amp; Actual Cut Pieces</strong><span id="sl-pieces-lbl">1 solid</span></div>
          <div class="canvas-box" id="sl-3d"></div>
        </div>
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>Exposed Cross-Section: <span id="sl-sec-name">Square</span></strong><span id="sl-sec-area">Area: —</span></div>
          <div class="svg-stage" id="sl-svg"></div>
        </div>
      </div>
      <div class="slider-bar">
        <label>Mode:</label>
        <button class="soft-btn sl-mode active" data-mode="horizontal">Horizontal</button>
        <button class="soft-btn sl-mode" data-mode="vertical">Vertical</button>
        <button class="soft-btn sl-mode" data-mode="diagonal">Diagonal (45°)</button>
        <button class="soft-btn sl-mode" data-mode="custom">Custom Angle</button>
      </div>
      <div class="slider-bar">
        <label>Position:</label>
        <button class="scale-step-btn sb-nudge" id="sl-pos-dec" title="Decrease position">−</button>
        <input type="range" id="sl-pos" min="-0.85" max="0.85" step="0.01" value="0" />
        <button class="scale-step-btn sb-nudge" id="sl-pos-inc" title="Increase position">+</button>
        <input type="number" class="scale-num-input" id="sl-pos-num" min="-0.85" max="0.85" step="0.01" value="0.00" style="width:58px" />
        <label style="margin-left:10px">Angle (°):</label>
        <button class="scale-step-btn sb-nudge" id="sl-ang-dec" title="Decrease angle">−</button>
        <input type="range" id="sl-ang" min="-90" max="90" step="1" value="0" />
        <button class="scale-step-btn sb-nudge" id="sl-ang-inc" title="Increase angle">+</button>
        <input type="number" class="scale-num-input" id="sl-ang-num" min="-90" max="90" step="1" value="0" style="width:56px" />
        <label class="toggle-item" style="font-size:11px"><input type="checkbox" id="sl-fine" /> Fine 0.1°</label>
      </div>
      <div class="ctrl-row">
        <span class="ctrl-label">Solid:</span>
        <button class="soft-btn sl-solid active" data-s="cube">Cube</button>
        <button class="soft-btn sl-solid" data-s="cuboid">Cuboid</button>
        <button class="soft-btn sl-solid" data-s="sphere">Sphere</button>
        <button class="soft-btn sl-solid" data-s="hemisphere">Hemisphere</button>
        <button class="soft-btn sl-solid" data-s="cylinder">Cylinder</button>
        <button class="soft-btn sl-solid" data-s="cone">Cone</button>
        <button class="soft-btn sl-solid" data-s="triangularPrism">Tri Prism</button>
        <button class="soft-btn sl-solid" data-s="hexagonalPrism">Hex Prism</button>
        <button class="soft-btn sl-solid" data-s="squarePyramid">Pyramid</button>
        <button class="primary-btn small" id="sl-cut-btn" style="margin-left:auto">Perform Real Cut</button>
      </div>
      <div class="slider-bar">
        <label>Separate Pieces: <strong id="sl-sep-v">0.00</strong></label>
        <input type="range" id="sl-sep" min="0" max="1.6" step="0.01" value="0" />
        <label class="toggle-item"><input type="checkbox" id="sl-show-plane" checked /> Cutting Plane</label>
        <label class="toggle-item"><input type="checkbox" id="sl-show-sec" checked /> Cross-section Preview</label>
      </div>
      <div class="feedback-banner info" id="sl-info">Adjust Position and Angle to preview the cut, then click <strong>Perform Real Cut</strong> to split the solid into two real 3D meshes.</div>
    `;

    const vp = this._vp(document.getElementById('sl-3d'), { camPos: [3.6, 2.8, 3.8] });
    let curType = 'cube';
    let baseMesh = null;
    let pieceA = null, pieceB = null;
    let cutNormal = new THREE.Vector3(0, 1, 0);
    let cutOffset = 0;

    const planeHelper = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({ color: 0x6366F1, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    planeHelper.add(new THREE.LineSegments(new THREE.EdgesGeometry(planeHelper.geometry), new THREE.LineBasicMaterial({ color: 0x4F46E5 })));
    vp.scene.add(planeHelper);

    const clearPieces = () => {
      if (pieceA) { vp.scene.remove(pieceA); disposeObjectTree(pieceA); pieceA = null; }
      if (pieceB) { vp.scene.remove(pieceB); disposeObjectTree(pieceB); pieceB = null; }
      if (baseMesh) baseMesh.visible = true;
      document.getElementById('sl-pieces-lbl').textContent = '1 solid';
      document.getElementById('sl-sep').value = 0;
      document.getElementById('sl-sep-v').textContent = '0.00';
    };

    const loadSolid = (type) => {
      curType = type;
      clearPieces();
      if (baseMesh) { vp.scene.remove(baseMesh); disposeObjectTree(baseMesh); }
      const built = this.app.objMgr._buildGeometryForType(type, 1.6);
      baseMesh = new THREE.Mesh(built.geometry, new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
      addEdgeLines(baseMesh, 0x1E293B, 22);
      vp.scene.add(baseMesh);
      updatePreview();
    };

    let fineMode = false;
    const syncSlPos = (val) => {
      const clamped = Math.max(-0.85, Math.min(0.85, Math.round(val * 100) / 100));
      document.getElementById('sl-pos').value = clamped;
      const num = document.getElementById('sl-pos-num');
      if (num && document.activeElement !== num) num.value = clamped.toFixed(2);
      clearPieces();
      updatePreview();
    };
    const syncSlAng = (val) => {
      const step = fineMode ? 0.1 : 1;
      const rounded = Math.max(-90, Math.min(90, Math.round(val / step) * step));
      const fixed = fineMode ? Number(rounded.toFixed(1)) : Math.round(rounded);
      document.getElementById('sl-ang').value = fixed;
      const num = document.getElementById('sl-ang-num');
      if (num && document.activeElement !== num) num.value = fineMode ? fixed.toFixed(1) : String(fixed);
      clearPieces();
      updatePreview();
    };

    const updatePreview = () => {
      const pos = +document.getElementById('sl-pos').value;
      const ang = +document.getElementById('sl-ang').value;
      cutOffset = pos;
      const posNum = document.getElementById('sl-pos-num');
      if (posNum && document.activeElement !== posNum) posNum.value = pos.toFixed(2);
      const angNum = document.getElementById('sl-ang-num');
      if (angNum && document.activeElement !== angNum) angNum.value = fineMode ? ang.toFixed(1) : String(Math.round(ang));

      const rad = ang * DEG;
      cutNormal.set(Math.sin(rad), Math.cos(rad), 0).normalize();
      planeHelper.visible = document.getElementById('sl-show-plane').checked;
      planeHelper.position.copy(cutNormal).multiplyScalar(pos);
      planeHelper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cutNormal);

      const sec = this.app.objMgr.computeCrossSection({ mesh: baseMesh }, [cutNormal.x, cutNormal.y, cutNormal.z], pos);
      const svgWrap = document.getElementById('sl-svg');
      const secName = document.getElementById('sl-sec-name');
      const secArea = document.getElementById('sl-sec-area');
      const showSec = document.getElementById('sl-show-sec').checked;

      if (!sec || !showSec) {
        secName.textContent = showSec ? 'No intersection' : 'Hidden';
        secArea.textContent = 'Area: —';
        svgWrap.innerHTML = `<div class="empty-state">${showSec ? 'Cutting plane misses the solid.' : 'Cross-section preview hidden.'}</div>`;
        return;
      }
      secName.textContent = sec.shapeLabel;
      secArea.textContent = `Area: ${sec.area.toFixed(2)} u²`;
      const maxR = Math.max(...sec.points2D.map((p) => Math.hypot(p.x, p.y)), 0.1);
      const scale = 86 / maxR;
      const pts = sec.points2D.map((p) => `${(110 + p.x * scale).toFixed(1)},${(110 - p.y * scale).toFixed(1)}`).join(' ');
      svgWrap.innerHTML = `<svg viewBox="0 0 220 220" width="220" height="220">
        <rect x="2" y="2" width="216" height="216" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
        <polygon points="${pts}" fill="#EEF2FF" stroke="#6366F1" stroke-width="2.5"/>
      </svg>`;
    };

    const performCut = () => {
      if (!baseMesh) return;
      clearPieces();
      const box = new THREE.Box3().setFromObject(baseMesh);
      const dim = Math.max(...box.getSize(new THREE.Vector3()).toArray(), 2) * 3.5;
      const cGeo = new THREE.BoxGeometry(dim, dim, dim);
      cGeo.translate(0, dim / 2, 0);
      const cutter = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial());
      cutter.position.copy(cutNormal).multiplyScalar(cutOffset);
      cutter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cutNormal);
      cutter.updateMatrixWorld(true);

      const csgObj = CSG.fromMesh(baseMesh);
      const csgCut = CSG.fromMesh(cutter);
      const lowGeo = csgObj.subtract(csgCut).toGeometry();
      const highGeo = csgObj.intersect(csgCut).toGeometry();
      cGeo.dispose(); cutter.material.dispose();

      if (!lowGeo.attributes.position.count || !highGeo.attributes.position.count) {
        document.getElementById('sl-info').textContent = 'Move the cutting plane through the solid to split it into two pieces.';
        return;
      }

      baseMesh.visible = false;
      pieceA = new THREE.Mesh(lowGeo, new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45, side: THREE.DoubleSide }));
      pieceB = new THREE.Mesh(highGeo, new THREE.MeshStandardMaterial({ color: 0x10B981, roughness: 0.45, side: THREE.DoubleSide }));
      addEdgeLines(pieceA, 0x1E293B, 22);
      addEdgeLines(pieceB, 0x1E293B, 22);
      vp.scene.add(pieceA, pieceB);
      document.getElementById('sl-pieces-lbl').textContent = '2 cut pieces';
      document.getElementById('sl-sep').value = 0.45;
      applySeparation();
      document.getElementById('sl-info').innerHTML = `Cut complete! Created <strong>2 real 3D pieces</strong>. Use the <strong>Separate Pieces</strong> slider to inspect the exposed inner surfaces.`;
    };

    const applySeparation = () => {
      const s = +document.getElementById('sl-sep').value;
      document.getElementById('sl-sep-v').textContent = s.toFixed(2);
      if (pieceA) pieceA.position.copy(cutNormal).multiplyScalar(-s * 0.5);
      if (pieceB) pieceB.position.copy(cutNormal).multiplyScalar(s * 0.5);
    };

    this.stage.querySelectorAll('.sl-mode').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.sl-mode').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      const m = b.dataset.mode;
      if (m === 'horizontal') syncSlAng(0);
      else if (m === 'vertical') syncSlAng(90);
      else if (m === 'diagonal') syncSlAng(45);
      else { clearPieces(); updatePreview(); }
    }));
    this.stage.querySelectorAll('.sl-solid').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.sl-solid').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      loadSolid(b.dataset.s);
    }));
    document.getElementById('sl-pos').addEventListener('input', (e) => syncSlPos(+e.target.value));
    document.getElementById('sl-pos-num').addEventListener('change', (e) => { if (!Number.isNaN(+e.target.value)) syncSlPos(+e.target.value); });
    document.getElementById('sl-pos-dec').addEventListener('click', () => syncSlPos(+document.getElementById('sl-pos').value - (fineMode ? 0.01 : 0.05)));
    document.getElementById('sl-pos-inc').addEventListener('click', () => syncSlPos(+document.getElementById('sl-pos').value + (fineMode ? 0.01 : 0.05)));

    document.getElementById('sl-ang').addEventListener('input', (e) => syncSlAng(+e.target.value));
    document.getElementById('sl-ang-num').addEventListener('change', (e) => { if (!Number.isNaN(+e.target.value)) syncSlAng(+e.target.value); });
    document.getElementById('sl-ang-dec').addEventListener('click', () => syncSlAng(+document.getElementById('sl-ang').value - (fineMode ? 0.1 : 1)));
    document.getElementById('sl-ang-inc').addEventListener('click', () => syncSlAng(+document.getElementById('sl-ang').value + (fineMode ? 0.1 : 1)));
    document.getElementById('sl-fine').addEventListener('change', (e) => {
      fineMode = e.target.checked;
      const step = fineMode ? '0.1' : '1';
      document.getElementById('sl-ang').step = step;
      document.getElementById('sl-ang-num').step = step;
      syncSlAng(+document.getElementById('sl-ang').value);
    });

    ['sl-show-plane', 'sl-show-sec'].forEach((id) => {
      document.getElementById(id).addEventListener('input', () => { clearPieces(); updatePreview(); });
    });
    document.getElementById('sl-cut-btn').addEventListener('click', performCut);
    document.getElementById('sl-sep').addEventListener('input', applySeparation);
    document.getElementById('sl-reset').addEventListener('click', () => { clearPieces(); syncSlPos(0); syncSlAng(0); });
    loadSolid('cube');
  }

  /* =========================================================
   * 3. SURFACE & FACE ANALYSIS (Click Face + Neighbours + Recolor!)
   * ========================================================= */
  _renderSurfaceAnalysis() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Surface &amp; Face Analysis</h2>
          <p>Click any face on the 3D solid to highlight it (indigo), see its neighbouring faces (amber), recolor it, and inspect area, orientation, and Euler's formula.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn fa-view active" data-v="normal">Normal</button>
          <button class="soft-btn fa-view" data-v="wireframe">Wireframe</button>
          <button class="soft-btn fa-view" data-v="transparent">Transparent</button>
        </div>
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>Interactive Solid — Click Any Face</strong><span id="fa-euler">V − E + F = 2</span></div>
          <div class="canvas-box" id="fa-3d"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Choose Solid</span></div>
            <div class="ctrl-row">
              <button class="soft-btn fa-solid active" data-s="cube">Cube</button>
              <button class="soft-btn fa-solid" data-s="triangularPrism">Tri Prism</button>
              <button class="soft-btn fa-solid" data-s="hexagonalPrism">Hex Prism</button>
              <button class="soft-btn fa-solid" data-s="squarePyramid">Sq Pyramid</button>
              <button class="soft-btn fa-solid" data-s="tetrahedron">Tetrahedron</button>
              <button class="soft-btn fa-solid" data-s="octahedron">Octahedron</button>
              <button class="soft-btn fa-solid" data-s="dodecahedron">Dodecahedron</button>
              <button class="soft-btn fa-solid" data-s="cylinder">Cylinder</button>
              <button class="soft-btn fa-solid" data-s="cone">Cone</button>
            </div>
          </div>
          <div class="stat-strip" id="fa-stats"></div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Selected Face Inspector</span></div>
            <div class="info-list" id="fa-face-info"><div class="empty-state compact">Click a face on the 3D solid to inspect it.</div></div>
          </div>
          <div class="ctrl-row">
            <label style="font-size:11.5px;color:var(--text-muted)">Paint Selected Face:</label>
            <input type="color" id="fa-color" value="#6366f1" />
            <button class="soft-btn" id="fa-apply-color">Apply</button>
            <label class="toggle-item" style="margin-left:auto"><input type="checkbox" id="fa-labels" checked /> Labels</label>
          </div>
        </div>
      </div>
      <div class="feedback-banner info" id="fa-sym">Click any face to highlight its neighbouring faces (amber) and inspect its exact surface area and normal direction.</div>
    `;

    const vp = this._vp(document.getElementById('fa-3d'), { camPos: [3.2, 2.5, 3.4] });
    const SOLID_INFO = {
      cube: { name: 'Cube', V: 8, E: 12, F: 6, flat: 6, curved: 0, sym: '9 planes of symmetry, 4-fold rotational axes' },
      triangularPrism: { name: 'Triangular Prism', V: 6, E: 9, F: 5, flat: 5, curved: 0, sym: '4 planes of symmetry' },
      hexagonalPrism: { name: 'Hexagonal Prism', V: 12, E: 18, F: 8, flat: 8, curved: 0, sym: '7 planes of symmetry, 6-fold axis' },
      squarePyramid: { name: 'Square Pyramid', V: 5, E: 8, F: 5, flat: 5, curved: 0, sym: '4 planes of symmetry' },
      tetrahedron: { name: 'Tetrahedron', V: 4, E: 6, F: 4, flat: 4, curved: 0, sym: '6 planes of symmetry (Platonic)' },
      octahedron: { name: 'Octahedron', V: 6, E: 12, F: 8, flat: 8, curved: 0, sym: '9 planes of symmetry (Platonic)' },
      dodecahedron: { name: 'Dodecahedron', V: 20, E: 30, F: 12, flat: 12, curved: 0, sym: '15 planes of symmetry (Platonic)' },
      cylinder: { name: 'Cylinder', V: 0, E: 2, F: 3, flat: 2, curved: 1, sym: 'Infinite vertical planes + horizontal mid-plane' },
      cone: { name: 'Cone', V: 1, E: 1, F: 2, flat: 1, curved: 1, sym: 'Infinite vertical planes through apex' },
    };

    let group = null;
    let faceData = [];
    let selectedFaceIdx = -1;
    let viewMode = 'normal';

    const buildSolid = (type) => {
      if (group) { vp.scene.remove(group); disposeObjectTree(group); }
      group = new THREE.Group();
      faceData = [];
      selectedFaceIdx = -1;
      const built = this.app.objMgr._buildGeometryForType(type, 1.8);
      const geo = built.geometry.toNonIndexed();
      geo.computeVertexNormals();
      const pos = geo.attributes.position;

      const vKey = (v) => `${Math.round(v.x * 100)},${Math.round(v.y * 100)},${Math.round(v.z * 100)}`;

      for (let i = 0; i < pos.count; i += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(pos, i);
        const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
        const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
        const cross = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
        const area = cross.length() * 0.5;
        if (area < 1e-6) continue;
        const n = cross.clone().normalize();
        const d = n.dot(a);

        let fg = faceData.find((f) => f.normal.dot(n) > 0.98 && Math.abs(f.d - d) < 0.03);
        if (!fg) {
          fg = { id: faceData.length, normal: n.clone(), d, verts: [], vertSet: new Set(), centroid: new THREE.Vector3(), count: 0, area: 0, customColor: 0xE0E7FF };
          faceData.push(fg);
        }
        fg.verts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        fg.vertSet.add(vKey(a)); fg.vertSet.add(vKey(b)); fg.vertSet.add(vKey(c));
        fg.centroid.add(a).add(b).add(c);
        fg.count += 3;
        fg.area += area;
      }

      // Build clickable face meshes + labels
      faceData.forEach((fg) => {
        fg.centroid.divideScalar(fg.count);
        const fGeo = new THREE.BufferGeometry();
        fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fg.verts, 3));
        fGeo.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ color: fg.customColor, roughness: 0.55, side: THREE.DoubleSide });
        const m = new THREE.Mesh(fGeo, mat);
        m.userData.faceId = fg.id;
        fg.mesh = m;
        group.add(m);

        // Label sprite for flat polyhedra
        if (faceData.length <= 16) {
          const canvas = document.createElement('canvas');
          canvas.width = 64; canvas.height = 64;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(32, 32, 22, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#6366F1'; ctx.lineWidth = 4; ctx.stroke();
          ctx.fillStyle = '#1E293B'; ctx.font = 'bold 24px Inter, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(`F${fg.id + 1}`, 32, 33);
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
          sp.position.copy(fg.centroid).addScaledVector(fg.normal, 0.14);
          sp.scale.set(0.32, 0.32, 1);
          sp.renderOrder = 99;
          fg.label = sp;
          sp.visible = document.getElementById('fa-labels').checked;
          group.add(sp);
        }
      });

      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 16), new THREE.LineBasicMaterial({ color: 0x1E293B })));
      geo.dispose();
      vp.scene.add(group);

      const info = SOLID_INFO[type];
      const totalSA = faceData.reduce((s, f) => s + f.area, 0);
      const metrics = this.app.objMgr.computeMetrics({ mesh: new THREE.Mesh(built.geometry) });
      document.getElementById('fa-euler').textContent = info.V > 0 ? `V(${info.V}) − E(${info.E}) + F(${info.F}) = ${info.V - info.E + info.F}` : `Curved solid`;
      document.getElementById('fa-stats').innerHTML = `
        <div class="stat-box"><span>Faces</span><strong>${info.F}</strong></div>
        <div class="stat-box"><span>Edges</span><strong>${info.E}</strong></div>
        <div class="stat-box"><span>Vertices</span><strong>${info.V}</strong></div>
        <div class="stat-box"><span>Flat / Curved</span><strong>${info.flat} / ${info.curved}</strong></div>
        <div class="stat-box"><span>Total SA</span><strong>${totalSA.toFixed(2)}</strong></div>
        <div class="stat-box"><span>Volume</span><strong>${metrics.volume.toFixed(2)}</strong></div>
      `;
      document.getElementById('fa-sym').innerHTML = `<strong>${info.name} symmetry:</strong> ${info.sym}.`;
      built.geometry.dispose();
    };

    const refreshColors = () => {
      const selFg = faceData[selectedFaceIdx];
      faceData.forEach((fg) => {
        let col = fg.customColor;
        if (selectedFaceIdx >= 0) {
          if (fg.id === selectedFaceIdx) col = 0x6366F1;
          else if (selFg && [...fg.vertSet].filter((k) => selFg.vertSet.has(k)).length >= 2) col = 0xFDE68A; // neighbour
        }
        fg.mesh.material.color.setHex(col);
        fg.mesh.material.wireframe = viewMode === 'wireframe';
        fg.mesh.material.transparent = viewMode === 'transparent';
        fg.mesh.material.opacity = viewMode === 'transparent' ? 0.35 : 1;
        fg.mesh.material.needsUpdate = true;
      });
    };

    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    vp.renderer.domElement.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
    vp.renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const r = vp.renderer.domElement.getBoundingClientRect();
      ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      ray.setFromCamera(ptr, vp.camera);
      const hits = ray.intersectObjects(faceData.map((f) => f.mesh), false);
      if (!hits.length) return;
      selectedFaceIdx = hits[0].object.userData.faceId;
      const fg = faceData[selectedFaceIdx];
      const neighbours = faceData.filter((f) => f.id !== fg.id && [...f.vertSet].filter((k) => fg.vertSet.has(k)).length >= 2).length;
      const n = fg.normal;
      const orient = Math.abs(n.y) > 0.7 ? (n.y > 0 ? 'Top (+Y)' : 'Bottom (−Y)') : Math.abs(n.x) > 0.7 ? (n.x > 0 ? 'Right (+X)' : 'Left (−X)') : (n.z > 0 ? 'Front (+Z)' : 'Back (−Z)');
      document.getElementById('fa-face-info').innerHTML = `
        <div class="info-kv"><span>Identifier</span><strong>Face F${fg.id + 1}</strong></div>
        <div class="info-kv"><span>Orientation</span><strong>${orient}</strong></div>
        <div class="info-kv"><span>Normal Vector</span><strong>(${n.x.toFixed(2)}, ${n.y.toFixed(2)}, ${n.z.toFixed(2)})</strong></div>
        <div class="info-kv"><span>Face Area</span><strong>${fg.area.toFixed(3)} u²</strong></div>
        <div class="info-kv"><span>Neighbouring Faces</span><strong>${neighbours} (amber)</strong></div>
      `;
      refreshColors();
    });

    this.stage.querySelectorAll('.fa-solid').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.fa-solid').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      buildSolid(b.dataset.s);
    }));
    this.stage.querySelectorAll('.fa-view').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.fa-view').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      viewMode = b.dataset.v;
      refreshColors();
    }));
    document.getElementById('fa-labels').addEventListener('change', (e) => {
      faceData.forEach((f) => { if (f.label) f.label.visible = e.target.checked; });
    });
    document.getElementById('fa-apply-color').addEventListener('click', () => {
      if (selectedFaceIdx < 0) return;
      faceData[selectedFaceIdx].customColor = new THREE.Color(document.getElementById('fa-color').value).getHex();
      selectedFaceIdx = -1;
      refreshColors();
    });
    buildSolid('cube');
  }

  /* =========================================================
   * 4. "WHAT HAPPENS IF?" CONSEQUENCE VISUALIZER
   * ========================================================= */
  _renderWhatIf() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>"What Happens If?" Consequence Visualizer</h2>
          <p>Compare the <strong>Before</strong> and <strong>After</strong> states side by side using real 3D transformations and geometry calculations.</p>
        </div>
      </div>
      <div class="ctrl-row" id="wi-scenarios">
        <button class="soft-btn active" data-sc="rotate">Rotate Cube 90°</button>
        <button class="soft-btn" data-sc="scale">Uniform vs Height Scale</button>
        <button class="soft-btn" data-sc="cut">Horizontal vs Diagonal Cut</button>
        <button class="soft-btn" data-sc="join">Join Two Solids</button>
        <button class="soft-btn" data-sc="light">High vs Low Sun</button>
        <button class="soft-btn" data-sc="lens">Wide vs Telephoto Lens</button>
      </div>
      <div class="lab-dual">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>Before (Original State)</strong><span id="wi-lbl-a">—</span></div>
          <div class="canvas-box sm" id="wi-a"></div>
        </div>
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>After (Modified State)</strong><span id="wi-lbl-b">—</span></div>
          <div class="canvas-box sm" id="wi-b"></div>
        </div>
      </div>
      <div class="feedback-banner info" id="wi-explain"></div>
    `;

    const vpA = this._vp(document.getElementById('wi-a'), { camPos: [4.2, 3.2, 4.4], shadows: true });
    const vpB = this._vp(document.getElementById('wi-b'), { camPos: [4.2, 3.2, 4.4], shadows: true });

    const clearBoth = () => {
      [vpA, vpB].forEach((vp) => {
        const keep = vp.scene.children.filter((c) => c.isLight);
        vp.scene.children.filter((c) => !c.isLight).forEach((c) => { vp.scene.remove(c); disposeObjectTree(c); });
        vp.camera.fov = 42; vp.camera.updateProjectionMatrix();
        vp.camera.position.set(4.2, 3.2, 4.4);
        vp.controls.target.set(0, 0.3, 0); vp.controls.update();
        vp.keyLight.position.set(6, 10, 8);
      });
    };

    const loadScenario = (sc) => {
      clearBoth();
      const lA = document.getElementById('wi-lbl-a');
      const lB = document.getElementById('wi-lbl-b');
      const ex = document.getElementById('wi-explain');

      if (sc === 'rotate') {
        const makeCube = () => {
          const cols = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#6366F1', '#EC4899'];
          const mats = cols.map((c, i) => new THREE.MeshStandardMaterial({ map: makeFaceTexture(String(i + 1), c, '#FFFFFF') }));
          return new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), mats);
        };
        const a = makeCube(); const b = makeCube();
        b.rotation.y = Math.PI / 2;
        vpA.scene.add(a); vpB.scene.add(b);
        lA.textContent = 'Front: Face 5 · Right: Face 1';
        lB.textContent = 'Rotated +90° Y → Front: Face 2';
        ex.innerHTML = '<strong>Why:</strong> Rotating a cube around the vertical Y axis leaves the <strong>Top (3)</strong> and <strong>Bottom (4)</strong> faces unchanged, while the 4 side faces cycle around in order!';
      } else if (sc === 'scale') {
        const mat = new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45 });
        const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); addEdgeLines(a);
        const b = new THREE.Mesh(new THREE.BoxGeometry(1, 2.2, 1), mat.clone()); addEdgeLines(b);
        vpA.scene.add(a); vpB.scene.add(b);
        lA.textContent = 'Cube (1×1×1) · SA = 6 · V = 1.0';
        lB.textContent = 'Height ×2.2 (1×2.2×1) · SA = 10.8 · V = 2.2';
        ex.innerHTML = '<strong>Key Rule:</strong> Scaling only <strong>height</strong> multiplies volume by k (2.2×), whereas <strong>uniformly</strong> scaling all 3 axes by 2× multiplies surface area by 4× (k²) and volume by 8× (k³)!';
      } else if (sc === 'cut') {
        const mA = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 28), new THREE.MeshStandardMaterial({ color: 0x6366F1, transparent: true, opacity: 0.72 }));
        const mB = mA.clone();
        const pA = new THREE.Mesh(new THREE.CircleGeometry(0.9, 28), new THREE.MeshBasicMaterial({ color: 0xF59E0B, side: THREE.DoubleSide }));
        pA.rotation.x = Math.PI / 2;
        const pB = new THREE.Mesh(new THREE.CircleGeometry(0.9, 28), new THREE.MeshBasicMaterial({ color: 0x10B981, side: THREE.DoubleSide }));
        pB.scale.y = 1 / Math.cos(40 * DEG); pB.rotation.x = Math.PI / 2 + 40 * DEG;
        vpA.scene.add(mA, pA); vpB.scene.add(mB, pB);
        lA.textContent = 'Horizontal cut → Circle';
        lB.textContent = '40° tilted cut → Ellipse';
        ex.innerHTML = '<strong>Key Rule:</strong> A plane cutting a cylinder perpendicular to its axis yields a <strong>Circle</strong>. Tilting the plane stretches one axis into an <strong>Ellipse</strong>!';
      } else if (sc === 'join') {
        const mat = new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45 });
        const a1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat); a1.position.x = -0.9; addEdgeLines(a1);
        const a2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat); a2.position.x = 0.9; addEdgeLines(a2);
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat); b1.position.x = -0.55; addEdgeLines(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat); b2.position.x = 0.55; addEdgeLines(b2);
        vpA.scene.add(a1, a2); vpB.scene.add(b1, b2);
        lA.textContent = 'Separate: 12 exposed faces';
        lB.textContent = 'Joined: 10 exposed faces (2 hidden!)';
        ex.innerHTML = '<strong>Key Rule:</strong> When two identical unit cubes join flush face-to-face, <strong>2 inner faces disappear</strong> from view — total surface area drops from 12 to 10 face units!';
      } else if (sc === 'light') {
        const mk = (el) => {
          const fl = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ color: 0x0F172A, opacity: 0.3 }));
          fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x6366F1 }));
          box.position.y = 0.9; box.castShadow = true;
          return { fl, box, el };
        };
        const sa = mk(72); const sb = mk(24);
        vpA.scene.add(sa.fl, sa.box, new THREE.GridHelper(10, 10, 0xCBD5E1, 0xE2E8F0));
        vpB.scene.add(sb.fl, sb.box, new THREE.GridHelper(10, 10, 0xCBD5E1, 0xE2E8F0));
        vpA.keyLight.position.set(2, 8, 2); vpB.keyLight.position.set(6, 2.6, 2);
        lA.textContent = 'High Sun (72°) → Short shadow';
        lB.textContent = 'Low Sun (24°) → Long shadow';
        ex.innerHTML = '<strong>Key Rule:</strong> Shadow length = <code>Height ÷ tan(elevation)</code>. As the light drops lower, the shadow stretches dramatically longer!';
      } else if (sc === 'lens') {
        const mkSet = (vp, fov, dist) => {
          for (let i = 0; i < 3; i++) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 1), new THREE.MeshStandardMaterial({ color: [0x6366F1, 0x10B981, 0xF59E0B][i] }));
            c.position.set((i - 1) * 0.4, 0.2, (1 - i) * 1.6); addEdgeLines(c);
            vp.scene.add(c);
          }
          vp.camera.fov = fov; vp.camera.updateProjectionMatrix();
          vp.camera.position.set(0.4, 1.0, dist); vp.controls.target.set(0, 0.2, 0); vp.controls.update();
        };
        mkSet(vpA, 78, 3.2);
        mkSet(vpB, 22, 10.5);
        lA.textContent = 'Wide Lens (18mm, Close) → Strong foreshortening';
        lB.textContent = 'Telephoto (90mm, Far) → Flattened depth';
        ex.innerHTML = '<strong>Key Rule:</strong> Changing <strong>camera distance</strong> changes perspective foreshortening; focal length controls how zoomed-in (FOV) the frame is. Moving back + zooming in compresses depth!';
      }
    };

    this.stage.querySelectorAll('#wi-scenarios .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#wi-scenarios .soft-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      loadScenario(b.dataset.sc);
    }));
    loadScenario('rotate');
  }

  /* =========================================================
   * 5. CAMERA & LENS VISUALIZER (Full Sensor & 14-200mm Presets!)
   * ========================================================= */
  _renderCameraLens() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Advanced Camera &amp; Lens Visualizer</h2>
          <p>Explore how <strong>focal length</strong>, <strong>sensor size</strong>, and <strong>camera distance</strong> affect field of view and perspective foreshortening independently.</p>
        </div>
        <button class="soft-btn" id="cam-split-btn">Before / After Compare</button>
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>Live Camera Preview</strong><span id="cl-readout">50 mm · Standard · vFOV 27.0°</span></div>
          <div class="canvas-box" id="cl-vp"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Sensor Size</span></div>
            <select id="cl-sensor" class="select-input">
              <option value="36,24" selected>Full Frame (36 × 24 mm)</option>
              <option value="23.5,15.6">APS-C (23.5 × 15.6 mm)</option>
              <option value="17.3,13">Micro 4/3 (17.3 × 13 mm)</option>
              <option value="13.2,8.8">1-Inch (13.2 × 8.8 mm)</option>
            </select>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Focal Length</span><strong id="cl-fl-v">50 mm</strong></div>
            <input type="range" id="cl-fl" min="14" max="200" step="1" value="50" />
            <div class="ctrl-row">
              ${[14, 18, 24, 35, 50, 85, 100, 135, 200].map((f) => `<button class="soft-btn cl-pre ${f === 50 ? 'active' : ''}" data-f="${f}">${f}</button>`).join('')}
            </div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Camera Distance</span><strong id="cl-d-v">6.0 m</strong></div>
            <input type="range" id="cl-d" min="2.5" max="22" step="0.5" value="6" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Camera Height</span><strong id="cl-h-v">1.6 m</strong></div>
            <input type="range" id="cl-h" min="-0.5" max="6" step="0.2" value="1.6" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Camera Orbit Rotation</span><strong id="cl-rot-v">0°</strong></div>
            <input type="range" id="cl-rot" min="-180" max="180" step="5" value="0" />
          </div>
          <div class="info-list">
            <div class="info-kv"><span>Lens Category</span><strong id="cl-cat">Standard / Normal</strong></div>
            <div class="info-kv"><span>Vertical FOV</span><strong id="cl-vfov">27.0°</strong></div>
            <div class="info-kv"><span>Horizontal FOV</span><strong id="cl-hfov">39.6°</strong></div>
          </div>
        </div>
      </div>
      <div class="canvas-card" id="cl-split-card" style="display:none">
        <div class="canvas-card-head"><strong>Telephoto Comparison (85 mm · Distance 10.2 m)</strong><span>Compare depth compression against your active lens above</span></div>
        <div class="canvas-box sm" id="cl-vp-ref"></div>
      </div>
      <div class="feedback-banner info" id="cl-note"><strong>Why:</strong> Focal length maps to field of view via <code>vFOV = 2 × atan(sensorH / (2 × f))</code>. Focal length crops/zooms; <em>distance</em> controls true perspective foreshortening.</div>
    `;

    const buildSubjects = (vp) => {
      vp.scene.add(new THREE.GridHelper(18, 18, 0xCBD5E1, 0xE2E8F0));
      const cols = [0x6366F1, 0x10B981, 0xF59E0B];
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 1.1), new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.45 }));
        m.position.set((i - 1) * 1.45, 0.75, (1 - i) * 1.5);
        addEdgeLines(m); vp.scene.add(m);
      }
    };

    const vp = this._vp(document.getElementById('cl-vp'), { camPos: [0, 1.6, 6], target: [0, 0.75, 0] });
    buildSubjects(vp);
    let vpRef = null;

    const categoryOf = (f) => {
      if (f <= 16) return 'Ultra-Wide';
      if (f <= 28) return 'Wide Angle';
      if (f <= 42) return 'Standard';
      if (f <= 60) return 'Normal';
      if (f <= 105) return 'Portrait';
      if (f <= 160) return 'Telephoto';
      return 'Super-Telephoto';
    };

    const update = () => {
      const f = +document.getElementById('cl-fl').value;
      const d = +document.getElementById('cl-d').value;
      const h = +document.getElementById('cl-h').value;
      const rot = +document.getElementById('cl-rot').value * DEG;
      const [sw, sh] = document.getElementById('cl-sensor').value.split(',').map(Number);
      const vfov = (2 * Math.atan(sh / (2 * f))) * 180 / Math.PI;
      const hfov = (2 * Math.atan(sw / (2 * f))) * 180 / Math.PI;
      const cat = categoryOf(f);

      document.getElementById('cl-fl-v').textContent = `${f} mm`;
      document.getElementById('cl-d-v').textContent = `${d.toFixed(1)} m`;
      document.getElementById('cl-h-v').textContent = `${h.toFixed(1)} m`;
      document.getElementById('cl-rot-v').textContent = `${Math.round(rot / DEG)}°`;
      document.getElementById('cl-cat').textContent = cat;
      document.getElementById('cl-vfov').textContent = `${vfov.toFixed(1)}°`;
      document.getElementById('cl-hfov').textContent = `${hfov.toFixed(1)}°`;
      document.getElementById('cl-readout').textContent = `${f} mm · ${cat} · vFOV ${vfov.toFixed(1)}°`;

      vp.camera.fov = Math.max(4, Math.min(130, vfov));
      vp.camera.updateProjectionMatrix();
      vp.camera.position.set(Math.sin(rot) * d, h, Math.cos(rot) * d);
      vp.controls.update();
    };

    ['cl-fl', 'cl-d', 'cl-h', 'cl-rot', 'cl-sensor'].forEach((id) => document.getElementById(id).addEventListener('input', update));
    this.stage.querySelectorAll('.cl-pre').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.cl-pre').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      document.getElementById('cl-fl').value = b.dataset.f;
      update();
    }));
    document.getElementById('cam-split-btn').addEventListener('click', (e) => {
      const card = document.getElementById('cl-split-card');
      const open = card.style.display === 'none';
      card.style.display = open ? 'flex' : 'none';
      e.target.classList.toggle('active', open);
      if (open && !vpRef) {
        vpRef = this._vp(document.getElementById('cl-vp-ref'), { camPos: [0, 1.6, 10.2], fov: 16.1, target: [0, 0.75, 0] });
        buildSubjects(vpRef);
      }
    });
    update();
  }

  /* =========================================================
   * 6. PERSPECTIVE VISUALISATION (Live Horizon & Vanishing Points!)
   * ========================================================= */
  _renderPerspective() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Perspective Visualisation System</h2>
          <p>Switch viewpoints to see real <strong>1-Point, 2-Point, and 3-Point perspective</strong> with a live projected <strong>Horizon Line</strong> and <strong>Vanishing Points</strong>.</p>
        </div>
      </div>
      <div class="ctrl-row" id="persp-presets">
        <button class="soft-btn active" data-p="1pt">1-Point</button>
        <button class="soft-btn" data-p="2pt">2-Point</button>
        <button class="soft-btn" data-p="3pt">3-Point</button>
        <button class="soft-btn" data-p="eye">Eye-Level</button>
        <button class="soft-btn" data-p="high">High Angle</button>
        <button class="soft-btn" data-p="low">Low Angle</button>
        <button class="soft-btn" data-p="bird">Bird's-Eye</button>
        <button class="soft-btn" data-p="worm">Worm's-Eye</button>
        <label class="toggle-item" style="margin-left:auto"><input type="checkbox" id="persp-guides" checked /> Show Horizon &amp; VPs</label>
      </div>
      <div class="canvas-card">
        <div class="canvas-card-head"><strong id="persp-title">1-Point Perspective</strong><span>Drag to orbit — horizon line updates live</span></div>
        <div class="canvas-box" id="persp-vp">
          <svg class="svg-overlay" id="persp-overlay"></svg>
        </div>
      </div>
      <div class="feedback-banner info" id="persp-desc">In <strong>1-Point Perspective</strong>, the front face of the building is parallel to your screen, so depth edges converge toward one central vanishing point on the horizon line.</div>
    `;

    const vpContainer = document.getElementById('persp-vp');
    const svgEl = document.getElementById('persp-overlay');
    // Keep svg overlay after renderer inserts canvas
    const vpDiv = document.createElement('div');
    vpDiv.style.cssText = 'position:absolute;inset:0;';
    vpContainer.insertBefore(vpDiv, svgEl);

    const vp = this._vp(vpDiv, { camPos: [0, 1.5, 6.2], target: [0, 1.0, 0], fov: 50 });
    vp.scene.add(new THREE.GridHelper(18, 18, 0xCBD5E1, 0xE2E8F0));

    const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.0), new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.5 }));
    b1.position.set(0, 1.1, 0); addEdgeLines(b1, 0x1E293B);
    vp.scene.add(b1);

    const projectDir = (dirVec) => {
      // Scale inside camera far plane (160) so projected vanishing points stay valid
      const far = vp.camera.position.clone().addScaledVector(dirVec, 65).project(vp.camera);
      if (far.z < -1 || far.z > 1) return null;
      const w = vpDiv.clientWidth || 1; const h = vpDiv.clientHeight || 1;
      return { x: (far.x * 0.5 + 0.5) * w, y: (-far.y * 0.5 + 0.5) * h };
    };

    const drawGuides = () => {
      if (!document.getElementById('persp-guides')?.checked) { svgEl.innerHTML = ''; return; }
      const w = vpDiv.clientWidth || 1; const h = vpDiv.clientHeight || 1;
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

      const forwardXZ = new THREE.Vector3(); vp.camera.getWorldDirection(forwardXZ);
      forwardXZ.y = 0;
      let html = '';
      if (forwardXZ.lengthSq() > 1e-4) {
        forwardXZ.normalize();
        const hzPt = projectDir(forwardXZ);
        if (hzPt) {
          const hy = Math.max(8, Math.min(h - 8, hzPt.y));
          html += `<line x1="0" y1="${hy.toFixed(1)}" x2="${w}" y2="${hy.toFixed(1)}" stroke="#6366F1" stroke-width="1.6" stroke-dasharray="7,5" opacity="0.8"/>`;
          html += `<rect x="8" y="${Math.max(4, hy - 20).toFixed(1)}" width="84" height="17" rx="4" fill="#FFFFFF" opacity="0.9"/>`;
          html += `<text x="14" y="${Math.max(16, hy - 8).toFixed(1)}" fill="#4F46E5" font-size="11" font-weight="600">Horizon Line</text>`;
        }
      }
      // Compute vanishing points along cube axes (+X/-X and +Z/-Z)
      const vps = [
        { d: new THREE.Vector3(0, 0, -1), lbl: 'VP (Z)', col: '#DC2626' },
        { d: new THREE.Vector3(0, 0, 1), lbl: 'VP (Z)', col: '#DC2626' },
        { d: new THREE.Vector3(1, 0, 0), lbl: 'VP (X)', col: '#059669' },
        { d: new THREE.Vector3(-1, 0, 0), lbl: 'VP (X)', col: '#059669' },
      ];
      for (const item of vps) {
        const pt = projectDir(item.d);
        if (pt && pt.x >= -10 && pt.x <= w + 10 && pt.y >= -10 && pt.y <= h + 10) {
          const cx = Math.max(10, Math.min(w - 10, pt.x));
          const cy = Math.max(10, Math.min(h - 10, pt.y));
          html += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5" fill="${item.col}" stroke="#FFFFFF" stroke-width="1.5"/>`;
          html += `<text x="${Math.min(w - 48, cx + 8).toFixed(1)}" y="${Math.max(14, cy - 8).toFixed(1)}" fill="${item.col}" font-size="11" font-weight="700">${item.lbl}</text>`;
        }
      }
      svgEl.innerHTML = html;
    };
    vp.setOnFrame(drawGuides);

    const PRESETS = {
      '1pt': { pos: [0, 1.5, 6.2], tgt: [0, 1.0, 0], t: '1-Point Perspective', d: 'Front face is parallel to the camera — parallel depth lines converge toward 1 vanishing point.' },
      '2pt': { pos: [4.2, 1.4, 4.2], tgt: [0, 1.0, 0], t: '2-Point Perspective', d: 'Viewing the corner at eye level — horizontal edges converge toward 2 vanishing points on the horizon.' },
      '3pt': { pos: [4.4, 4.4, 4.4], tgt: [0, 0.8, 0], t: '3-Point Perspective', d: 'Looking at a corner from above/below — vertical edges also converge toward a 3rd vanishing point!' },
      'eye': { pos: [4.6, 1.1, 4.8], tgt: [0, 1.1, 0], t: 'Eye-Level View', d: 'Horizon line passes directly through the vertical center of the object.' },
      'high': { pos: [4.2, 4.8, 4.8], tgt: [0, 0.8, 0], t: 'High-Angle View', d: 'Camera looks downward from above, revealing the top face prominently.' },
      'low': { pos: [3.8, 0.25, 4.2], tgt: [0, 1.4, 0], t: 'Low-Angle View', d: 'Camera sits low looking slightly upward, making the solid feel tall and imposing.' },
      'bird': { pos: [0.3, 8.2, 1.8], tgt: [0, 0.5, 0], t: "Bird's-Eye View", d: 'Extreme overhead view showing layout and footprint clearly.' },
      'worm': { pos: [2.2, -0.35, 2.4], tgt: [0, 1.8, 0], t: "Worm's-Eye View", d: 'Dramatic upward view from below the object horizon.' },
    };

    this.stage.querySelectorAll('#persp-presets .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#persp-presets .soft-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      const p = PRESETS[b.dataset.p];
      vp.camera.position.set(...p.pos);
      vp.controls.target.set(...p.tgt);
      vp.controls.update();
      document.getElementById('persp-title').textContent = p.t;
      document.getElementById('persp-desc').textContent = p.d;
    }));
  }

  /* =========================================================
   * 7. LIVE ORTHOGRAPHIC VIEWS (Synchronized with 3D Playground!)
   * ========================================================= */
  _renderOrthoViews() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Orthographic View Simulator</h2>
          <p>Live <strong>Front, Top, and Right Side</strong> flat projections synchronised directly with your <strong>Shape Playground</strong> scene.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn active" id="or-src-scene">Sync Playground Scene</button>
          <button class="soft-btn" id="or-src-sample">Load Sample L-Shape</button>
        </div>
      </div>
      <div class="lab-trio">
        <div class="canvas-card"><div class="canvas-card-head"><strong>Front View (+Z)</strong></div><div class="canvas-box xs" id="or-front"></div></div>
        <div class="canvas-card"><div class="canvas-card-head"><strong>Top View (+Y)</strong></div><div class="canvas-box xs" id="or-top"></div></div>
        <div class="canvas-card"><div class="canvas-card-head"><strong>Right Side View (+X)</strong></div><div class="canvas-box xs" id="or-side"></div></div>
      </div>
      <div class="feedback-banner info">In orthographic projection, <strong>parallel lines stay parallel</strong> with no foreshortening — exactly how UCEED Front/Top/Side view questions work!</div>
    `;

    const vf = this._vp(document.getElementById('or-front'), { camPos: [0, 0.8, 12], ortho: true, orthoSize: 5.5, target: [0, 0.8, 0] });
    const vt = this._vp(document.getElementById('or-top'), { camPos: [0, 12, 0.001], ortho: true, orthoSize: 5.5, target: [0, 0, 0] });
    const vs = this._vp(document.getElementById('or-side'), { camPos: [12, 0.8, 0], ortho: true, orthoSize: 5.5, target: [0, 0.8, 0] });
    [vf, vt, vs].forEach((v) => { v.controls.enableRotate = false; });

    const populate = (useSample) => {
      [vf, vt, vs].forEach((vp) => {
        vp.scene.children.filter((c) => !c.isLight).forEach((c) => { vp.scene.remove(c); disposeObjectTree(c); });
      });

      const addClone = (vp) => {
        const g = new THREE.Group();
        if (useSample || !this.app.objMgr.objects.length) {
          const m = new THREE.MeshStandardMaterial({ color: 0x6366F1, roughness: 0.45 });
          const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 1.0), m); p1.position.set(0, 0.4, 0); addEdgeLines(p1);
          const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 1.0), new THREE.MeshStandardMaterial({ color: 0x10B981 })); p2.position.set(-0.7, 1.3, 0); addEdgeLines(p2);
          g.add(p1, p2);
        } else {
          this.app.objMgr.objects.forEach((o) => {
            if (!o.visible) return;
            o.mesh.traverse((c) => {
              if (c.isMesh && !c.userData.isHelper) {
                const cm = new THREE.Mesh(c.geometry.clone(), c.material.clone());
                c.updateMatrixWorld(true);
                cm.applyMatrix4(c.matrixWorld);
                addEdgeLines(cm);
                g.add(cm);
              }
            });
          });
        }
        vp.scene.add(g);
      };
      addClone(vf); addClone(vt); addClone(vs);
    };

    document.getElementById('or-src-scene').addEventListener('click', (e) => {
      e.target.classList.add('active'); document.getElementById('or-src-sample').classList.remove('active');
      populate(false);
    });
    document.getElementById('or-src-sample').addEventListener('click', (e) => {
      e.target.classList.add('active'); document.getElementById('or-src-scene').classList.remove('active');
      populate(true);
    });
    populate(false);
  }

  /* =========================================================
   * 8. 3D OBJECT ASSEMBLY & DISASSEMBLY (Exploded View!)
   * ========================================================= */
  _renderAssembly() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>3D Object Assembly &amp; Disassembly</h2>
          <p>Explore how complex 3D forms are built from simpler parts. Use <strong>Exploded View</strong> to separate components while keeping their alignment.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn as-pre active" data-p="arch">Archway</button>
          <button class="soft-btn as-pre" data-p="tower">Stepped Tower</button>
          <button class="soft-btn as-pre" data-p="bracket">L-Bracket</button>
        </div>
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>Assembly Viewport</strong><span id="as-dim">—</span></div>
          <div class="canvas-box" id="as-3d"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Exploded View Separation</span><strong id="as-exp-v">0%</strong></div>
            <input type="range" id="as-exp" min="0" max="1" step="0.02" value="0" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Rotate Whole Assembly</span><strong id="as-rot-v">0°</strong></div>
            <input type="range" id="as-rot" min="0" max="360" step="5" value="0" />
          </div>
          <div class="ctrl-label"><span>Components (toggle visibility)</span></div>
          <div class="info-list" id="as-list"></div>
          <button class="outline-btn small" id="as-reset">Restore Original Assembly</button>
        </div>
      </div>
    `;

    const vp = this._vp(document.getElementById('as-3d'), { camPos: [5, 3.8, 5.5], grid: true });
    const ASSEMBLIES = {
      arch: [
        { name: 'Left Pillar', size: [0.9, 2.0, 0.9], pos: [-1.0, 1.0, 0], dir: [-1.2, 0, 0], color: 0x6366F1 },
        { name: 'Right Pillar', size: [0.9, 2.0, 0.9], pos: [1.0, 1.0, 0], dir: [1.2, 0, 0], color: 0x3B82F6 },
        { name: 'Top Lintel', size: [2.9, 0.7, 0.9], pos: [0, 2.35, 0], dir: [0, 1.4, 0], color: 0xF59E0B },
      ],
      tower: [
        { name: 'Base Block', size: [2.6, 0.7, 1.6], pos: [0, 0.35, 0], dir: [0, -0.5, 0], color: 0x64748B },
        { name: 'Middle Tier', size: [1.8, 0.8, 1.2], pos: [0, 1.1, 0], dir: [0, 0.6, 0], color: 0x6366F1 },
        { name: 'Top Prism', size: [1.0, 1.0, 1.0], pos: [0, 2.0, 0], dir: [0, 1.7, 0], color: 0x10B981 },
      ],
      bracket: [
        { name: 'Horizontal Plate', size: [2.4, 0.5, 1.6], pos: [0, 0.25, 0], dir: [0, -0.4, 0], color: 0x6366F1 },
        { name: 'Vertical Wall', size: [0.5, 1.9, 1.6], pos: [-0.95, 1.45, 0], dir: [-1.1, 0.8, 0], color: 0x10B981 },
        { name: 'Support Gusset', size: [1.1, 0.8, 0.35], pos: [-0.15, 0.9, 0], dir: [0.8, 0.6, 0.9], color: 0xF59E0B },
      ],
    };

    let root = null;
    let parts = [];

    const load = (key) => {
      if (root) { vp.scene.remove(root); disposeObjectTree(root); }
      root = new THREE.Group();
      parts = [];
      ASSEMBLIES[key].forEach((p, idx) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(...p.size), new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.45 }));
        m.position.set(...p.pos);
        addEdgeLines(m);
        root.add(m);
        parts.push({ ...p, mesh: m, visible: true, idx });
      });
      vp.scene.add(root);
      document.getElementById('as-exp').value = 0;
      document.getElementById('as-rot').value = 0;
      updateExplode();
      renderList();
      const box = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
      document.getElementById('as-dim').textContent = `${parts.length} parts · ${box.x.toFixed(1)}×${box.y.toFixed(1)}×${box.z.toFixed(1)}`;
    };

    const updateExplode = () => {
      const t = +document.getElementById('as-exp').value;
      document.getElementById('as-exp-v').textContent = `${Math.round(t * 100)}%`;
      parts.forEach((p) => {
        p.mesh.position.set(p.pos[0] + p.dir[0] * t, p.pos[1] + p.dir[1] * t, p.pos[2] + p.dir[2] * t);
      });
    };

    const renderList = () => {
      const wrap = document.getElementById('as-list');
      wrap.innerHTML = parts.map((p) => `
        <div class="comp-row">
          <div class="comp-left">
            <span class="comp-dot" style="background:#${p.color.toString(16).padStart(6, '0')}"></span>
            <span>${p.name}</span>
          </div>
          <button class="ghost-btn small" data-toggle="${p.idx}">${p.visible ? 'Hide' : 'Show'}</button>
        </div>`).join('');
      wrap.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
        const p = parts[+b.dataset.toggle];
        p.visible = !p.visible;
        p.mesh.visible = p.visible;
        renderList();
      }));
    };

    document.getElementById('as-exp').addEventListener('input', updateExplode);
    document.getElementById('as-rot').addEventListener('input', (e) => {
      const d = +e.target.value;
      document.getElementById('as-rot-v').textContent = `${d}°`;
      if (root) root.rotation.y = d * DEG;
    });
    document.getElementById('as-reset').addEventListener('click', () => {
      document.getElementById('as-exp').value = 0;
      document.getElementById('as-rot').value = 0;
      document.getElementById('as-rot-v').textContent = '0°';
      if (root) root.rotation.y = 0;
      parts.forEach((p) => { p.visible = true; p.mesh.visible = true; });
      updateExplode(); renderList();
    });
    this.stage.querySelectorAll('.as-pre').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.as-pre').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      load(b.dataset.p);
    }));
    load('arch');
  }

  /* =========================================================
   * 9. CUBE & DICE VISUALIZER
   * ========================================================= */
  _renderDice() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Cube &amp; Dice Visualizer</h2>
          <p>Rotate the die, switch between standard pip dice and lettered cubes, change face colors, and click any face to highlight its <strong>opposite</strong> and <strong>adjacent</strong> faces.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn dc-mode active" data-m="standard">Standard Die (Sum=7)</button>
          <button class="soft-btn dc-mode" data-m="letters">Letter Cube (A–F)</button>
        </div>
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong>Interactive 3D Die</strong><span>Drag to inspect all 6 sides</span></div>
          <div class="canvas-box" id="dc-3d"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-label"><span>Inspect Face Relationships</span></div>
          <div class="face-chip-grid" id="dc-chips"></div>
          <div class="ctrl-row">
            <button class="soft-btn dc-rot" data-ax="y" data-deg="90">Turn Y +90°</button>
            <button class="soft-btn dc-rot" data-ax="x" data-deg="90">Pitch X +90°</button>
            <button class="soft-btn dc-rot" data-ax="z" data-deg="90">Roll Z +90°</button>
          </div>
          <div class="ctrl-row">
            <label style="font-size:11.5px;color:var(--text-muted)">Selected Face Color:</label>
            <input type="color" id="dc-col" value="#FFFFFF" />
            <button class="soft-btn" id="dc-apply-col">Paint</button>
          </div>
          <button class="outline-btn small" id="dc-reset">Reset Rotation</button>
        </div>
      </div>
      <div class="feedback-banner info" id="dc-info">Click any face button on the right to see its exact opposite face and 4 adjacent faces.</div>
    `;

    const vp = this._vp(document.getElementById('dc-3d'), { camPos: [3.6, 2.8, 3.8] });
    // BoxGeometry face order: +X(right), -X(left), +Y(top), -Y(bottom), +Z(front), -Z(back)
    const FACES = [
      { idx: 0, posName: 'Right', oppIdx: 1, num: 3, letter: 'B', bg: '#FFFFFF' },
      { idx: 1, posName: 'Left', oppIdx: 0, num: 4, letter: 'E', bg: '#FFFFFF' },
      { idx: 2, posName: 'Top', oppIdx: 3, num: 1, letter: 'A', bg: '#EEF2FF' },
      { idx: 3, posName: 'Bottom', oppIdx: 2, num: 6, letter: 'F', bg: '#FFFFFF' },
      { idx: 4, posName: 'Front', oppIdx: 5, num: 2, letter: 'C', bg: '#FFFFFF' },
      { idx: 5, posName: 'Back', oppIdx: 4, num: 5, letter: 'D', bg: '#FFFFFF' },
    ];
    let mode = 'standard';
    let selIdx = 2;
    let mesh = null;

    const rebuild = () => {
      if (mesh) { vp.scene.remove(mesh); disposeObjectTree(mesh); }
      const mats = FACES.map((f) => {
        const tex = makeFaceTexture(f.letter, f.bg, '#1E293B', mode === 'standard' ? f.num : 0);
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
      });
      mesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 1.9), mats);
      vp.scene.add(mesh);
      renderChips();
    };

    const renderChips = () => {
      const fSel = FACES[selIdx];
      document.getElementById('dc-chips').innerHTML = FACES.map((f) => {
        const cls = f.idx === selIdx ? 'active' : (f.idx === fSel.oppIdx ? 'opposite' : '');
        const lbl = mode === 'standard' ? f.num : f.letter;
        return `<button class="face-chip ${cls}" data-i="${f.idx}">${lbl}<br><span style="font-weight:400;font-size:10px">${f.posName}</span></button>`;
      }).join('');
      document.getElementById('dc-chips').querySelectorAll('.face-chip').forEach((b) => b.addEventListener('click', () => {
        selIdx = +b.dataset.i;
        renderChips();
      }));
      const lbl = (f) => (mode === 'standard' ? `Face ${f.num}` : `Face ${f.letter}`);
      const opp = FACES[fSel.oppIdx];
      const adj = FACES.filter((f) => f.idx !== selIdx && f.idx !== fSel.oppIdx).map(lbl).join(', ');
      document.getElementById('dc-info').innerHTML = `<strong>${lbl(fSel)} (${fSel.posName})</strong> · Opposite: <strong style="color:var(--warning)">${lbl(opp)} (${opp.posName})</strong> · Adjacent: ${adj}`;
    };

    this.stage.querySelectorAll('.dc-mode').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.dc-mode').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      mode = b.dataset.m; rebuild();
    }));
    this.stage.querySelectorAll('.dc-rot').forEach((b) => b.addEventListener('click', () => {
      if (mesh) mesh.rotation[b.dataset.ax] += +b.dataset.deg * DEG;
    }));
    document.getElementById('dc-apply-col').addEventListener('click', () => {
      FACES[selIdx].bg = document.getElementById('dc-col').value;
      rebuild();
    });
    document.getElementById('dc-reset').addEventListener('click', () => { if (mesh) mesh.rotation.set(0, 0, 0); });
    rebuild();
  }

  /* =========================================================
   * 10. CUBE NET FOLDING SIMULATOR
   * ========================================================= */
  _renderCubeNets() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Cube Net Folding</h2>
          <p>Smoothly fold 4 different 2D cube nets into a 3D cube and verify opposite face pairs.</p>
        </div>
        <div class="ctrl-row">
          <button class="soft-btn net-b active" data-net="cross">Cross</button>
          <button class="soft-btn net-b" data-net="t">T-Shape</button>
          <button class="soft-btn net-b" data-net="l">L-Shape</button>
          <button class="soft-btn net-b" data-net="stairs">Staircase</button>
        </div>
      </div>
      <div class="canvas-card">
        <div class="canvas-card-head"><strong>3D Net Folding View</strong><span>Drag to inspect all sides</span></div>
        <div class="canvas-box" id="net-3d"></div>
      </div>
      <div class="slider-bar">
        <label>Fold Progress: <strong id="net-pct">0%</strong></label>
        <input type="range" id="net-range" min="0" max="1" step="0.01" value="0" />
        <button class="primary-btn small" id="net-anim">Fold / Unfold</button>
      </div>
      <div class="feedback-banner info" id="net-info">Opposite pairs: <strong>(A ↔ D)</strong> · <strong>(B ↔ C)</strong> · <strong>(E ↔ F)</strong></div>
    `;

    const vp = this._vp(document.getElementById('net-3d'), { camPos: [3.2, 3.6, 3.8] });
    const COLS = { A: '#EEF2FF', B: '#DBEAFE', C: '#D1FAE5', D: '#FEF3C7', E: '#EDE9FE', F: '#FFEDD5' };
    const NETS = {
      cross: { opp: [['A', 'D'], ['B', 'C'], ['E', 'F']], root: { l: 'A', ch: [{ l: 'B', d: 'N', ch: [] }, { l: 'C', d: 'S', ch: [{ l: 'D', d: 'S', ch: [] }] }, { l: 'E', d: 'W', ch: [] }, { l: 'F', d: 'E', ch: [] }] } },
      t: { opp: [['A', 'E'], ['B', 'C'], ['D', 'F']], root: { l: 'A', ch: [{ l: 'B', d: 'W', ch: [] }, { l: 'C', d: 'E', ch: [] }, { l: 'D', d: 'S', ch: [{ l: 'E', d: 'S', ch: [{ l: 'F', d: 'S', ch: [] }] }] }] } },
      l: { opp: [['A', 'D'], ['B', 'C'], ['E', 'F']], root: { l: 'A', ch: [{ l: 'B', d: 'N', ch: [{ l: 'F', d: 'E', ch: [] }] }, { l: 'C', d: 'S', ch: [{ l: 'D', d: 'S', ch: [] }] }, { l: 'E', d: 'W', ch: [] }] } },
      stairs: { opp: [['A', 'F'], ['B', 'E'], ['C', 'D']], root: { l: 'A', ch: [{ l: 'B', d: 'N', ch: [{ l: 'C', d: 'E', ch: [] }] }, { l: 'D', d: 'E', ch: [{ l: 'E', d: 'S', ch: [{ l: 'F', d: 'E', ch: [] }] }] }] } },
    };

    const S = 1.0;
    const hinges = [];
    let rootG = null; let foldT = 0;

    const mkFace = (l) => {
      const tex = makeFaceTexture(l, COLS[l], '#1E293B');
      const side = new THREE.MeshStandardMaterial({ color: 0xCBD5E1 });
      const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
      return new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.98), [side, side, top, top, side, side]);
    };

    const build = (key) => {
      if (rootG) { vp.scene.remove(rootG); disposeObjectTree(rootG); }
      hinges.length = 0; rootG = new THREE.Group();
      const attach = (node, parent, isRoot) => {
        if (isRoot) { parent.add(mkFace(node.l)); node.ch.forEach((c) => attach(c, parent, false)); return; }
        const h = new THREE.Group(); const o = new THREE.Group();
        let axis = 'x'; let sign = 1;
        if (node.d === 'N') { h.position.z = -S / 2; o.position.z = -S / 2; axis = 'x'; sign = 1; }
        else if (node.d === 'S') { h.position.z = S / 2; o.position.z = S / 2; axis = 'x'; sign = -1; }
        else if (node.d === 'E') { h.position.x = S / 2; o.position.x = S / 2; axis = 'z'; sign = 1; }
        else { h.position.x = -S / 2; o.position.x = -S / 2; axis = 'z'; sign = -1; }
        o.add(mkFace(node.l)); h.add(o); parent.add(h);
        hinges.push({ h, axis, sign });
        node.ch.forEach((c) => attach(c, o, false));
      };
      attach(NETS[key].root, rootG, true);
      vp.scene.add(rootG);
      apply(foldT);
      document.getElementById('net-info').innerHTML = `Opposite face pairs: ${NETS[key].opp.map((p) => `<strong>(${p[0]} ↔ ${p[1]})</strong>`).join(' · ')}`;
    };

    const apply = (t) => {
      foldT = t;
      hinges.forEach((x) => { x.h.rotation.set(0, 0, 0); x.h.rotation[x.axis] = x.sign * t * (Math.PI / 2); });
      if (rootG) rootG.position.y = t * 0.5;
      document.getElementById('net-pct').textContent = `${Math.round(t * 100)}%`;
      document.getElementById('net-range').value = t;
    };

    document.getElementById('net-range').addEventListener('input', (e) => apply(+e.target.value));
    document.getElementById('net-anim').addEventListener('click', () => {
      const start = foldT; const end = foldT < 0.5 ? 1 : 0; let step = 0;
      const timer = setInterval(() => {
        step++; const k = step / 40;
        apply(start + (end - start) * (k < 0.5 ? 2 * k * k : -1 + (4 - 2 * k) * k));
        if (step >= 40) clearInterval(timer);
      }, 16);
      this.timers.push(timer);
    });
    this.stage.querySelectorAll('.net-b').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.net-b').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); build(b.dataset.net);
    }));
    build('cross');
  }

  /* =========================================================
   * 11. PAINTED CUBE SIMULATOR (3/2/1/0 Painted Faces!)
   * ========================================================= */
  _renderPaintedCube() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Painted Cube Simulator</h2>
          <p>Slice a painted <strong>N × N × N</strong> cube into unit cubes. Separate them visually and click any category below to highlight the exact matching cubes!</p>
        </div>
        <div class="ctrl-row">
          <span class="ctrl-label">Size N:</span>
          ${[2, 3, 4, 5].map((n) => `<button class="soft-btn pc-n ${n === 3 ? 'active' : ''}" data-n="${n}">${n}×${n}×${n}</button>`).join('')}
        </div>
      </div>
      <div class="canvas-card">
        <div class="canvas-card-head"><strong>3D Painted Cube</strong><span id="pc-sub">Total: 27 unit cubes</span></div>
        <div class="canvas-box" id="pc-3d"></div>
      </div>
      <div class="slider-bar">
        <label>Separate Cubes (Explode): <strong id="pc-exp-v">15%</strong></label>
        <input type="range" id="pc-exp" min="0" max="1" step="0.02" value="0.15" />
        <label>Paint Color:</label>
        <input type="color" id="pc-col" value="#6366F1" />
      </div>
      <div class="stat-strip" id="pc-stats"></div>
      <div class="feedback-banner info" id="pc-info">Formula check: <strong>3 painted</strong> = 8 corners · <strong>2 painted</strong> = 12(n−2) edges · <strong>1 painted</strong> = 6(n−2)² faces · <strong>0 painted</strong> = (n−2)³ inner cubes.</div>
    `;

    const vp = this._vp(document.getElementById('pc-3d'), { camPos: [5.2, 4.0, 5.4] });
    let N = 3; let filter = -1; let paintHex = '#6366F1';
    let cubes = []; let group = null;

    const build = () => {
      if (group) { vp.scene.remove(group); disposeObjectTree(group); }
      group = new THREE.Group(); cubes = [];
      const half = (N - 1) / 2;
      const geo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
      const counts = [0, 0, 0, 0];

      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) {
        const outer = [x === N - 1, x === 0, y === N - 1, y === 0, z === N - 1, z === 0];
        const pCount = outer.filter(Boolean).length;
        counts[Math.min(pCount, 3)]++;
        const mats = outer.map((isOut) => new THREE.MeshStandardMaterial({
          color: isOut ? paintHex : 0xE2E8F0, roughness: 0.45, transparent: true, opacity: 1,
        }));
        const m = new THREE.Mesh(geo, mats);
        addEdgeLines(m, 0x334155, 25);
        group.add(m);
        cubes.push({ m, x: x - half, y: y - half, z: z - half, pCount });
      }
      vp.scene.add(group);
      document.getElementById('pc-sub').textContent = `Total: ${N * N * N} unit cubes`;
      document.getElementById('pc-stats').innerHTML = [
        { k: -1, lbl: 'All Cubes', v: N * N * N },
        { k: 3, lbl: '3 Faces (Corners)', v: counts[3] },
        { k: 2, lbl: '2 Faces (Edges)', v: counts[2] },
        { k: 1, lbl: '1 Face (Centers)', v: counts[1] },
        { k: 0, lbl: '0 Faces (Hidden)', v: counts[0] },
      ].map((s) => `<div class="stat-box ${filter === s.k ? 'active' : ''}" data-f="${s.k}"><span>${s.lbl}</span><strong>${s.v}</strong></div>`).join('');
      document.getElementById('pc-stats').querySelectorAll('.stat-box').forEach((b) => b.addEventListener('click', () => {
        filter = +b.dataset.f;
        document.getElementById('pc-stats').querySelectorAll('.stat-box').forEach((x) => x.classList.toggle('active', +x.dataset.f === filter));
        applyVisuals();
      }));
      applyVisuals();
    };

    const applyVisuals = () => {
      const exp = +document.getElementById('pc-exp').value;
      document.getElementById('pc-exp-v').textContent = `${Math.round(exp * 100)}%`;
      const spread = 1 + exp * 0.75;
      cubes.forEach((c) => {
        c.m.position.set(c.x * spread, c.y * spread, c.z * spread);
        const match = filter === -1 || c.pCount === filter;
        c.m.material.forEach((mat) => { mat.opacity = match ? 1 : 0.08; mat.depthWrite = match; });
        c.m.visible = filter === -1 || match || exp > 0.05;
      });
    };

    document.getElementById('pc-exp').addEventListener('input', applyVisuals);
    document.getElementById('pc-col').addEventListener('input', (e) => { paintHex = e.target.value; build(); });
    this.stage.querySelectorAll('.pc-n').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.pc-n').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); N = +b.dataset.n; filter = -1; build();
    }));
    build();
  }

  /* =========================================================
   * 12. ADVANCED MULTI-STEP PAPER FOLDING & UNFOLDING (Real Line Reflection!)
   * ========================================================= */
  _renderPaperFolding() {
    this.stage.innerHTML = `
      <div class="lab-header">
        <div>
          <h2>Advanced Paper Folding &amp; Unfolding</h2>
          <p>Apply real sequences of horizontal, vertical, quarter, and diagonal folds, punch shapes into the folded polygon, then <strong>unfold step by step</strong> to see the exact geometric reflections!</p>
        </div>
        <div class="ctrl-row">
          <button class="outline-btn small" id="pf-undo-fold">Undo Fold</button>
          <button class="outline-btn small" id="pf-redo-fold">Redo Fold</button>
          <button class="soft-btn" id="pf-rot90">Rotate 90°</button>
          <button class="outline-btn small" id="pf-clear">Reset</button>
        </div>
      </div>
      <div class="ctrl-row" id="pf-presets">
        ${Object.entries(FOLD_PRESETS).map(([k, p]) => `<button class="soft-btn ${k === 'quarterDiag' ? 'active' : ''}" data-p="${k}">${p.name}</button>`).join('')}
      </div>
      <div class="lab-grid">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong id="pf-lbl">Folded — click the shaded indigo polygon to punch</strong><span id="pf-cnt">0 punches</span></div>
          <div class="svg-stage" id="pf-stage"></div>
        </div>
        <div class="controls-card">
          <div class="ctrl-label"><span>Add Custom Fold Step</span></div>
          <div class="ctrl-row">
            <button class="soft-btn pf-add" data-f="horiz_bottom">Horizontal ↑</button>
            <button class="soft-btn pf-add" data-f="vert_left">Vertical →</button>
            <button class="soft-btn pf-add" data-f="diag_main">Diagonal ↘</button>
            <button class="soft-btn pf-add" data-f="diag_anti">Diagonal ↙</button>
          </div>
          <div class="ctrl-label"><span>Cut / Punch Shape</span></div>
          <div class="ctrl-row">
            <button class="soft-btn pf-sh active" data-sh="circle">Circle</button>
            <button class="soft-btn pf-sh" data-sh="square">Square</button>
            <button class="soft-btn pf-sh" data-sh="diamond">Diamond</button>
            <button class="soft-btn pf-sh" data-sh="triangle">Triangle</button>
          </div>
          <div class="ctrl-label"><span>Fold Sequence Timeline</span></div>
          <div class="step-timeline" id="pf-steps"></div>
          <div class="ctrl-row" style="margin-top:6px">
            <button class="primary-btn small" id="pf-step-unfold">Step Unfold</button>
            <button class="primary-btn small" id="pf-unfold-all">Unfold All</button>
            <button class="soft-btn" id="pf-refold">Re-Fold</button>
          </div>
        </div>
      </div>
      <div class="feedback-banner info" id="pf-info">Each unfold step mathematically reflects every hole across the reversed crease line — no fake patterns!</div>
    `;

    const eng = new PaperFoldEngine();
    eng.loadPreset('quarterDiag');
    eng.addHole(0.45, 0.72, 'circle');
    let punchShape = 'circle';

    const draw = () => {
      const stage = document.getElementById('pf-stage');
      stage.innerHTML = renderPaperSVG(eng, 280);
      const svg = stage.querySelector('svg');
      svg.addEventListener('click', (e) => {
        if (eng.unfoldIndex > 0) return;
        const r = svg.getBoundingClientRect();
        const pad = 16, inner = 280 - 32;
        const sx = ((e.clientX - r.left) / r.width) * 280;
        const sy = ((e.clientY - r.top) / r.height) * 280;
        const nx = ((sx - pad) / inner) * 2 - 1;
        const ny = 1 - ((sy - pad) / inner) * 2;
        if (eng.addHole(nx, ny, punchShape)) draw();
      });

      const visible = eng.getVisibleHoles();
      document.getElementById('pf-cnt').textContent = eng.unfoldIndex === 0
        ? `${eng.holes.length} punch(es) · ${eng.folds.length} fold(s)`
        : `${visible.length} total hole(s) · unfolded ${eng.unfoldIndex}/${eng.folds.length}`;
      document.getElementById('pf-lbl').textContent = eng.unfoldIndex === eng.folds.length && eng.folds.length > 0
        ? 'Fully Unfolded Pattern'
        : eng.unfoldIndex > 0 ? `Unfolding Step ${eng.unfoldIndex} of ${eng.folds.length}` : 'Folded — click the light indigo region to punch';
      document.getElementById('pf-steps').innerHTML = eng.folds.length
        ? eng.folds.map((k, i) => `<span class="step-chip ${i < eng.folds.length - eng.unfoldIndex ? 'done' : ''}">${i + 1}. ${FOLD_DEFS[k]?.label || k}</span>`).join('')
        : '<span class="mini-hint">Unfolded flat sheet</span>';
    };

    this.stage.querySelectorAll('#pf-presets .soft-btn').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('#pf-presets .soft-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); eng.loadPreset(b.dataset.p); draw();
    }));
    this.stage.querySelectorAll('.pf-add').forEach((b) => b.addEventListener('click', () => { eng.addFold(b.dataset.f); draw(); }));
    this.stage.querySelectorAll('.pf-sh').forEach((b) => b.addEventListener('click', () => {
      this.stage.querySelectorAll('.pf-sh').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); punchShape = b.dataset.sh;
    }));
    document.getElementById('pf-step-unfold').addEventListener('click', () => { eng.stepUnfold(); draw(); });
    document.getElementById('pf-unfold-all').addEventListener('click', () => { eng.unfoldAll(); draw(); });
    document.getElementById('pf-refold').addEventListener('click', () => { eng.refoldAll(); draw(); });
    document.getElementById('pf-undo-fold').addEventListener('click', () => { eng.undoFold(); draw(); });
    document.getElementById('pf-redo-fold').addEventListener('click', () => { eng.redoFold(); draw(); });
    document.getElementById('pf-rot90').addEventListener('click', () => { eng.rotate90(); draw(); });
    document.getElementById('pf-clear').addEventListener('click', () => { eng.reset(); draw(); });
    draw();
  }
}
