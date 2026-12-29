/* ShapeLab 3D — Core Three.js engine (clean light educational theme) */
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

    // Clean light studio scene matching #F8FAFC
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xF8FAFC);
    this.scene.fog = new THREE.Fog(0xF8FAFC, 34, 110);

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    const aspect = w / h;

    this.perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.05, 400);
    this.perspCamera.position.set(5.8, 4.6, 6.2);

    this.orthoFrustum = 7.5;
    this.orthoCamera = new THREE.OrthographicCamera(
      -this.orthoFrustum * aspect / 2,
      this.orthoFrustum * aspect / 2,
      this.orthoFrustum / 2,
      -this.orthoFrustum / 2,
      -200,
      400
    );
    this.orthoCamera.position.set(8, 6.5, 8);

    this.activeCamera = this.perspCamera;
    this.isOrthographic = false;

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
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 100;
    this.controls.target.set(0, 0.55, 0);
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

    // Soft studio lighting for light UI
    this.ambientLight = new THREE.AmbientLight(0xFFFFFF, 0.65);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xFFFFFF, 0xCBD5E1, 0.55);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xFFFFFF, 1.35);
    this.dirLight.position.set(7, 12, 6);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.left = -12;
    this.dirLight.shadow.camera.right = 12;
    this.dirLight.shadow.camera.top = 12;
    this.dirLight.shadow.camera.bottom = -12;
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 50;
    this.dirLight.shadow.bias = -0.0002;
    this.dirLight.shadow.normalBias = 0.03;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.fillLight = new THREE.DirectionalLight(0xE0E7FF, 0.45);
    this.fillLight.position.set(-7, 5, -6);
    this.scene.add(this.fillLight);

    this.lightPreset = 'diagonal';
    this.lightIntensity = 1.35;
    this.lightState = {
      enabled: true,
      intensity: 1.35,
      azimuth: 45,
      elevation: 52,
      distance: 11,
      color: '#FFFFFF',
      shadowsEnabled: true,
      shadowOpacity: 0.18,
      shadowSoftness: 3,
      showIndicator: true,
    };

    // Subtle visual light indicator bulb & direction line in Playground
    this.lightIndicator = this._buildLightIndicator();
    this.scene.add(this.lightIndicator);

    // Ground plane receiving real soft shadows
    const groundGeo = new THREE.PlaneGeometry(80, 80);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundPlane = new THREE.Mesh(
      groundGeo,
      new THREE.ShadowMaterial({ color: 0x0F172A, opacity: 0.16 })
    );
    this.groundPlane.position.y = -0.002;
    this.groundPlane.receiveShadow = true;
    this.groundPlane.name = '__ground__';
    this.scene.add(this.groundPlane);

    // Subtle crisp slate grid
    this.gridMajor = new THREE.GridHelper(32, 32, 0xCBD5E1, 0xE2E8F0);
    this.gridMajor.position.y = 0;
    this.gridMajor.name = '__grid__';
    this.scene.add(this.gridMajor);

    // Sync initial theme if dark mode was set before Core initialized
    if (document.documentElement.dataset.theme === 'dark') {
      this.applyTheme('dark');
    }

    // Labeled ±X, ±Y, ±Z 3D axes with directional names
    this.axesGroup = this._buildLabeledAxes(3.2);
    this.axesGroup.name = '__axes__';
    this.scene.add(this.axesGroup);

    // Highlighted rotation axis beam (shown when user picks X / Y / Z)
    this.axisHighlightBeam = null;

    // Cutting plane preview helper
    this.cuttingPlaneHelper = this._buildCuttingPlaneHelper();
    this.cuttingPlaneHelper.visible = false;
    this.scene.add(this.cuttingPlaneHelper);

    // Raycasting
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._pointerDownPos = { x: 0, y: 0 };

    this._onPointerDown = (e) => { this._pointerDownPos = { x: e.clientX, y: e.clientY }; };
    this._onPointerUp = (e) => {
      if (e.button !== 0 || this.isDraggingGizmo) return;
      const dx = e.clientX - this._pointerDownPos.x;
      const dy = e.clientY - this._pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return;
      this._handlePick(e);
    };
    this.renderer.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this._onPointerUp);

    this._onResize = () => this.onResize();
    window.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.onResize());
      this._resizeObserver.observe(this.container);
    }

    this.objects = [];
    this.onRender = null;
    this.snapEnabled = false;
    this.snapStep = 0.5;
    this.paused = false;
    this._disposed = false;

    // Soft studio lighting init
    this.applyLightState(this.lightState);

    this._animate = this._animate.bind(this);
    this._rafId = requestAnimationFrame(this._animate);
  }

  _buildLightIndicator() {
    const group = new THREE.Group();
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xF59E0B })
    );
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.19, 0.24, 20),
      new THREE.MeshBasicMaterial({ color: 0xF59E0B, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    bulb.add(halo);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(
      lineGeo,
      new THREE.LineDashedMaterial({ color: 0xF59E0B, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.65 })
    );
    group.add(bulb, line);
    group.userData = { bulb, line, halo };
    group.name = '__lightIndicator__';
    return group;
  }

  applyLightState(partial = {}) {
    Object.assign(this.lightState, partial);
    const st = this.lightState;
    const deg = Math.PI / 180;
    const az = st.azimuth * deg;
    const el = st.elevation * deg;
    const x = Math.cos(el) * Math.sin(az) * st.distance;
    const y = Math.sin(el) * st.distance;
    const z = Math.cos(el) * Math.cos(az) * st.distance;

    this.dirLight.visible = st.enabled;
    this.dirLight.position.set(x, y, z);
    this.dirLight.intensity = st.enabled ? st.intensity : 0;
    this.dirLight.color.set(st.color || '#FFFFFF');
    this.dirLight.target.position.set(0, 0, 0);
    this.dirLight.target.updateMatrixWorld();

    this.ambientLight.intensity = st.enabled ? 0.62 : 0.25;
    this.dirLight.castShadow = st.enabled && st.shadowsEnabled;
    this.renderer.shadowMap.enabled = st.enabled && st.shadowsEnabled;
    this.dirLight.shadow.radius = st.shadowSoftness ?? 3;
    this.groundPlane.receiveShadow = st.enabled && st.shadowsEnabled;
    if (this.groundPlane.material) {
      this.groundPlane.material.opacity = st.shadowsEnabled ? st.shadowOpacity : 0;
    }

    if (this.lightIndicator) {
      const { bulb, line } = this.lightIndicator.userData;
      this.lightIndicator.visible = st.enabled && st.showIndicator;
      const indScale = Math.min(0.45, 4.2 / Math.max(st.distance, 1));
      bulb.position.set(x * indScale, y * indScale, z * indScale);
      bulb.material.color.set(st.color === '#FFFFFF' ? '#F59E0B' : st.color);
      bulb.lookAt(this.activeCamera.position);
      line.geometry.setFromPoints([bulb.position.clone(), new THREE.Vector3(0, 0.35, 0)]);
      line.computeLineDistances();
    }
  }

  _buildLabeledAxes(length = 3.2) {
    const group = new THREE.Group();
    const makeLine = (from, to, color, dashed = false) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)]);
      const mat = dashed
        ? new THREE.LineDashedMaterial({ color, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.55 })
        : new THREE.LineBasicMaterial({ color });
      const line = new THREE.Line(geo, mat);
      if (dashed) line.computeLineDistances();
      return line;
    };

    // Positive solid axes
    group.add(makeLine([0, 0.006, 0], [length, 0.006, 0], 0xDC2626));
    group.add(makeLine([0, 0, 0], [0, length, 0], 0x059669));
    group.add(makeLine([0, 0.006, 0], [0, 0.006, length], 0x2563EB));
    // Negative dashed axes
    group.add(makeLine([0, 0.006, 0], [-length * 0.85, 0.006, 0], 0xDC2626, true));
    group.add(makeLine([0, 0, 0], [0, -length * 0.55, 0], 0x059669, true));
    group.add(makeLine([0, 0.006, 0], [0, 0.006, -length * 0.85], 0x2563EB, true));

    const makeLabel = (text, color, pos, w = 140, scaleW = 0.92) => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = 44;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.roundRect(2, 4, w - 4, 36, 10); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, 23);
      const tex = new THREE.CanvasTexture(canvas);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sprite.position.copy(pos);
      sprite.scale.set(scaleW, 0.3, 1);
      sprite.renderOrder = 999;
      return sprite;
    };

    group.add(makeLabel('+X Right', '#DC2626', new THREE.Vector3(length + 0.52, 0.05, 0)));
    group.add(makeLabel('−X Left', '#DC2626', new THREE.Vector3(-length * 0.85 - 0.5, 0.05, 0)));
    group.add(makeLabel('+Y Up', '#059669', new THREE.Vector3(0, length + 0.32, 0), 110, 0.72));
    group.add(makeLabel('−Y Down', '#059669', new THREE.Vector3(0, -length * 0.55 - 0.28, 0), 120, 0.8));
    group.add(makeLabel('+Z Front', '#2563EB', new THREE.Vector3(0, 0.05, length + 0.52)));
    group.add(makeLabel('−Z Back', '#2563EB', new THREE.Vector3(0, 0.05, -length * 0.85 - 0.5)));
    return group;
  }

  highlightAxis(axis, origin = new THREE.Vector3(0, 0.5, 0)) {
    if (this.axisHighlightBeam) {
      this.scene.remove(this.axisHighlightBeam);
      this.axisHighlightBeam.geometry.dispose();
      this.axisHighlightBeam.material.dispose();
      this.axisHighlightBeam = null;
    }
    if (!axis) return;
    const color = axis === 'x' ? 0xDC2626 : axis === 'y' ? 0x059669 : 0x2563EB;
    const geo = new THREE.CylinderGeometry(0.032, 0.032, 8, 12);
    if (axis === 'x') geo.rotateZ(Math.PI / 2);
    else if (axis === 'z') geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, depthTest: false });
    this.axisHighlightBeam = new THREE.Mesh(geo, mat);
    this.axisHighlightBeam.position.copy(origin);
    this.axisHighlightBeam.renderOrder = 950;
    this.scene.add(this.axisHighlightBeam);
  }

  _buildCuttingPlaneHelper() {
    const group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(7, 7);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x6366F1, transparent: true, opacity: 0.18,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const planeMesh = new THREE.Mesh(geo, mat);
    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x4F46E5 })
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
        manager.onSelectionChanged(true);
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

    const pickables = this.manager.objects.filter((o) => o.visible).map((o) => o.mesh);
    const hits = this.raycaster.intersectObjects(pickables, true);

    if (!hits.length) {
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey) this.manager.deselectAll();
      return;
    }

    const hit = hits[0];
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

    if (e.shiftKey || e.ctrlKey || e.metaKey) this.manager.toggleSelect(obj);
    else this.manager.select(obj, false);
  }

  attachTransformControls(mesh) {
    if (!mesh) { this.transformControls.detach(); return; }
    let root = mesh;
    while (root.parent) root = root.parent;
    if (root !== this.scene) { this.transformControls.detach(); return; }
    if (this.transformControls.object !== mesh) this.transformControls.attach(mesh);
  }

  detachTransformControls() {
    this.transformControls.detach();
  }

  applyTheme(theme = 'light') {
    const dark = theme === 'dark';
    const bgHex = dark ? 0x0F172A : 0xF8FAFC;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 34, 110);
    if (this.gridMajor) {
      const mats = Array.isArray(this.gridMajor.material) ? this.gridMajor.material : [this.gridMajor.material];
      if (mats[0]) mats[0].color.setHex(dark ? 0x475569 : 0xCBD5E1);
      if (mats[1]) mats[1].color.setHex(dark ? 0x1E293B : 0xE2E8F0);
    }
    if (this.groundPlane && this.groundPlane.material) {
      this.groundPlane.material.color.setHex(dark ? 0x000000 : 0x0F172A);
      this.groundPlane.material.opacity = this.lightState.shadowsEnabled
        ? (dark ? Math.max(this.lightState.shadowOpacity, 0.32) : this.lightState.shadowOpacity)
        : 0;
    }
    if (this.hemiLight) {
      this.hemiLight.groundColor.setHex(dark ? 0x334155 : 0xCBD5E1);
    }
    this.fillLight.color.setHex(dark ? 0x818CF8 : 0xE0E7FF);
    this.fillLight.intensity = dark ? 0.55 : 0.45;
  }

  setGridVisible(visible) { this.gridMajor.visible = visible; }
  setAxesVisible(visible) { this.axesGroup.visible = visible; }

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
    const dist = Math.max(this.activeCamera.position.distanceTo(target), 6.0);
    // Exact mathematical axonometric angles
    const deg = Math.PI / 180;
    const fromAngles = (azDeg, elDeg) => new THREE.Vector3(
      Math.cos(elDeg * deg) * Math.sin(azDeg * deg),
      Math.sin(elDeg * deg),
      Math.cos(elDeg * deg) * Math.cos(azDeg * deg)
    ).normalize();

    const orthoViews = new Set(['iso', 'dimetric', 'trimetric', 'front', 'back', 'left', 'right', 'top', 'bottom']);
    const dirs = {
      iso: fromAngles(45, Math.atan(1 / Math.SQRT2) * 180 / Math.PI),     // true 35.264° / 45° equal foreshortening
      dimetric: fromAngles(26.565, 24.095),                               // exact 2:1 dimetric axonometric
      trimetric: fromAngles(58, 28),                                      // 3 unequal axis scales
      threeQuarter: fromAngles(38, 22),
      bird: fromAngles(15, 78),
      worm: fromAngles(35, -18),
      front: new THREE.Vector3(0, 0, 1),
      back: new THREE.Vector3(0, 0, -1),
      right: new THREE.Vector3(1, 0, 0),
      left: new THREE.Vector3(-1, 0, 0),
      top: new THREE.Vector3(0, 1, 0.001).normalize(),
      bottom: new THREE.Vector3(0, -1, 0.001).normalize(),
    };
    const useOrtho = orthoViews.has(view);
    if (useOrtho !== this.isOrthographic) {
      this.setCameraMode(useOrtho);
      document.getElementById('cam-ortho')?.classList.toggle('active', useOrtho);
      document.getElementById('cam-persp')?.classList.toggle('active', !useOrtho);
    }
    const dir = dirs[view] || dirs.iso;
    this.activeCamera.position.copy(target).addScaledVector(dir, dist);
    this.activeCamera.lookAt(target);
    this.controls.update();
    this._currentViewName = view;
  }

  getViewingDirectionLabel() {
    const dir = this.activeCamera.position.clone().sub(this.controls.target).normalize();
    const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z);
    if (ay > 0.85) return dir.y > 0 ? 'Top (+Y)' : 'Bottom (−Y)';
    if (ax > 0.85) return dir.x > 0 ? 'Right (+X)' : 'Left (−X)';
    if (az > 0.85) return dir.z > 0 ? 'Front (+Z)' : 'Back (−Z)';
    if (dir.y > 0.65) return "Bird's-Eye";
    if (dir.y < -0.15) return "Worm's-Eye";
    const h = `${dir.z >= 0 ? 'Front' : 'Back'}-${dir.x >= 0 ? 'Right' : 'Left'}`;
    return `${h} ${this.isOrthographic ? '(Ortho)' : '(3D)'}`;
  }

  resetCamera() {
    this.controls.target.set(0, 0.55, 0);
    this.perspCamera.position.set(5.8, 4.6, 6.2);
    this.orthoFrustum = 7.5;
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
    this.activeCamera.lookAt(center);
    this.controls.update();
  }

  setShadows(enabled) {
    this.lightState.shadowsEnabled = enabled;
    this.renderer.shadowMap.enabled = this.lightState.enabled && enabled;
    this.dirLight.castShadow = this.lightState.enabled && enabled;
    this.groundPlane.receiveShadow = this.lightState.enabled && enabled;
    if (this.groundPlane.material) {
      this.groundPlane.material.opacity = enabled ? this.lightState.shadowOpacity : 0;
    }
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

  setLighting(preset = 'default', intensityMultiplier = this.lightIntensity) {
    this.lightPreset = preset;
    this.lightIntensity = intensityMultiplier;
    const m = intensityMultiplier;
    if (preset === 'bright') {
      this.ambientLight.intensity = 0.85 * m;
      this.dirLight.intensity = 1.65 * m;
      this.dirLight.position.set(5, 11, 8);
    } else if (preset === 'dramatic') {
      this.ambientLight.intensity = 0.3 * m;
      this.dirLight.intensity = 2.0 * m;
      this.dirLight.position.set(12, 10, 4);
    } else {
      this.ambientLight.intensity = 0.65 * m;
      this.dirLight.intensity = 1.35 * m;
      this.dirLight.position.set(7, 12, 6);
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
    if (!this.paused) this.render();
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
