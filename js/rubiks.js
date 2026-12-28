/* ShapeLab 3D — True State-Tracked 3x3x3 Rubik's Cube Simulator (27 Real Cubies) */
import * as THREE from 'three';

const FACE_COLORS = {
  R: 0xDC2626, // +X Right  = Red
  L: 0xF97316, // -X Left   = Orange
  U: 0xFFFFFF, // +Y Up     = White
  D: 0xFACC15, // -Y Down   = Yellow
  F: 0x16A34A, // +Z Front  = Green
  B: 0x2563EB, // -Z Back   = Blue
  CORE: 0x1E293B,
};

// Standard Singmaster notation mapped to axis, layer coordinate (-1/0/1), and rotation angle
const MOVES = {
  R:  { axis: 'x', layer: 1,  angle: -Math.PI / 2 },
  "R'": { axis: 'x', layer: 1,  angle:  Math.PI / 2 },
  L:  { axis: 'x', layer: -1, angle:  Math.PI / 2 },
  "L'": { axis: 'x', layer: -1, angle: -Math.PI / 2 },
  M:  { axis: 'x', layer: 0,  angle:  Math.PI / 2 },
  "M'": { axis: 'x', layer: 0,  angle: -Math.PI / 2 },
  U:  { axis: 'y', layer: 1,  angle: -Math.PI / 2 },
  "U'": { axis: 'y', layer: 1,  angle:  Math.PI / 2 },
  D:  { axis: 'y', layer: -1, angle:  Math.PI / 2 },
  "D'": { axis: 'y', layer: -1, angle: -Math.PI / 2 },
  E:  { axis: 'y', layer: 0,  angle:  Math.PI / 2 },
  "E'": { axis: 'y', layer: 0,  angle: -Math.PI / 2 },
  F:  { axis: 'z', layer: 1,  angle: -Math.PI / 2 },
  "F'": { axis: 'z', layer: 1,  angle:  Math.PI / 2 },
  B:  { axis: 'z', layer: -1, angle:  Math.PI / 2 },
  "B'": { axis: 'z', layer: -1, angle: -Math.PI / 2 },
  S:  { axis: 'z', layer: 0,  angle: -Math.PI / 2 },
  "S'": { axis: 'z', layer: 0,  angle:  Math.PI / 2 },
};

function invertMove(m) {
  return m.endsWith("'") ? m.slice(0, -1) : `${m}'`;
}

export class RubiksCubeEngine {
  constructor(scene, onStateChange = () => {}) {
    this.scene = scene;
    this.onStateChange = onStateChange;
    // Whole-cube display wrapper (rotates entire cube without mutating internal puzzle state!)
    this.displayGroup = new THREE.Group();
    this.puzzleGroup = new THREE.Group();
    this.displayGroup.add(this.puzzleGroup);
    this.scene.add(this.displayGroup);

    this.cubies = [];
    this.history = [];
    this.redoStack = [];
    this.queue = [];
    this.animating = false;
    this._raf = null;

    this.reset();
  }

  _buildCubies() {
    this.cubies.forEach((c) => {
      c.geometry.dispose();
      c.material.forEach((m) => m.dispose());
      this.puzzleGroup.remove(c);
    });
    this.cubies = [];

    const size = 0.94;
    const step = 1.0;
    const geo = new THREE.BoxGeometry(size, size, size);

    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
          const mats = [
            new THREE.MeshStandardMaterial({ color: x === 1 ? FACE_COLORS.R : FACE_COLORS.CORE, roughness: 0.35 }),
            new THREE.MeshStandardMaterial({ color: x === -1 ? FACE_COLORS.L : FACE_COLORS.CORE, roughness: 0.35 }),
            new THREE.MeshStandardMaterial({ color: y === 1 ? FACE_COLORS.U : FACE_COLORS.CORE, roughness: 0.35 }),
            new THREE.MeshStandardMaterial({ color: y === -1 ? FACE_COLORS.D : FACE_COLORS.CORE, roughness: 0.35 }),
            new THREE.MeshStandardMaterial({ color: z === 1 ? FACE_COLORS.F : FACE_COLORS.CORE, roughness: 0.35 }),
            new THREE.MeshStandardMaterial({ color: z === -1 ? FACE_COLORS.B : FACE_COLORS.CORE, roughness: 0.35 }),
          ];
          const mesh = new THREE.Mesh(geo.clone(), mats);
          mesh.position.set(x * step, y * step, z * step);
          mesh.add(new THREE.LineSegments(
            new THREE.EdgesGeometry(mesh.geometry),
            new THREE.LineBasicMaterial({ color: 0x0F172A })
          ));
          // Explicit integer logical grid coords
          mesh.userData.grid = { x, y, z };
          this.puzzleGroup.add(mesh);
          this.cubies.push(mesh);
        }
      }
    }
    geo.dispose();
  }

  reset() {
    if (this.animating) return;
    this.displayGroup.rotation.set(0, 0, 0);
    this._buildCubies();
    this.history = [];
    this.redoStack = [];
    this.onStateChange();
  }

  rotateWhole(axis, deg) {
    // Rotates display wrapper ONLY — preserves puzzle logical state!
    this.displayGroup.rotation[axis] += (deg * Math.PI) / 180;
    this.onStateChange();
  }

  applyMove(notation, { record = true, animate = true } = {}) {
    const def = MOVES[notation];
    if (!def) return false;
    if (animate && this.animating) {
      this.queue.push({ notation, record, animate });
      return true;
    }

    const affected = this.cubies.filter((c) => Math.round(c.userData.grid[def.axis]) === def.layer);

    const drainNext = () => {
      if (this.queue.length) {
        const next = this.queue.shift();
        this.applyMove(next.notation, { record: next.record, animate: next.animate });
      }
    };

    const commit = () => {
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(def.axis === 'x' ? 1 : 0, def.axis === 'y' ? 1 : 0, def.axis === 'z' ? 1 : 0),
        def.angle
      );
      affected.forEach((c) => {
        c.position.applyQuaternion(q);
        c.position.set(Math.round(c.position.x), Math.round(c.position.y), Math.round(c.position.z));
        c.quaternion.premultiply(q).normalize();
        c.userData.grid = { x: c.position.x, y: c.position.y, z: c.position.z };
      });
      if (record) {
        this.history.push(notation);
        this.redoStack = [];
      }
      this.animating = false;
      this.onStateChange();
      drainNext();
    };

    if (!animate) {
      commit();
      return true;
    }

    // Smooth animated pivot turn
    this.animating = true;
    const pivot = new THREE.Group();
    this.puzzleGroup.add(pivot);
    affected.forEach((c) => pivot.attach(c));

    const start = performance.now();
    const duration = 200;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      pivot.rotation[def.axis] = def.angle * ease;
      if (t < 1) {
        this._raf = requestAnimationFrame(tick);
      } else {
        pivot.rotation[def.axis] = def.angle;
        pivot.updateMatrixWorld(true);
        affected.forEach((c) => {
          this.puzzleGroup.attach(c);
          c.position.set(Math.round(c.position.x), Math.round(c.position.y), Math.round(c.position.z));
          c.userData.grid = { x: c.position.x, y: c.position.y, z: c.position.z };
        });
        this.puzzleGroup.remove(pivot);
        if (record) {
          this.history.push(notation);
          this.redoStack = [];
        }
        this.animating = false;
        this.onStateChange();
        drainNext();
      }
    };
    this._raf = requestAnimationFrame(tick);
    return true;
  }

  undo() {
    if (this.animating || !this.history.length) return;
    const last = this.history.pop();
    this.redoStack.push(last);
    this.applyMove(invertMove(last), { record: false, animate: true });
  }

  redo() {
    if (this.animating || !this.redoStack.length) return;
    const next = this.redoStack.pop();
    this.history.push(next);
    this.applyMove(next, { record: false, animate: true });
  }

  scramble(count = 10) {
    if (this.animating) return;
    const pool = ['R', "R'", 'L', "L'", 'U', "U'", 'D', "D'", 'F', "F'", 'B', "B'"];
    for (let i = 0; i < count; i++) {
      const m = pool[Math.floor(Math.random() * pool.length)];
      this.applyMove(m, { record: true, animate: false });
    }
    this.onStateChange();
  }

  getStickerColorOnFace(face) {
    // Returns 3x3 array of sticker colors facing given direction in puzzle local space
    const axis = face === 'R' || face === 'L' ? 'x' : face === 'U' || face === 'D' ? 'y' : 'z';
    const layer = face === 'R' || face === 'U' || face === 'F' ? 1 : -1;
    const targetNormal = new THREE.Vector3(
      face === 'R' ? 1 : face === 'L' ? -1 : 0,
      face === 'U' ? 1 : face === 'D' ? -1 : 0,
      face === 'F' ? 1 : face === 'B' ? -1 : 0
    );
    const localNormals = [
      new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
    ];
    const center = this.cubies.find((c) => c.userData.grid[axis] === layer &&
      Object.entries(c.userData.grid).filter(([k, v]) => k !== axis && v === 0).length === 2);
    if (!center) return '#FFFFFF';
    let best = 0, bestDot = -2;
    localNormals.forEach((n, i) => {
      const wn = n.clone().applyQuaternion(center.quaternion);
      const d = wn.dot(targetNormal);
      if (d > bestDot) { bestDot = d; best = i; }
    });
    return '#' + center.material[best].color.getHexString();
  }

  getOrientationSummary() {
    const r = this.displayGroup.rotation;
    const deg = (v) => Math.round(((v * 180) / Math.PI) % 360);
    return `Whole Cube: X ${deg(r.x)}° · Y ${deg(r.y)}° · Z ${deg(r.z)}° · Moves: ${this.history.length}`;
  }

  dispose() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this.cubies.forEach((c) => {
      c.geometry.dispose();
      c.material.forEach((m) => m.dispose());
    });
    this.scene.remove(this.displayGroup);
  }
}
