/* ShapeLab 3D — Perspective Adjustment Tool: interior/exterior scenes, camera controls and guides */
import * as THREE from 'three';
import { createStage } from './stage.js';
import { disposeObjectTree } from './mini-viewport.js';
import { ENVIRONMENTS } from './environments.js';
import { createPeople } from './perspective-people.js';
import { DEG, SENSORS, AXES, PARALLEL_VIEWS, fovFromFocal, focalFromFov, basis, vanishingPoint, perspectiveType, horizonNdcY, axonometric } from './perspective-math.js';

const AXIS_COL = { x: '#DC2626', y: '#059669', z: '#2563EB' };
const AXIS_NAME = { x: 'width (X)', y: 'vertical (Y)', z: 'depth (Z)' };
const clamp = THREE.MathUtils.clamp;
const wrapYaw = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

export function mountPerspectiveTool(root) {
  const slider = (id, label, min, max, step) => `
    <div class="ctrl-group" data-row="${id}"><div class="ctrl-label"><span>${label}</span><strong id="pa-${id}-v"></strong></div>
    <input type="range" id="pa-${id}" min="${min}" max="${max}" step="${step}" aria-label="${label}" /></div>`;
  const btns = (list, attr) => list.map(([k, l]) => `<button class="soft-btn" data-${attr}="${k}">${l}</button>`).join('');
  root.innerHTML = `
    <div class="lab-header">
      <div><h2>Perspective Adjustment Tool</h2>
        <p>Walk a camera through a room or a street. See where parallel edges meet, and what really changes perspective.</p></div>
      <div class="ctrl-row">${btns([['interior', 'Interior room'], ['exterior', 'Street'], ['block', 'Single block']], 'env')}</div>
    </div>
    <div class="ctrl-row"><span class="ctrl-label">Perspective</span>${btns([['1', 'One-point'], ['2', 'Two-point'], ['3', 'Three-point']], 'pt')}
      <span class="ctrl-label pa-group">Parallel</span>${btns(Object.entries(PARALLEL_VIEWS).map(([k, v]) => [k, v.label]), 'par')}</div>
    <div class="ctrl-row"><span class="ctrl-label">Viewpoints</span>${btns([['eye', 'Eye level'], ['high', 'High angle'], ['low', 'Low angle'], ['wide', 'Wide-angle'], ['tele', 'Telephoto'], ['three', 'Three-quarter'], ['bird', "Bird's-eye"], ['worm', "Worm's-eye"]], 'view')}
      <button class="outline-btn small" id="pa-reset">Reset</button><button class="soft-btn" id="pa-compare">Compare viewpoints</button></div>

    <div class="lab-grid">
      <div class="pa-main">
        <div class="canvas-card">
          <div class="canvas-card-head"><strong id="pa-title"></strong><span>Drag: orbit · Right-drag: look around · Scroll: move in/out</span></div>
          <div class="canvas-box pa-box" id="pa-vp" tabindex="0" aria-label="3D view. Arrow keys walk."><svg class="svg-overlay" id="pa-overlay"></svg></div>
        </div>
        <div class="ctrl-row pa-walk"><span class="ctrl-label">Walk</span>
          <button class="soft-btn" data-walk="0,1">↑ Forward</button><button class="soft-btn" data-walk="0,-1">↓ Back</button>
          <button class="soft-btn" data-walk="-1,0">← Left</button><button class="soft-btn" data-walk="1,0">→ Right</button></div>
        <div class="feedback-banner info" id="pa-explain" aria-live="polite"></div>
      </div>
      <div class="controls-card">
        <div class="pa-plan-wrap"><svg id="pa-plan" viewBox="0 0 200 150" role="img" aria-label="Plan view of the camera"></svg></div>
        <details class="prop-details" open><summary>Camera</summary><div class="prop-details-body">
          ${slider('height', 'Camera height', 0.15, 20, 0.05)}
          ${slider('pitch', 'Tilt (down / up)', -89, 60, 1)}
          ${slider('yaw', 'Direction (turn in place)', -180, 180, 1)}
          ${slider('dist', 'Distance to focus point', 0.8, 70, 0.1)}
        </div></details>
        <details class="prop-details"><summary>Position &amp; orbit</summary><div class="prop-details-body">
          ${slider('px', 'Position X', -30, 30, 0.1)}
          ${slider('pz', 'Position Z', -40, 60, 0.1)}
          ${slider('orbit', 'Rotate around focus point', -180, 180, 1)}
        </div></details>
        <details class="prop-details" open><summary>Lens &amp; perspective</summary><div class="prop-details-body">
          ${slider('focal', 'Focal length', 10, 200, 1)}
          ${slider('fov', 'Field of view (vertical)', 7, 100, 0.5)}
          ${slider('strength', 'Perspective strength', 0, 100, 1)}
          <select id="pa-sensor" class="select-input" aria-label="Sensor size">${Object.entries(SENSORS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}</select>
          <p class="mini-hint" id="pa-lens-note"></p>
        </div></details>
        <details class="prop-details"><summary>Visual guides</summary><div class="prop-details-body pa-toggles">
          ${[['horizon', 'Horizon line', true], ['vps', 'Vanishing points', true], ['lines', 'Perspective guide lines', false], ['eye', 'Eye level in 3D', false], ['ground', 'Ground plane grid', false], ['dir', 'Viewing direction', false], ['fit', 'Zoom out to find vanishing points', false]]
            .map(([k, l, on]) => `<label class="toggle-item"><input type="checkbox" id="pa-g-${k}" ${on ? 'checked' : ''} /> ${l}</label>`).join('')}
        </div></details>
        <div class="info-list" id="pa-info"><p class="mini-hint">Click an object in the view to measure it.</p></div>
      </div>
    </div>
    <div class="pa-compare" id="pa-compare-wrap" hidden></div>
    <div class="canvas-card pp-card" id="pa-people"></div>
    <details class="prop-details"><summary>Perspective vs parallel (orthographic) projection</summary><div class="prop-details-body av-sources">
      <p><strong>Perspective projection:</strong> all sight lines meet at the eye. Things twice as far look half as big, and parallel edges that lead away from you meet at a vanishing point.</p>
      <p><strong>Parallel projection:</strong> sight lines are parallel. Size does not change with distance, so there is no horizon or vanishing point. Orthographic views look straight at a face; isometric, dimetric and trimetric are tilted parallel views that differ in how much each axis is shortened.</p>
      <p><strong>Focal length</strong> alone only crops or widens the picture. <strong>Camera distance</strong> is what changes perspective. The <strong>perspective strength</strong> slider moves the camera and changes the lens together, so the focus point stays the same size while the depth effect grows or shrinks.</p>
    </div></details>
  `;
  const $ = (id) => root.querySelector(`#${id}`);
  const svg = $('pa-overlay');

  const cam = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, dist: 5, focal: 24, sensor: 'ff', parallel: null };
  let envKey = 'interior', env = null, selected = null, selBox = null, comparing = false;

  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;inset:0;';
  $('pa-vp').insertBefore(host, svg);

  const stage = createStage(host, { onRender: () => draw() });
  stage.controls.enabled = false;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 600);
  stage.scene.add(new THREE.HemisphereLight(0xffffff, 0x94A3B8, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(5, 12, 8);
  stage.scene.add(sun);
  const helpers = new THREE.Group();
  stage.scene.add(helpers);

  const people = createPeople($('pa-people'), {
    onChange: () => { clearSelection(); updateInfo(); stage.invalidate(); if (comparing) scheduleCompare(); },
  });
  /* The room and block follow the app's light or dark theme; the street keeps its sky. */
  const background = () => stage.scene.background = new THREE.Color(
    envKey === 'exterior' ? 0xDBEAFE : document.documentElement.dataset.theme === 'dark' ? 0x0F172A : 0xF8FAFC);
  const themeWatch = new MutationObserver(() => { background(); stage.invalidate(); if (comparing) scheduleCompare(); });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const vfov = () => fovFromFocal(cam.focal, SENSORS[cam.sensor].h);
  const forward = () => new THREE.Vector3(...basis(cam.yaw, cam.pitch).forward);
  const focus = () => cam.pos.clone().addScaledVector(forward(), cam.dist);
  const aimAt = (target, yaw, pitch, dist) => {
    cam.yaw = wrapYaw(yaw); cam.pitch = clamp(pitch, -89, 60); cam.dist = dist;
    cam.pos.copy(target).addScaledVector(forward(), -dist);
  };

  /* Place any camera object so that it matches a camera state. */
  const pose = (state, aspect, zoom = 1) => {
    const b = basis(state.yaw, state.pitch);
    const f = new THREE.Vector3(...b.forward);
    const fv = fovFromFocal(state.focal, SENSORS[state.sensor].h);
    let camera;
    if (state.parallel) {
      const h = 2 * state.dist * Math.tan((fv * DEG) / 2);
      camera = ortho;
      Object.assign(ortho, { left: (-h * aspect) / 2, right: (h * aspect) / 2, top: h / 2, bottom: -h / 2 });
      camera.position.copy(state.pos).addScaledVector(f, state.dist - 150);
      camera.near = 0.1; camera.far = 600;
    } else {
      camera = stage.camera;
      camera.fov = fv; camera.aspect = aspect;
      camera.position.copy(state.pos);
    }
    camera.zoom = zoom;
    camera.up.set(...b.up);
    camera.lookAt(camera.position.clone().add(f));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Hide a room wall (with its door/windows) when looking at it from outside.
    for (const w of env.walls) {
      const toEye = state.parallel ? f.clone().negate() : state.pos.clone().sub(w.point);
      w.group.visible = toEye.dot(w.normal) > 0.001;
    }
    return camera;
  };

  const project = (camera, p, w, h) => {
    const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
    if (v.z > -camera.near && camera.isPerspectiveCamera) return null;
    v.applyMatrix4(camera.projectionMatrix);
    return { x: (v.x + 1) * 0.5 * w, y: (1 - v.y) * 0.5 * h };
  };

  const buildHelpers = () => {
    disposeObjectTree(helpers); helpers.clear();
    const { min, max } = env.bounds;
    if ($('pa-g-ground').checked) {
      const size = envKey === 'exterior' ? 80 : 20;
      const grid = new THREE.GridHelper(size, size, 0x6366F1, 0x6366F1);
      grid.material.transparent = true; grid.material.opacity = 0.45; grid.position.y = 0.02;
      helpers.add(grid);
    }
    if ($('pa-g-eye').checked) {
      const i = 0.02, y = cam.pos.y;
      const pts = [[min.x + i, min.z + i], [max.x - i, min.z + i], [max.x - i, max.z - i], [min.x + i, max.z - i], [min.x + i, min.z + i]]
        .map(([x, z]) => new THREE.Vector3(x, y, z));
      helpers.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xDB2777, depthTest: false })));
    }
  };

  const overlaySVG = (camera, w, h) => {
    const parts = [];
    const label = (x, y, text, col, anchor = 'start') => parts.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${col}" text-anchor="${anchor}" class="pa-lbl">${text}</text>`);
    const persp = !cam.parallel;
    if ($('pa-g-fit').checked) {
      const s = camera.zoom;
      parts.push(`<rect x="${(w * (1 - s)) / 2}" y="${(h * (1 - s)) / 2}" width="${w * s}" height="${h * s}" fill="none" stroke="#0F172A" stroke-width="1.5"/>`);
      label((w * (1 - s)) / 2 + 4, (h * (1 - s)) / 2 - 5, 'What the camera actually captures', '#0F172A');
    }
    const toPx = (n) => ({ x: (n.x * camera.zoom + 1) * 0.5 * w, y: (1 - n.y * camera.zoom) * 0.5 * h });
    const aspect = w / h;
    const vps = {};
    if (persp) for (const [k, d] of Object.entries(AXES)) {
      const n = vanishingPoint(d, cam.yaw, cam.pitch, vfov(), aspect);
      if (n) vps[k] = toPx(n);
    }
    if ($('pa-g-horizon').checked && persp) {
      const y = toPx({ x: 0, y: horizonNdcY(cam.pitch, vfov()) }).y;
      if (y >= 0 && y <= h) {
        parts.push(`<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="#6366F1" stroke-width="1.6" stroke-dasharray="7 5"/>`);
        label(8, y - 6, 'Horizon = eye level', '#4338CA');
      } else label(8, y < 0 ? 14 : h - 8, `Horizon is ${y < 0 ? 'above' : 'below'} the frame`, '#4338CA');
    }
    if ($('pa-g-lines').checked) {
      for (const [k, d] of Object.entries(AXES)) {
        for (const b of env.guideBoxes) {
          for (let i = 0; i < 8; i++) {
            const c = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
            const p = project(camera, c, w, h);
            if (!p) continue;
            let q = vps[k];
            if (!q) { // parallel on screen: extend a short piece along the axis
              const dv = new THREE.Vector3(...d);
              const p2 = project(camera, c.clone().addScaledVector(dv, 0.05), w, h);
              if (!p2) continue;
              const len = Math.hypot(p2.x - p.x, p2.y - p.y) || 1;
              q = { x: p.x + ((p2.x - p.x) / len) * 70, y: p.y + ((p2.y - p.y) / len) * 70 };
            }
            parts.push(`<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" stroke="${AXIS_COL[k]}" stroke-width=".8" opacity=".55"/>`);
          }
        }
      }
    }
    if ($('pa-g-vps').checked) {
      for (const [k, p] of Object.entries(vps)) {
        const inside = p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
        if (inside) {
          parts.push(`<circle cx="${p.x}" cy="${p.y}" r="6" fill="${AXIS_COL[k]}" stroke="#fff" stroke-width="2" data-vp="${k}"/>`);
          label(clamp(p.x + 9, 4, w - 90), clamp(p.y + 18, 14, h - 6), `VP ${k.toUpperCase()}`, AXIS_COL[k]);
        } else {
          const dx = p.x - w / 2, dy = p.y - h / 2;
          const t = Math.min((w / 2 - 14) / Math.abs(dx || 1e-9), (h / 2 - 14) / Math.abs(dy || 1e-9));
          const x = w / 2 + dx * t, y = h / 2 + dy * t;
          const ang = Math.atan2(dy, dx) / DEG;
          parts.push(`<path d="M10 0 L-5 -7 L-5 7 Z" fill="${AXIS_COL[k]}" transform="translate(${x} ${y}) rotate(${ang})"/>`);
          const far = Math.hypot(dx, dy) / w;
          label(clamp(x, 62, w - 62), clamp(y + (y < h / 2 ? 20 : -12), 14, h - 6), `VP ${k.toUpperCase()} ${far > 20 ? 'very far' : `${far.toFixed(1)} frames away`}`, AXIS_COL[k], 'middle');
        }
      }
    }
    if ($('pa-g-dir').checked) {
      parts.push(`<path d="M${w / 2 - 12} ${h / 2}h24M${w / 2} ${h / 2 - 12}v24" stroke="#0F172A" stroke-width="1.5"/>`);
      label(w / 2 + 14, h / 2 - 8, `heading ${Math.round(cam.yaw)}°, tilt ${Math.round(cam.pitch)}°`, '#0F172A');
    }
    return parts.join('');
  };

  const planSVG = () => {
    const { min, max } = env.bounds;
    const f = focus();
    const xs = [min.x, max.x, cam.pos.x, f.x], zs = [min.z, max.z, cam.pos.z, f.z];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const s = Math.min(180 / (x1 - x0 || 1), 130 / (z1 - z0 || 1));
    const X = (x) => 100 + (x - (x0 + x1) / 2) * s, Z = (z) => 75 + (z - (z0 + z1) / 2) * s;
    const hfov = 2 * Math.atan(Math.tan((vfov() * DEG) / 2) * (stage.size().w / stage.size().h));
    const L = Math.max(cam.dist, 3) * s;
    const ray = (off) => `${X(cam.pos.x) + Math.sin(cam.yaw * DEG + off) * L},${Z(cam.pos.z) - Math.cos(cam.yaw * DEG + off) * L}`;
    const boxes = env.guideBoxes.map((b) => `<rect x="${X(b.min.x)}" y="${Z(b.min.z)}" width="${(b.max.x - b.min.x) * s}" height="${(b.max.z - b.min.z) * s}" fill="#EEF2FF" stroke="#94A3B8"/>`).join('');
    const cone = cam.parallel ? `<line x1="${X(cam.pos.x)}" y1="${Z(cam.pos.z)}" x2="${X(f.x)}" y2="${Z(f.z)}" stroke="#6366F1" stroke-width="2"/>`
      : `<polygon points="${X(cam.pos.x)},${Z(cam.pos.z)} ${ray(-hfov / 2)} ${ray(hfov / 2)}" fill="#6366F1" opacity=".22"/>`;
    return `${boxes}${cone}<circle cx="${X(cam.pos.x)}" cy="${Z(cam.pos.z)}" r="4.5" fill="#4F46E5"/><circle cx="${X(f.x)}" cy="${Z(f.z)}" r="3" fill="none" stroke="#4F46E5"/>
      <text x="4" y="10" font-size="8" fill="#64748B">Plan view</text>`;
  };

  function draw() {
    const { w, h } = stage.size();
    buildHelpers();
    const camera = pose(cam, w / h, $('pa-g-fit').checked ? 0.4 : 1);
    stage.renderer.render(stage.scene, camera);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = overlaySVG(camera, w, h);
    $('pa-plan').innerHTML = planSVG();
  }

  const explain = () => {
    if (cam.parallel) {
      const a = axonometric(cam.yaw, cam.pitch);
      $('pa-title').textContent = `Parallel projection: ${a.name}`;
      $('pa-explain').innerHTML = `No vanishing points: parallel edges stay parallel. A 1 m edge appears as <strong>X ${a.x.toFixed(3)}</strong>, <strong>Y ${a.y.toFixed(3)}</strong>, <strong>Z ${a.z.toFixed(3)}</strong> of its true length.`;
      return;
    }
    const n = perspectiveType(cam.yaw, cam.pitch);
    const name = ['', 'One-point', 'Two-point', 'Three-point'][n];
    const conv = Object.keys(AXES).filter((k) => vanishingPoint(AXES[k], cam.yaw, cam.pitch, 50, 1));
    const par = Object.keys(AXES).filter((k) => !conv.includes(k));
    $('pa-title').textContent = `${env.name}: ${name} perspective`;
    $('pa-explain').innerHTML = `<strong>${name}:</strong> ${conv.map((k) => AXIS_NAME[k]).join(' and ')} edges converge.`
      + (par.length ? ` ${par.map((k) => AXIS_NAME[k]).join(' and ')} edges stay parallel because they are parallel to the picture plane.` : ' No set of edges is parallel to the picture plane.');
  };

  const sync = () => {
    // A real camera cannot go under the floor (worm's-eye views and orbit drags would otherwise).
    if (!cam.parallel) cam.pos.y = Math.max(cam.pos.y, 0.15);
    const fv = vfov();
    const vals = {
      height: [cam.pos.y, `${cam.pos.y.toFixed(2)} m`], pitch: [cam.pitch, `${Math.round(cam.pitch)}°`],
      yaw: [cam.yaw, `${Math.round(cam.yaw)}°`], orbit: [cam.yaw, `${Math.round(cam.yaw)}°`], dist: [cam.dist, `${cam.dist.toFixed(1)} m`],
      px: [cam.pos.x, `${cam.pos.x.toFixed(1)} m`], pz: [cam.pos.z, `${cam.pos.z.toFixed(1)} m`],
      focal: [cam.focal, `${Math.round(cam.focal)} mm`], fov: [fv, `${fv.toFixed(1)}°`],
      strength: [((fv - 7) / 83) * 100, cam.parallel ? '0 (parallel)' : `${Math.round(clamp(((fv - 7) / 83) * 100, 0, 100))}`],
    };
    for (const [k, [v, t]] of Object.entries(vals)) {
      if (document.activeElement !== $(`pa-${k}`)) $(`pa-${k}`).value = v;
      $(`pa-${k}-v`).textContent = t;
    }
    for (const k of ['fov', 'strength']) $(`pa-${k}`).disabled = !!cam.parallel;
    $('pa-lens-note').textContent = cam.parallel
      ? 'Parallel projection has no field of view. Focal length here only changes how much fits in the frame.'
      : 'Focal length and field of view are two ways of saying the same thing for one sensor. Perspective strength moves the camera too.';
    root.querySelectorAll('[data-pt]').forEach((b) => b.classList.toggle('active', !cam.parallel && +b.dataset.pt === perspectiveType(cam.yaw, cam.pitch)));
    root.querySelectorAll('[data-par]').forEach((b) => b.classList.toggle('active', cam.parallel === b.dataset.par));
    root.querySelectorAll('[data-env]').forEach((b) => b.classList.toggle('active', b.dataset.env === envKey));
    explain();
    updateInfo();
    stage.invalidate();
    if (comparing) scheduleCompare();
  };

  /* ---------- Viewpoints ---------- */
  const viewState = (key) => {
    const home = env.home;
    const s = { pos: new THREE.Vector3(...home.pos), yaw: 0, pitch: 0, dist: home.dist, focal: home.focal, sensor: cam.sensor, parallel: null };
    const aim = (target, yaw, pitch, dist) => {
      s.yaw = yaw; s.pitch = pitch; s.dist = dist;
      s.pos.copy(target).addScaledVector(new THREE.Vector3(...basis(yaw, pitch).forward), -dist);
    };
    const room = envKey === 'interior', block = envKey === 'block';
    const at = s.pos.clone().add(new THREE.Vector3(0, 0, -home.dist));
    const scale = (f) => f * (SENSORS[cam.sensor].h / 24); // same framing on smaller sensors
    s.focal = scale(home.focal);
    const sameSize = (focal) => { // keep the focus point the same size in the frame
      const d = home.dist * (focal / home.focal);
      s.focal = scale(focal); aim(at, 0, 0, d);
    };
    if (key === 'high') aim(env.anchor, 0, room ? -24 : -32, room ? 6 : block ? 7 : 30);
    else if (key === 'low') aim(new THREE.Vector3(env.anchor.x, block ? 1.4 : env.anchor.y, env.anchor.z), 0, room ? 9 : 14, room ? 5.5 : block ? 5.5 : 20);
    else if (key === 'wide') sameSize(room ? 14 : 18);
    else if (key === 'tele') sameSize(room ? 85 : 100);
    else if (key === 'three') aim(env.anchor, -38, -18, room ? 7 : block ? 7 : 34);
    else if (key === 'bird') aim(env.anchor, -20, -72, room ? 11 : block ? 9 : 55);
    else if (key === 'worm') aim(new THREE.Vector3(env.anchor.x, block ? 1.8 : room ? 2 : 7, env.anchor.z), -30, room ? 24 : 34, room ? 4 : block ? 3.8 : 16);
    return s;
  };
  const load = (s) => { Object.assign(cam, s, { pos: s.pos.clone() }); sync(); };

  const perspectivePoints = (n) => {
    const room = envKey === 'interior', block = envKey === 'block';
    cam.parallel = null;
    cam.focal = env.home.focal * (SENSORS[cam.sensor].h / 24);
    if (n === 1) return load(viewState('eye'));
    const eyeTarget = new THREE.Vector3(env.anchor.x, block ? 1.5 : 1.6, env.anchor.z);
    if (n === 2) aimAt(eyeTarget, -35, 0, room ? 4.6 : block ? 6.5 : 24);
    else aimAt(env.anchor, -35, room ? -22 : -30, room ? 6.5 : block ? 7 : 32);
    sync();
  };

  const parallelView = (key) => {
    const v = PARALLEL_VIEWS[key];
    const height = { interior: 8, exterior: 34, block: 6 }[envKey];
    cam.parallel = key;
    cam.yaw = v.yaw; cam.pitch = v.pitch;
    cam.focal = 50 * (SENSORS[cam.sensor].h / 24);
    cam.dist = height / (2 * Math.tan((vfov() * DEG) / 2));
    cam.pos.copy(env.anchor).addScaledVector(forward(), -cam.dist);
    sync();
  };

  const setEnv = (key) => {
    if (env) { stage.scene.remove(env.group); disposeObjectTree(env.group); }
    clearSelection();
    envKey = key;
    env = ENVIRONMENTS[key]();
    stage.scene.add(env.group);
    background();
    people.attach(env, key);
    load(viewState('eye'));
  };

  /* ---------- Selection & measurements ---------- */
  function clearSelection() {
    if (selBox) { stage.scene.remove(selBox); selBox.geometry.dispose(); selBox.material.dispose(); selBox = null; }
    selected = null;
  }
  function updateInfo() {
    if (!selected) { $('pa-info').innerHTML = '<p class="mini-hint">Click an object in the view to measure it.</p>'; return; }
    const box = new THREE.Box3().setFromObject(selected);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const depth = c.clone().sub(cam.pos).dot(forward());
    const frameH = 2 * (cam.parallel ? cam.dist : Math.max(depth, 0.01)) * Math.tan((vfov() * DEG) / 2);
    const row = (k, v) => `<div class="info-kv"><span>${k}</span><strong>${v}</strong></div>`;
    $('pa-info').innerHTML = row('Selected', selected.userData.name)
      + row('Real size W × H × D', `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`)
      + row('Distance from camera', `${c.distanceTo(cam.pos).toFixed(1)} m`)
      + row('Apparent height', !cam.parallel && depth <= 0 ? 'behind camera' : `≈ ${Math.round((size.y / frameH) * 100)}% of frame`);
  }

  const ray = new THREE.Raycaster();
  const pick = (e) => {
    const r = stage.renderer.domElement.getBoundingClientRect();
    const camera = pose(cam, r.width / r.height, $('pa-g-fit').checked ? 0.4 : 1);
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const hit = ray.intersectObject(env.group, true).find((i) => shown(i.object) && !i.object.isLine);
    clearSelection();
    for (let o = hit?.object; o && o !== env.group; o = o.parent) {
      if (env.selectables.includes(o)) { selected = o; break; }
    }
    if (selected?.userData.ragdollId !== undefined) people.select(selected.userData.ragdollId);
    if (selected) {
      selBox = new THREE.Box3Helper(new THREE.Box3().setFromObject(selected), 0xF59E0B);
      stage.scene.add(selBox);
    }
    updateInfo();
    stage.invalidate();
  };

  /* ---------- Pointer / keyboard navigation ---------- */
  const dom = stage.renderer.domElement;
  let drag = null;
  dom.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, look: e.button === 2 || e.shiftKey };
    dom.setPointerCapture(e.pointerId);
    $('pa-vp').focus({ preventScroll: true });
  });
  dom.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.look) { cam.yaw = wrapYaw(cam.yaw - dx * 0.25); cam.pitch = clamp(cam.pitch + dy * 0.25, -89, 60); }
    else aimAt(focus(), cam.yaw - dx * 0.35, cam.pitch - dy * 0.25, cam.dist);
    sync();
  });
  dom.addEventListener('pointerup', (e) => {
    if (drag && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) pick(e);
    drag = null;
  });
  dom.addEventListener('pointercancel', () => { drag = null; });
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  const setDistance = (d) => aimAt(focus(), cam.yaw, cam.pitch, clamp(d, 0.8, 200));
  dom.addEventListener('wheel', (e) => { e.preventDefault(); setDistance(cam.dist * (e.deltaY > 0 ? 1.08 : 1 / 1.08)); sync(); }, { passive: false });
  const walk = (side, fwd) => {
    const b = basis(cam.yaw, 0);
    const step = envKey === 'exterior' ? 1 : 0.35;
    cam.pos.addScaledVector(new THREE.Vector3(...b.forward), fwd * step).addScaledVector(new THREE.Vector3(...b.right), side * step);
    sync();
  };
  $('pa-vp').addEventListener('keydown', (e) => {
    const m = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (m) { e.preventDefault(); walk(...m); }
  });
  root.querySelectorAll('[data-walk]').forEach((b) => b.addEventListener('click', () => walk(...b.dataset.walk.split(',').map(Number))));

  /* ---------- Controls ---------- */
  const on = (id, fn) => $(`pa-${id}`).addEventListener('input', (e) => { fn(+e.target.value); sync(); });
  on('height', (v) => { cam.pos.y = v; });
  on('pitch', (v) => { cam.pitch = v; });
  on('yaw', (v) => { cam.yaw = v; });
  on('orbit', (v) => aimAt(focus(), v, cam.pitch, cam.dist));
  on('dist', setDistance);
  on('px', (v) => { cam.pos.x = v; });
  on('pz', (v) => { cam.pos.z = v; });
  // Lens only: the camera does not move. In parallel mode it rescales the frame.
  const setFocal = (f) => {
    if (cam.parallel) {
      const target = focus(), d = (cam.dist * cam.focal) / f;
      cam.focal = f; aimAt(target, cam.yaw, cam.pitch, d);
    } else cam.focal = f;
  };
  on('focal', setFocal);
  on('fov', (v) => { cam.focal = focalFromFov(v, SENSORS[cam.sensor].h); });
  on('strength', (v) => { // dolly-zoom: lens and distance together, focus frame unchanged
    const target = focus(), frame = cam.dist * Math.tan((vfov() * DEG) / 2);
    const next = 7 + (v / 100) * 83;
    cam.focal = focalFromFov(next, SENSORS[cam.sensor].h);
    aimAt(target, cam.yaw, cam.pitch, frame / Math.tan((next * DEG) / 2));
  });
  $('pa-sensor').addEventListener('change', (e) => { cam.sensor = e.target.value; sync(); });
  ['horizon', 'vps', 'lines', 'eye', 'ground', 'dir', 'fit'].forEach((k) => $(`pa-g-${k}`).addEventListener('change', () => stage.invalidate()));
  root.querySelectorAll('[data-env]').forEach((b) => b.addEventListener('click', () => setEnv(b.dataset.env)));
  root.querySelectorAll('[data-pt]').forEach((b) => b.addEventListener('click', () => perspectivePoints(+b.dataset.pt)));
  root.querySelectorAll('[data-par]').forEach((b) => b.addEventListener('click', () => parallelView(b.dataset.par)));
  root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => load(viewState(b.dataset.view))));
  $('pa-reset').addEventListener('click', () => { clearSelection(); cam.sensor = 'ff'; $('pa-sensor').value = 'ff'; load(viewState('eye')); });

  /* ---------- Side-by-side comparison (snapshots from the same renderer, no extra 3D contexts) ---------- */
  const COMPARE = [['mine', 'Your camera'], ['eye', 'Eye level'], ['high', 'High angle'], ['low', 'Low angle'], ['wide', 'Wide-angle'], ['tele', 'Telephoto'], ['three', 'Three-quarter']];
  let compareRaf = 0;
  function renderCompare() {
    compareRaf = 0;
    const { w, h } = stage.size();
    const tw = 360, th = Math.round((tw * h) / w);
    stage.renderer.setSize(tw, th, false);
    for (const [k] of COMPARE) {
      const s = k === 'mine' ? cam : viewState(k);
      const camera = pose(s, tw / th);
      stage.renderer.render(stage.scene, camera);
      const canvas = root.querySelector(`[data-cmp="${k}"] canvas`);
      canvas.width = stage.renderer.domElement.width; canvas.height = stage.renderer.domElement.height;
      canvas.getContext('2d').drawImage(stage.renderer.domElement, 0, 0);
      root.querySelector(`[data-cmp="${k}"] span`).textContent = `${Math.round(s.focal)} mm · ${s.dist.toFixed(1)} m · tilt ${Math.round(s.pitch)}°`;
    }
    stage.renderer.setSize(w, h, false);
    stage.renderNow();
  }
  function scheduleCompare() { if (!compareRaf) compareRaf = requestAnimationFrame(renderCompare); }
  $('pa-compare').addEventListener('click', (e) => {
    comparing = !comparing;
    e.target.classList.toggle('active', comparing);
    const wrap = $('pa-compare-wrap');
    wrap.hidden = !comparing;
    wrap.innerHTML = comparing ? COMPARE.map(([k, l]) => `<button class="canvas-card pa-thumb" data-cmp="${k}" title="Use this view"><strong>${l}</strong><canvas></canvas><span></span></button>`).join('') : '';
    if (comparing) {
      wrap.querySelectorAll('[data-cmp]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.cmp !== 'mine') load(viewState(b.dataset.cmp)); }));
      scheduleCompare();
    }
  });

  stage.onResize = () => { if (comparing) scheduleCompare(); };
  setEnv('interior');

  return {
    dispose() { themeWatch.disconnect(); cancelAnimationFrame(compareRaf); clearSelection(); stage.dispose(); },
    _debug: { cam, stage, get env() { return env; } },
  };
}
