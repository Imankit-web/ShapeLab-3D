/* ShapeLab 3D — Recognizable Procedural 3D Animal Models (Facing +Z Front) */
import * as THREE from 'three';

function mat(color, roughness = 0.58) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 });
}

function addPart(group, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  group.add(m);
  return m;
}

function addEyes(group, xOff, y, z, r = 0.055) {
  const eyeM = mat(0x0F172A, 0.25);
  addPart(group, new THREE.SphereGeometry(r, 12, 12), eyeM, [xOff, y, z]);
  addPart(group, new THREE.SphereGeometry(r, 12, 12), eyeM, [-xOff, y, z]);
}

export const ANIMAL_META = {
  elephant: { name: 'Elephant', tip: 'Wide ears & long curved trunk make Front/Back distinct from Side.' },
  horse: { name: 'Horse', tip: 'Tall neck, upright mane, and long flowing tail clearly mark Front vs Back.' },
  dog: { name: 'Dog', tip: 'Floppy ears, forward snout, and raised tail distinguish Left vs Right.' },
  cat: { name: 'Cat', tip: 'Pointed triangular ears, compact body, and curved upward tail.' },
  bird: { name: 'Bird', tip: 'Sharp beak points +Z Front; spread wings stand out dramatically from Top view.' },
  fish: { name: 'Fish', tip: 'Streamlined body with upright dorsal fin and wide vertical tail fin (+Z head).' },
  butterfly: { name: 'Butterfly', tip: 'Symmetric upper/lower wings look widest from Top/Bottom and razor-thin from Side.' },
};

export function buildAnimalModel(type) {
  const g = new THREE.Group();
  const body = () => {
    switch (type) {
      case 'elephant': {
        const gray = mat(0x94A3B8), dark = mat(0x64748B), ivory = mat(0xFEF3C7);
        // Body
        addPart(g, new THREE.SphereGeometry(0.68, 22, 18), gray, [0, 0.9, 0], [0, 0, 0], [0.92, 0.85, 1.32]);
        // Head
        addPart(g, new THREE.SphereGeometry(0.46, 20, 16), gray, [0, 1.15, 0.92]);
        // Big ears
        addPart(g, new THREE.SphereGeometry(0.38, 16, 14), dark, [0.56, 1.18, 0.72], [0, -0.35, 0], [0.22, 1.05, 0.95]);
        addPart(g, new THREE.SphereGeometry(0.38, 16, 14), dark, [-0.56, 1.18, 0.72], [0, 0.35, 0], [0.22, 1.05, 0.95]);
        // Trunk segments curving forward & slightly up at tip
        addPart(g, new THREE.CylinderGeometry(0.14, 0.11, 0.55, 14), gray, [0, 0.86, 1.32], [0.35, 0, 0]);
        addPart(g, new THREE.CylinderGeometry(0.11, 0.08, 0.45, 14), gray, [0, 0.45, 1.44], [-0.15, 0, 0]);
        // Tusks
        addPart(g, new THREE.ConeGeometry(0.05, 0.42, 10), ivory, [0.2, 0.85, 1.38], [1.15, 0.12, 0]);
        addPart(g, new THREE.ConeGeometry(0.05, 0.42, 10), ivory, [-0.2, 0.85, 1.38], [1.15, -0.12, 0]);
        // 4 sturdy legs
        [[-0.36, 0.35, 0.5], [0.36, 0.35, 0.5], [-0.36, 0.35, -0.52], [0.36, 0.35, -0.52]].forEach((p) => {
          addPart(g, new THREE.CylinderGeometry(0.16, 0.18, 0.72, 14), gray, p);
        });
        // Tail
        addPart(g, new THREE.CylinderGeometry(0.04, 0.03, 0.5, 8), dark, [0, 0.72, -0.96], [-0.38, 0, 0]);
        addEyes(g, 0.22, 1.24, 1.29, 0.05);
        break;
      }
      case 'horse': {
        const brown = mat(0x92400E), mane = mat(0x451A03);
        // Torso
        addPart(g, new THREE.SphereGeometry(0.5, 20, 16), brown, [0, 1.05, 0], [0, 0, 0], [0.76, 0.8, 1.75]);
        // Neck & Head
        addPart(g, new THREE.CylinderGeometry(0.18, 0.28, 0.9, 14), brown, [0, 1.56, 0.78], [0.55, 0, 0]);
        addPart(g, new THREE.BoxGeometry(0.32, 0.32, 0.72), brown, [0, 1.92, 1.22], [0.22, 0, 0]);
        // Ears
        addPart(g, new THREE.ConeGeometry(0.06, 0.24, 8), brown, [0.1, 2.16, 0.98]);
        addPart(g, new THREE.ConeGeometry(0.06, 0.24, 8), brown, [-0.1, 2.16, 0.98]);
        // Mane
        addPart(g, new THREE.BoxGeometry(0.1, 0.78, 0.26), mane, [0, 1.66, 0.62], [0.55, 0, 0]);
        // Legs
        [[-0.24, 0.45, 0.58], [0.24, 0.45, 0.58], [-0.24, 0.45, -0.6], [0.24, 0.45, -0.6]].forEach((p) => {
          addPart(g, new THREE.CylinderGeometry(0.08, 0.065, 0.92, 10), brown, p);
        });
        // Tail
        addPart(g, new THREE.ConeGeometry(0.12, 0.78, 10), mane, [0, 0.92, -1.04], [-0.3, 0, 0]);
        addEyes(g, 0.16, 1.98, 1.22, 0.042);
        break;
      }
      case 'dog': {
        const tan = mat(0xD97706), ear = mat(0x78350F), nose = mat(0x0F172A);
        addPart(g, new THREE.SphereGeometry(0.45, 20, 16), tan, [0, 0.72, 0], [0, 0, 0], [0.78, 0.76, 1.5]);
        addPart(g, new THREE.SphereGeometry(0.32, 18, 16), tan, [0, 1.06, 0.68]);
        // Snout
        addPart(g, new THREE.CylinderGeometry(0.1, 0.14, 0.34, 12), tan, [0, 0.98, 0.98], [Math.PI / 2, 0, 0]);
        addPart(g, new THREE.SphereGeometry(0.07, 10, 10), nose, [0, 1.0, 1.16]);
        // Floppy ears
        addPart(g, new THREE.BoxGeometry(0.1, 0.42, 0.22), ear, [0.3, 0.96, 0.64], [0.1, 0, -0.25]);
        addPart(g, new THREE.BoxGeometry(0.1, 0.42, 0.22), ear, [-0.3, 0.96, 0.64], [0.1, 0, 0.25]);
        // Legs
        [[-0.22, 0.28, 0.42], [0.22, 0.28, 0.42], [-0.22, 0.28, -0.45], [0.22, 0.28, -0.45]].forEach((p) => {
          addPart(g, new THREE.CylinderGeometry(0.085, 0.075, 0.56, 10), tan, p);
        });
        // Raised wagging tail
        addPart(g, new THREE.CylinderGeometry(0.045, 0.06, 0.52, 8), ear, [0, 0.96, -0.78], [0.65, 0, 0]);
        addEyes(g, 0.14, 1.14, 0.92, 0.045);
        break;
      }
      case 'cat': {
        const slate = mat(0x64748B), pink = mat(0xF472B6);
        addPart(g, new THREE.SphereGeometry(0.4, 20, 16), slate, [0, 0.64, 0], [0, 0, 0], [0.76, 0.72, 1.48]);
        addPart(g, new THREE.SphereGeometry(0.3, 18, 16), slate, [0, 0.98, 0.62]);
        // Pointed ears
        addPart(g, new THREE.ConeGeometry(0.11, 0.28, 4), slate, [0.18, 1.28, 0.58], [0, 0.4, -0.15]);
        addPart(g, new THREE.ConeGeometry(0.11, 0.28, 4), slate, [-0.18, 1.28, 0.58], [0, -0.4, 0.15]);
        addPart(g, new THREE.SphereGeometry(0.055, 10, 10), pink, [0, 0.93, 0.9]);
        [[-0.19, 0.26, 0.38], [0.19, 0.26, 0.38], [-0.19, 0.26, -0.4], [0.19, 0.26, -0.4]].forEach((p) => {
          addPart(g, new THREE.CylinderGeometry(0.075, 0.065, 0.52, 10), slate, p);
        });
        // Tall curved upright tail
        addPart(g, new THREE.CylinderGeometry(0.045, 0.05, 0.72, 8), slate, [0, 1.02, -0.68], [-0.25, 0, 0]);
        addPart(g, new THREE.SphereGeometry(0.05, 8, 8), slate, [0, 1.38, -0.78]);
        addEyes(g, 0.13, 1.04, 0.85, 0.045);
        break;
      }
      case 'bird': {
        const blue = mat(0x2563EB), wing = mat(0x1D4ED8), beak = mat(0xF59E0B), belly = mat(0xE0E7FF);
        addPart(g, new THREE.SphereGeometry(0.45, 20, 16), blue, [0, 0.95, 0], [-0.22, 0, 0], [0.82, 0.76, 1.28]);
        addPart(g, new THREE.SphereGeometry(0.32, 16, 14), belly, [0, 0.84, 0.16], [0, 0, 0], [0.7, 0.65, 0.9]);
        addPart(g, new THREE.SphereGeometry(0.28, 18, 16), blue, [0, 1.28, 0.48]);
        // Beak pointing +Z
        addPart(g, new THREE.ConeGeometry(0.08, 0.34, 8), beak, [0, 1.24, 0.82], [Math.PI / 2, 0, 0]);
        // Spread wings
        addPart(g, new THREE.BoxGeometry(1.15, 0.08, 0.56), wing, [0.8, 1.05, -0.02], [0, -0.18, 0.25]);
        addPart(g, new THREE.BoxGeometry(1.15, 0.08, 0.56), wing, [-0.8, 1.05, -0.02], [0, 0.18, -0.25]);
        // Tail feathers
        addPart(g, new THREE.BoxGeometry(0.46, 0.08, 0.62), wing, [0, 0.94, -0.78], [0.22, 0, 0]);
        // Legs
        addPart(g, new THREE.CylinderGeometry(0.035, 0.035, 0.52, 8), beak, [0.14, 0.34, 0.04]);
        addPart(g, new THREE.CylinderGeometry(0.035, 0.035, 0.52, 8), beak, [-0.14, 0.34, 0.04]);
        addEyes(g, 0.14, 1.34, 0.68, 0.042);
        break;
      }
      case 'fish': {
        const teal = mat(0x0EA5E9), fin = mat(0xF59E0B);
        addPart(g, new THREE.SphereGeometry(0.55, 22, 18), teal, [0, 1.0, 0], [0, 0, 0], [0.46, 0.86, 1.55]);
        // Tail fin (vertical fan at -Z)
        const tailShape = new THREE.Shape();
        tailShape.moveTo(0, 0); tailShape.lineTo(0.65, 0.52); tailShape.lineTo(0.48, 0); tailShape.lineTo(0.65, -0.52); tailShape.closePath();
        const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.06, bevelEnabled: false });
        tailGeo.rotateY(Math.PI / 2); tailGeo.translate(-0.03, 0, 0);
        addPart(g, tailGeo, fin, [0, 1.0, -0.72]);
        // Dorsal fin
        const dorsShape = new THREE.Shape();
        dorsShape.moveTo(0, 0); dorsShape.lineTo(-0.55, 0.42); dorsShape.lineTo(-0.7, 0); dorsShape.closePath();
        const dGeo = new THREE.ExtrudeGeometry(dorsShape, { depth: 0.06, bevelEnabled: false });
        dGeo.rotateY(Math.PI / 2); dGeo.translate(-0.03, 0, 0);
        addPart(g, dGeo, fin, [0, 1.42, 0.25]);
        // Side pectoral fins
        addPart(g, new THREE.ConeGeometry(0.2, 0.42, 6), fin, [0.34, 0.9, 0.24], [0.4, 0, -1.1]);
        addPart(g, new THREE.ConeGeometry(0.2, 0.42, 6), fin, [-0.34, 0.9, 0.24], [0.4, 0, 1.1]);
        addEyes(g, 0.19, 1.12, 0.62, 0.055);
        break;
      }
      case 'butterfly': {
        const bodyM = mat(0x1E293B), wTop = mat(0x6366F1, 0.45), wBot = mat(0xF59E0B, 0.45);
        // Thorax + abdomen along Z
        addPart(g, new THREE.CylinderGeometry(0.11, 0.08, 1.35, 12), bodyM, [0, 0.9, 0], [Math.PI / 2, 0, 0]);
        addPart(g, new THREE.SphereGeometry(0.14, 12, 12), bodyM, [0, 0.92, 0.72]);
        // Antennae
        addPart(g, new THREE.CylinderGeometry(0.015, 0.015, 0.48, 6), bodyM, [0.1, 1.08, 0.95], [0.9, 0, -0.35]);
        addPart(g, new THREE.CylinderGeometry(0.015, 0.015, 0.48, 6), bodyM, [-0.1, 1.08, 0.95], [0.9, 0, 0.35]);
        // Upper wings
        const upW = new THREE.Shape();
        upW.moveTo(0, 0); upW.bezierCurveTo(0.6, 0.85, 1.45, 0.75, 1.35, 0.1); upW.bezierCurveTo(1.25, -0.25, 0.4, -0.1, 0, 0);
        const uwGeoR = new THREE.ExtrudeGeometry(upW, { depth: 0.04, bevelEnabled: false });
        uwGeoR.rotateX(-Math.PI / 2);
        const uwGeoL = uwGeoR.clone(); uwGeoL.scale(-1, 1, 1);
        addPart(g, uwGeoR, wTop, [0.05, 0.94, 0.1], [0, 0, 0.2]);
        addPart(g, uwGeoL, wTop, [-0.05, 0.94, 0.1], [0, 0, -0.2]);
        // Lower wings
        addPart(g, new THREE.CircleGeometry(0.56, 20), wBot, [0.58, 0.88, -0.34], [-Math.PI / 2, 0, 0], [1.05, 0.85, 1]);
        addPart(g, new THREE.CircleGeometry(0.56, 20), wBot, [-0.58, 0.88, -0.34], [-Math.PI / 2, 0, 0], [1.05, 0.85, 1]);
        break;
      }
    }
  };
  body();

  // Center vertically cleanly for nice orbiting
  const box = new THREE.Box3().setFromObject(g);
  const center = box.getCenter(new THREE.Vector3());
  g.children.forEach((c) => c.position.sub(new THREE.Vector3(center.x, box.min.y, center.z)));
  return g;
}

export function buildDirectionRing() {
  const grp = new THREE.Group();
  const makeTag = (text, col, pos) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 42;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(2, 2, 124, 38, 9); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = col; ctx.font = 'bold 18px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 64, 22);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.position.set(...pos); sp.scale.set(0.85, 0.28, 1); sp.renderOrder = 10;
    return sp;
  };
  grp.add(makeTag('FRONT (+Z)', '#2563EB', [0, 0.12, 2.35]));
  grp.add(makeTag('BACK (−Z)', '#64748B', [0, 0.12, -2.35]));
  grp.add(makeTag('RIGHT (+X)', '#DC2626', [2.35, 0.12, 0]));
  grp.add(makeTag('LEFT (−X)', '#059669', [-2.35, 0.12, 0]));
  return grp;
}
