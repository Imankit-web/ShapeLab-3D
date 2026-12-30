/* ShapeLab 3D — Articulated Lightweight Human Ragdoll/Mannequin System for Perspective Environments */
import * as THREE from 'three';

const DEG = Math.PI / 180;

export const RAGDOLL_COLORS = [
  '#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#EF4444', '#64748B',
];

export const RAGDOLL_POSES = {
  standing: {
    label: 'Standing',
    hipsY: 0.90,
    torsoX: 0,
    lShoulderX: 0.05, rShoulderX: -0.05,
    lElbowX: -0.1, rElbowX: -0.1,
    lHipX: 0, rHipX: 0,
    lKneeX: 0, rKneeX: 0,
    lShoulderZ: 0.08, rShoulderZ: -0.08,
  },
  walking: {
    label: 'Walking',
    hipsY: 0.88,
    torsoX: 0.06,
    lShoulderX: 0.45, rShoulderX: -0.45,
    lElbowX: -0.35, rElbowX: -0.35,
    lHipX: -0.42, rHipX: 0.42,
    lKneeX: 0.35, rKneeX: 0.12,
    lShoulderZ: 0.06, rShoulderZ: -0.06,
  },
  sitting: {
    label: 'Sitting',
    hipsY: 0.54,
    torsoX: -0.04,
    lShoulderX: -0.45, rShoulderX: -0.45,
    lElbowX: -0.95, rElbowX: -0.95,
    lHipX: -1.45, rHipX: -1.45,
    lKneeX: 1.45, rKneeX: 1.45,
    lShoulderZ: 0.08, rShoulderZ: -0.08,
  },
  waving: {
    label: 'Waving',
    hipsY: 0.90,
    torsoX: 0,
    lShoulderX: 0.05, rShoulderX: -2.4,
    lElbowX: -0.12, rElbowX: -0.5,
    lHipX: 0, rHipX: 0,
    lKneeX: 0, rKneeX: 0,
    lShoulderZ: 0.08, rShoulderZ: -0.35,
  },
};

export const INTERIOR_PRESETS = [
  { id: 'near', label: 'Near Camera', x: -1.6, z: 2.3, rotY: 165 },
  { id: 'table', label: 'Beside Table', x: 1.75, z: -0.35, rotY: -90 },
  { id: 'chair', label: 'At Chair', x: -0.65, z: 0.52, rotY: 180, pose: 'sitting' },
  { id: 'door', label: 'By Door', x: 3.1, z: -3.2, rotY: 0 },
  { id: 'window', label: 'Near Window', x: -3.4, z: -0.6, rotY: 90 },
];

export const EXTERIOR_PRESETS = [
  { id: 'fg', label: 'Foreground', x: -3.1, z: -0.5, rotY: 170 },
  { id: 'mid', label: 'Mid Street', x: 3.2, z: -6.5, rotY: -20 },
  { id: 'far', label: 'Far Street', x: -3.0, z: -14.2, rotY: 180 },
  { id: 'door', label: 'Building Door', x: 4.4, z: -8.4, rotY: -90 },
  { id: 'cross', label: 'Crossing Road', x: 0.2, z: -4.2, rotY: 90, pose: 'walking' },
];

/**
 * Builds an articulated low-poly mannequin normalized to 1.72 m base height.
 * Scaling uniformly by (height / 1.72) preserves realistic human proportions.
 */
export function buildRagdollMesh(fig) {
  const root = new THREE.Group();
  root.userData.ragdollId = fig.id;

  const scaleGroup = new THREE.Group();
  const s = (fig.height || 1.72) / 1.72;
  scaleGroup.scale.set(s, s, s);
  root.add(scaleGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xFDE2C8, roughness: 0.72 });
  const clothMat = new THREE.MeshStandardMaterial({ color: fig.color || '#4F46E5', roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.8 });

  // Ground selection halo (never casts shadow)
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x6366F1, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.015;
  halo.visible = false;
  halo.name = '__halo__';
  root.add(halo);

  // Hips root (articulation base)
  const hips = new THREE.Group();
  hips.position.y = 0.90;
  scaleGroup.add(hips);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.18), pantsMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.07;
  hips.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.20), clothMat);
  chest.position.y = 0.22;
  chest.castShadow = true;
  torsoPivot.add(chest);

  // Head pivot (with simple nose/eyes orientation cue facing +Z)
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.47;
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.08, 10), skinMat);
  neck.position.y = 0.03;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), skinMat);
  head.position.y = 0.16;
  head.castShadow = true;
  headPivot.add(head);

  // Hair cap for clearer silhouette from top/back views
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: 0x3F2A1D, roughness: 0.85 })
  );
  hair.position.set(0, 0.175, -0.01);
  headPivot.add(hair);

  // Subtle nose facing +Z so students can tell which way the figure faces
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.04), skinMat);
  nose.position.set(0, 0.145, 0.11);
  headPivot.add(nose);

  const makeArm = (side) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.21, 0.40, 0);
    torsoPivot.add(sh);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.27, 10), clothMat);
    upper.position.y = -0.135;
    upper.castShadow = true;
    sh.add(upper);

    const el = new THREE.Group();
    el.position.y = -0.27;
    sh.add(el);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.25, 10), skinMat);
    lower.position.y = -0.125;
    lower.castShadow = true;
    el.add(lower);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    hand.position.y = -0.26;
    el.add(hand);
    return { sh, el };
  };

  const makeLeg = (side) => {
    const hp = new THREE.Group();
    hp.position.set(side * 0.095, -0.04, 0);
    hips.add(hp);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.42, 10), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hp.add(thigh);

    const kn = new THREE.Group();
    kn.position.y = -0.42;
    hp.add(kn);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.40, 10), pantsMat);
    shin.position.y = -0.20;
    shin.castShadow = true;
    kn.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.20), shoeMat);
    foot.position.set(0, -0.41, 0.05);
    foot.castShadow = true;
    kn.add(foot);
    return { hp, kn };
  };

  const lArm = makeArm(1);
  const rArm = makeArm(-1);
  const lLeg = makeLeg(1);
  const rLeg = makeLeg(-1);

  root.userData.joints = { hips, torsoPivot, headPivot, lArm, rArm, lLeg, rLeg, halo, scaleGroup, clothMat };
  applyRagdollPose(root, fig);
  return root;
}

export function applyRagdollPose(root, fig) {
  const j = root.userData.joints;
  if (!j) return;
  const p = RAGDOLL_POSES[fig.pose] || RAGDOLL_POSES.standing;
  const s = (fig.height || 1.72) / 1.72;
  j.scaleGroup.scale.set(s, s, s);
  j.clothMat.color.set(fig.color || '#4F46E5');

  const armRad = (fig.armSwing || 0) * DEG;
  const legRad = (fig.legSwing || 0) * DEG;

  j.hips.position.y = p.hipsY;
  j.torsoPivot.rotation.x = p.torsoX;
  j.headPivot.rotation.set((fig.headPitch || 0) * DEG, (fig.headYaw || 0) * DEG, 0);

  j.lArm.sh.rotation.set(p.lShoulderX + armRad, 0, p.lShoulderZ);
  j.rArm.sh.rotation.set(p.rShoulderX - armRad, 0, p.rShoulderZ);
  j.lArm.el.rotation.x = p.lElbowX;
  j.rArm.el.rotation.x = p.rElbowX;

  j.lLeg.hp.rotation.x = p.lHipX - legRad;
  j.rLeg.hp.rotation.x = p.rHipX + legRad;
  j.lLeg.kn.rotation.x = p.lKneeX;
  j.rLeg.kn.rotation.x = p.rKneeX;

  root.position.set(fig.x || 0, 0, fig.z || 0);
  root.rotation.y = (fig.rotY || 0) * DEG;
}

/**
 * Builds a vertical metric scale ruler comparing human height (1.72 m) to doors/furniture/buildings.
 */
export function buildScaleReference(maxH = 2.6) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, maxH, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x0F172A })
  );
  pole.position.y = maxH / 2;
  g.add(pole);

  const ticks = [
    { h: 0.56, label: '0.56m Chair', col: '#475569' },
    { h: 0.96, label: '0.96m Table', col: '#A16207' },
    { h: 1.72, label: '1.72m Avg Human', col: '#4F46E5' },
    { h: 2.10, label: '2.10m Std Door', col: '#059669' },
    { h: 2.55, label: '2.55m Room Door', col: '#92400E' },
  ];

  ticks.forEach((t) => {
    if (t.h > maxH) return;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.02, 0.02),
      new THREE.MeshBasicMaterial({ color: t.col })
    );
    bar.position.set(0.16, t.h, 0);
    g.add(bar);

    const c = document.createElement('canvas');
    c.width = 210; c.height = 42;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.roundRect(2, 2, 206, 38, 8); ctx.fill();
    ctx.strokeStyle = t.col; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = t.col;
    ctx.font = 'bold 17px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t.label, 105, 22);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
    sp.position.set(0.75, t.h, 0);
    sp.scale.set(0.92, 0.185, 1);
    g.add(sp);
  });

  g.name = '__scaleRef__';
  return g;
}
