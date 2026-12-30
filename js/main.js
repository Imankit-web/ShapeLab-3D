/* ShapeLab 3D — Main Entry Point: 3-Section Navigation, Visual Shape Previews & Bootstrap */
import { Core } from './core.js';
import { ObjectManager } from './objects.js';
import { UI } from './ui.js';
import { VizTools } from './viz-tools.js';
import { PracticeHub } from './practice.js';
import { AIQuestionLab } from './ai-lab.js';
import { syncMiniViewportThemes } from './mini-viewport.js';

const THEME_KEY = 'shapelab_theme';
const app = { activeSection: 'playground' };
window.shapelab = app;

const container = document.getElementById('viewport');
app.core = new Core(container);
app.objMgr = new ObjectManager(app.core, app);
app.core.setObjectManager(app.objMgr);
app.ui = new UI(app);
app.vizTools = new VizTools(app);
app.practice = new PracticeHub(app);
app.aiLab = new AIQuestionLab(app);

app.objMgr.onSelectionChanged = (lightweight) => app.ui.onSelectionChanged(lightweight);
app.objMgr.onSceneChanged = () => app.ui.onSceneChanged();
app.core.onRender = () => app.ui.updateBottomBar();

/* ---------- Theme Manager (Light / Dark, Persistent + OS Preference) ---------- */
function applyAppTheme(theme, persist = true) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  }
  const icon = document.getElementById('theme-toggle-icon');
  const label = document.getElementById('theme-toggle-label');
  if (icon) icon.textContent = next === 'dark' ? '☀️' : '🌙';
  if (label) label.textContent = next === 'dark' ? 'Light' : 'Dark';
  app.core.applyTheme(next);
  syncMiniViewportThemes();
  app.theme = next;
}
app.applyTheme = applyAppTheme;

const initialTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
applyAppTheme(initialTheme, false);

document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyAppTheme(next, true);
  app.ui.showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode`);
});

/* ---------- 3 Primary Section Navigation ---------- */
function switchSection(section) {
  app.activeSection = section;
  document.querySelectorAll('.nav-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.section === section);
  });
  document.getElementById('section-playground').hidden = section !== 'playground';
  document.getElementById('section-tools').hidden = section !== 'tools';
  document.getElementById('section-practice').hidden = section !== 'practice';
  document.getElementById('section-ailab').hidden = section !== 'ailab';
  document.getElementById('playground-actions').classList.toggle('is-hidden', section !== 'playground');

  // Pause inactive WebGL loops cleanly to save GPU/battery
  app.core.paused = section !== 'playground';
  if (section === 'playground') {
    app.vizTools.cleanup();
    app.practice.cleanup();
    app.aiLab.cleanup();
    app.core.onResize();
  } else if (section === 'tools') {
    app.practice.cleanup();
    app.aiLab.cleanup();
    app.vizTools.open(app.vizTools.activeTool);
  } else if (section === 'practice') {
    app.vizTools.cleanup();
    app.aiLab.cleanup();
    app.practice.open(app.practice.activeMode);
  } else if (section === 'ailab') {
    app.vizTools.cleanup();
    app.practice.cleanup();
    app.aiLab.open();
  }
}
app.switchSection = switchSection;

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchSection(btn.dataset.section));
});

/* ---------- Crisp SVG Shape Previews ---------- */
function shapeSVG(type) {
  const s = '#4F46E5';
  const f = '#E0E7FF';
  const f2 = '#C7D2FE';
  const map = {
    cube: `<svg viewBox="0 0 36 36"><polygon points="18,4 32,12 18,20 4,12" fill="#EEF2FF" stroke="${s}" stroke-width="1.6"/><polygon points="4,12 18,20 18,32 4,24" fill="${f}" stroke="${s}" stroke-width="1.6"/><polygon points="32,12 18,20 18,32 32,24" fill="${f2}" stroke="${s}" stroke-width="1.6"/></svg>`,
    cuboid: `<svg viewBox="0 0 36 36"><polygon points="18,8 33,15 18,22 3,15" fill="#EEF2FF" stroke="${s}" stroke-width="1.6"/><polygon points="3,15 18,22 18,29 3,22" fill="${f}" stroke="${s}" stroke-width="1.6"/><polygon points="33,15 18,22 18,29 33,22" fill="${f2}" stroke="${s}" stroke-width="1.6"/></svg>`,
    sphere: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="13" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="18" rx="13" ry="5" fill="none" stroke="${s}" stroke-width="1" stroke-dasharray="2.5,2"/><path d="M18,5 A13,13 0 0,0 18,31" fill="none" stroke="${s}" stroke-width="1" opacity="0.5"/></svg>`,
    hemisphere: `<svg viewBox="0 0 36 36"><path d="M5,22 A13,13 0 0,1 31,22 Z" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="22" rx="13" ry="4.5" fill="${f2}" stroke="${s}" stroke-width="1.4"/></svg>`,
    cylinder: `<svg viewBox="0 0 36 36"><path d="M7,10 L7,26 A11,4.5 0 0,0 29,26 L29,10 Z" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="10" rx="11" ry="4.5" fill="#EEF2FF" stroke="${s}" stroke-width="1.6"/></svg>`,
    cone: `<svg viewBox="0 0 36 36"><path d="M18,5 L6,26 A12,4.5 0 0,0 30,26 Z" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="26" rx="12" ry="4.5" fill="none" stroke="${s}" stroke-width="1.2" opacity="0.55"/></svg>`,
    frustum: `<svg viewBox="0 0 36 36"><path d="M11,9 L5,26 A13,4.5 0 0,0 31,26 L25,9 Z" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="9" rx="7" ry="3" fill="#EEF2FF" stroke="${s}" stroke-width="1.5"/></svg>`,
    torus: `<svg viewBox="0 0 36 36"><ellipse cx="18" cy="18" rx="13" ry="8" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="18" rx="5.5" ry="2.8" fill="#F8FAFC" stroke="${s}" stroke-width="1.5"/></svg>`,
    ellipsoid: `<svg viewBox="0 0 36 36"><ellipse cx="18" cy="18" rx="14" ry="8.5" fill="${f}" stroke="${s}" stroke-width="1.6"/><ellipse cx="18" cy="18" rx="14" ry="3" fill="none" stroke="${s}" stroke-width="1" stroke-dasharray="2.5,2"/></svg>`,
    triangularPrism: `<svg viewBox="0 0 36 36"><polygon points="18,6 6,24 22,29 31,14" fill="${f}" stroke="${s}" stroke-width="1.5"/><polygon points="18,6 6,24 22,29" fill="#EEF2FF" stroke="${s}" stroke-width="1.5"/></svg>`,
    pentagonalPrism: `<svg viewBox="0 0 36 36"><polygon points="18,5 30,13 26,27 10,27 6,13" fill="${f}" stroke="${s}" stroke-width="1.5"/><polygon points="18,11 26,16 23,25 13,25 10,16" fill="none" stroke="${s}" stroke-width="1" opacity="0.5"/></svg>`,
    hexagonalPrism: `<svg viewBox="0 0 36 36"><polygon points="18,4 29,11 29,25 18,32 7,25 7,11" fill="${f}" stroke="${s}" stroke-width="1.5"/><line x1="7" y1="11" x2="29" y2="11" stroke="${s}" stroke-width="1" opacity="0.45"/></svg>`,
    squarePyramid: `<svg viewBox="0 0 36 36"><polygon points="18,5 5,25 18,30" fill="#EEF2FF" stroke="${s}" stroke-width="1.5"/><polygon points="18,5 31,25 18,30" fill="${f2}" stroke="${s}" stroke-width="1.5"/></svg>`,
    triangularPyramid: `<svg viewBox="0 0 36 36"><polygon points="18,5 6,27 29,27" fill="${f}" stroke="${s}" stroke-width="1.6"/><line x1="18" y1="5" x2="18" y2="27" stroke="${s}" stroke-width="1.2"/></svg>`,
    pentagonalPyramid: `<svg viewBox="0 0 36 36"><polygon points="18,5 5,23 13,30 25,30 31,21" fill="${f}" stroke="${s}" stroke-width="1.5"/><line x1="18" y1="5" x2="13" y2="30" stroke="${s}" stroke-width="1.1"/><line x1="18" y1="5" x2="25" y2="30" stroke="${s}" stroke-width="1.1"/></svg>`,
    hexagonalPyramid: `<svg viewBox="0 0 36 36"><polygon points="18,4 6,20 11,29 25,29 30,20" fill="${f}" stroke="${s}" stroke-width="1.5"/><line x1="18" y1="4" x2="11" y2="29" stroke="${s}" stroke-width="1"/><line x1="18" y1="4" x2="25" y2="29" stroke="${s}" stroke-width="1"/></svg>`,
    tetrahedron: `<svg viewBox="0 0 36 36"><polygon points="18,5 5,28 31,24" fill="${f}" stroke="${s}" stroke-width="1.6"/><line x1="18" y1="5" x2="19" y2="26" stroke="${s}" stroke-width="1.3"/></svg>`,
    octahedron: `<svg viewBox="0 0 36 36"><polygon points="18,4 6,18 18,32 30,18" fill="${f}" stroke="${s}" stroke-width="1.6"/><polyline points="6,18 18,22 30,18" fill="none" stroke="${s}" stroke-width="1.3"/><line x1="18" y1="4" x2="18" y2="32" stroke="${s}" stroke-width="1" opacity="0.5"/></svg>`,
    dodecahedron: `<svg viewBox="0 0 36 36"><polygon points="18,4 29,11 31,24 18,32 5,24 7,11" fill="${f}" stroke="${s}" stroke-width="1.5"/><polygon points="18,10 25,15 22,24 14,24 11,15" fill="${f2}" stroke="${s}" stroke-width="1.2"/></svg>`,
    icosahedron: `<svg viewBox="0 0 36 36"><polygon points="18,4 30,12 28,26 18,32 8,26 6,12" fill="${f}" stroke="${s}" stroke-width="1.5"/><polygon points="18,8 27,22 9,22" fill="${f2}" stroke="${s}" stroke-width="1.2"/></svg>`,
    triangle: `<svg viewBox="0 0 36 36"><polygon points="18,7 30,28 6,28" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    square: `<svg viewBox="0 0 36 36"><rect x="7" y="7" width="22" height="22" rx="2" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    rectangle: `<svg viewBox="0 0 36 36"><rect x="4" y="10" width="28" height="16" rx="2" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    circle: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="11" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    pentagon: `<svg viewBox="0 0 36 36"><polygon points="18,6 30,15 25,29 11,29 6,15" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    hexagon: `<svg viewBox="0 0 36 36"><polygon points="18,5 29,11.5 29,24.5 18,31 7,24.5 7,11.5" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    octagon: `<svg viewBox="0 0 36 36"><polygon points="13,5 23,5 31,13 31,23 23,31 13,31 5,23 5,13" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    star: `<svg viewBox="0 0 36 36"><polygon points="18,5 21.8,13 30.6,14 24.2,20 25.8,29 18,24.6 10.2,29 11.8,20 5.4,14 14.2,13" fill="${f}" stroke="${s}" stroke-width="1.6"/></svg>`,
    trapezium: `<svg viewBox="0 0 36 36"><polygon points="11,10 25,10 31,26 5,26" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
    parallelogram: `<svg viewBox="0 0 36 36"><polygon points="11,10 31,10 25,26 5,26" fill="${f}" stroke="${s}" stroke-width="1.8"/></svg>`,
  };
  return map[type] || map.cube;
}

const BASIC = [
  { type: 'cube', label: 'Cube' }, { type: 'cuboid', label: 'Cuboid' }, { type: 'sphere', label: 'Sphere' },
  { type: 'hemisphere', label: 'Hemi.' }, { type: 'cylinder', label: 'Cylinder' }, { type: 'cone', label: 'Cone' },
  { type: 'frustum', label: 'Frustum' }, { type: 'torus', label: 'Torus' }, { type: 'ellipsoid', label: 'Ellipsoid' },
];
const ADVANCED = [
  { type: 'triangularPrism', label: 'Tri Prism' }, { type: 'pentagonalPrism', label: 'Pent Prism' },
  { type: 'hexagonalPrism', label: 'Hex Prism' }, { type: 'squarePyramid', label: 'Sq Pyr.' },
  { type: 'triangularPyramid', label: 'Tri Pyr.' }, { type: 'pentagonalPyramid', label: 'Pent Pyr.' },
  { type: 'hexagonalPyramid', label: 'Hex Pyr.' }, { type: 'tetrahedron', label: 'Tetra.' },
  { type: 'octahedron', label: 'Octa.' }, { type: 'dodecahedron', label: 'Dodeca.' },
  { type: 'icosahedron', label: 'Icosa.' },
];
const SHAPE2D = [
  { type: 'triangle', label: 'Triangle' }, { type: 'square', label: 'Square' }, { type: 'rectangle', label: 'Rectangle' },
  { type: 'circle', label: 'Circle' }, { type: 'pentagon', label: 'Pentagon' }, { type: 'hexagon', label: 'Hexagon' },
  { type: 'octagon', label: 'Octagon' }, { type: 'star', label: 'Star' }, { type: 'trapezium', label: 'Trapezium' },
  { type: 'parallelogram', label: 'Parallel.' },
];

function renderShapeGrid(containerId, items, kind) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.className = 'shape-btn';
    btn.dataset.shape = item.type;
    btn.title = `Add ${item.label}`;
    btn.innerHTML = `<div class="shape-preview">${shapeSVG(item.type)}</div><span>${item.label}</span>`;
    btn.addEventListener('click', () => {
      if (kind === '2d') app.objMgr.create2DShape(item.type);
      else app.objMgr.createShape(item.type);
    });
    el.appendChild(btn);
  }
}

renderShapeGrid('shapes-basic', BASIC, '3d');
renderShapeGrid('shapes-advanced', ADVANCED, '3d');
renderShapeGrid('shapes-2d', SHAPE2D, '2d');

/* ---------- Combine & Arrange Buttons ---------- */
function runBoolean(mode) {
  const sel = [...app.objMgr.selected];
  if (sel.length < 2) { app.ui.showToast('Hold Shift & select 2 shapes first'); return; }
  app.objMgr.boolean(sel[0], sel[1], mode, false);
}
document.getElementById('tool-union').addEventListener('click', () => runBoolean('union'));
document.getElementById('tool-subtract').addEventListener('click', () => runBoolean('subtract'));
document.getElementById('tool-intersect').addEventListener('click', () => runBoolean('intersect'));
document.getElementById('tool-group').addEventListener('click', () => app.objMgr.groupSelected());
document.getElementById('tool-ungroup').addEventListener('click', () => app.objMgr.ungroupSelected());
document.getElementById('tool-align-x').addEventListener('click', () => app.objMgr.alignSelected('x', 'center'));
document.getElementById('tool-align-y').addEventListener('click', () => app.objMgr.alignSelected('y', 'min'));
document.getElementById('tool-dist-x').addEventListener('click', () => app.objMgr.distributeSelected('x'));
document.getElementById('tool-mirror-x').addEventListener('click', () => app.objMgr.mirrorObject(null, 'x'));
document.getElementById('tool-mirror-y').addEventListener('click', () => app.objMgr.mirrorObject(null, 'y'));
document.getElementById('tool-mirror-z').addEventListener('click', () => app.objMgr.mirrorObject(null, 'z'));
document.getElementById('tool-snap').addEventListener('click', () => app.objMgr.snapToGrid(null, 0.5));

/* ---------- Top File Actions ---------- */
document.getElementById('btn-new').addEventListener('click', () => { app.objMgr.clearAll(); app.core.resetCamera(); app.ui.showToast('New empty scene'); });
document.getElementById('btn-undo').addEventListener('click', () => app.ui.undo());
document.getElementById('btn-redo').addEventListener('click', () => app.ui.redo());
document.getElementById('btn-save').addEventListener('click', () => app.save());
document.getElementById('btn-load').addEventListener('click', () => app.ui.openProjects());
document.getElementById('btn-import').addEventListener('click', () => app.ui.openImport());
document.getElementById('btn-export').addEventListener('click', () => app.ui.openExport());
document.getElementById('btn-screenshot').addEventListener('click', () => app.screenshot());

app.save = () => app.ui.saveNamedProject(`Quick Save (${new Date().toLocaleTimeString()})`);
app.screenshot = () => {
  app.core.renderer.render(app.core.scene, app.core.activeCamera);
  const a = document.createElement('a');
  a.href = app.core.renderer.domElement.toDataURL('image/png');
  a.download = `shapelab-3d-${Date.now()}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  app.ui.showToast('Screenshot saved');
};

/* ---------- Initial Scene ---------- */
let restored = false;
try {
  const autoRaw = localStorage.getItem('shapelab_autosave');
  if (autoRaw) {
    const parsed = JSON.parse(autoRaw);
    if (parsed && Array.isArray(parsed.objects) && parsed.objects.length > 0) {
      app.objMgr.restore(parsed);
      if (app.objMgr.objects.length > 0) {
        app.objMgr.history = [parsed];
        app.objMgr.historyIndex = 0;
        restored = true;
      } else {
        localStorage.removeItem('shapelab_autosave');
      }
    }
  }
} catch {
  localStorage.removeItem('shapelab_autosave');
}

if (!restored) {
  app.objMgr.createShape('cube', 1.4, { x: 0, z: 0, noFocus: true, material: { color: 0x6366F1 } });
  app.core.resetCamera();
}
app.ui.onSceneChanged();
app.ui.onSelectionChanged();
