/* ShapeLab 3D — Environmental Perspective Adjustment Tool (Interior & Exterior + Projections + Guides + Compare + Ragdolls) */
import * as THREE from 'three';
import {
  RAGDOLL_COLORS,
  RAGDOLL_POSES,
  INTERIOR_PRESETS,
  EXTERIOR_PRESETS,
  buildRagdollMesh,
  applyRagdollPose,
  buildScaleReference,
} from './ragdoll.js';

const DEG = Math.PI / 180;
const ISO_EL = Math.atan(1 / Math.SQRT2) * 180 / Math.PI; // 35.264°

const SENSORS = {
  full: { label: 'Full Frame (36×24 mm)', w: 36, h: 24 },
  apsc: { label: 'APS-C (23.6×15.7 mm)', w: 23.6, h: 15.7 },
  m43: { label: 'Micro 4/3 (17.3×13 mm)', w: 17.3, h: 13 },
  inch1: { label: '1-Inch (13.2×8.8 mm)', w: 13.2, h: 8.8 },
};

function focalToVFov(focalMm, sensorH) {
  return 2 * Math.atan(sensorH / (2 * focalMm)) * (180 / Math.PI);
}
function focalToHFov(focalMm, sensorW) {
  return 2 * Math.atan(sensorW / (2 * focalMm)) * (180 / Math.PI);
}

function addBox(parent, w, h, d, x, y, z, color, rough = 0.72, edgeColor = null) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: rough })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (edgeColor !== null) {
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.35 })
    );
    mesh.add(edges);
  }
  parent.add(mesh);
  return mesh;
}

export function buildInteriorRoom(scene) {
  scene.background = new THREE.Color(0xF1F5F9);
  const root = new THREE.Group();

  // Floor with plank grid
  addBox(root, 9.6, 0.12, 8.4, 0, -0.06, 0, 0xE2D3C1, 0.85, 0xA8957E);
  const fGrid = new THREE.GridHelper(9.6, 12, 0xBCA992, 0xD2C1AE);
  fGrid.position.y = 0.006;
  root.add(fGrid);

  // Rug under table
  addBox(root, 3.8, 0.02, 2.8, 0, 0.01, -0.4, 0xC7D2FE, 0.95);

  // Back wall (-Z), Left wall (-X), Right wall (+X)
  addBox(root, 9.6, 4.2, 0.18, 0, 2.1, -4.2, 0xF8FAFC, 0.9, 0xCBD5E1);
  addBox(root, 0.18, 4.2, 8.4, -4.8, 2.1, 0, 0xEEF2F6, 0.9, 0xCBD5E1);
  addBox(root, 0.18, 4.2, 8.4, 4.8, 2.1, 0, 0xE2E8F0, 0.9, 0xCBD5E1);

  // Toggleable Ceiling
  const ceiling = addBox(root, 9.8, 0.14, 8.6, 0, 4.27, 0, 0xFFFFFF, 0.92, 0xCBD5E1);
  ceiling.name = '__ceiling__';

  // Door on back wall right
  addBox(root, 1.18, 2.55, 0.08, 3.1, 1.275, -4.08, 0x92400E, 0.65);
  addBox(root, 1.32, 2.66, 0.04, 3.1, 1.33, -4.11, 0x78350F, 0.7);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), new THREE.MeshStandardMaterial({ color: 0xFBBF24, metalness: 0.6, roughness: 0.3 }));
  knob.position.set(2.68, 1.15, -4.0);
  root.add(knob);

  // Windows on left wall & back wall
  const makeWindow = (x, y, z, ry) => {
    const wg = new THREE.Group();
    addBox(wg, 2.2, 1.5, 0.06, 0, 0, 0, 0xBAE6FD, 0.15);
    addBox(wg, 2.34, 0.1, 0.14, 0, 0.78, 0, 0x475569, 0.5);
    addBox(wg, 2.34, 0.1, 0.14, 0, -0.78, 0, 0x475569, 0.5);
    addBox(wg, 0.1, 1.6, 0.14, -1.12, 0, 0, 0x475569, 0.5);
    addBox(wg, 0.1, 1.6, 0.14, 1.12, 0, 0, 0x475569, 0.5);
    addBox(wg, 0.07, 1.5, 0.12, 0, 0, 0, 0x64748B, 0.5);
    addBox(wg, 2.2, 0.07, 0.12, 0, 0, 0, 0x64748B, 0.5);
    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    root.add(wg);
  };
  makeWindow(-4.68, 2.35, -0.6, Math.PI / 2);
  makeWindow(-0.4, 2.35, -4.08, 0);

  // Framed wall art on right wall
  addBox(root, 0.06, 1.3, 1.7, 4.68, 2.25, -0.6, 0x1E293B, 0.5);
  addBox(root, 0.07, 1.1, 1.5, 4.66, 2.25, -0.6, 0x6366F1, 0.65);

  // Dining / Study Table
  addBox(root, 2.6, 0.1, 1.4, 0, 0.96, -0.4, 0xA16207, 0.55, 0x713F12);
  [[-1.15, -0.98], [1.15, -0.98], [-1.15, 0.18], [1.15, 0.18]].forEach(([lx, lz]) => {
    addBox(root, 0.1, 0.94, 0.1, lx, 0.47, lz, 0x713F12, 0.65);
  });
  // Study book + mug on table
  addBox(root, 0.42, 0.09, 0.3, -0.4, 1.055, -0.45, 0x6366F1, 0.6);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0x0EA5E9, roughness: 0.4 }));
  lampBase.position.set(0.55, 1.16, -0.5);
  root.add(lampBase);

  // 4 Chairs around table
  const addChair = (cx, cz, ry) => {
    const cg = new THREE.Group();
    addBox(cg, 0.58, 0.07, 0.58, 0, 0.56, 0, 0x475569, 0.6);
    addBox(cg, 0.58, 0.58, 0.07, 0, 0.88, -0.26, 0x334155, 0.6);
    [[-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]].forEach(([lx, lz]) => {
      addBox(cg, 0.06, 0.55, 0.06, lx, 0.275, lz, 0x334155, 0.7);
    });
    cg.position.set(cx, 0, cz);
    cg.rotation.y = ry;
    root.add(cg);
  };
  addChair(-0.65, 0.52, Math.PI);
  addChair(0.65, 0.52, Math.PI);
  addChair(-0.65, -1.32, 0);
  addChair(0.65, -1.32, 0);

  // Cupboard / Bookshelf along left-back wall
  addBox(root, 1.65, 2.25, 0.62, -3.55, 1.125, -3.72, 0x854D0E, 0.65, 0x422006);
  addBox(root, 1.5, 0.06, 0.55, -3.55, 1.52, -3.66, 0x422006, 0.6);
  addBox(root, 1.5, 0.06, 0.55, -3.55, 0.82, -3.66, 0x422006, 0.6);
  addBox(root, 0.28, 0.42, 0.36, -3.9, 1.76, -3.66, 0xEF4444, 0.5);
  addBox(root, 0.24, 0.36, 0.36, -3.58, 1.73, -3.66, 0x10B981, 0.5);
  addBox(root, 0.22, 0.48, 0.36, -3.3, 1.79, -3.66, 0x3B82F6, 0.5);

  // Potted plant in right-front corner
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0xC2410C, roughness: 0.8 }));
  pot.position.set(3.6, 0.25, 1.5);
  const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0x16A34A, roughness: 0.7 }));
  foliage.position.set(3.6, 0.85, 1.5);
  root.add(pot, foliage);

  // Pendant lamp hanging from ceiling
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 8), new THREE.MeshBasicMaterial({ color: 0x334155 }));
  cord.position.set(0, 3.75, -0.4);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.32, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xF59E0B, side: THREE.DoubleSide, roughness: 0.45 }));
  shade.position.set(0, 3.22, -0.4);
  root.add(cord, shade);

  scene.add(root);
  return { root, ceiling, defaultTarget: [0, 1.35, -1.0] };
}

export function buildExteriorStreet(scene) {
  scene.background = new THREE.Color(0xDBEAFE);
  const root = new THREE.Group();

  // Wide ground plane
  addBox(root, 60, 0.1, 60, 0, -0.05, 0, 0xDCFCE7, 0.95);

  // Asphalt road running along Z axis
  addBox(root, 4.6, 0.04, 46, 0, 0.02, 0, 0x475569, 0.88);
  // Sidewalks
  addBox(root, 2.2, 0.12, 46, -3.4, 0.06, 0, 0xCBD5E1, 0.85);
  addBox(root, 2.2, 0.12, 46, 3.4, 0.06, 0, 0xCBD5E1, 0.85);

  // Dashed lane markings along Z
  for (let z = -20; z <= 18; z += 3.0) {
    addBox(root, 0.16, 0.05, 1.4, 0, 0.026, z, 0xFDE047, 0.6);
  }

  // Houses & multi-story buildings flanking the street
  const makeHouse = (x, z, w, h, d, bodyCol, roofCol, pitched = false) => {
    addBox(root, w, h, d, x, h / 2, z, bodyCol, 0.72, 0x334155);
    if (pitched) {
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.8, 4),
        new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.75 })
      );
      roof.position.set(x, h + 0.9, z);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      root.add(roof);
    } else {
      addBox(root, w + 0.15, 0.25, d + 0.15, x, h + 0.125, z, roofCol, 0.7);
    }
    // Windows facing road
    const dir = x < 0 ? 1 : -1;
    const fx = x + dir * (w / 2 + 0.04);
    const floors = Math.max(1, Math.floor(h / 2.2));
    for (let fl = 0; fl < floors; fl++) {
      [-0.28, 0.28].forEach((oz) => {
        addBox(root, 0.06, 0.9, 0.85, fx, 1.3 + fl * 2.1, z + oz * d, 0xBAE6FD, 0.2);
      });
    }
    // Door
    addBox(root, 0.07, 1.65, 0.9, fx, 0.85, z, 0x78350F, 0.7);
  };

  makeHouse(-7.2, -2, 4.2, 5.2, 4.6, 0xFDE68A, 0xB45309, false);
  makeHouse(-7.0, -8.6, 3.8, 3.6, 4.2, 0xFED7AA, 0xDC2626, true);
  makeHouse(-7.5, -15.6, 4.6, 7.6, 5.0, 0xE0E7FF, 0x4338CA, false);
  makeHouse(7.2, -1.5, 4.2, 4.2, 4.4, 0xFECACA, 0x991B1B, true);
  makeHouse(7.4, -8.4, 4.4, 6.8, 5.0, 0xE2E8F0, 0x334155, false);
  makeHouse(7.2, -15.8, 4.0, 5.0, 4.6, 0xBBF7D0, 0x15803D, false);

  // Streetlights & Trees
  const addLamp = (x, z) => {
    const dir = x < 0 ? 1 : -1;
    addBox(root, 0.12, 3.8, 0.12, x, 1.9, z, 0x334155, 0.5);
    addBox(root, 0.9, 0.1, 0.1, x + dir * 0.4, 3.78, z, 0x334155, 0.5);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshBasicMaterial({ color: 0xFEF08A }));
    bulb.position.set(x + dir * 0.8, 3.68, z);
    root.add(bulb);
  };
  const addTree = (x, z) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0x78350F }));
    trunk.position.set(x, 0.65, z);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), new THREE.MeshStandardMaterial({ color: 0x16A34A, roughness: 0.78 }));
    canopy.position.set(x, 1.95, z);
    root.add(trunk, canopy);
  };

  [-5, -12].forEach((z) => { addLamp(-2.6, z); addLamp(2.6, z); });
  [-5.2, -12.2].forEach((z) => { addTree(-3.8, z); addTree(3.8, z); });

  // Park bench on right sidewalk
  addBox(root, 0.6, 0.08, 1.7, 3.4, 0.52, 1.5, 0x92400E, 0.7);
  addBox(root, 0.1, 0.45, 1.7, 3.65, 0.78, 1.5, 0x78350F, 0.7);

  // Distant horizon landmark tower with window bands
  addBox(root, 4.6, 11.5, 3.8, 0, 5.75, -28, 0xCBD5E1, 0.85, 0x64748B);
  for (let wy = 2.0; wy <= 10.0; wy += 2.0) {
    addBox(root, 3.8, 0.85, 0.08, 0, wy, -26.08, 0x93C5FD, 0.35);
  }
  addBox(root, 1.8, 1.5, 1.8, 0, 12.2, -28, 0x94A3B8, 0.8, 0x64748B);

  scene.add(root);
  return { root, ceiling: null, defaultTarget: [0, 1.9, -8.5] };
}

function projectPt(v, cam, w, h) {
  const p = v.clone().project(cam);
  if (p.z < -1 || p.z > 1) return null;
  return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h };
}

export function renderPerspectiveTool(stage, addViewport, viewports) {
  stage.innerHTML = `
    <div class="lab-header">
      <div>
        <h2>Environmental Perspective Adjustment Tool</h2>
        <p>Step inside a <strong>3D Interior Room</strong> or walk down an <strong>Exterior Street</strong> to master vanishing points, camera height, focal length vs. distance, and axonometric projections.</p>
      </div>
      <div class="ctrl-row">
        <button class="soft-btn active" id="pv-env-int">Interior Room</button>
        <button class="soft-btn" id="pv-env-ext">Exterior Street</button>
        <label class="toggle-item" style="font-size:12px;font-weight:600;margin-left:6px"><input type="checkbox" id="pv-compare-chk" /> Compare Views</label>
      </div>
    </div>

    <div class="ctrl-row" id="pv-modes">
      ${[
        ['1pt', '1-Point'], ['2pt', '2-Point'], ['3pt', '3-Point'],
        ['iso', 'Isometric'], ['dimetric', 'Dimetric'], ['trimetric', 'Trimetric'], ['ortho', 'Orthographic'],
      ].map(([k, l]) => `<button class="soft-btn ${k === '1pt' ? 'active' : ''}" data-m="${k}">${l}</button>`).join('')}
      <span style="width:1px;height:18px;background:var(--border);margin:0 2px"></span>
      <button class="soft-btn pv-vp" data-vp="eye">Eye-Level</button>
      <button class="soft-btn pv-vp" data-vp="high">High Angle</button>
      <button class="soft-btn pv-vp" data-vp="low">Low Angle</button>
      <button class="soft-btn pv-vp" data-vp="wide">Wide (18mm)</button>
      <button class="soft-btn pv-vp" data-vp="tele">Tele (135mm)</button>
      <button class="soft-btn pv-vp" data-vp="tq">3/4 View</button>
    </div>

    <div class="lab-grid">
      <div class="canvas-card">
        <div class="canvas-card-head">
          <strong id="pv-title">Interior Room — 1-Point Perspective</strong>
          <span id="pv-readout">35mm · vFOV 37.8° · hFOV 54.4°</span>
        </div>
        <div style="position:relative">
          <div class="canvas-box" id="pv-vp-main"></div>
          <svg class="svg-overlay" id="pv-guides"></svg>
        </div>
      </div>

      <div class="controls-card">
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Focal Length</span><strong id="pv-fl-v">35 mm</strong></div>
          <input type="range" id="pv-fl" min="14" max="200" step="1" value="35" />
          <div class="ctrl-row">
            ${[14, 18, 24, 35, 50, 85, 100, 135, 200].map((f) => `<button class="soft-btn pv-flp" data-f="${f}" style="padding:3px 6px;font-size:10.5px">${f}</button>`).join('')}
          </div>
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Sensor Size</span></div>
          <select id="pv-sensor" class="select-input">
            ${Object.entries(SENSORS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
          </select>
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Camera Distance</span><strong id="pv-dist-v">7.4 m</strong></div>
          <input type="range" id="pv-dist" min="3.0" max="18.0" step="0.2" value="7.4" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Camera Height (Eye Level)</span><strong id="pv-h-v">1.6 m</strong></div>
          <input type="range" id="pv-h" min="0.4" max="8.0" step="0.1" value="1.6" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Rotation (Azimuth)</span><strong id="pv-az-v">0°</strong></div>
          <input type="range" id="pv-az" min="-70" max="70" step="1" value="0" />
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Tilt (Pitch)</span><strong id="pv-tilt-v">0°</strong></div>
          <input type="range" id="pv-tilt" min="-45" max="45" step="1" value="0" />
        </div>
        <div class="toggle-grid" style="margin-top:2px">
          <label class="toggle-item"><input type="checkbox" id="pv-g-horizon" checked /> Horizon</label>
          <label class="toggle-item"><input type="checkbox" id="pv-g-vp" checked /> Vanishing Pts</label>
          <label class="toggle-item"><input type="checkbox" id="pv-g-lines" checked /> Guide Lines</label>
          <label class="toggle-item"><input type="checkbox" id="pv-ceiling" checked /> Show Ceiling</label>
        </div>
      </div>
    </div>

    <div class="canvas-card" id="pv-compare-card" style="display:none">
      <div class="canvas-card-head">
        <strong>Camera Comparison Mode — Same Environment</strong>
        <select id="pv-cmp-preset" class="select-input" style="width:auto;padding:4px 8px">
          <option value="wide">Compare vs. Wide-Angle (18mm)</option>
          <option value="tele" selected>Compare vs. Telephoto (135mm)</option>
          <option value="high">Compare vs. High Angle</option>
          <option value="low">Compare vs. Low Angle</option>
          <option value="tq">Compare vs. Three-Quarter View</option>
          <option value="eye">Compare vs. Eye-Level (35mm)</option>
        </select>
      </div>
      <div class="pv-compare-grid">
        <div style="padding:10px">
          <div class="mini-hint" style="font-weight:600;margin:0 0 6px" id="pv-cmp-lbl-a">View A: Current Settings</div>
          <div class="canvas-box xs" id="pv-vp-cmp-a"></div>
        </div>
        <div style="padding:10px;border-left:1px solid var(--border)">
          <div class="mini-hint" style="font-weight:600;margin:0 0 6px" id="pv-cmp-lbl-b">View B: Telephoto (135mm)</div>
          <div class="canvas-box xs" id="pv-vp-cmp-b"></div>
        </div>
      </div>
    </div>

    <div class="canvas-card" id="pv-ragdoll-card">
      <div class="canvas-card-head">
        <strong>Human Figures (Ragdoll / Mannequin) — Scale &amp; Depth</strong>
        <div class="ctrl-row">
          <button class="soft-btn" id="rd-add-stand">+ Standing</button>
          <button class="soft-btn" id="rd-add-walk">+ Walking</button>
          <button class="soft-btn" id="rd-add-sit">+ Sitting</button>
          <button class="soft-btn" id="rd-dup">Duplicate</button>
          <button class="soft-btn danger" id="rd-del">Remove</button>
          <label class="toggle-item" style="margin-left:6px;font-weight:600"><input type="checkbox" id="rd-scale-ref" /> Scale Ruler</label>
        </div>
      </div>
      <div style="padding:12px;display:flex;flex-direction:column;gap:10px">
        <div class="ctrl-row" id="rd-list"></div>
        <div class="ctrl-row" id="rd-quick-pos"></div>
        <div class="rd-controls-grid">
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Pose</span><strong id="rd-sel-lbl">Figure 1</strong></div>
            <div class="ctrl-row" id="rd-poses">
              ${Object.entries(RAGDOLL_POSES).map(([k, p]) => `<button class="soft-btn rd-pose" data-p="${k}">${p.label}</button>`).join('')}
            </div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Height (Scale)</span><strong id="rd-h-v">1.72 m</strong></div>
            <input type="range" id="rd-h" min="1.10" max="2.10" step="0.02" value="1.72" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Position X / Z</span><strong id="rd-pos-v">(0.0, 0.0)</strong></div>
            <div class="ctrl-row">
              <input type="range" id="rd-x" min="-4.2" max="4.2" step="0.1" value="1.7" style="flex:1" />
              <input type="range" id="rd-z" min="-16" max="3.2" step="0.1" value="-0.4" style="flex:1" />
            </div>
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Body Rotate</span><strong id="rd-rot-v">0°</strong></div>
            <input type="range" id="rd-rot" min="-180" max="180" step="5" value="0" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Articulation: Head Yaw</span><strong id="rd-hyaw-v">0°</strong></div>
            <input type="range" id="rd-hyaw" min="-60" max="60" step="2" value="0" />
          </div>
          <div class="ctrl-group">
            <div class="ctrl-label"><span>Arm Swing / Leg Swing</span><strong id="rd-swing-v">0° / 0°</strong></div>
            <div class="ctrl-row">
              <input type="range" id="rd-arm" min="-60" max="60" step="2" value="0" style="flex:1" />
              <input type="range" id="rd-leg" min="-45" max="45" step="2" value="0" style="flex:1" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="feedback-banner info" id="pv-explain">
      <strong>Focal Length vs. Camera Distance vs. Orthographic:</strong> Changing <em>focal length</em> adjusts the Field of View (zoom/crop), while moving <em>camera distance</em> changes true perspective foreshortening between near and far objects. <em>Orthographic</em> projections (Isometric, Dimetric, Trimetric) remove convergence completely so parallel lines stay parallel.
    </div>
  `;

  let envType = 'interior';
  let mode = '1pt';
  let state = { focal: 35, sensor: 'full', dist: 7.4, height: 1.6, az: 0, tilt: 0, ceiling: true };
  let mainVp = null;
  let cmpVpA = null;
  let cmpVpB = null;
  let activeEnv = null;

  // Lightweight ragdoll figures per environment
  let nextFigId = 1;
  const figuresByEnv = {
    interior: [
      { id: nextFigId++, name: 'Person 1', pose: 'standing', height: 1.72, x: 1.75, z: -0.35, rotY: -90, headYaw: 10, headPitch: 0, armSwing: 0, legSwing: 0, color: RAGDOLL_COLORS[0] },
      { id: nextFigId++, name: 'Person 2', pose: 'sitting', height: 1.68, x: -0.65, z: 0.52, rotY: 180, headYaw: 0, headPitch: 0, armSwing: 0, legSwing: 0, color: RAGDOLL_COLORS[1] },
    ],
    exterior: [
      { id: nextFigId++, name: 'Person 1', pose: 'standing', height: 1.75, x: -3.1, z: -0.5, rotY: 170, headYaw: 0, headPitch: 0, armSwing: 0, legSwing: 0, color: RAGDOLL_COLORS[0] },
      { id: nextFigId++, name: 'Person 2', pose: 'walking', height: 1.68, x: 3.2, z: -6.5, rotY: -20, headYaw: 0, headPitch: 0, armSwing: 0, legSwing: 0, color: RAGDOLL_COLORS[2] },
      { id: nextFigId++, name: 'Person 3', pose: 'standing', height: 1.72, x: -3.0, z: -14.2, rotY: 180, headYaw: 0, headPitch: 0, armSwing: 0, legSwing: 0, color: RAGDOLL_COLORS[3] },
    ],
  };
  let selectedFigId = figuresByEnv.interior[0].id;
  let showScaleRef = false;
  let mainFigGroup = null;
  let mainScaleRef = null;
  const figMeshes = new Map();

  const curFigures = () => figuresByEnv[envType];

  const syncRagdollsInto = (vp, highlightSelected = true) => {
    if (!vp) return;
    if (vp.userData?.figGroup) vp.scene.remove(vp.userData.figGroup);
    if (vp.userData?.scaleRef) vp.scene.remove(vp.userData.scaleRef);
    const fg = new THREE.Group();
    const list = curFigures();
    list.forEach((f) => {
      const m = buildRagdollMesh(f);
      if (highlightSelected && m.userData.joints?.halo) {
        m.userData.joints.halo.visible = f.id === selectedFigId;
      }
      fg.add(m);
      if (vp === mainVp) figMeshes.set(f.id, m);
    });
    vp.scene.add(fg);
    vp.userData = vp.userData || {};
    vp.userData.figGroup = fg;
    if (vp === mainVp) mainFigGroup = fg;

    if (showScaleRef) {
      const sel = list.find((f) => f.id === selectedFigId) || list[0];
      const sr = buildScaleReference(envType === 'interior' ? 2.65 : 2.65);
      sr.position.set(sel ? sel.x + 0.65 : 0, 0, sel ? sel.z : 0);
      vp.scene.add(sr);
      vp.userData.scaleRef = sr;
      if (vp === mainVp) mainScaleRef = sr;
    }
  };

  const refreshRagdollMeshes = () => {
    figMeshes.clear();
    syncRagdollsInto(mainVp, true);
    if (cmpVpA) syncRagdollsInto(cmpVpA, false);
    if (cmpVpB) syncRagdollsInto(cmpVpB, false);
  };

  const refreshRagdollUI = () => {
    const list = curFigures();
    if (!list.find((f) => f.id === selectedFigId)) selectedFigId = list[0]?.id ?? null;
    const sel = list.find((f) => f.id === selectedFigId);

    const listEl = document.getElementById('rd-list');
    listEl.innerHTML = list.map((f) =>
      `<button class="soft-btn ${f.id === selectedFigId ? 'active' : ''}" data-fid="${f.id}">
        <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${f.color}"></span> ${f.name} (${f.height.toFixed(2)}m)
      </button>`
    ).join('');
    listEl.querySelectorAll('[data-fid]').forEach((b) => b.addEventListener('click', () => {
      selectedFigId = parseInt(b.dataset.fid, 10);
      refreshRagdollMeshes();
      refreshRagdollUI();
    }));

    const presets = envType === 'interior' ? INTERIOR_PRESETS : EXTERIOR_PRESETS;
    const qp = document.getElementById('rd-quick-pos');
    qp.innerHTML = `<span class="mini-hint" style="margin:0;font-weight:600">Place Selected:</span> ` +
      presets.map((p) => `<button class="soft-btn" data-qp="${p.id}" style="padding:3px 7px;font-size:11px">${p.label}</button>`).join('');
    qp.querySelectorAll('[data-qp]').forEach((b) => b.addEventListener('click', () => {
      if (!sel) return;
      const p = presets.find((x) => x.id === b.dataset.qp);
      if (!p) return;
      sel.x = p.x; sel.z = p.z; sel.rotY = p.rotY;
      if (p.pose) sel.pose = p.pose;
      refreshRagdollMeshes();
      refreshRagdollUI();
    }));

    document.getElementById('rd-sel-lbl').textContent = sel ? sel.name : 'None';
    document.querySelectorAll('.rd-pose').forEach((b) => b.classList.toggle('active', !!sel && sel.pose === b.dataset.p));
    if (sel) {
      document.getElementById('rd-h').value = sel.height;
      document.getElementById('rd-h-v').textContent = `${sel.height.toFixed(2)} m`;
      document.getElementById('rd-x').min = envType === 'interior' ? -4.2 : -5.0;
      document.getElementById('rd-x').max = envType === 'interior' ? 4.2 : 5.0;
      document.getElementById('rd-z').min = envType === 'interior' ? -3.6 : -18.0;
      document.getElementById('rd-z').max = envType === 'interior' ? 3.2 : 2.5;
      document.getElementById('rd-x').value = sel.x;
      document.getElementById('rd-z').value = sel.z;
      document.getElementById('rd-pos-v').textContent = `(${sel.x.toFixed(1)}, ${sel.z.toFixed(1)})`;
      document.getElementById('rd-rot').value = sel.rotY;
      document.getElementById('rd-rot-v').textContent = `${sel.rotY}°`;
      document.getElementById('rd-hyaw').value = sel.headYaw || 0;
      document.getElementById('rd-hyaw-v').textContent = `${sel.headYaw || 0}°`;
      document.getElementById('rd-arm').value = sel.armSwing || 0;
      document.getElementById('rd-leg').value = sel.legSwing || 0;
      document.getElementById('rd-swing-v').textContent = `${sel.armSwing || 0}° / ${sel.legSwing || 0}°`;
    }
  };

  void mainFigGroup; void mainScaleRef;

  const isOrthoMode = (m) => ['iso', 'dimetric', 'trimetric', 'ortho'].includes(m);

  const setupLights = (scene) => {
    scene.add(new THREE.AmbientLight(0xFFFFFF, 0.72));
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xCBD5E1, 0.42));
    const dl = new THREE.DirectionalLight(0xFFFFFF, 1.25);
    dl.position.set(8, 14, 10);
    scene.add(dl);
    const fill = new THREE.DirectionalLight(0xE0E7FF, 0.45);
    fill.position.set(-8, 6, 4);
    scene.add(fill);
  };

  const buildMainViewport = () => {
    if (mainVp) { mainVp.dispose(); const idx = viewports.indexOf(mainVp); if (idx >= 0) viewports.splice(idx, 1); }
    const ortho = isOrthoMode(mode);
    const el = document.getElementById('pv-vp-main');
    mainVp = addViewport(el, {
      camPos: [0, 1.6, 5.2],
      ortho,
      orthoSize: envType === 'interior' ? 9.5 : 16.5,
      fov: focalToVFov(state.focal, SENSORS[state.sensor].h),
      target: [0, 1.5, -1.5],
    });
    setupLights(mainVp.scene);
    activeEnv = envType === 'interior' ? buildInteriorRoom(mainVp.scene) : buildExteriorStreet(mainVp.scene);
    if (activeEnv.ceiling) activeEnv.ceiling.visible = state.ceiling;
    syncRagdollsInto(mainVp, true);
    mainVp.setOnFrame(() => drawGuides());
    applyCamera();
  };

  const applyCamera = () => {
    if (!mainVp) return;
    const sensor = SENSORS[state.sensor];
    const vFov = focalToVFov(state.focal, sensor.h);
    const hFov = focalToHFov(state.focal, sensor.w);
    const t = new THREE.Vector3(...(activeEnv ? activeEnv.defaultTarget : [0, 1.5, -1]));

    let az = state.az;
    let tilt = state.tilt;
    let dist = state.dist;
    let h = state.height;
    let ortho = isOrthoMode(mode);

    if (mode === 'iso') { az = 45; h = t.y + Math.sin(ISO_EL * DEG) * dist; dist = Math.max(dist, envType === 'interior' ? 11 : 16); }
    else if (mode === 'dimetric') { az = 26.565; h = t.y + Math.sin(24.095 * DEG) * dist; dist = Math.max(dist, envType === 'interior' ? 11 : 16); }
    else if (mode === 'trimetric') { az = 58; h = t.y + Math.sin(28 * DEG) * dist; dist = Math.max(dist, envType === 'interior' ? 11 : 16); }
    else if (mode === 'ortho') { az = state.az; h = state.height; }

    if (!ortho) {
      mainVp.camera.fov = Math.max(8, Math.min(115, vFov));
      mainVp.camera.updateProjectionMatrix();
    }

    const cx = t.x + Math.sin(az * DEG) * dist;
    const cz = t.z + Math.cos(az * DEG) * dist;
    mainVp.camera.position.set(cx, h, cz);

    const lookOffsetY = Math.tan(tilt * DEG) * dist;
    const targetPt = new THREE.Vector3(t.x, Math.max(-4, Math.min(12, mode === '3pt' ? t.y + lookOffsetY : (mode === '1pt' || mode === '2pt') ? h + lookOffsetY * 0.1 : t.y)), t.z);
    mainVp.controls.target.copy(targetPt);
    mainVp.camera.lookAt(targetPt);
    mainVp.controls.update();

    // Update UI readouts
    const envLbl = envType === 'interior' ? 'Interior Room' : 'Exterior Street';
    const modeNames = {
      '1pt': '1-Point Perspective', '2pt': '2-Point Perspective', '3pt': '3-Point Perspective',
      iso: 'Isometric (Ortho 35.26°/45°)', dimetric: 'Dimetric (Ortho 24.1°/26.6°)',
      trimetric: 'Trimetric (Ortho 28°/58°)', ortho: 'Orthographic (Parallel)',
    };
    document.getElementById('pv-title').textContent = `${envLbl} — ${modeNames[mode]}`;
    document.getElementById('pv-readout').textContent = ortho
      ? 'Parallel Projection (No Vanishing Points)'
      : `${state.focal}mm · vFOV ${vFov.toFixed(1)}° · hFOV ${hFov.toFixed(1)}°`;
    document.getElementById('pv-fl-v').textContent = `${state.focal} mm`;
    document.getElementById('pv-dist-v').textContent = `${state.dist.toFixed(1)} m`;
    document.getElementById('pv-h-v').textContent = `${state.height.toFixed(1)} m`;
    document.getElementById('pv-az-v').textContent = `${state.az}°`;
    document.getElementById('pv-tilt-v').textContent = `${state.tilt}°`;

    if (cmpVpA && cmpVpB) syncCompareViewports();
  };

  const drawGuides = () => {
    const svg = document.getElementById('pv-guides');
    if (!svg || !mainVp) return;
    const w = svg.clientWidth || 500;
    const h = svg.clientHeight || 360;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const showH = document.getElementById('pv-g-horizon').checked;
    const showVP = document.getElementById('pv-g-vp').checked;
    const showLines = document.getElementById('pv-g-lines').checked;

    if (isOrthoMode(mode)) {
      svg.innerHTML = showH
        ? `<text x="12" y="20" font-size="11" font-weight="600" fill="#4338CA">Orthographic Mode: Parallel lines never meet (no vanishing points)</text>`
        : '';
      return;
    }

    const cam = mainVp.camera;
    const D = 65; // Safely inside camera.far (300)
    const camPos = cam.position;
    const out = [];

    // Horizon line at camera eye height
    const hzL = projectPt(new THREE.Vector3(camPos.x - D, camPos.y, camPos.z - D), cam, w, h);
    const hzR = projectPt(new THREE.Vector3(camPos.x + D, camPos.y, camPos.z - D), cam, w, h);
    const eyeMid = projectPt(new THREE.Vector3(camPos.x, camPos.y, camPos.z - D), cam, w, h);
    const horizonY = eyeMid ? eyeMid.y : h * 0.5;

    if (showH && horizonY > -10 && horizonY < h + 10) {
      out.push(`<line x1="0" y1="${horizonY.toFixed(1)}" x2="${w}" y2="${horizonY.toFixed(1)}" stroke="#6366F1" stroke-width="1.5" stroke-dasharray="6,5" opacity="0.8"/>`);
      out.push(`<text x="10" y="${Math.max(14, horizonY - 6).toFixed(1)}" font-size="10.5" font-weight="700" fill="#4338CA">Eye Level / Horizon Line</text>`);
    }

    // Principal vanishing points along world -Z, -X, +X, +Y/-Y
    const vps = [
      { id: 'VP (-Z)', pt: projectPt(new THREE.Vector3(camPos.x, camPos.y, camPos.z - D), cam, w, h), col: '#DC2626' },
      { id: 'VP (-X)', pt: projectPt(new THREE.Vector3(camPos.x - D, camPos.y, camPos.z), cam, w, h), col: '#059669' },
      { id: 'VP (+X)', pt: projectPt(new THREE.Vector3(camPos.x + D, camPos.y, camPos.z), cam, w, h), col: '#059669' },
    ];
    if (mode === '3pt') {
      vps.push({ id: 'VP (+Y)', pt: projectPt(new THREE.Vector3(camPos.x, camPos.y + D, camPos.z), cam, w, h), col: '#D97706' });
      vps.push({ id: 'VP (-Y)', pt: projectPt(new THREE.Vector3(camPos.x, camPos.y - D, camPos.z), cam, w, h), col: '#D97706' });
    }

    vps.forEach(({ id, pt, col }) => {
      if (!pt) return;
      const inView = pt.x >= -200 && pt.x <= w + 200 && pt.y >= -200 && pt.y <= h + 200;
      if (!inView) return;
      if (showLines && id === 'VP (-Z)') {
        const anchors = [
          [0, h], [w * 0.25, h], [w * 0.75, h], [w, h],
          [0, 0], [w, 0],
        ];
        anchors.forEach(([ax, ay]) => {
          out.push(`<line x1="${ax}" y1="${ay}" x2="${pt.x.toFixed(1)}" y2="${pt.y.toFixed(1)}" stroke="${col}" stroke-width="1" stroke-dasharray="4,5" opacity="0.38"/>`);
        });
      }
      if (showVP && pt.x >= 8 && pt.x <= w - 8 && pt.y >= 8 && pt.y <= h - 8) {
        out.push(`<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="5" fill="${col}" stroke="#FFFFFF" stroke-width="1.8"/>`);
        out.push(`<text x="${(pt.x + 9).toFixed(1)}" y="${(pt.y - 7).toFixed(1)}" font-size="10.5" font-weight="700" fill="${col}" stroke="#FFFFFF" stroke-width="3" paint-order="stroke">${id}</text>`);
      }
    });

    void hzL; void hzR;
    svg.innerHTML = out.join('');
  };

  const presetParams = (k) => {
    const isExt = envType === 'exterior';
    if (k === 'eye') return { focal: 35, dist: isExt ? 11 : 6.2, height: 1.6, az: 0, tilt: 0, label: 'Eye-Level (35mm)' };
    if (k === 'high') return { focal: 35, dist: isExt ? 12 : 6.2, height: isExt ? 7.2 : 3.4, az: 16, tilt: -22, label: 'High Angle' };
    if (k === 'low') return { focal: 28, dist: isExt ? 10 : 5.4, height: 0.5, az: -12, tilt: 16, label: 'Low Angle' };
    if (k === 'wide') return { focal: 18, dist: isExt ? 8.5 : 4.8, height: 1.6, az: 0, tilt: 0, label: 'Wide-Angle (18mm)' };
    if (k === 'tele') return { focal: 135, dist: isExt ? 16 : 9.6, height: 1.65, az: 0, tilt: 0, label: 'Telephoto (135mm)' };
    return { focal: 42, dist: isExt ? 12 : 6.6, height: 2.3, az: 36, tilt: -8, label: 'Three-Quarter View' };
  };

  const buildCompareViewports = () => {
    disposeCompare();
    cmpVpA = addViewport(document.getElementById('pv-vp-cmp-a'), { camPos: [0, 1.6, 5], fov: 38, target: [0, 1.5, -1] });
    cmpVpB = addViewport(document.getElementById('pv-vp-cmp-b'), { camPos: [0, 1.6, 5], fov: 18, target: [0, 1.5, -1] });
    setupLights(cmpVpA.scene);
    setupLights(cmpVpB.scene);
    if (envType === 'interior') {
      cmpVpA.userEnv = buildInteriorRoom(cmpVpA.scene);
      cmpVpB.userEnv = buildInteriorRoom(cmpVpB.scene);
    } else {
      cmpVpA.userEnv = buildExteriorStreet(cmpVpA.scene);
      cmpVpB.userEnv = buildExteriorStreet(cmpVpB.scene);
    }
    syncRagdollsInto(cmpVpA, false);
    syncRagdollsInto(cmpVpB, false);
    syncCompareViewports();
  };

  const syncCompareViewports = () => {
    if (!cmpVpA || !cmpVpB) return;
    const sensor = SENSORS[state.sensor];
    const applyTo = (vp, p) => {
      const t = vp.userEnv ? vp.userEnv.defaultTarget : [0, 1.5, -1];
      vp.camera.fov = Math.max(8, Math.min(115, focalToVFov(p.focal, sensor.h)));
      vp.camera.updateProjectionMatrix();
      vp.camera.position.set(t[0] + Math.sin(p.az * DEG) * p.dist, p.height, t[2] + Math.cos(p.az * DEG) * p.dist);
      vp.controls.target.set(t[0], Math.max(0.2, p.height + Math.tan(p.tilt * DEG) * p.dist * 0.4), t[2]);
      vp.controls.update();
      if (vp.userEnv?.ceiling) vp.userEnv.ceiling.visible = state.ceiling;
    };
    applyTo(cmpVpA, state);
    const pk = document.getElementById('pv-cmp-preset').value;
    const pb = presetParams(pk);
    applyTo(cmpVpB, pb);
    document.getElementById('pv-cmp-lbl-a').textContent = `View A: ${state.focal}mm · ${state.dist.toFixed(1)}m · H ${state.height.toFixed(1)}m`;
    document.getElementById('pv-cmp-lbl-b').textContent = `View B: ${pb.label} · ${pb.focal}mm · ${pb.dist.toFixed(1)}m`;
  };

  const disposeCompare = () => {
    [cmpVpA, cmpVpB].forEach((v) => {
      if (!v) return;
      v.dispose();
      const idx = viewports.indexOf(v);
      if (idx >= 0) viewports.splice(idx, 1);
    });
    cmpVpA = null; cmpVpB = null;
  };

  const syncSliders = () => {
    document.getElementById('pv-fl').value = state.focal;
    document.getElementById('pv-dist').value = state.dist;
    document.getElementById('pv-h').value = state.height;
    document.getElementById('pv-az').value = state.az;
    document.getElementById('pv-tilt').value = state.tilt;
  };

  // Event wiring
  document.getElementById('pv-env-int').addEventListener('click', () => {
    envType = 'interior';
    document.getElementById('pv-env-int').classList.add('active');
    document.getElementById('pv-env-ext').classList.remove('active');
    state = { ...state, dist: 6.2, height: 1.6, az: 0, tilt: 0 };
    selectedFigId = figuresByEnv.interior[0]?.id ?? null;
    syncSliders();
    buildMainViewport();
    refreshRagdollUI();
    if (document.getElementById('pv-compare-chk').checked) buildCompareViewports();
  });
  document.getElementById('pv-env-ext').addEventListener('click', () => {
    envType = 'exterior';
    document.getElementById('pv-env-ext').classList.add('active');
    document.getElementById('pv-env-int').classList.remove('active');
    state = { ...state, dist: 12.0, height: 1.9, az: 0, tilt: 0 };
    selectedFigId = figuresByEnv.exterior[0]?.id ?? null;
    syncSliders();
    buildMainViewport();
    refreshRagdollUI();
    if (document.getElementById('pv-compare-chk').checked) buildCompareViewports();
  });

  stage.querySelectorAll('#pv-modes [data-m]').forEach((b) => b.addEventListener('click', () => {
    stage.querySelectorAll('#pv-modes [data-m]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    const prevOrtho = isOrthoMode(mode);
    mode = b.dataset.m;
    if (mode === '1pt') { state.az = 0; state.tilt = 0; }
    else if (mode === '2pt') { state.az = 32; state.tilt = 0; }
    else if (mode === '3pt') { state.az = 32; state.tilt = 18; }
    syncSliders();
    if (prevOrtho !== isOrthoMode(mode)) buildMainViewport();
    else applyCamera();
  }));

  stage.querySelectorAll('.pv-vp').forEach((b) => b.addEventListener('click', () => {
    const p = presetParams(b.dataset.vp);
    state = { ...state, focal: p.focal, dist: p.dist, height: p.height, az: p.az, tilt: p.tilt };
    if (isOrthoMode(mode)) {
      mode = '1pt';
      stage.querySelectorAll('#pv-modes [data-m]').forEach((x) => x.classList.toggle('active', x.dataset.m === '1pt'));
      syncSliders();
      buildMainViewport();
    } else {
      syncSliders();
      applyCamera();
    }
  }));

  stage.querySelectorAll('.pv-flp').forEach((b) => b.addEventListener('click', () => {
    state.focal = parseInt(b.dataset.f, 10);
    syncSliders();
    applyCamera();
  }));

  document.getElementById('pv-fl').addEventListener('input', (e) => { state.focal = parseInt(e.target.value, 10); applyCamera(); });
  document.getElementById('pv-sensor').addEventListener('change', (e) => { state.sensor = e.target.value; applyCamera(); });
  document.getElementById('pv-dist').addEventListener('input', (e) => { state.dist = parseFloat(e.target.value); applyCamera(); });
  document.getElementById('pv-h').addEventListener('input', (e) => { state.height = parseFloat(e.target.value); applyCamera(); });
  document.getElementById('pv-az').addEventListener('input', (e) => { state.az = parseInt(e.target.value, 10); applyCamera(); });
  document.getElementById('pv-tilt').addEventListener('input', (e) => { state.tilt = parseInt(e.target.value, 10); applyCamera(); });
  document.getElementById('pv-ceiling').addEventListener('change', (e) => {
    state.ceiling = e.target.checked;
    if (activeEnv?.ceiling) activeEnv.ceiling.visible = state.ceiling;
    if (cmpVpA?.userEnv?.ceiling) cmpVpA.userEnv.ceiling.visible = state.ceiling;
    if (cmpVpB?.userEnv?.ceiling) cmpVpB.userEnv.ceiling.visible = state.ceiling;
  });

  document.getElementById('pv-compare-chk').addEventListener('change', (e) => {
    const show = e.target.checked;
    document.getElementById('pv-compare-card').style.display = show ? 'flex' : 'none';
    if (show) buildCompareViewports();
    else disposeCompare();
  });
  document.getElementById('pv-cmp-preset').addEventListener('change', syncCompareViewports);

  // Wire Ragdoll controls
  const addRagdoll = (pose) => {
    const list = curFigures();
    const id = nextFigId++;
    const x = envType === 'interior' ? (Math.random() - 0.5) * 3.0 : (Math.random() > 0.5 ? 2.8 : -2.8);
    const z = envType === 'interior' ? -1.5 + Math.random() * 2.5 : -2 - Math.random() * 10;
    const f = {
      id, name: `Person ${list.length + 1}`, pose,
      height: 1.72, x: +x.toFixed(1), z: +z.toFixed(1), rotY: 0,
      headYaw: 0, headPitch: 0, armSwing: 0, legSwing: 0,
      color: RAGDOLL_COLORS[list.length % RAGDOLL_COLORS.length],
    };
    list.push(f);
    selectedFigId = id;
    refreshRagdollMeshes();
    refreshRagdollUI();
  };
  document.getElementById('rd-add-stand').addEventListener('click', () => addRagdoll('standing'));
  document.getElementById('rd-add-walk').addEventListener('click', () => addRagdoll('walking'));
  document.getElementById('rd-add-sit').addEventListener('click', () => addRagdoll('sitting'));
  document.getElementById('rd-dup').addEventListener('click', () => {
    const list = curFigures();
    const sel = list.find((f) => f.id === selectedFigId);
    if (!sel) return;
    const id = nextFigId++;
    list.push({ ...sel, id, name: `Person ${list.length + 1}`, x: +(sel.x + 0.8).toFixed(1), color: RAGDOLL_COLORS[list.length % RAGDOLL_COLORS.length] });
    selectedFigId = id;
    refreshRagdollMeshes();
    refreshRagdollUI();
  });
  document.getElementById('rd-del').addEventListener('click', () => {
    const list = curFigures();
    if (!list.length) return;
    const idx = list.findIndex((f) => f.id === selectedFigId);
    if (idx >= 0) list.splice(idx, 1);
    selectedFigId = list[0]?.id ?? null;
    refreshRagdollMeshes();
    refreshRagdollUI();
  });
  document.getElementById('rd-scale-ref').addEventListener('change', (e) => {
    showScaleRef = e.target.checked;
    refreshRagdollMeshes();
  });

  stage.querySelectorAll('.rd-pose').forEach((b) => b.addEventListener('click', () => {
    const sel = curFigures().find((f) => f.id === selectedFigId);
    if (!sel) return;
    sel.pose = b.dataset.p;
    const m = figMeshes.get(sel.id);
    if (m) applyRagdollPose(m, sel);
    if (cmpVpA || cmpVpB) refreshRagdollMeshes();
    refreshRagdollUI();
  }));

  const bindFigSlider = (id, key, fmt) => {
    document.getElementById(id).addEventListener('input', (e) => {
      const sel = curFigures().find((f) => f.id === selectedFigId);
      if (!sel) return;
      sel[key] = parseFloat(e.target.value);
      const m = figMeshes.get(sel.id);
      if (m) applyRagdollPose(m, sel);
      if (showScaleRef && mainScaleRef && (key === 'x' || key === 'z')) {
        mainScaleRef.position.set(sel.x + 0.65, 0, sel.z);
      }
      if (cmpVpA || cmpVpB) refreshRagdollMeshes();
      if (fmt) fmt(sel);
    });
  };
  bindFigSlider('rd-h', 'height', (s) => { document.getElementById('rd-h-v').textContent = `${s.height.toFixed(2)} m`; });
  bindFigSlider('rd-x', 'x', (s) => { document.getElementById('rd-pos-v').textContent = `(${s.x.toFixed(1)}, ${s.z.toFixed(1)})`; });
  bindFigSlider('rd-z', 'z', (s) => { document.getElementById('rd-pos-v').textContent = `(${s.x.toFixed(1)}, ${s.z.toFixed(1)})`; });
  bindFigSlider('rd-rot', 'rotY', (s) => { document.getElementById('rd-rot-v').textContent = `${s.rotY}°`; });
  bindFigSlider('rd-hyaw', 'headYaw', (s) => { document.getElementById('rd-hyaw-v').textContent = `${s.headYaw}°`; });
  bindFigSlider('rd-arm', 'armSwing', (s) => { document.getElementById('rd-swing-v').textContent = `${s.armSwing}° / ${s.legSwing || 0}°`; });
  bindFigSlider('rd-leg', 'legSwing', (s) => { document.getElementById('rd-swing-v').textContent = `${s.armSwing || 0}° / ${s.legSwing}°`; });

  buildMainViewport();
  refreshRagdollUI();
}
