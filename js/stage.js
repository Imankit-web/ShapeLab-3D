/* ShapeLab 3D — Render-on-demand 3D stage used by the newer labs (no permanent animation loop) */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeObjectTree } from './mini-viewport.js';

export function createStage(container, {
  camPos = [6, 5, 8], target = [0, 0.5, 0], fov = 45, bg = 0xF8FAFC, shadows = false, onRender = null,
} = {}) {
  const w = Math.max(container.clientWidth, 200);
  const h = Math.max(container.clientHeight, 160);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 600);
  camera.position.set(...camPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  controls.update();

  let raf = 0, disposed = false;
  const stage = {
    scene, camera, renderer, controls, container,
    size: () => ({ w: Math.max(container.clientWidth, 1), h: Math.max(container.clientHeight, 1) }),
    renderNow() {
      if (disposed) return;
      cancelAnimationFrame(raf); raf = 0;
      if (onRender) onRender(stage); else renderer.render(scene, stage.camera);
    },
    invalidate() { if (!raf && !disposed) raf = requestAnimationFrame(() => { raf = 0; stage.renderNow(); }); },
    resize() {
      const { w: nw, h: nh } = stage.size();
      if (nw < 2 || nh < 2) return;
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      stage.onResize?.();
      stage.invalidate();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      controls.dispose();
      scene.traverse((o) => o.shadow?.map?.dispose());
      disposeObjectTree(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  controls.addEventListener('change', () => stage.invalidate());
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => stage.resize()) : null;
  ro?.observe(container);
  stage.invalidate();
  return stage;
}

export function textSprite(text, { color = '#1E293B', bg = 'rgba(255,255,255,0.92)', height = 0.36 } = {}) {
  const c = document.createElement('canvas');
  let ctx = c.getContext('2d');
  const font = '600 34px Inter, system-ui, sans-serif';
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(text).width) + 30;
  c.height = 52;
  ctx = c.getContext('2d');
  ctx.font = font;
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(1, 1, c.width - 2, c.height - 2, 12); ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set((height * c.width) / c.height, height, 1);
  sprite.renderOrder = 900;
  return sprite;
}
