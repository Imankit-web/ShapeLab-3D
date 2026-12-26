/* ShapeLab 3D — Main Entry Point */
import { Core } from './core.js';
import { ObjectManager } from './objects.js';
import { UI } from './ui.js';
import { UCEEDLab } from './uceed.js';

const app = {};
window.shapelab = app;

const container = document.getElementById('viewport');
app.core = new Core(container);
app.objMgr = new ObjectManager(app.core, app);
app.core.setObjectManager(app.objMgr);
app.ui = new UI(app);
app.uceed = new UCEEDLab(app);

app.objMgr.onSelectionChanged = (lightweight) => app.ui.onSelectionChanged(lightweight);
app.objMgr.onSceneChanged = () => app.ui.onSceneChanged();

// Bottom bar sync inside render loop
app.core.onRender = () => app.ui.updateBottomBar();

/* ---------- Shape Library ---------- */
const BASIC = [
  { type: 'cube', label: 'Cube', icon: '⬛' },
  { type: 'cuboid', label: 'Cuboid', icon: '▬' },
  { type: 'sphere', label: 'Sphere', icon: '●' },
  { type: 'hemisphere', label: 'Hemisphere', icon: '◓' },
  { type: 'cylinder', label: 'Cylinder', icon: '▮' },
  { type: 'cone', label: 'Cone', icon: '▲' },
  { type: 'frustum', label: 'Frustum', icon: '⏢' },
  { type: 'torus', label: 'Torus', icon: '◎' },
  { type: 'ellipsoid', label: 'Ellipsoid', icon: '⬭' },
];

const ADVANCED = [
  { type: 'triangularPrism', label: 'Tri Prism', icon: '△' },
  { type: 'pentagonalPrism', label: 'Pent Prism', icon: '⬠' },
  { type: 'hexagonalPrism', label: 'Hex Prism', icon: '⬡' },
  { type: 'squarePyramid', label: 'Sq Pyramid', icon: '▲' },
  { type: 'triangularPyramid', label: 'Tri Pyramid', icon: '△' },
  { type: 'pentagonalPyramid', label: 'Pent Pyr.', icon: '⬠' },
  { type: 'hexagonalPyramid', label: 'Hex Pyr.', icon: '⬡' },
  { type: 'tetrahedron', label: 'Tetrahedron', icon: '⟁' },
  { type: 'octahedron', label: 'Octahedron', icon: '◆' },
  { type: 'dodecahedron', label: 'Dodeca.', icon: '⬢' },
  { type: 'icosahedron', label: 'Icosa.', icon: '◈' },
];

const SHAPE2D = [
  { type: 'triangle', label: 'Triangle', icon: '△' },
  { type: 'square', label: 'Square', icon: '□' },
  { type: 'rectangle', label: 'Rectangle', icon: '▭' },
  { type: 'circle', label: 'Circle', icon: '○' },
  { type: 'pentagon', label: 'Pentagon', icon: '⬠' },
  { type: 'hexagon', label: 'Hexagon', icon: '⬡' },
  { type: 'octagon', label: 'Octagon', icon: '⬢' },
  { type: 'star', label: 'Star', icon: '★' },
  { type: 'trapezium', label: 'Trapezium', icon: '⏢' },
  { type: 'parallelogram', label: 'Parallel.', icon: '▱' },
];

function renderShapeGrid(containerId, items, kind) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.className = 'shape-btn';
    btn.dataset.shape = item.type;
    btn.title = item.label;
    btn.innerHTML = `<div class="shape-icon">${item.icon}</div><span>${item.label}</span>`;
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

/* ---------- Object & Boolean Tools ---------- */
const toolEl = document.getElementById('shapes-tools');
const tools = [
  { id: 'tool-union', label: 'Union', icon: '⊕', fn: () => runBoolean('union') },
  { id: 'tool-subtract', label: 'Subtract', icon: '⊖', fn: () => runBoolean('subtract') },
  { id: 'tool-intersect', label: 'Intersect', icon: '⊗', fn: () => runBoolean('intersect') },
  { id: 'tool-slice', label: 'Slice Plane', icon: '✂', fn: () => app.ui.openSliceBar() },
  { id: 'tool-group', label: 'Group', icon: '⊞', fn: () => app.objMgr.groupSelected() },
  { id: 'tool-ungroup', label: 'Ungroup', icon: '⊟', fn: () => app.objMgr.ungroupSelected() },
  { id: 'tool-align-x', label: 'Align X', icon: '⫿', fn: () => app.objMgr.alignSelected('x', 'center') },
  { id: 'tool-align-y', label: 'Align Y', icon: '⫠', fn: () => app.objMgr.alignSelected('y', 'min') },
  { id: 'tool-dist-x', label: 'Distribute X', icon: '↔', fn: () => app.objMgr.distributeSelected('x') },
  { id: 'tool-mirror-x', label: 'Mirror X', icon: '⇆', fn: () => app.objMgr.mirrorObject(null, 'x') },
  { id: 'tool-mirror-y', label: 'Mirror Y', icon: '⇅', fn: () => app.objMgr.mirrorObject(null, 'y') },
  { id: 'tool-mirror-z', label: 'Mirror Z', icon: '⤢', fn: () => app.objMgr.mirrorObject(null, 'z') },
  { id: 'tool-snap', label: 'Snap Grid', icon: '▦', fn: () => app.objMgr.snapToGrid(null, 0.5) },
];

for (const t of tools) {
  const btn = document.createElement('button');
  btn.className = 'tool-btn';
  btn.id = t.id;
  btn.innerHTML = `<span class="tool-ico">${t.icon}</span><span>${t.label}</span>`;
  btn.addEventListener('click', t.fn);
  toolEl.appendChild(btn);
}

function runBoolean(mode) {
  const sel = [...app.objMgr.selected];
  if (sel.length < 2) {
    app.ui.showToast('Hold Shift & select 2 objects for Boolean');
    return;
  }
  app.objMgr.boolean(sel[0], sel[1], mode, false);
}

/* ---------- Top Toolbar ---------- */
document.getElementById('btn-new').addEventListener('click', () => {
  app.objMgr.clearAll();
  app.core.resetCamera();
  app.ui.showToast('New empty project created');
});
document.getElementById('btn-undo').addEventListener('click', () => app.ui.undo());
document.getElementById('btn-redo').addEventListener('click', () => app.ui.redo());
document.getElementById('btn-save').addEventListener('click', () => app.save());
document.getElementById('btn-load').addEventListener('click', () => app.ui.openProjects());
document.getElementById('btn-import').addEventListener('click', () => app.ui.openImport());
document.getElementById('btn-export').addEventListener('click', () => app.ui.openExport());
document.getElementById('btn-reset-cam').addEventListener('click', () => app.core.resetCamera());
document.getElementById('btn-screenshot').addEventListener('click', () => app.screenshot());
document.getElementById('btn-uceed').addEventListener('click', () => app.uceed.open('rotation'));

document.getElementById('cam-persp').addEventListener('click', () => {
  app.core.setCameraMode(false);
  document.getElementById('cam-persp').classList.add('tb-btn-active');
  document.getElementById('cam-ortho').classList.remove('tb-btn-active');
  app.ui.updateBottomBar();
});
document.getElementById('cam-ortho').addEventListener('click', () => {
  app.core.setCameraMode(true);
  document.getElementById('cam-ortho').classList.add('tb-btn-active');
  document.getElementById('cam-persp').classList.remove('tb-btn-active');
  app.ui.updateBottomBar();
});

/* ---------- Save / Load / Screenshot ---------- */
app.save = () => {
  app.ui.saveNamedProject(`Quick Save (${new Date().toLocaleTimeString()})`);
};

app.load = () => {
  try {
    const raw = localStorage.getItem('shapelab_project') || localStorage.getItem('shapelab_autosave');
    if (!raw) { app.ui.showToast('No saved project found'); return false; }
    app.objMgr.restore(JSON.parse(raw));
    app.objMgr.pushHistory();
    app.ui.showToast('Project loaded');
    return true;
  } catch (e) {
    console.error(e);
    app.ui.showToast('Load failed');
    return false;
  }
};

app.screenshot = () => {
  app.core.renderer.render(app.core.scene, app.core.activeCamera);
  const data = app.core.renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = data;
  a.download = `shapelab-3d-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  app.ui.showToast('Screenshot saved');
};

/* ---------- Initial Scene Restore or Starter Cube ---------- */
let restored = false;
try {
  const autoRaw = localStorage.getItem('shapelab_autosave');
  if (autoRaw) {
    const parsed = JSON.parse(autoRaw);
    if (parsed && Array.isArray(parsed.objects) && parsed.objects.length > 0) {
      app.objMgr.restore(parsed);
      app.objMgr.history = [parsed];
      app.objMgr.historyIndex = 0;
      restored = true;
    }
  }
} catch {}

if (!restored) {
  app.objMgr.createShape('cube', 1.4, { x: 0, z: 0, noFocus: true });
  app.core.resetCamera();
}
app.ui.onSceneChanged();
app.ui.onSelectionChanged();
