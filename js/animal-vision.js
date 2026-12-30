/* ShapeLab 3D — Animal Vision Simulator (Eye-level FOV, Monocular/Binocular Overlap & Blind Spots) */
import * as THREE from 'three';

const DEG = Math.PI / 180;

// Approximate educational horizontal field-of-view values based on standard visual-ecology references.
// All angles are horizontal degrees centered on the forward direction (0°).
// leftMono + binocular + rightMono + blind === 360°
export const ANIMAL_SPECIES = {
  human: {
    name: 'Human',
    icon: '🧑',
    total: 190,
    binocular: 120,
    leftMono: 35,
    rightMono: 35,
    blind: 170,
    eyeHeight: 1.6,
    eyeOffset: 0.04,
    fpvFov: 95,
    env: 'meadow',
    note: 'Forward-facing eyes give wide binocular depth perception (~120°) with a large blind spot behind the head (~170°).',
    trait: 'Predator / Precision depth',
  },
  horse: {
    name: 'Horse',
    icon: '🐴',
    total: 350,
    binocular: 65,
    leftMono: 142.5,
    rightMono: 142.5,
    blind: 10,
    eyeHeight: 1.55,
    eyeOffset: 0.14,
    fpvFov: 118,
    env: 'meadow',
    note: 'Lateral eyes yield nearly 350° panoramic vision with ~65° binocular overlap forward and a narrow blind spot directly behind the tail (~10°) plus right under the nose.',
    trait: 'Prey / Near-panoramic',
  },
  cow: {
    name: 'Cow',
    icon: '🐄',
    total: 330,
    binocular: 50,
    leftMono: 140,
    rightMono: 140,
    blind: 30,
    eyeHeight: 1.35,
    eyeOffset: 0.15,
    fpvFov: 115,
    env: 'meadow',
    note: 'Side-set eyes provide ~330° horizontal coverage to spot threats while grazing, with ~50° forward binocular focus and ~30° blind zone behind.',
    trait: 'Prey / Wide grazing scan',
  },
  dog: {
    name: 'Dog',
    icon: '🐶',
    total: 245,
    binocular: 60,
    leftMono: 92.5,
    rightMono: 92.5,
    blind: 115,
    eyeHeight: 0.6,
    eyeOffset: 0.06,
    fpvFov: 108,
    env: 'meadow',
    note: 'Slightly side-angled eyes give dogs ~245° total vision — wider than humans — with ~60° binocular overlap (varies notably by snout length/breed).',
    trait: 'Generalist / Wide peripheral',
  },
  cat: {
    name: 'Cat',
    icon: '🐱',
    total: 200,
    binocular: 140,
    leftMono: 30,
    rightMono: 30,
    blind: 160,
    eyeHeight: 0.35,
    eyeOffset: 0.04,
    fpvFov: 100,
    env: 'meadow',
    note: 'Forward-facing eyes create a huge ~140° binocular zone ideal for accurate pouncing and judging distance, leaving ~160° blind behind.',
    trait: 'Ambush predator / High depth',
  },
  rabbit: {
    name: 'Rabbit',
    icon: '🐰',
    total: 360,
    binocular: 24,
    leftMono: 168,
    rightMono: 168,
    blind: 0,
    eyeHeight: 0.28,
    eyeOffset: 0.05,
    fpvFov: 122,
    env: 'meadow',
    note: 'High, side-placed eyes give up to ~360° awareness with a small ~24° binocular zone. When grazing or looking straight ahead, a small blind patch exists right in front of the nose.',
    trait: 'Prey / Full 360° watch',
  },
  bird: {
    name: 'Bird (Pigeon)',
    icon: '🕊️',
    total: 340,
    binocular: 25,
    leftMono: 157.5,
    rightMono: 157.5,
    blind: 20,
    eyeHeight: 1.2,
    eyeOffset: 0.04,
    fpvFov: 118,
    env: 'meadow',
    note: 'Many ground/perching birds (like pigeons) see ~340° around them with ~25° forward overlap and a narrow ~20° blind spot behind the head.',
    trait: 'Avian / Wide horizon scan',
  },
  fish: {
    name: 'Fish (Lateral-eye)',
    icon: '🐟',
    total: 330,
    binocular: 20,
    leftMono: 155,
    rightMono: 155,
    blind: 30,
    eyeHeight: 0.85,
    eyeOffset: 0.07,
    fpvFov: 120,
    env: 'pond',
    note: 'Lateral eyes on either side of the head grant ~330° underwater awareness with narrow ~20° binocular overlap right ahead of the snout.',
    trait: 'Aquatic / Panoramic alert',
  },
};

const COLORS = {
  left: '#3B82F6',   // Blue — left eye monocular
  right: '#F59E0B',  // Amber — right eye monocular
  bino: '#10B981',   // Emerald — binocular overlap
  blind: '#EF4444',  // Red — blind spot
};

function wedgeShape(startDeg, endDeg, innerR, outerR, segs = 36) {
  const shape = new THREE.Shape();
  const s = startDeg * DEG;
  const e = endDeg * DEG;
  const steps = Math.max(4, Math.ceil((Math.abs(endDeg - startDeg) / 360) * segs * 2));
  for (let i = 0; i <= steps; i++) {
    const a = s + (e - s) * (i / steps);
    const x = Math.sin(a) * outerR;
    const y = Math.cos(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const a = s + (e - s) * (i / steps);
    shape.lineTo(Math.sin(a) * innerR, Math.cos(a) * innerR);
  }
  shape.closePath();
  return shape;
}

function buildFovFloorGroup(spec) {
  const g = new THREE.Group();
  const rOut = 5.4;
  const rIn = 0.25;
  const halfB = spec.binocular / 2;
  const leftEnd = -(halfB + spec.leftMono);
  const rightEnd = halfB + spec.rightMono;

  const makeSector = (a0, a1, color, opacity = 0.34, y = 0.03) => {
    if (Math.abs(a1 - a0) < 0.5) return;
    const geo = new THREE.ShapeGeometry(wedgeShape(a0, a1, rIn, rOut));
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    // Shape X=sin(a) (+right), Y=cos(a) (+forward). Rotate X=-PI/2 maps shape +Y onto -Z (forward)
    // and keeps +X right — matching camera lookAt(-Z) so 3D, Top-Down SVG, and FPV all agree!
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    g.add(mesh);
  };

  makeSector(-halfB, halfB, 0x10B981, 0.38, 0.035);
  makeSector(leftEnd, -halfB, 0x3B82F6, 0.30, 0.03);
  makeSector(halfB, rightEnd, 0xF59E0B, 0.30, 0.03);
  if (spec.blind > 0.5) {
    makeSector(rightEnd, 360 + leftEnd, 0xEF4444, 0.26, 0.025);
  }

  // Forward sight arrow along -Z
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0.09, -0.2), 2.1, 0x0F172A, 0.35, 0.22);
  g.add(arrow);

  // Subtle concentric distance rings
  [2.5, 5.4].forEach((r) => {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(a) * r, 0.045, -Math.cos(a) * r));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x64748B, transparent: true, opacity: 0.35 })));
  });

  // Left & Right eye indicator dots + nose cone on head proxy (facing -Z)
  const head = new THREE.Group();
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.5 })
  );
  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.26, 12),
    new THREE.MeshStandardMaterial({ color: 0x10B981, roughness: 0.45 })
  );
  snout.rotation.x = -Math.PI / 2;
  snout.position.set(0, -0.02, -0.29);
  const eyeAngle = (90 - spec.binocular / 2 - Math.min(spec.leftMono, 55) * 0.25) * DEG;
  const ex = Math.max(0.08, Math.sin(Math.min(Math.max(eyeAngle, 0.2), 1.35)) * 0.25);
  const ez = -Math.cos(Math.min(Math.max(eyeAngle, 0.2), 1.35)) * 0.25;
  const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), new THREE.MeshBasicMaterial({ color: 0x3B82F6 }));
  lEye.position.set(-ex, 0.07, ez);
  const rEye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), new THREE.MeshBasicMaterial({ color: 0xF59E0B }));
  rEye.position.set(ex, 0.07, ez);
  head.position.y = Math.min(1.05, Math.max(0.45, spec.eyeHeight * 0.72));
  head.add(skull, snout, lEye, rEye);
  g.add(head);

  return g;
}

function buildSurroundingEnv(scene, mode = 'meadow') {
  const isPond = mode === 'pond';
  scene.background = new THREE.Color(isPond ? 0xCCFBF1 : 0xEFF6FF);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(18, 48),
    new THREE.MeshStandardMaterial({ color: isPond ? 0x99F6E4 : 0xDCFCE7, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  const addTree = (x, z, s = 1) => {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.14 * s, 1.0 * s, 8), new THREE.MeshStandardMaterial({ color: 0x92400E, roughness: 0.85 }));
    trunk.position.y = 0.5 * s;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.65 * s, 1.6 * s, 10), new THREE.MeshStandardMaterial({ color: isPond ? 0x0F766E : 0x16A34A, roughness: 0.7 }));
    crown.position.y = 1.65 * s;
    t.add(trunk, crown);
    t.position.set(x, 0, z);
    scene.add(t);
  };

  const addPillar = (x, z, color, h = 1.8) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.25, h, 14),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
    );
    m.position.set(x, h / 2, z);
    scene.add(m);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
    );
    cap.position.set(x, h + 0.12, z);
    scene.add(cap);
  };

  // Cardinal landmarks matching exact angles (0° = -Z Forward, -90° = -X Left, +90° = +X Right, 180° = +Z Rear)
  // Forward (0°): Red Flag / Goal Post
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
  flagPole.position.set(0, 1.15, -4.1);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.06), new THREE.MeshStandardMaterial({ color: 0xDC2626 }));
  flag.position.set(0.42, 2.0, -4.1);
  scene.add(flagPole, flag);

  // Front-Left (-45°): Yellow Ball
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 16), new THREE.MeshStandardMaterial({ color: 0xEAB308, roughness: 0.35 }));
  ball.position.set(-2.9, 0.38, -2.9);
  scene.add(ball);

  // Front-Right (+45°): Blue Cube Block
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), new THREE.MeshStandardMaterial({ color: 0x2563EB, roughness: 0.4 }));
  cube.position.set(2.9, 0.375, -2.9);
  scene.add(cube);

  // Left (-95°): Trees
  addTree(-4.2, 0.4, 1.15);
  addTree(-3.4, 2.5, 0.9);

  // Right (+95°): Orange Pillar + Tree
  addPillar(4.2, 0.2, 0xEA580C, 1.5);
  addTree(3.5, 2.6, 0.95);

  // Rear (180°): Purple Threat/Landmark Pillar (often falls in blind spot!)
  addPillar(0, 4.1, 0x7C3AED, 2.0);
  const rearRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.08, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x7C3AED, roughness: 0.4 })
  );
  rearRing.position.set(0, 1.1, 4.1);
  scene.add(rearRing);

  // Subtle compass labels as tiny sprites
  const addTag = (txt, x, z, bg = '#FFFFFF', fg = '#1E293B') => {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 48;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(4, 4, 152, 40, 12); ctx.fill();
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = fg; ctx.font = 'bold 20px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, 80, 25);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
    sp.position.set(x, 0.35, z);
    sp.scale.set(1.5, 0.45, 1);
    scene.add(sp);
  };
  addTag('FRONT (0°)', 0, -5.9, '#ECFDF5', '#065F46');
  addTag('BACK (180°)', 0, 5.9, '#FEF2F2', '#991B1B');
  addTag('LEFT (−90°)', -6.1, 0, '#EFF6FF', '#1E40AF');
  addTag('RIGHT (+90°)', 6.1, 0, '#FFFBEB', '#92400E');

  // Extra pond props
  if (isPond) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + (i % 3) * 0.05, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0.65, roughness: 0.1 })
      );
      bubble.position.set(Math.sin(a) * 3.6, 1.4 + (i % 2) * 0.5, Math.cos(a) * 3.6);
      scene.add(bubble);
    }
  }
}

function renderTopDownSVG(spec, headYaw = 0, size = 240) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.36;

  const arcPath = (a0Deg, a1Deg, rad = r) => {
    const a0 = (a0Deg + headYaw) * DEG;
    const a1 = (a1Deg + headYaw) * DEG;
    const span = Math.abs(a1Deg - a0Deg);
    if (span >= 359.5) {
      return `M ${cx} ${cy - rad} A ${rad} ${rad} 0 1 1 ${cx - 0.01} ${cy - rad} Z`;
    }
    const large = span > 180 ? 1 : 0;
    // Screen coords: 0° is UP (forward), +90° is RIGHT
    const x0 = cx + Math.sin(a0) * rad;
    const y0 = cy - Math.cos(a0) * rad;
    const x1 = cx + Math.sin(a1) * rad;
    const y1 = cy - Math.cos(a1) * rad;
    return `M ${cx} ${cy} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rad} ${rad} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
  };

  const hb = spec.binocular / 2;
  const lStart = -(hb + spec.leftMono);
  const rEnd = hb + spec.rightMono;

  const landmarks = [
    { ang: 0, label: 'Flag', col: '#DC2626' },
    { ang: -45, label: 'Ball', col: '#CA8A04' },
    { ang: 45, label: 'Cube', col: '#2563EB' },
    { ang: -95, label: 'Tree', col: '#16A34A' },
    { ang: 95, label: 'Post', col: '#EA580C' },
    { ang: 180, label: 'Rear', col: '#7C3AED' },
  ];

  const isInZone = (worldAng) => {
    let rel = ((worldAng - headYaw) % 360 + 540) % 360 - 180;
    if (Math.abs(rel) <= hb) return 'B';
    if (rel < -hb && rel >= lStart) return 'L';
    if (rel > hb && rel <= rEnd) return 'R';
    return 'X';
  };

  const lms = landmarks.map((lm) => {
    const a = lm.ang * DEG;
    const lx = cx + Math.sin(a) * (r + 13);
    const ly = cy - Math.cos(a) * (r + 13);
    const z = isInZone(lm.ang);
    const ring = z === 'X' ? '#EF4444' : z === 'B' ? '#10B981' : '#FFFFFF';
    return `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5" fill="${lm.col}" stroke="${ring}" stroke-width="2" />
      <text x="${lx.toFixed(1)}" y="${(ly + (lm.ang === 180 ? 15 : -8)).toFixed(1)}" font-size="8.5" font-weight="600" text-anchor="middle" fill="${z === 'X' ? '#DC2626' : '#334155'}">${lm.label}</text>`;
  }).join('');

  const hx = cx + Math.sin(headYaw * DEG) * (r * 0.58);
  const hy = cy - Math.cos(headYaw * DEG) * (r * 0.58);

  return `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px;display:block;margin:0 auto">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1"/>
    ${spec.blind > 0.5 ? `<path d="${arcPath(rEnd, 360 + lStart)}" fill="${COLORS.blind}" fill-opacity="0.34" stroke="${COLORS.blind}" stroke-width="1"/>` : ''}
    <path d="${arcPath(lStart, -hb)}" fill="${COLORS.left}" fill-opacity="0.36" stroke="${COLORS.left}" stroke-width="1"/>
    <path d="${arcPath(hb, rEnd)}" fill="${COLORS.right}" fill-opacity="0.36" stroke="${COLORS.right}" stroke-width="1"/>
    <path d="${arcPath(-hb, hb)}" fill="${COLORS.bino}" fill-opacity="0.46" stroke="${COLORS.bino}" stroke-width="1.2"/>
    <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="8" fill="#1E293B"/>
    <circle cx="${cx - 4}" cy="${cy - 3}" r="2.2" fill="${COLORS.left}"/>
    <circle cx="${cx + 4}" cy="${cy - 3}" r="2.2" fill="${COLORS.right}"/>
    ${lms}
  </svg>`;
}

export function renderAnimalVision(stage, addViewport, viewports) {
  stage.innerHTML = `
    <div class="lab-header">
      <div>
        <h2>Animal Vision Simulator</h2>
        <p>See the surrounding world from each animal's eyes — explore <strong>left-eye</strong>, <strong>right-eye</strong>, <strong>binocular overlap</strong>, and <strong>blind spots</strong>. <em>Values are approximate educational references.</em></p>
      </div>
      <label class="toggle-item" style="font-size:12px;font-weight:600"><input type="checkbox" id="av-compare-chk" /> Compare Two Animals</label>
    </div>

    <div class="ctrl-row" id="av-species">
      ${Object.entries(ANIMAL_SPECIES).map(([k, v], i) => `
        <button class="soft-btn ${i === 0 ? 'active' : ''}" data-s="${k}">${v.icon} ${v.name}</button>
      `).join('')}
    </div>

    <div class="av-legend">
      <span class="av-leg-item"><i style="background:${COLORS.left}"></i> Left-Eye Monocular</span>
      <span class="av-leg-item"><i style="background:${COLORS.right}"></i> Right-Eye Monocular</span>
      <span class="av-leg-item"><i style="background:${COLORS.bino}"></i> Binocular Overlap (Depth)</span>
      <span class="av-leg-item"><i style="background:${COLORS.blind}"></i> Blind Spot</span>
    </div>

    <div class="lab-grid">
      <div class="canvas-card">
        <div class="canvas-card-head"><strong id="av-3d-title">Human — 3D Visual Coverage Map</strong><span id="av-trait">Predator / Precision depth</span></div>
        <div class="canvas-box" id="av-vp-3d"></div>
      </div>
      <div class="controls-card">
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Head Turn (Left / Right)</span><strong id="av-yaw-v">0° (Front)</strong></div>
          <input type="range" id="av-yaw" min="-180" max="180" step="2" value="0" />
          <div class="ctrl-row">
            <button class="soft-btn" id="av-turn-l">↶ Left</button>
            <button class="soft-btn" id="av-turn-0">Reset Head</button>
            <button class="soft-btn" id="av-turn-r">Right ↷</button>
          </div>
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Head Tilt (Up / Down)</span><strong id="av-pitch-v">0° (Level)</strong></div>
          <input type="range" id="av-pitch" min="-45" max="45" step="1" value="0" />
          <div class="ctrl-row">
            <button class="soft-btn" id="av-tilt-u">↑ Look Up</button>
            <button class="soft-btn" id="av-tilt-d">↓ Look Down</button>
          </div>
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label"><span>Eye Direction Offset (Independent)</span><strong id="av-eye-v">0°</strong></div>
          <input type="range" id="av-eye-off" min="-25" max="25" step="1" value="0" />
          <div class="mini-hint" style="margin:0">Negative = converge inward (wider overlap); positive = diverge outward (wider sides).</div>
        </div>
        <div id="av-svg-wrap" style="background:#FFFFFF;border:1px solid var(--border);border-radius:10px;padding:8px"></div>
        <div class="stat-strip" id="av-stats"></div>
      </div>
    </div>

    <div class="lab-dual">
      <div class="canvas-card">
        <div class="canvas-card-head"><strong id="av-fpv-title">First-Person Eye Preview (Drag to Look Around)</strong><span id="av-fpv-fov">FOV ~95°</span></div>
        <div style="position:relative;cursor:grab" id="av-fpv-drag-wrap">
          <div class="canvas-box xs" id="av-vp-fpv"></div>
          <div class="av-fpv-tint" id="av-fpv-tint"></div>
          <div id="av-orient-hud" class="av-orient-hud">Yaw 0° · Pitch 0° · Eye 0°</div>
        </div>
      </div>
      <div class="controls-card" id="av-note-card">
        <div class="panel-title" style="margin:0">How This Animal Sees</div>
        <div class="feedback-banner info" id="av-note"></div>
        <div class="mini-hint" style="margin:0"><strong>Disclaimer:</strong> Horizontal FOV angles are approximate textbook ranges for educational comparison. Real vision varies by species, breed (e.g., pug vs. greyhound), eye movement, head posture, and environment.</div>
        <div class="mini-hint" style="margin:0"><strong>Tip:</strong> Wide-FOV species (horse, rabbit, pigeon) compress >150° into a flat screen in the eye preview — look at the 3D coverage map and top-down diagram for exact angle geometry.</div>
      </div>
    </div>

    <div class="canvas-card" id="av-compare-card" style="display:none">
      <div class="canvas-card-head">
        <strong>Side-by-Side Comparison</strong>
        <select id="av-cmp-sel" class="select-input" style="width:auto;padding:4px 8px">
          ${Object.entries(ANIMAL_SPECIES).map(([k, v]) => `<option value="${k}" ${k === 'horse' ? 'selected' : ''}>${v.icon} ${v.name}</option>`).join('')}
        </select>
      </div>
      <div class="lab-dual" style="padding:12px">
        <div class="av-cmp-box" id="av-cmp-a"></div>
        <div class="av-cmp-box" id="av-cmp-b"></div>
      </div>
    </div>
  `;

  let speciesKey = 'human';
  let compareKey = 'horse';
  let headYaw = 0;
  let headPitch = 0;
  let eyeOffset = 0;

  // Returns dynamic species FOV adjusted by simplified independent eye divergence
  const effectiveSpec = (key = speciesKey) => {
    const base = ANIMAL_SPECIES[key];
    // Diverging eyes (+) shifts binocular overlap narrower and opens lateral/rear coverage slightly
    const binoDelta = -eyeOffset * 0.9;
    const binocular = Math.max(0, Math.min(180, +(base.binocular + binoDelta).toFixed(1)));
    const sideGain = eyeOffset * 0.55;
    const leftMono = Math.max(10, Math.min(180 - binocular / 2, +(base.leftMono + sideGain).toFixed(1)));
    const rightMono = Math.max(10, Math.min(180 - binocular / 2, +(base.rightMono + sideGain).toFixed(1)));
    const total = Math.min(360, +(binocular + leftMono + rightMono).toFixed(1));
    const blind = Math.max(0, +(360 - total).toFixed(1));
    return { ...base, binocular, leftMono, rightMono, total, blind };
  };

  let vp3d = addViewport(document.getElementById('av-vp-3d'), { camPos: [6.4, 7.6, 7.2], target: [0, 0.3, 0] });
  let vpFpv = addViewport(document.getElementById('av-vp-fpv'), { camPos: [0, 1.4, 0], target: [0, 1.4, -4] });
  vpFpv.controls.enabled = false;

  let floorGroup = null;
  let headGroupRef = null;

  const rebuildEnv = () => {
    const spec = effectiveSpec();
    while (vp3d.scene.children.length > 0) vp3d.scene.remove(vp3d.scene.children[0]);
    vp3d.scene.add(new THREE.AmbientLight(0xFFFFFF, 0.72));
    vp3d.scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xCBD5E1, 0.45));
    const dl = new THREE.DirectionalLight(0xFFFFFF, 1.15); dl.position.set(6, 12, 8); vp3d.scene.add(dl);
    buildSurroundingEnv(vp3d.scene, spec.env);
    floorGroup = buildFovFloorGroup(spec);
    floorGroup.rotation.y = -headYaw * DEG;
    // Track head mesh group inside floorGroup so pitch tilts the skull & forward gaze ray
    headGroupRef = floorGroup.children.find((c) => c.isGroup) || null;
    if (headGroupRef) headGroupRef.rotation.x = headPitch * DEG;
    vp3d.scene.add(floorGroup);

    while (vpFpv.scene.children.length > 0) vpFpv.scene.remove(vpFpv.scene.children[0]);
    vpFpv.scene.add(new THREE.AmbientLight(0xFFFFFF, 0.75));
    vpFpv.scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xCBD5E1, 0.4));
    const dl2 = new THREE.DirectionalLight(0xFFFFFF, 1.15); dl2.position.set(6, 12, 8); vpFpv.scene.add(dl2);
    buildSurroundingEnv(vpFpv.scene, spec.env);
    updateFpvCamera();
  };

  const updateFpvCamera = () => {
    const spec = effectiveSpec();
    const h = spec.eyeHeight;
    const yawRad = headYaw * DEG;
    const pitchRad = headPitch * DEG;
    // Eye offset widens or narrows simulated horizontal perspective slightly
    const fovAdj = Math.min(125, Math.max(55, spec.fpvFov * 0.78 + eyeOffset * 0.55));
    vpFpv.camera.fov = fovAdj;
    vpFpv.camera.updateProjectionMatrix();
    vpFpv.camera.position.set(0, h, 0);
    // Real YXZ camera direction from head yaw + head pitch
    const dirX = Math.cos(pitchRad) * Math.sin(yawRad);
    const dirY = Math.sin(pitchRad);
    const dirZ = -Math.cos(pitchRad) * Math.cos(yawRad);
    vpFpv.camera.lookAt(dirX * 6, h + dirY * 6, dirZ * 6);
    document.getElementById('av-fpv-fov').textContent = `Simulated FOV ~${Math.round(fovAdj)}° (real ~${Math.round(spec.total)}°)`;
    document.getElementById('av-orient-hud').textContent = `Yaw ${headYaw}° · Pitch ${headPitch}° · Eye ${eyeOffset > 0 ? '+' : ''}${eyeOffset}°`;

    // Left/Right/Binocular translucent edge tint overlay dynamically follows binocular share
    const binoPct = Math.min(90, Math.round((spec.binocular / Math.min(Math.max(spec.total, 1), 200)) * 100));
    const sideW = Math.max(8, Math.round((100 - binoPct) / 2));
    document.getElementById('av-fpv-tint').style.background =
      `linear-gradient(90deg, rgba(59,130,246,0.22) 0%, rgba(59,130,246,0.12) ${sideW}%, rgba(16,185,129,0.06) ${sideW + 2}%, rgba(16,185,129,0.06) ${98 - sideW}%, rgba(245,158,11,0.12) ${100 - sideW}%, rgba(245,158,11,0.22) 100%)`;
  };

  const updateUI = (rebuildFloor = false) => {
    const spec = effectiveSpec();
    if (rebuildFloor) {
      rebuildEnv();
    } else {
      if (floorGroup) floorGroup.rotation.y = -headYaw * DEG;
      if (headGroupRef) headGroupRef.rotation.x = headPitch * DEG;
      updateFpvCamera();
    }

    const dirName = Math.abs(headYaw) < 10 ? 'Front' : Math.abs(headYaw) > 165 ? 'Back' : headYaw > 0 ? 'Right' : 'Left';
    const pitchName = Math.abs(headPitch) < 6 ? 'Level' : headPitch > 0 ? 'Up' : 'Down';
    document.getElementById('av-yaw-v').textContent = `${headYaw}° (${dirName})`;
    document.getElementById('av-pitch-v').textContent = `${headPitch}° (${pitchName})`;
    document.getElementById('av-eye-v').textContent = `${eyeOffset > 0 ? '+' : ''}${eyeOffset}°`;
    document.getElementById('av-3d-title').textContent = `${spec.icon} ${spec.name} — 3D Visual Coverage Map`;
    document.getElementById('av-trait').textContent = spec.trait;
    document.getElementById('av-fpv-title').textContent = `${spec.name} Eye Preview (${dirName} · ${pitchName})`;
    document.getElementById('av-svg-wrap').innerHTML = renderTopDownSVG(spec, headYaw, 236);
    document.getElementById('av-note').innerHTML = `<strong>${spec.name}:</strong> ${spec.note}`;

    document.getElementById('av-stats').innerHTML = `
      <div class="stat-box"><span>Total FOV</span><strong>~${Math.round(spec.total)}°</strong></div>
      <div class="stat-box"><span>Binocular</span><strong style="color:${COLORS.bino}">~${Math.round(spec.binocular)}°</strong></div>
      <div class="stat-box"><span>Each Side</span><strong style="color:${COLORS.left}">~${Math.round(spec.leftMono)}°</strong></div>
      <div class="stat-box"><span>Blind Spot</span><strong style="color:${COLORS.blind}">~${Math.round(spec.blind)}°</strong></div>
    `;

    if (document.getElementById('av-compare-chk').checked) {
      const cmp = effectiveSpec(compareKey);
      document.getElementById('av-cmp-a').innerHTML = `
        <div style="font-weight:700;text-align:center;margin-bottom:6px">${spec.icon} ${spec.name} (${dirName} · ${pitchName})</div>
        ${renderTopDownSVG(spec, headYaw, 200)}
        <div class="mini-hint" style="text-align:center;margin:6px 0 0">Total ~${Math.round(spec.total)}° · Bino ~${Math.round(spec.binocular)}° · Blind ~${Math.round(spec.blind)}°</div>
      `;
      document.getElementById('av-cmp-b').innerHTML = `
        <div style="font-weight:700;text-align:center;margin-bottom:6px">${cmp.icon} ${cmp.name} (${dirName} · ${pitchName})</div>
        ${renderTopDownSVG(cmp, headYaw, 200)}
        <div class="mini-hint" style="text-align:center;margin:6px 0 0">Total ~${Math.round(cmp.total)}° · Bino ~${Math.round(cmp.binocular)}° · Blind ~${Math.round(cmp.blind)}°</div>
      `;
    }
  };

  stage.querySelectorAll('#av-species .soft-btn').forEach((b) => b.addEventListener('click', () => {
    stage.querySelectorAll('#av-species .soft-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    speciesKey = b.dataset.s;
    if (compareKey === speciesKey) {
      compareKey = speciesKey === 'horse' ? 'human' : 'horse';
      document.getElementById('av-cmp-sel').value = compareKey;
    }
    rebuildEnv();
    updateUI();
  }));

  document.getElementById('av-yaw').addEventListener('input', (e) => {
    headYaw = parseInt(e.target.value, 10);
    updateUI();
  });
  document.getElementById('av-pitch').addEventListener('input', (e) => {
    headPitch = parseInt(e.target.value, 10);
    updateUI();
  });
  document.getElementById('av-eye-off').addEventListener('input', (e) => {
    eyeOffset = parseInt(e.target.value, 10);
    updateUI(true);
  });
  document.getElementById('av-turn-l').addEventListener('click', () => {
    headYaw = ((headYaw - 30 + 540) % 360) - 180;
    document.getElementById('av-yaw').value = headYaw;
    updateUI();
  });
  document.getElementById('av-turn-r').addEventListener('click', () => {
    headYaw = ((headYaw + 30 + 540) % 360) - 180;
    document.getElementById('av-yaw').value = headYaw;
    updateUI();
  });
  document.getElementById('av-tilt-u').addEventListener('click', () => {
    headPitch = Math.min(45, headPitch + 10);
    document.getElementById('av-pitch').value = headPitch;
    updateUI();
  });
  document.getElementById('av-tilt-d').addEventListener('click', () => {
    headPitch = Math.max(-45, headPitch - 10);
    document.getElementById('av-pitch').value = headPitch;
    updateUI();
  });
  document.getElementById('av-turn-0').addEventListener('click', () => {
    headYaw = 0; headPitch = 0; eyeOffset = 0;
    document.getElementById('av-yaw').value = 0;
    document.getElementById('av-pitch').value = 0;
    document.getElementById('av-eye-off').value = 0;
    updateUI(true);
  });

  // Free mouse/touch drag directly on First-Person preview to rotate & tilt head
  const dragWrap = document.getElementById('av-fpv-drag-wrap');
  let dragging = false, lastX = 0, lastY = 0;
  dragWrap.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    dragWrap.style.cursor = 'grabbing';
    dragWrap.setPointerCapture?.(e.pointerId);
  });
  dragWrap.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    headYaw = Math.round(((headYaw + dx * 0.45 + 540) % 360) - 180);
    headPitch = Math.round(Math.max(-45, Math.min(45, headPitch - dy * 0.35)));
    document.getElementById('av-yaw').value = headYaw;
    document.getElementById('av-pitch').value = headPitch;
    updateUI();
  });
  const endDrag = () => { dragging = false; dragWrap.style.cursor = 'grab'; };
  dragWrap.addEventListener('pointerup', endDrag);
  dragWrap.addEventListener('pointercancel', endDrag);
  document.getElementById('av-compare-chk').addEventListener('change', (e) => {
    document.getElementById('av-compare-card').style.display = e.target.checked ? 'flex' : 'none';
    updateUI();
  });
  document.getElementById('av-cmp-sel').addEventListener('change', (e) => {
    compareKey = e.target.value;
    updateUI();
  });

  rebuildEnv();
  updateUI();
}
