/* ShapeLab 3D — Animal Vision Simulator: the world as covered by each animal's eyes */
import * as THREE from 'three';
import { createStage, textSprite } from './stage.js';
import { disposeObjectTree } from './mini-viewport.js';
import { ANIMALS, COLOURS, classify, fieldRegions, wrap180 } from './animal-data.js';

const DEG = Math.PI / 180;
const LABEL = { left: 'Left eye only', right: 'Right eye only', both: 'Both eyes', blind: 'Blind' };
/* Head frame: azimuth 0 = -Z, positive = to the right (+X). */
const dirFromAz = (az) => new THREE.Vector3(Math.sin(az * DEG), 0, -Math.cos(az * DEG));

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}

function tree() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 10), mat(0x92400E), 0, 0.6, 0));
  g.add(mesh(new THREE.ConeGeometry(0.9, 1.9, 12), mat(0x15803D), 0, 2.0, 0));
  return g;
}
function house() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.8, 1.3, 1.4), mat(0xFDE68A), 0, 0.65, 0));
  const roof = mesh(new THREE.ConeGeometry(1.45, 0.9, 4), mat(0xB91C1C), 0, 1.75, 0);
  roof.rotation.y = Math.PI / 4;
  g.add(roof, mesh(new THREE.BoxGeometry(0.4, 0.7, 0.06), mat(0x78350F), 0, 0.35, 0.72));
  return g;
}
function person() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CapsuleGeometry(0.22, 0.8, 4, 10), mat(0x7C3AED), 0, 0.75, 0));
  g.add(mesh(new THREE.SphereGeometry(0.2, 14, 12), mat(0xFBCFE8), 0, 1.55, 0));
  return g;
}
function ball(color) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.42, 20, 16), mat(color), 0, 0.42, 0));
  return g;
}
function crate(color) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat(color), 0, 0.45, 0));
  return g;
}
function rock() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.DodecahedronGeometry(0.55), mat(0x78716C, { flatShading: true }), 0, 0.4, 0));
  return g;
}
function weed() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const s = mesh(new THREE.ConeGeometry(0.12, 1.4 + i * 0.3, 7), mat(0x047857), (i - 1.5) * 0.22, 0.7 + i * 0.15, (i % 2) * 0.2);
    g.add(s);
  }
  return g;
}
function smallFish() {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.34, 14, 12), mat(0xF97316), 0, 0.9, 0);
  body.scale.set(1.6, 0.8, 0.6);
  const tail = mesh(new THREE.ConeGeometry(0.24, 0.4, 4), mat(0xEA580C), -0.7, 0.9, 0);
  tail.rotation.z = -Math.PI / 2;
  g.add(body, tail);
  return g;
}

/* [name, azimuth, distance, builder] — spread all round so every region has something in it. */
const LAND = [
  ['Red ball', 0, 4.2, () => ball(0xDC2626)], ['Tree A', 28, 6.5, tree], ['Person', 52, 4.6, person],
  ['House', 85, 7.2, house], ['Blue crate', 110, 4.4, () => crate(0x0EA5E9)], ['Tree B', 138, 6.0, tree],
  ['Yellow ball', 165, 4.0, () => ball(0xEAB308)], ['Rock', 180, 6.4, rock], ['Pink crate', -155, 4.8, () => crate(0xEC4899)],
  ['Tree C', -125, 6.8, tree], ['Person B', -95, 4.3, person], ['House B', -70, 7.6, house],
  ['Teal ball', -45, 4.4, () => ball(0x0D9488)], ['Tree D', -20, 7.0, tree],
];
const WATER = [
  ['Orange fish', 0, 3.6, smallFish], ['Weed A', 28, 5.5, weed], ['Fish B', 55, 4.4, smallFish], ['Rock A', 85, 5.8, rock],
  ['Weed B', 110, 4.2, weed], ['Fish C', 140, 5.0, smallFish], ['Yellow ball', 165, 4.0, () => ball(0xEAB308)],
  ['Rock B', 180, 6.2, rock], ['Weed C', -150, 4.6, weed], ['Fish D', -120, 5.2, smallFish], ['Rock C', -92, 4.0, rock],
  ['Weed D', -65, 6.0, weed], ['Fish E', -40, 4.6, smallFish], ['Weed E', -18, 6.4, weed],
];

function buildWorld(underwater) {
  const world = new THREE.Group();
  const ground = mesh(new THREE.CircleGeometry(22, 64), mat(underwater ? 0xD6C79B : 0xBBD9A0));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  world.add(ground);
  const objects = (underwater ? WATER : LAND).map(([name, az, dist, build]) => {
    const g = build();
    g.position.copy(dirFromAz(az)).multiplyScalar(dist);
    g.lookAt(0, 0, 0);
    world.add(g);
    return { name, az, dist, group: g };
  });
  // Distant ring of posts so head movement reads clearly in the first-person strip.
  const postGeo = new THREE.BoxGeometry(0.12, 1.1, 0.12);
  const postMat = mat(underwater ? 0x64748B : 0xA16207);
  for (let a = 0; a < 360; a += 10) world.add(mesh(postGeo, postMat, ...dirFromAz(a).multiplyScalar(11).setY(0.55).toArray()));
  for (const [text, az] of [['FRONT', 0], ['RIGHT', 90], ['BEHIND', 180], ['LEFT', -90]]) {
    const s = textSprite(text, { height: 0.9 });
    s.position.copy(dirFromAz(az)).multiplyScalar(10.4).setY(2.2);
    world.add(s);
  }
  return world;
}

function sector(r0, r1, fromAz, toAz, color, y, opacity) {
  const steps = Math.max(2, Math.ceil((toAz - fromAz) / 4));
  const verts = [];
  for (let i = 0; i < steps; i++) {
    const a = dirFromAz(fromAz + ((toAz - fromAz) * i) / steps);
    const b = dirFromAz(fromAz + ((toAz - fromAz) * (i + 1)) / steps);
    const p = [a.clone().multiplyScalar(r0), a.clone().multiplyScalar(r1), b.clone().multiplyScalar(r1), b.clone().multiplyScalar(r0)];
    for (const k of [0, 1, 2, 0, 2, 3]) verts.push(p[k].x, y, p[k].z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
}

/* Splits the circle into contiguous same-class arcs, as [from, to, class]. */
export function arcs(values, eyes) {
  const r = fieldRegions(values);
  const cuts = [...new Set([-180, 180, ...r.left, ...r.right].map((v) => THREE.MathUtils.clamp(v, -180, 180)))].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, i) => [from, cuts[i + 1], classify((from + cuts[i + 1]) / 2, values, eyes)]);
}

/* ---------- First-person strip: cube map unrolled into a 360° cylindrical panorama ---------- */
const PANO_FRAG = `
  uniform samplerCube uMap;
  uniform float uHalfT, uHalfB, uYaw, uPitch, uTanV, uEyeH, uNear, uTint, uLeft, uRight;
  uniform vec3 cLeft, cRight, cBoth;
  varying vec2 vUv;
  void main() {
    float az = (vUv.x - 0.5) * 6.28318530718;
    float deg = degrees(az);
    vec3 d = vec3(sin(az), (vUv.y - 0.5) * 2.0 * uTanV, -cos(az));
    float cp = cos(uPitch), sp = sin(uPitch);
    d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
    float cy = cos(uYaw), sy = sin(uYaw);
    vec3 w = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
    vec3 col = textureCube(uMap, w).rgb;
    bool L = uLeft > 0.5 && deg >= -uHalfT && deg <= uHalfB;
    bool R = uRight > 0.5 && deg >= -uHalfB && deg <= uHalfT;
    if (uNear > 0.0 && w.y < 0.0 && abs(deg) < 30.0) {
      float ground = uEyeH * length(w.xz) / -w.y;
      if (ground < uNear) { L = false; R = false; }
    }
    float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
    if (!L && !R) {
      float stripe = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 12.0));
      col = vec3(0.022, 0.03, 0.05) + stripe * 0.018 + grey * 0.04;
    } else {
      vec3 tint = (L && R) ? cBoth : (L ? cLeft : cRight);
      col = mix(col, tint, uTint);
      if (vUv.y < 0.035) col = tint;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

function createPanorama() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  const target = new THREE.WebGLCubeRenderTarget(512);
  const cube = new THREE.CubeCamera(0.03, 200, target);
  const uniforms = {
    uMap: { value: target.texture }, uHalfT: { value: 100 }, uHalfB: { value: 60 }, uYaw: { value: 0 }, uPitch: { value: 0 },
    uTanV: { value: 0.7 }, uEyeH: { value: 1.6 }, uNear: { value: 0 }, uTint: { value: 0.22 }, uLeft: { value: 1 }, uRight: { value: 1 },
    cLeft: { value: new THREE.Color(COLOURS.left) }, cRight: { value: new THREE.Color(COLOURS.right) }, cBoth: { value: new THREE.Color(COLOURS.both) },
  };
  const quadMat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PANO_FRAG });
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadScene = new THREE.Scene();
  quadScene.add(new THREE.Mesh(quadGeo, quadMat));
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    /* Draws what surrounds `eye` in `scene` into a 2D canvas. */
    draw(canvas, scene, eye, settings) {
      const w = Math.max(320, Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
      const h = Math.max(100, Math.round(canvas.clientHeight * Math.min(window.devicePixelRatio || 1, 2)));
      canvas.width = w; canvas.height = h;
      renderer.setSize(w, h, false);
      cube.position.copy(eye);
      cube.update(renderer, scene);
      for (const [k, v] of Object.entries(settings)) uniforms[k].value = v;
      uniforms.uTanV.value = (h * Math.PI) / w; // same angular scale up/down as left/right at the centre
      renderer.render(quadScene, quadCam);
      canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
    },
    dispose() { target.dispose(); quadGeo.dispose(); quadMat.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

export function topDownSVG(values, eyes, yaw = 0) {
  const R = 96, C = 130;
  const pt = (az, r = R) => `${(C + Math.sin(az * DEG) * r).toFixed(1)},${(C - Math.cos(az * DEG) * r).toFixed(1)}`;
  const wedge = ([from, to, cls]) => {
    if (to - from >= 359.9) return `<circle cx="${C}" cy="${C}" r="${R}" fill="${COLOURS[cls]}" opacity=".75"/>`;
    return `<path d="M${C},${C} L${pt(from)} A${R},${R} 0 ${to - from > 180 ? 1 : 0} 1 ${pt(to)} Z" fill="${COLOURS[cls]}" opacity="${cls === 'blind' ? 0.85 : 0.72}"><title>${LABEL[cls]}: ${Math.round(to - from)}°</title></path>`;
  };
  return `<svg viewBox="0 0 260 260" class="av-topdown" role="img" aria-label="Top-down horizontal field of vision">
    <g transform="rotate(${yaw} ${C} ${C})">${arcs(values, eyes).map(wedge).join('')}
      <ellipse cx="${C}" cy="${C}" rx="13" ry="18" fill="#fff" stroke="#1E293B" stroke-width="1.5"/>
      <circle cx="${C - 9}" cy="${C - 8}" r="4" fill="${COLOURS.left}"/><circle cx="${C + 9}" cy="${C - 8}" r="4" fill="${COLOURS.right}"/>
      <path d="M${C},${C - 27} l-5,9 h10 z" fill="#1E293B"/></g>
    <text x="${C}" y="18" text-anchor="middle">front 0°</text><text x="${C}" y="252" text-anchor="middle">behind 180°</text>
    <text x="4" y="${C + 4}">left</text><text x="256" y="${C + 4}" text-anchor="end">right</text>
  </svg>`;
}

export function mountAnimalVision(root) {
  const options = (sel) => Object.entries(ANIMALS).map(([k, a]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${a.name}</option>`).join('');
  root.innerHTML = `
    <div class="lab-header"><div>
      <h2>Animal Vision Simulator</h2>
      <p>Stand where the animal's eyes are and see which parts of the world each eye covers. All angles are <strong>approximate teaching values</strong>.</p>
    </div></div>
    <div class="ctrl-row" id="av-species">${Object.entries(ANIMALS).map(([k, a]) => `<button class="soft-btn" data-a="${k}">${a.name}</button>`).join('')}</div>
    <div class="av-legend">${Object.entries(LABEL).map(([k, l]) => `<span><i style="background:${COLOURS[k]}"></i>${l}${k === 'both' ? ' (binocular overlap)' : k === 'blind' ? ' spot' : ''}</span>`).join('')}</div>

    <div class="canvas-card">
      <div class="canvas-card-head"><strong id="av-fp-title">Through the eyes</strong><span>All round at once: centre = straight ahead, both ends = directly behind</span></div>
      <canvas class="av-pano" id="av-pano-a"></canvas>
      <div class="av-scale"><span>180° behind</span><span>90° left</span><span>ahead</span><span>90° right</span><span>180° behind</span></div>
    </div>
    <div class="canvas-card" id="av-pano-b-card" hidden>
      <div class="canvas-card-head"><strong id="av-fp-title-b"></strong><span>Same place, same head direction</span></div>
      <canvas class="av-pano" id="av-pano-b"></canvas>
    </div>

    <div class="lab-grid">
      <div class="canvas-card">
        <div class="canvas-card-head"><strong>Surroundings (drag to rotate, scroll to zoom)</strong><span id="av-counts"></span></div>
        <div class="canvas-box av-box" id="av-3d"></div>
      </div>
      <div class="controls-card">
        <div class="ctrl-group"><div class="ctrl-label"><span>Viewing direction (turn head)</span><strong id="av-yaw-v">0°</strong></div>
          <input type="range" id="av-yaw" min="-180" max="180" step="5" value="0" aria-label="Head direction" /></div>
        <div class="ctrl-group"><div class="ctrl-label"><span>Look down / up</span><strong id="av-pitch-v">0°</strong></div>
          <input type="range" id="av-pitch" min="-35" max="35" step="1" value="0" aria-label="Head tilt" /></div>
        <div class="ctrl-row">
          <label class="toggle-item"><input type="checkbox" id="av-eye-l" checked /> Left eye open</label>
          <label class="toggle-item"><input type="checkbox" id="av-eye-r" checked /> Right eye open</label>
          <label class="toggle-item"><input type="checkbox" id="av-tint" checked /> Colour tint</label>
        </div>
        <details class="prop-details"><summary>Change the field of view (what if?)</summary><div class="prop-details-body">
          <div class="ctrl-group"><div class="ctrl-label"><span>Total field</span><strong id="av-total-v"></strong></div>
            <input type="range" id="av-total" min="60" max="360" step="1" aria-label="Total field" /></div>
          <div class="ctrl-group"><div class="ctrl-label"><span>Binocular overlap</span><strong id="av-bino-v"></strong></div>
            <input type="range" id="av-bino" min="0" max="180" step="1" aria-label="Binocular overlap" /></div>
          <button class="outline-btn small" id="av-reset">Back to approximate values</button>
        </div></details>
        <div class="ctrl-group"><div class="ctrl-label"><span>Compare with</span></div>
          <select id="av-compare" class="select-input"><option value="">No comparison</option>${options('')}</select></div>
        <div class="feedback-banner info" id="av-note"></div>
      </div>
    </div>

    <div class="lab-dual av-diagrams">
      <div class="canvas-card"><div class="canvas-card-head"><strong id="av-td-title"></strong><span>Top view · approximate</span></div><div id="av-td-a"></div><div class="info-list av-stats" id="av-stats-a"></div></div>
      <div class="canvas-card" id="av-td-b-card" hidden><div class="canvas-card-head"><strong id="av-td-title-b"></strong><span>Top view · approximate</span></div><div id="av-td-b"></div><div class="info-list av-stats" id="av-stats-b"></div></div>
    </div>
    <details class="prop-details"><summary>Where the numbers come from, and their limits</summary><div class="prop-details-body av-sources" id="av-sources"></div></details>
  `;
  const $ = (id) => root.querySelector(`#${id}`);

  let key = 'human';
  let values = { total: 200, binocular: 120 };
  let custom = false;
  let world = null, underwater = null;
  const overlay = new THREE.Group();
  const head = new THREE.Group();

  const stage = createStage($('av-3d'), { camPos: [0, 13, 12], target: [0, 0, -0.5], fov: 45 });
  stage.scene.add(new THREE.HemisphereLight(0xffffff, 0x64748B, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 9, 5);
  stage.scene.add(sun, overlay, head);
  const pano = createPanorama();

  const eyes = () => ({ left: $('av-eye-l').checked, right: $('av-eye-r').checked });
  const yaw = () => +$('av-yaw').value;
  const speciesValues = (k) => ({ total: ANIMALS[k].total, binocular: ANIMALS[k].binocular });

  const setWorld = (water) => {
    if (underwater === water) return;
    underwater = water;
    if (world) { stage.scene.remove(world); disposeObjectTree(world); }
    world = buildWorld(water);
    stage.scene.add(world);
    stage.scene.background = new THREE.Color(water ? 0x7DB7D9 : 0xCFE8FF);
    stage.scene.fog = water ? new THREE.Fog(0x7DB7D9, 9, 34) : null;
  };

  /* Panorama sees the world only: fan overlay and head marker are hidden while it renders. */
  const drawPano = (canvas, k, v) => {
    const a = ANIMALS[k];
    setWorld(!!a.underwater);
    overlay.visible = head.visible = false;
    const fog = stage.scene.fog;
    pano.draw(canvas, stage.scene, new THREE.Vector3(0, a.eyeHeight, 0), {
      uHalfT: v.total / 2, uHalfB: Math.min(v.binocular, v.total) / 2, uYaw: yaw() * DEG, uPitch: +$('av-pitch').value * DEG,
      uEyeH: a.eyeHeight, uNear: a.nearBlind || 0, uTint: $('av-tint').checked ? 0.2 : 0,
      uLeft: eyes().left ? 1 : 0, uRight: eyes().right ? 1 : 0,
    });
    stage.scene.fog = fog;
    overlay.visible = head.visible = true;
  };

  const rebuildOverlay = () => {
    const a = ANIMALS[key];
    for (const g of [overlay, head]) { disposeObjectTree(g); g.clear(); }
    for (const [from, to, cls] of arcs(values, eyes())) {
      overlay.add(sector(0.6, 10, from + yaw(), to + yaw(), COLOURS[cls], cls === 'blind' ? 0.02 : 0.015, cls === 'blind' ? 0.6 : 0.34));
    }
    if (a.nearBlind) overlay.add(sector(0, a.nearBlind, yaw() - 30, yaw() + 30, COLOURS.blind, 0.04, 0.85));
    const counts = { left: 0, right: 0, both: 0, blind: 0 };
    for (const o of (underwater ? WATER : LAND)) {
      const [name, az, dist] = o;
      const cls = classify(az - yaw(), values, eyes());
      counts[cls]++;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.09, 8, 36), new THREE.MeshBasicMaterial({ color: COLOURS[cls] }));
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(dirFromAz(az)).multiplyScalar(dist).setY(0.08);
      const tag = textSprite(`${name} · ${LABEL[cls]}`, { color: COLOURS[cls], height: 0.42 });
      tag.position.copy(ring.position).setY(2.9);
      overlay.add(ring, tag);
    }
    // Schematic head at the eye position: an eye-height pole, a skull and two coloured eyes.
    const skull = mesh(new THREE.SphereGeometry(0.3, 20, 16), mat(0xffffff), 0, a.eyeHeight, 0);
    skull.scale.set(Math.max(0.6, a.eyeGap * 2), 0.85, 1.1);
    const pole = mesh(new THREE.CylinderGeometry(0.04, 0.04, a.eyeHeight, 8), mat(0x94A3B8), 0, a.eyeHeight / 2, 0);
    const spread = Math.max(0.13, a.eyeGap / 2);
    const eyeL = mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: COLOURS.left }), -spread, a.eyeHeight + 0.04, -0.24);
    const eyeR = mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: COLOURS.right }), spread, a.eyeHeight + 0.04, -0.24);
    eyeL.visible = eyes().left; eyeR.visible = eyes().right;
    head.add(pole, skull, eyeL, eyeR);
    head.rotation.y = -yaw() * DEG;
    $('av-counts').textContent = `Objects: ${counts.both} both · ${counts.left} left · ${counts.right} right · ${counts.blind} hidden`;
  };

  const statsHTML = (k, v) => {
    const r = fieldRegions(v);
    const row = (l, val) => `<div class="info-kv"><span>${l}</span><strong>≈ ${Math.round(val)}°</strong></div>`;
    const e = eyes();
    const width = (range) => Math.min(360, range[1] - range[0]);
    const blindSpots = `<p class="mini-hint"><strong>Blind spots:</strong> ${ANIMALS[k].blind}</p>`;
    if (!e.left || !e.right) {
      // With one eye shut nothing is shared, so only the open eye's field counts.
      const seen = e.left ? width(r.left) : e.right ? width(r.right) : 0;
      const shut = !e.left && !e.right ? 'Both eyes are closed.' : 'One eye is closed, so nothing is binocular.';
      return row('Left-eye field', e.left ? width(r.left) : 0) + row('Right-eye field', e.right ? width(r.right) : 0)
        + row('Binocular overlap', 0) + row('Total seen', seen) + row('Not seen', 360 - seen)
        + `<p class="mini-hint">${shut}</p>` + blindSpots;
    }
    return row('Left-eye field', width(r.left)) + row('Right-eye field', width(r.right))
      + row('Binocular overlap', Math.min(v.binocular, v.total)) + row('Peripheral (one eye only), each side', r.monoEach)
      + row('Total seen', v.total) + row('Blind behind', r.blind)
      + `<p class="mini-hint"><strong>Blind spots:</strong> ${ANIMALS[k].blind}</p>`;
  };

  const update = () => {
    const a = ANIMALS[key];
    const other = $('av-compare').value;
    $('av-yaw-v').textContent = `${yaw()}°`;
    $('av-pitch-v').textContent = `${$('av-pitch').value}°`;
    $('av-total').value = values.total; $('av-bino').value = values.binocular;
    $('av-total-v').textContent = `${values.total}°`;
    $('av-bino-v').textContent = `${Math.min(values.binocular, values.total)}°`;
    $('av-pano-b-card').hidden = $('av-td-b-card').hidden = !other;
    $('av-fp-title').textContent = `Through the eyes of: ${a.name} (eye height ≈ ${a.eyeHeight} m)${custom ? ' · custom field' : ''}`;
    $('av-td-title').textContent = `${a.name}${custom ? ' (custom)' : ''}`;
    $('av-td-a').innerHTML = topDownSVG(values, eyes(), yaw());
    $('av-stats-a').innerHTML = statsHTML(key, values);
    if (other) {
      const b = ANIMALS[other];
      $('av-fp-title-b').textContent = `Compare: ${b.name} (eye height ≈ ${b.eyeHeight} m)`;
      $('av-td-title-b').textContent = b.name;
      $('av-td-b').innerHTML = topDownSVG(speciesValues(other), eyes(), yaw());
      $('av-stats-b').innerHTML = statsHTML(other, speciesValues(other));
      drawPano($('av-pano-b'), other, speciesValues(other));
    }
    drawPano($('av-pano-a'), key, values); // drawn last so the 3D world matches the chosen animal
    rebuildOverlay();
    stage.invalidate();
    $('av-note').innerHTML = `<strong>${a.name}:</strong> ${a.note} <br><br><em>${a.range}</em>`;
    const shown = other ? [key, other] : [key];
    $('av-sources').innerHTML = shown.map((k) => `<p><strong>${ANIMALS[k].name}</strong>: ${ANIMALS[k].range} ${ANIMALS[k].sources.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' · ')}</p>`).join('')
      + '<p>These are rounded horizontal angles for a still head. Actual vision varies with species, breed, anatomy, head posture, eye movement, light and environment. Overlap does not by itself prove stereo depth perception. Colour vision, sharpness and vertical field are not simulated.</p>';
  };

  const select = (k) => {
    key = k; values = speciesValues(k); custom = false;
    $('av-species').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.a === k));
    update();
  };
  $('av-species').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => select(b.dataset.a)));
  ['av-yaw', 'av-pitch', 'av-eye-l', 'av-eye-r', 'av-tint', 'av-compare'].forEach((id) => $(id).addEventListener('input', update));
  $('av-total').addEventListener('input', (e) => { values.total = +e.target.value; custom = true; update(); });
  $('av-bino').addEventListener('input', (e) => { values.binocular = +e.target.value; custom = true; update(); });
  $('av-reset').addEventListener('click', () => select(key));

  let lastWidth = 0;
  const ro = new ResizeObserver(() => {
    const w = $('av-pano-a').clientWidth;
    if (w && w !== lastWidth) { lastWidth = w; update(); }
  });
  ro.observe($('av-pano-a'));
  select('human');

  return {
    dispose() { ro.disconnect(); pano.dispose(); stage.dispose(); },
    _debug: { stage, wrap180, get values() { return values; } },
  };
}
