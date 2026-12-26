/* ShapeLab 3D — Core Three.js setup (scene, cameras, renderer, controls, picking) */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export class Core {
  constructor(container) {
    this.container = container;
    this.manager = null;
    this.isDraggingGizmo = false;
    this.faceHighlightMode = false;
    this.onFaceClicked = null;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0e14);
    this.scene.fog = new THREE.Fog(0x0c0e14, 38, 130);

    // Cameras
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    const aspect = w / h;
    this.perspCamera = new THREE.PerspectiveCamera(45, aspect, 0.05, 500);
    this.perspCamera.position.set(6, 5, 6);

    this.orthoFrustum = 8;
    this.orthoCamera = new THREE.OrthographicCamera(
      -this.orthoFrustum * aspect / 2,
      this.orthoFrustum * aspect / 2,
      this.orthoFrustum / 2,
      -this.orthoFrustum / 2,
      -200,
      500
    );
    this.orthoCamera.position.set(10, 8, 10);

    this.activeCamera = this.perspCamera;
    this.isOrthographic = false;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    // OrbitControls
    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 120;
    this.controls.target.set(0, 0.5, 0);
    this.controls.update();

    // TransformControls
    this.transformControls = new TransformControls(this.activeCamera, this.renderer.domElement);
    this.transformControls.setSpace('world');
    this.transformControls.setSize(0.75);
    this.scene.add(this.transformControls);

    this.transformControls.addEventListener('dragging-changed', (ev) => {
      this.isDraggingGizmo = ev.value;
      this.controls.enabled = !ev.value;
    });

    // Lighting
    this.ambientLight = new THREE.AmbientLight(0xdbe4ff, 0.55);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xbcd0ff, 0x1a1f2e, 0.45);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
    this.dirLight.position.set(8, 14, 6);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.left = -14;
    this.dirLight.shadow.camera.right = 14;
    this.dirLight.shadow.camera.top = 14;
    this.dirLight.shadow.camera.bottom = -14;
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 60;
    this.dirLight.shadow.bias = -0.0002;
    this.dirLight.shadow.normalBias = 0.035;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.fillLight = new THREE.DirectionalLight(0x8bb8ff, 0.45);
    this.fillLight.position.set(-8, 4, -6);
    this.scene.add(this.fillLight);

    this.lightPreset = 'default';
    this.lightIntensity = 1.0;

    // Shadow-receiving invisible ground plane
    const groundGeo = new THREE.PlaneGeometry(80, 80);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundPlane = new THREE.Mesh(
      groundGeo,
      new THREE.ShadowMaterial({ opacity: 0.35 })
    );
    this.groundPlane.position.y = -0.002;
    this.groundPlane.receiveShadow = true;
    this.groundPlane.name = '__ground__';
    this.scene.add(this.groundPlane);

    // Grid floor
    this.gridMajor = new THREE.GridHelper(40, 40, 0x334155, 0x1b2230);
    this.gridMajor.position.y = 0;
    this.gridMajor.name = '__grid__';
    this.scene.add(this.gridMajor);

    // 3D Coordinate Axes with X, Y, Z labels
    this.axesGroup = this._buildLabeledAxes(3.1);
    this.axesGroup.name = '__axes__';
    this.scene.add(this.axesGroup);

    // Interactive cutting plane helper (hidden until slicing UI opens)
    this.cuttingPlaneHelper = this._buildCuttingPlaneHelper();
    this.cuttingPlaneHelper.visible = false;
    this.scene.add(this.cuttingPlaneHelper);

    // Raycaster for picking
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._pointerDownPos = { x: 0, y: 0 };

    this._onPointerDown = (e) => {
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this._onPointerUp = (e) => {
      if (e.button !== 0 || this.isDraggingGizmo) return;
      const dx = e.clientX - this._pointerDownPos.x;
      const dy = e.clientY - this._pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return; // ignore orbit drags
      this._handlePick(e);
    };
    this.renderer.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this._onPointerUp);

    // Resize observer
    this._onResize = () => this.onResize();
    window.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.onResize());
      this._resizeObserver.observe(this.container);
    }

    // Object list reference
    this.objects = [];
    this.onRender = null;
    this.snapEnabled = false;
    this.snapStep = 0.5;
    this._disposed = false;

    this._animate = this._animate.bind(this);
    this._rafId = requestAnimationFrame(this._animate);
  }

  _buildLabeledAxes(length = 4.5) {
    const group = new THREE.Group();
    const axes = new THREE.AxesHelper(length);
    axes.position.y = 0.006;
    group.add(axes);

    const makeLabel = (text, color, pos) => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.font = 'bold 40px Inter, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 32, 34);
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos);
      sprite.scale.set(0.55, 0.55, 1);
      sprite.renderOrder = 999;
      return sprite;
    };

    group.add(makeLabel('X', '#ff5c5c', new THREE.Vector3(length + 0.4, 0.02, 0)));
    group.add(makeLabel('Y', '#5cdb4d', new THREE.Vector3(0, length + 0.4, 0)));
    group.add(makeLabel('Z', '#4d8cff', new THREE.Vector3(0, 0.02, length + 0.4)));
    return group;
  }

  _buildCuttingPlaneHelper() {
    const group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(8, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff6b6b,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const planeMesh = new THREE.Mesh(geo, mat);
    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0xff6b6b })
    );
    group.add(planeMesh, border);
    return group;
  }

  updateCuttingPlaneHelper(visible, normal = [0, 1, 0], offset = 0) {
    this.cuttingPlaneHelper.visible = visible;
    if (!visible) return;
    const n = new THREE.Vector3(...normal).normalize();
    this.cuttingPlaneHelper.position.copy(n.clone().multiplyScalar(offset));
    this.cuttingPlaneHelper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  }

  setObjectManager(manager) {
    this.manager = manager;
    this.objects = manager.objects;
    this.transformControls.addEventListener('objectChange', () => {
      const obj = manager.selectedObject();
      if (obj && obj.mesh === this.transformControls.object) {
        if (this.snapEnabled) {
          this.transformControls.setTranslationSnap(this.snapStep);
          this.transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
          this.transformControls.setScaleSnap(0.1);
        } else {
          this.transformControls.setTranslationSnap(null);
          this.transformControls.setRotationSnap(null);
          this.transformControls.setScaleSnap(null);
        }
        manager.updateObjectTransform(obj);
        manager.onSelectionChanged(true); // lightweight readout update
      }
    });
    this.transformControls.addEventListener('mouseUp', () => {
      const obj = manager.selectedObject();
      if (obj) {
        manager.updateObjectTransform(obj);
        manager.pushHistory();
        manager.onSelectionChanged(false);
      }
    });
  }

  _handlePick(e) {
    if (!this.manager) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.activeCamera);

    const pickables = this.manager.objects
      .filter((o) => o.visible)
      .map((o) => o.mesh);
    const hits = this.raycaster.intersectObjects(pickables, true);

    if (!hits.length) {
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
        this.manager.deselectAll();
      }
      return;
    }

    const hit = hits[0];
    // Walk up parents to find registered object mesh
    let obj = null;
    let cur = hit.object;
    while (cur && !obj) {
      obj = this.manager.getObjectByMesh(cur);
      cur = cur.parent;
    }
    if (!obj) return;

    if (this.faceHighlightMode && this.onFaceClicked && hit.faceIndex !== undefined) {
      this.onFaceClicked(obj, hit.faceIndex, hit.face);
      return;
    }

    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      this.manager.toggleSelect(obj);
    } else {
      this.manager.select(obj, false);
    }
  }

  attachTransformControls(mesh) {
    if (!mesh) {
      this.transformControls.detach();
      return;
    }
    // Guard: TransformControls requires the object to be inside this.scene
    let root = mesh;
    while (root.parent) root = root.parent;
    if (root !== this.scene) {
      this.transformControls.detach();
      return;
    }
    if (this.transformControls.object !== mesh) {
      this.transformControls.attach(mesh);
    }
  }

  detachTransformControls() {
    this.transformControls.detach();
  }

  setGridVisible(visible) {
    this.gridMajor.visible = visible;
  }

  setAxesVisible(visible) {
    this.axesGroup.visible = visible;
  }

  setSnapEnabled(enabled, step = 0.5) {
    this.snapEnabled = enabled;
    this.snapStep = step;
    this.transformControls.setTranslationSnap(enabled ? step : null);
    this.transformControls.setRotationSnap(enabled ? THREE.MathUtils.degToRad(15) : null);
    this.transformControls.setScaleSnap(enabled ? 0.1 : null);
  }

  setCameraMode(orthographic) {
    if (this.isOrthographic === orthographic) return;
    const target = this.controls.target.clone();
    const pos = this.activeCamera.position.clone();
    const dist = pos.distanceTo(target);
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;
    const aspect = w / h;

    this.isOrthographic = orthographic;
    if (orthographic) {
      const frustumH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov / 2));
      this.orthoFrustum = Math.max(frustumH, 1);
      this.orthoCamera.left = -this.orthoFrustum * aspect / 2;
      this.orthoCamera.right = this.orthoFrustum * aspect / 2;
      this.orthoCamera.top = this.orthoFrustum / 2;
      this.orthoCamera.bottom = -this.orthoFrustum / 2;
      this.orthoCamera.zoom = 1;
      this.orthoCamera.position.copy(pos);
      this.orthoCamera.lookAt(target);
      this.orthoCamera.updateProjectionMatrix();
      this.activeCamera = this.orthoCamera;
    } else {
      this.perspCamera.position.copy(pos);
      this.perspCamera.lookAt(target);
      this.perspCamera.aspect = aspect;
      this.perspCamera.updateProjectionMatrix();
      this.activeCamera = this.perspCamera;
    }

    this.controls.object = this.activeCamera;
    this.transformControls.camera = this.activeCamera;
    this.controls.target.copy(target);
    this.controls.update();
  }

  setCameraView(view) {
    const target = this.controls.target.clone();
    const dist = Math.max(this.activeCamera.position.distanceTo(target), 5);
    const dirs = {
      iso: new THREE.Vector3(1, 0.85, 1).normalize(),
      front: new THREE.Vector3(0, 0, 1),
      back: new THREE.Vector3(0, 0, -1),
      right: new THREE.Vector3(1, 0, 0),
      left: new THREE.Vector3(-1, 0, 0),
      top: new THREE.Vector3(0, 1, 0.001).normalize(),
      bottom: new THREE.Vector3(0, -1, 0.001).normalize(),
    };
    const dir = dirs[view] || dirs.iso;
    this.activeCamera.position.copy(target).addScaledVector(dir, dist);
    this.activeCamera.lookAt(target);
    this.controls.update();
  }

  resetCamera() {
    this.controls.target.set(0, 0.5, 0);
    this.perspCamera.position.set(6, 5, 6);
    this.orthoFrustum = 8;
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;
    const aspect = w / h;
    this.orthoCamera.left = -this.orthoFrustum * aspect / 2;
    this.orthoCamera.right = this.orthoFrustum * aspect / 2;
    this.orthoCamera.top = this.orthoFrustum / 2;
    this.orthoCamera.bottom = -this.orthoFrustum / 2;
    this.orthoCamera.zoom = 1;
    this.orthoCamera.position.set(8, 6.5, 8);
    this.orthoCamera.updateProjectionMatrix();
    this.activeCamera.lookAt(this.controls.target);
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 120;
    this.controls.update();
  }

  focusObject(obj) {
    if (!obj) return;
    const box = new THREE.Box3().setFromObject(obj.mesh);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.8);
    const dist = maxDim * 2.8;

    const dir = this.activeCamera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-4) dir.set(1, 0.8, 1);
    dir.normalize();

    this.activeCamera.position.copy(center).addScaledVector(dir, dist);
    this.controls.target.copy(center);
    if (this.isOrthographic) {
      const w = this.container.clientWidth || 800;
      const h = this.container.clientHeight || 600;
      const aspect = w / h;
      this.orthoFrustum = maxDim * 2.6;
      this.orthoCamera.left = -this.orthoFrustum * aspect / 2;
      this.orthoCamera.right = this.orthoFrustum * aspect / 2;
      this.orthoCamera.top = this.orthoFrustum / 2;
      this.orthoCamera.bottom = -this.orthoFrustum / 2;
      this.orthoCamera.zoom = 1;
      this.orthoCamera.updateProjectionMatrix();
    }
    this.activeCamera.lookAt(center);
    this.controls.update();
  }

  setShadows(enabled) {
    this.renderer.shadowMap.enabled = enabled;
    this.dirLight.castShadow = enabled;
    this.groundPlane.receiveShadow = enabled;
    if (this.manager) {
      for (const o of this.manager.objects) {
        o.mesh.traverse((child) => {
          if (child.isMesh && !child.userData.isHelper) {
            child.castShadow = enabled;
            child.receiveShadow = enabled;
          }
        });
      }
    }
  }

  setLighting(preset, intensityMultiplier = this.lightIntensity) {
    this.lightPreset = preset;
    this.lightIntensity = intensityMultiplier;
    const m = intensityMultiplier;
    if (preset === 'default') {
      this.ambientLight.intensity = 0.55 * m;
      this.hemiLight.intensity = 0.45 * m;
      this.dirLight.intensity = 1.4 * m;
      this.dirLight.position.set(8, 14, 6);
      this.fillLight.intensity = 0.45 * m;
      this.fillLight.position.set(-8, 4, -6);
    } else if (preset === 'bright') {
      this.ambientLight.intensity = 0.9 * m;
      this.hemiLight.intensity = 0.7 * m;
      this.dirLight.intensity = 1.8 * m;
      this.dirLight.position.set(6, 12, 8);
      this.fillLight.intensity = 0.9 * m;
      this.fillLight.position.set(-6, 8, -4);
    } else if (preset === 'dramatic') {
      this.ambientLight.intensity = 0.16 * m;
      this.hemiLight.intensity = 0.15 * m;
      this.dirLight.intensity = 2.4 * m;
      this.dirLight.position.set(12, 16, 4);
      this.fillLight.intensity = 0.22 * m;
      this.fillLight.position.set(-8, 2, -6);
    }
    this.dirLight.target.position.set(0, 0, 0);
    this.dirLight.target.updateMatrixWorld();
  }

  onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    const aspect = w / h;
    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();
    this.orthoCamera.left = -this.orthoFrustum * aspect / 2;
    this.orthoCamera.right = this.orthoFrustum * aspect / 2;
    this.orthoCamera.top = this.orthoFrustum / 2;
    this.orthoCamera.bottom = -this.orthoFrustum / 2;
    this.orthoCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.activeCamera);
    if (this.onRender) this.onRender();
  }

  _animate() {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(this._animate);
    this.render();
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this._resizeObserver?.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this._onPointerUp);
    this.controls.dispose();
    this.transformControls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
