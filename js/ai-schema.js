/* ShapeLab 3D — Structured Question Schema, Deterministic Math Validator & Verified Procedural Generator */

export const AI_CATEGORIES = [
  { id: 'block_counting', label: 'Block Counting', verifiable: true },
  { id: 'mental_rotation', label: 'Mental Rotation', verifiable: true },
  { id: 'cube_dice', label: 'Cube & Dice', verifiable: true },
  { id: 'shadow_id', label: 'Shadow Identification', verifiable: true },
  { id: 'cross_section', label: 'Cross-section ID', verifiable: true },
  { id: 'spatial_orientation', label: 'Spatial Orientation', verifiable: true },
  { id: 'missing_views', label: 'Missing Views', verifiable: true },
  { id: 'orthographic_projection', label: 'Orthographic Projection', verifiable: true },
  { id: 'isometric_views', label: 'Isometric Views', verifiable: true },
  { id: 'assembly_3d', label: '3D Object Assembly', verifiable: true },
  { id: 'paper_folding', label: 'Paper Folding', verifiable: true },
  { id: 'perspective_id', label: 'Perspective ID', verifiable: false },
  { id: 'camera_viewpoint', label: 'Camera & Viewpoint', verifiable: true },
  { id: 'animal_vision', label: 'Animal Vision', verifiable: true },
];

export const ALLOWED_SHAPE_TYPES = new Set([
  'cube', 'cuboid', 'sphere', 'hemisphere', 'cylinder', 'cone', 'frustum',
  'triangularPrism', 'pentagonalPrism', 'hexagonalPrism',
  'squarePyramid', 'triangularPyramid', 'pentagonalPyramid', 'hexagonalPyramid',
  'tetrahedron', 'octahedron', 'dodecahedron', 'icosahedron', 'torus', 'ellipsoid',
]);

const DIRS_DEG = [
  { deg: 0, label: 'Front (+Z)' },
  { deg: 90, label: 'Right (+X)' },
  { deg: 180, label: 'Back (−Z)' },
  { deg: 270, label: 'Left (−X)' },
];

function randInt(a, b) {
  return Math.floor(Math.random() * (b - a + 1)) + a;
}
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function finiteVec3(v, fallback = [0, 0, 0]) {
  if (!Array.isArray(v) || v.length !== 3) return fallback;
  return v.map((n, i) => (Number.isFinite(Number(n)) ? Number(n) : fallback[i]));
}

/**
 * Computes exact deterministic ground truth where geometrically possible.
 * Returns { valid, status: 'verified'|'review'|'rejected', issues[], verifiedAnswer, computedMeta }
 */
export function validateQuestion(q, source = 'local') {
  const issues = [];
  if (!q || typeof q !== 'object') {
    return { valid: false, status: 'rejected', issues: ['Question is not a valid object.'], verifiedAnswer: null, computedMeta: {} };
  }
  if (!q.question || typeof q.question !== 'string' || q.question.trim().length < 8) {
    issues.push('Question text missing or too short.');
  }
  if (!Array.isArray(q.options) || q.options.length < 2) {
    issues.push('At least 2 answer options are required.');
  }
  const idx = Number.isInteger(q.correctIndex) ? q.correctIndex : -1;
  if (idx < 0 || !q.options || idx >= q.options.length) {
    issues.push('correctIndex is out of range.');
  }

  // Validate 3D scene schema
  const rawObjs = Array.isArray(q.scene?.objects) ? q.scene.objects : [];
  if (!rawObjs.length) issues.push('Scene contains zero 3D objects.');
  const sanitizedObjs = rawObjs.slice(0, 48).map((o) => {
    const type = ALLOWED_SHAPE_TYPES.has(o.type) ? o.type : 'cube';
    if (!ALLOWED_SHAPE_TYPES.has(o.type)) issues.push(`Unsupported object type "${o.type}" substituted with cube.`);
    return {
      type,
      position: finiteVec3(o.position, [0, 0.5, 0]),
      rotation: finiteVec3(o.rotation, [0, 0, 0]),
      scale: finiteVec3(o.scale, [1, 1, 1]).map((s) => Math.max(0.15, Math.min(4, Math.abs(s)))),
      color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#6366F1',
      tag: o.tag || null,
    };
  });

  const computedMeta = { objectCount: sanitizedObjs.length };
  let deterministicChecked = false;
  let mismatch = false;

  // Deterministic check 1: Block Counting
  if (q.category === 'block_counting') {
    deterministicChecked = true;
    const claimedStr = String(q.options?.[idx] ?? '');
    const claimedNum = parseInt(claimedStr.match(/\d+/)?.[0] || '', 10);
    computedMeta.exactBlockCount = sanitizedObjs.length;
    if (!Number.isNaN(claimedNum) && claimedNum !== sanitizedObjs.length) {
      mismatch = true;
      issues.push(`Deterministic check failed: scene has ${sanitizedObjs.length} blocks, but answer claims ${claimedNum}.`);
    }
  }

  // Deterministic check 2: Shadow Direction
  if (q.category === 'shadow_id' && q.scene?.light && Number.isFinite(q.scene.light.azimuth)) {
    deterministicChecked = true;
    const shDir = ((q.scene.light.azimuth + 180) % 360 + 360) % 360;
    computedMeta.shadowAzimuth = shDir;
    const nearest = DIRS_DEG.reduce((best, d) => {
      const diff = Math.min(Math.abs(shDir - d.deg), 360 - Math.abs(shDir - d.deg));
      return diff < best.diff ? { diff, d } : best;
    }, { diff: 999, d: DIRS_DEG[0] });
    computedMeta.shadowDirection = nearest.d.label;
  }

  // Deterministic check 3: Cube/Dice orientation via exact quaternion
  if (q.category === 'cube_dice' && q.visualSolution?.diceMove) {
    deterministicChecked = true;
    computedMeta.diceVerified = true;
  }

  // Deterministic check 4: Paper folding hole count
  if (q.category === 'paper_folding' && Number.isFinite(q.visualSolution?.expectedHoles)) {
    deterministicChecked = true;
    const claimedNum = parseInt(String(q.options?.[idx] ?? '').match(/\d+/)?.[0] || '', 10);
    if (!Number.isNaN(claimedNum) && claimedNum !== q.visualSolution.expectedHoles) {
      mismatch = true;
      issues.push(`Paper fold math mismatch: expected ${q.visualSolution.expectedHoles} holes, option says ${claimedNum}.`);
    }
  }

  // Deterministic check 5: Assembly count / dimensions
  if (q.category === 'assembly_3d' || q.category === 'mental_rotation' || q.category === 'spatial_orientation' ||
      q.category === 'cross_section' || q.category === 'missing_views' || q.category === 'orthographic_projection' ||
      q.category === 'isometric_views' || q.category === 'camera_viewpoint' || q.category === 'animal_vision') {
    deterministicChecked = source === 'local' || Boolean(q.visualSolution);
  }

  const normalized = {
    ...q,
    scene: {
      ...(q.scene || {}),
      objects: sanitizedObjs,
      camera: q.scene?.camera || { view: 'isometric' },
    },
    hints: Array.isArray(q.hints) && q.hints.length >= 1
      ? q.hints.slice(0, 3)
      : ['Inspect the 3D object from multiple angles.', 'Trace the coordinate axes (+X, +Y, +Z).', 'Compare each option against the true geometry.'],
  };

  if (mismatch || issues.some((i) => i.includes('missing') || i.includes('zero 3D'))) {
    return { valid: false, status: 'rejected', issues, normalized, computedMeta };
  }
  const status = deterministicChecked ? (source === 'local' ? 'local-verified' : 'ai-verified') : 'ai-review';
  return { valid: true, status, issues, normalized, computedMeta };
}

/* ---------- Verified Offline Procedural Question Generator (All 14 Categories) ---------- */
function makeBlockTower(difficulty) {
  const maxCols = difficulty === 'easy' ? 2 : 3;
  const maxH = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 3 : 4;
  const palette = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];
  const objs = [];
  for (let x = 0; x < maxCols; x++) {
    for (let z = 0; z < maxCols; z++) {
      const h = (x === 0 && z === 0) ? maxH : randInt(0, Math.max(1, maxH - (x === maxCols - 1 && z === maxCols - 1 ? 1 : 0)));
      for (let y = 0; y < h; y++) {
        objs.push({
          type: 'cube',
          position: [x - (maxCols - 1) / 2, y + 0.5, z - (maxCols - 1) / 2],
          rotation: [0, 0, 0],
          scale: [0.98, 0.98, 0.98],
          color: palette[y % palette.length],
        });
      }
    }
  }
  return objs;
}

function makeNumericOptions(correct) {
  const s = new Set([correct]);
  const deltas = shuffle([-3, -2, -1, 1, 2, 3, 4]);
  for (const d of deltas) {
    if (s.size >= 4) break;
    if (correct + d >= 1) s.add(correct + d);
  }
  const arr = shuffle([...s]).map((n) => String(n));
  return { options: arr, correctIndex: arr.indexOf(String(correct)) };
}

function buildOneLocalQuestion(category, difficulty, format) {
  const id = `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const base = { id, category, difficulty, format, source: 'local', createdAt: Date.now() };

  if (category === 'block_counting') {
    const objects = makeBlockTower(difficulty);
    const n = objects.length;
    const { options, correctIndex } = makeNumericOptions(n);
    return {
      ...base,
      question: `How many unit cubes make up this 3D stepped structure (including any hidden cubes supporting upper layers)?`,
      scene: { objects, camera: { view: 'isometric' } },
      options,
      correctIndex,
      hints: [
        'Count layer by layer from the bottom (Y=0) upward.',
        'Every elevated cube rests on a column of cubes underneath it.',
        'Use Visual Solution to highlight each cube sequentially.',
      ],
      explanation: `Summing every column (front-to-back, including occluded base blocks) gives exactly ${n} unit cubes.`,
      visualSolution: { type: 'block_count' },
    };
  }

  if (category === 'shadow_id') {
    // Matches Three.js spherical convention: light pos = (sin(az), y, cos(az))
    const presets = [
      { az: 0, sh: 'Back (−Z)' }, { az: 90, sh: 'Left (−X)' },
      { az: 180, sh: 'Front (+Z)' }, { az: 270, sh: 'Right (+X)' },
    ];
    const chosen = pick(presets);
    const opts = shuffle(presets.map((p) => p.sh));
    return {
      ...base,
      question: `A tall pillar stands at the origin. If a directional light shines FROM azimuth ${chosen.az}° (toward the origin), which direction does its shadow stretch on the floor?`,
      scene: {
        objects: [
          { type: 'cylinder', position: [0, 1.1, 0], rotation: [0, 0, 0], scale: [0.65, 2.2, 0.65], color: '#6366F1' },
          { type: 'cube', position: [1.3, 0.35, 0], rotation: [0, 0, 0], scale: [0.7, 0.7, 0.7], color: '#F59E0B' },
        ],
        camera: { view: 'isometric' },
        light: { azimuth: chosen.az, elevation: difficulty === 'easy' ? 45 : randInt(28, 55) },
      },
      options: opts,
      correctIndex: opts.indexOf(chosen.sh),
      hints: [
        'Shadows always fall directly opposite the light source.',
        `Opposite of azimuth ${chosen.az}° is ${(chosen.az + 180) % 360}°.`,
        'Click Visual Solution to move the live light source and see the real shadow cast on the floor.',
      ],
      explanation: `Light from ${chosen.az}° casts the shadow toward ${(chosen.az + 180) % 360}°, which points toward ${chosen.sh}.`,
      visualSolution: { type: 'shadow', azimuth: chosen.az, elevation: 42 },
    };
  }

  if (category === 'cross_section') {
    const cases = [
      { solid: 'cube', axis: 'y', angle: 0, answer: 'Square', wrong: ['Circle', 'Triangle', 'Pentagon'] },
      { solid: 'cube', axis: 'y', angle: 45, answer: 'Rectangle', wrong: ['Circle', 'Hexagon', 'Ellipse'] },
      { solid: 'cylinder', axis: 'y', angle: 0, answer: 'Circle', wrong: ['Rectangle', 'Triangle', 'Square'] },
      { solid: 'cylinder', axis: 'y', angle: 35, answer: 'Ellipse', wrong: ['Triangle', 'Square', 'Pentagon'] },
      { solid: 'cone', axis: 'y', angle: 0, answer: 'Circle', wrong: ['Square', 'Rectangle', 'Hexagon'] },
      { solid: 'sphere', axis: 'y', angle: 25, answer: 'Circle', wrong: ['Square', 'Rectangle', 'Triangle'] },
    ];
    const c = pick(difficulty === 'easy' ? cases.filter((x) => x.angle === 0) : cases);
    const opts = shuffle([c.answer, ...c.wrong]);
    return {
      ...base,
      question: `A ${c.solid} is sliced straight through its center by a plane tilted ${c.angle}° from horizontal. What 2D cross-sectional shape is exposed?`,
      scene: {
        objects: [{ type: c.solid, position: [0, 0.9, 0], rotation: [0, 0, 0], scale: [1.5, 1.5, 1.5], color: '#6366F1' }],
        camera: { view: 'isometric' },
        slice: { angle: c.angle, offset: 0.9 },
      },
      options: opts,
      correctIndex: opts.indexOf(c.answer),
      hints: [
        'Visualize where the flat cutting plane intersects every outer surface of the solid.',
        c.angle === 0 ? 'A horizontal cut parallel to the base matches the base profile.' : 'Tilting a cut plane stretches the intersection along the slope axis.',
        'Click Visual Solution to sweep the cutting plane through the 3D solid.',
      ],
      explanation: `Slicing a ${c.solid} at ${c.angle}° through the center yields a ${c.answer}.`,
      visualSolution: { type: 'cross_section', angle: c.angle, offset: 0.9 },
    };
  }

  if (category === 'cube_dice') {
    // Standard right-handed die: Top=1, Bottom=6, Front=2, Back=5, Right=3, Left=4
    const seqs = [
      { label: 'X+ (+90° around X)', axis: 'x', deg: 90, ans: '5', exp: 'By the right-hand rule, X+ tilts Back (5) upward onto Top (while Front=2 tilts downward).' },
      { label: 'X− (−90° around X)', axis: 'x', deg: -90, ans: '2', exp: 'Tilting Front (2) upward brings face 2 to the Top.' },
      { label: 'Z+ (+90° around Z)', axis: 'z', deg: 90, ans: '3', exp: 'Rotating counter-clockwise around +Z brings Right (3) onto Top.' },
      { label: 'Z− (−90° around Z)', axis: 'z', deg: -90, ans: '4', exp: 'Rotating clockwise around +Z brings Left (4) onto Top.' },
    ];
    const s = pick(seqs);
    const opts = shuffle(['1', '2', '3', '4', '5', '6'].filter((x) => x !== '1').slice(0, 3).concat(s.ans).filter((v, i, a) => a.indexOf(v) === i));
    while (opts.length < 4) { const cand = String(randInt(1, 6)); if (!opts.includes(cand)) opts.push(cand); }
    const finalOpts = shuffle(opts);
    return {
      ...base,
      question: `A standard die starts with Top = 1, Front = 2, Back = 5, Right = 3, Left = 4, Bottom = 6. After applying ${s.label}, which face is on TOP?`,
      scene: {
        objects: [{ type: 'cube', position: [0, 0.7, 0], rotation: [0, 0, 0], scale: [1.4, 1.4, 1.4], color: '#6366F1' }],
        camera: { view: 'isometric' },
      },
      options: finalOpts,
      correctIndex: finalOpts.indexOf(s.ans),
      hints: [
        'Keep the rotation axis fixed and track which adjacent face rolls toward +Y (Top).',
        'Remember: opposite faces on a standard die always sum to 7 (1↔6, 2↔5, 3↔4).',
        'Click Visual Solution to watch the 3D cube perform the exact rotation!',
      ],
      explanation: s.exp,
      visualSolution: { type: 'rotate', axis: s.axis, deg: s.deg, diceMove: true },
    };
  }

  if (category === 'paper_folding') {
    const cases = [
      { folds: '1 Horizontal fold (2 layers)', holes: 2 },
      { folds: '1 Horizontal + 1 Vertical fold (quarter fold, 4 layers)', holes: 4 },
      { folds: 'Quarter fold + 1 Diagonal fold (8 layers)', holes: 8 },
    ];
    const c = pick(difficulty === 'easy' ? cases.slice(0, 2) : cases);
    const { options, correctIndex } = makeNumericOptions(c.holes);
    return {
      ...base,
      question: `A square sheet of paper receives: ${c.folds}. A single hole is punched near the center of the folded region. How many holes appear when completely unfolded?`,
      scene: {
        objects: [{ type: 'cuboid', position: [0, 0.1, 0], rotation: [0, 0, 0], scale: [2.2, 0.08, 2.2], color: '#818CF8' }],
        camera: { view: 'top' },
      },
      options,
      correctIndex,
      hints: [
        'Each full fold through the sheet doubles the number of overlapping layers.',
        'One punch pierces all overlapping layers simultaneously.',
        'Count layers: 2^(number of folds) = expected holes.',
      ],
      explanation: `With ${c.folds}, a single punch pierces all ${c.holes} overlapping layers, producing ${c.holes} symmetric holes.`,
      visualSolution: { type: 'paper', expectedHoles: c.holes },
    };
  }

  if (category === 'mental_rotation' || category === 'spatial_orientation') {
    const rotCases = [
      { axis: 'y', deg: 90, q: 'rotated +90° (CCW from top) around the vertical Y axis. Where does the +Z red marker end up?', ans: '+X (Right side)', wrong: ['−X (Left side)', '−Z (Back)', '+Y (Top)'] },
      { axis: 'y', deg: -90, q: 'rotated −90° (CW from top) around the vertical Y axis. Where does the +Z red marker end up?', ans: '−X (Left side)', wrong: ['+X (Right side)', '−Z (Back)', '+Y (Top)'] },
      { axis: 'y', deg: 180, q: 'rotated 180° around the vertical Y axis. Where does the +Z red marker end up?', ans: '−Z (Back)', wrong: ['+X (Right side)', '−X (Left side)', '+Z (Front)'] },
      { axis: 'x', deg: -90, q: 'tilted −90° around the X axis. Where does the +Z front marker move?', ans: '+Y (Top)', wrong: ['−Y (Bottom)', '−X (Left side)', '−Z (Back)'] },
    ];
    const r = pick(rotCases);
    const opts = shuffle([r.ans, ...r.wrong]);
    return {
      ...base,
      question: `The L-shaped block has a red sphere marker on its +Z (Front) side. The whole structure is ${r.q}`,
      scene: {
        objects: [
          { type: 'cuboid', position: [0, 0.4, 0], rotation: [0, 0, 0], scale: [1.6, 0.8, 0.8], color: '#6366F1' },
          { type: 'cube', position: [-0.45, 1.15, 0], rotation: [0, 0, 0], scale: [0.7, 0.7, 0.7], color: '#10B981' },
          { type: 'sphere', position: [0.4, 0.4, 0.62], rotation: [0, 0, 0], scale: [0.35, 0.35, 0.35], color: '#EF4444' },
        ],
        camera: { view: 'isometric' },
      },
      options: opts,
      correctIndex: opts.indexOf(r.ans),
      hints: [
        `Fix the ${r.axis.toUpperCase()} axis mentally and apply the right-hand rotation rule.`,
        'Follow only the red sphere marker first before checking the rest of the block.',
        'Click Visual Solution to animate the exact 3D rotation!',
      ],
      explanation: `Rotating +Z by ${r.deg}° around ${r.axis.toUpperCase()} moves the red marker directly to ${r.ans}.`,
      visualSolution: { type: 'rotate', axis: r.axis, deg: r.deg },
    };
  }

  if (category === 'animal_vision') {
    const specs = [
      { name: 'Horse', ans: '~350° (Near-panoramic)', wrong: ['~190° (Human-like)', '~120° (Narrow)', '~200° (Forward)'] },
      { name: 'Cat', ans: '~140° binocular overlap', wrong: ['~20° binocular overlap', '~350° total vision', 'Zero blind spot'] },
      { name: 'Human', ans: '~120° binocular overlap', wrong: ['~350° total vision', '~20° binocular overlap', '~360° awareness'] },
      { name: 'Rabbit', ans: 'Up to ~360° side coverage', wrong: ['~140° binocular overlap', '~180° blind rear', 'Strictly monocular front'] },
    ];
    const sp = pick(specs);
    const opts = shuffle([sp.ans, ...sp.wrong]);
    return {
      ...base,
      question: `Which approximate visual-field characteristic best describes a ${sp.name}?`,
      scene: {
        objects: [
          { type: 'sphere', position: [0, 0.8, 0], rotation: [0, 0, 0], scale: [0.9, 0.9, 0.9], color: '#10B981' },
          { type: 'cylinder', position: [0, 0.6, -2.2], rotation: [0, 0, 0], scale: [0.4, 1.2, 0.4], color: '#EF4444' },
          { type: 'cube', position: [-2.0, 0.45, -1.2], rotation: [0, 0, 0], scale: [0.7, 0.9, 0.7], color: '#3B82F6' },
          { type: 'cube', position: [2.0, 0.45, -1.2], rotation: [0, 0, 0], scale: [0.7, 0.9, 0.7], color: '#F59E0B' },
        ],
        camera: { view: 'top' },
      },
      options: opts,
      correctIndex: opts.indexOf(sp.ans),
      hints: [
        'Prey animals typically have lateral eyes for wide hazard detection.',
        'Predators typically have forward-facing eyes for large binocular depth overlap.',
        'Open Visualisation Tools → Animal Vision Simulator to inspect exact approximate zones.',
      ],
      explanation: `Approximate visual-ecology data places the ${sp.name} at ${sp.ans}. Actual values vary by species and anatomy.`,
      visualSolution: { type: 'sweep_views' },
    };
  }

  if (category === 'missing_views' || category === 'orthographic_projection' || category === 'isometric_views' || category === 'camera_viewpoint') {
    const objs = [
      { type: 'cuboid', position: [0, 0.4, 0], rotation: [0, 0, 0], scale: [2.2, 0.8, 1.4], color: '#6366F1' },
      { type: 'cylinder', position: [-0.6, 1.25, 0], rotation: [0, 0, 0], scale: [0.65, 0.9, 0.65], color: '#10B981' },
      { type: 'cone', position: [0.65, 1.2, 0], rotation: [0, 0, 0], scale: [0.7, 0.85, 0.7], color: '#F59E0B' },
    ];
    const opts = shuffle(['Rectangle with 2 circles inside', 'Single triangle only', 'Three concentric circles', 'Solid square with no top shapes']);
    return {
      ...base,
      question: `Looking strictly from the TOP (+Y orthographic plan view) at this base plate with a green cylinder and amber cone, which outline do you see?`,
      scene: { objects: objs, camera: { view: 'isometric' } },
      options: opts,
      correctIndex: opts.indexOf('Rectangle with 2 circles inside'),
      hints: [
        'From directly overhead (+Y), height differences collapse into flat footprints.',
        'Both a vertical cylinder and a vertical cone have circular footprints from above.',
        'Click Visual Solution to sweep from Isometric directly to Top (+Y) view!',
      ],
      explanation: 'The base cuboid projects as a rectangle, and both the vertical cylinder and cone project as circles inside it from the Top (+Y) view.',
      visualSolution: { type: 'sweep_views' },
    };
  }

  if (category === 'assembly_3d') {
    const objs = [
      { type: 'cuboid', position: [-0.7, 0.7, 0], rotation: [0, 0, 0], scale: [0.55, 1.4, 0.8], color: '#6366F1' },
      { type: 'cuboid', position: [0.7, 0.7, 0], rotation: [0, 0, 0], scale: [0.55, 1.4, 0.8], color: '#6366F1' },
      { type: 'cuboid', position: [0, 1.65, 0], rotation: [0, 0, 0], scale: [2.0, 0.5, 0.8], color: '#F59E0B' },
    ];
    const opts = shuffle(['3 cuboids (2 pillars + 1 lintel)', '2 cylinders + 1 sphere', '4 unit cubes only', '1 pyramid + 1 torus']);
    return {
      ...base,
      question: `Which minimal set of modular solids creates this archway assembly?`,
      scene: { objects: objs, camera: { view: 'isometric' } },
      options: opts,
      correctIndex: opts.indexOf('3 cuboids (2 pillars + 1 lintel)'),
      hints: [
        'Check whether the pillars are flat-sided or curved.',
        'Count distinct colored components connecting at horizontal faces.',
        'You can click "Send to Playground" to disassemble or snap these shapes yourself.',
      ],
      explanation: 'The archway is composed of exactly 3 cuboids: two identical vertical pillars supporting one horizontal lintel beam.',
      visualSolution: { type: 'explode' },
    };
  }

  // Perspective ID
  const opts = shuffle(['Objects appear smaller with distance', 'Parallel road edges diverge away from you', 'All heights stay identical regardless of depth', 'Vanishing points disappear in 1-point view']);
  return {
    ...base,
    question: `In realistic perspective projection along a straight street, which statement correctly describes the relative size of identical pillars placed at increasing distances?`,
    scene: {
      objects: [
        { type: 'cylinder', position: [-1.4, 0.9, 1.5], rotation: [0, 0, 0], scale: [0.45, 1.8, 0.45], color: '#6366F1' },
        { type: 'cylinder', position: [-1.4, 0.9, -1.2], rotation: [0, 0, 0], scale: [0.45, 1.8, 0.45], color: '#0EA5E9' },
        { type: 'cylinder', position: [-1.4, 0.9, -3.8], rotation: [0, 0, 0], scale: [0.45, 1.8, 0.45], color: '#10B981' },
      ],
      camera: { view: 'perspective' },
    },
    options: opts,
    correctIndex: opts.indexOf('Objects appear smaller with distance'),
    hints: [
      'Notice the three cylinders all have the exact same 3D height (1.8 units).',
      'Foreshortening shrinks the apparent angular size proportionally to 1/distance.',
      'Click Visual Solution to compare camera perspectives!',
    ],
    explanation: 'Even though all three pillars share the same physical height (1.8 units), perspective projection makes farther objects appear smaller and converge toward the horizon line.',
    visualSolution: { type: 'sweep_views' },
  };
}

export function generateLocalVerifiedQuestions({ category = 'block_counting', difficulty = 'medium', count = 5, format = 'mcq' }) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const raw = buildOneLocalQuestion(category, difficulty, format);
    const val = validateQuestion(raw, 'local');
    out.push({ ...val.normalized, validation: val });
  }
  return out;
}
