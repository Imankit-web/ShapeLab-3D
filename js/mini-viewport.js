/* ShapeLab 3D — Shared Three.js Mini-Viewport & Utility Helpers (light & dark theme aware) */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const _liveViewports = new Set();

export function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}

export function syncMiniViewportThemes() {
  const dark = isDarkTheme();
  const bgCol = dark ? 0x0F172A : 0xF8FAFC;
  const gridCenter = dark ? 0x475569 : 0xCBD5E1;
  const gridLine = dark ? 0x1E293B : 0xE2E8F0;
  for (const entry of _liveViewports) {
    if (entry.customBg) continue;
    entry.scene.background = new THREE.Color(bgCol);
    entry.scene.traverse((obj) => {
      if (obj.isGridHelper) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (mats[0]) mats[0].color.setHex(gridCenter);
        if (mats[1]) mats[1].color.setHex(gridLine);
      }
    });
  }
}

export function createMiniViewport(container, {
  camPos = [4.6, 3.6, 4.8],
  bg = null,
  ortho = false,
  orthoSize = 5.5,
  fov = 42,
  shadows = false,
  grid = false,
  target = [0, 0, 0],
} = {}) {
  const customBg = bg !== null && bg !== 0xF8FAFC;
  const resolvedBg = customBg ? bg : (isDarkTheme() ? 0x0F172A : 0xF8FAFC);
  const w = Math.max(container.clientWidth || 360, 180);
  const h = Math.max(container.clientHeight || 280, 160);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(resolvedBg);

  let camera;
  if (ortho) {
    const a = w / h;
    camera = new THREE.OrthographicCamera(
      (-orthoSize * a) / 2, (orthoSize * a) / 2,
      orthoSize / 2, -orthoSize / 2, -60, 100
    );
  } else {
    camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 300);
  }
  camera.position.set(...camPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.target.set(...target);
  controls.update();

  scene.add(new THREE.AmbientLight(0xFFFFFF, 0.68));
  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xCBD5E1, 0.45));
  const key = new THREE.DirectionalLight(0xFFFFFF, 1.2);
  key.position.set(6, 10, 8);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -6;
    key.shadow.camera.right = 6;
    key.shadow.camera.top = 6;
    key.shadow.camera.bottom = -6;
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.025;
  }
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(0xE0E7FF, 0.4);
  fill.position.set(-6, 3, -6);
  scene.add(fill);

  if (grid) {
    const dark = isDarkTheme();
    scene.add(new THREE.GridHelper(10, 10, dark ? 0x475569 : 0xCBD5E1, dark ? 0x1E293B : 0xE2E8F0));
  }

  const regEntry = { scene, customBg };
  _liveViewports.add(regEntry);

  let disposed = false;
  let rafId = 0;
  let onFrame = null;

  const loop = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);
    controls.update();
    if (onFrame) onFrame();
    renderer.render(scene, camera);
  };
  loop();

  const onResize = () => {
    if (disposed) return;
    const nw = container.clientWidth;
    const nh = container.clientHeight;
    if (nw <= 0 || nh <= 0) return;
    const a = nw / nh;
    if (ortho) {
      camera.left = (-orthoSize * a) / 2;
      camera.right = (orthoSize * a) / 2;
      camera.top = orthoSize / 2;
      camera.bottom = -orthoSize / 2;
    } else {
      camera.aspect = a;
    }
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  ro?.observe(container);

  return {
    scene, camera, renderer, controls, keyLight: key,
    setOnFrame(fn) { onFrame = fn; },
    dispose() {
      disposed = true;
      _liveViewports.delete(regEntry);
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      controls.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function disposeObjectTree(obj) {
  obj.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) {
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
}

export function makeFaceTexture(label, bgColor = '#FFFFFF', textColor = '#1E293B', pipCount = 0) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);

  if (pipCount >= 1 && pipCount <= 6) {
    const pos = {
      1: [[128, 128]],
      2: [[76, 76], [180, 180]],
      3: [[76, 76], [128, 128], [180, 180]],
      4: [[76, 76], [180, 76], [76, 180], [180, 180]],
      5: [[76, 76], [180, 76], [128, 128], [76, 180], [180, 180]],
      6: [[76, 68], [180, 68], [76, 128], [180, 128], [76, 188], [180, 188]],
    }[pipCount];
    ctx.fillStyle = textColor;
    for (const [x, y] of pos) {
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = textColor;
    ctx.font = 'bold 116px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 134);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function addEdgeLines(mesh, color = 0x1E293B, threshold = 18) {
  const line = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, threshold),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72 })
  );
  line.raycast = () => {};
  mesh.add(line);
  return line;
}

export function projectVoxelsTo2D(voxels, view) {
  const grid = Array.from({ length: 3 }, () => Array(3).fill(-1));
  for (const [x, y, z] of voxels) {
    let u, v, d;
    if (view === 'front') { u = x; v = 2 - y; d = z; }
    else if (view === 'side') { u = 2 - z; v = 2 - y; d = x; }
    else if (view === 'back') { u = 2 - x; v = 2 - y; d = 2 - z; }
    else { u = x; v = z; d = y; }
    if (v >= 0 && v < 3 && u >= 0 && u < 3 && d > grid[v][u]) grid[v][u] = d;
  }
  return grid;
}

export function voxelGridToSVG(grid, label = '', size = 94) {
  const shades = ['#C7D2FE', '#818CF8', '#6366F1', '#4338CA'];
  let cells = '';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const d = grid[r][c];
      const fill = d >= 0 ? shades[Math.min(d, 3)] : '#FFFFFF';
      const stroke = d >= 0 ? '#4F46E5' : '#E2E8F0';
      cells += `<rect x="${c * 28 + 8}" y="${r * 28 + 8}" width="25" height="25" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
    }
  }
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-label="${label}">${cells}</svg>`;
}
