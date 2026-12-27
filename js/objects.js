/* ShapeLab 3D — Object manager, accurate shape library, CSG booleans, slicing & history */
import * as THREE from 'three';
import { CSG } from './csg.js';

const DEG = Math.PI / 180;
const PALETTE = [0x6366F1, 0x3B82F6, 0x10B981, 0xF59E0B, 0xEC4899, 0x0EA5E9, 0x8B5CF6, 0xF97316];

function mergeBufferGeometriesSimple(geos) {
  const nonIndexed = geos.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    return ni;
  });
  let totalVerts = 0;
  for (const g of nonIndexed) totalVerts += g.attributes.position.count;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    positions.set(p, offset);
    normals.set(n, offset);
    offset += p.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export class ObjectManager {
  constructor(core, app) {
    this.core = core;
    this.app = app;
    this.objects = [];
    this.selected = new Set();
    this.history = [];
    this.historyIndex = -1;
    this.maxHistory = 40;
    this.nextId = 1;
    this.nextNameIndex = {};
    this.paletteIndex = 0;
    this.currentRenderMode = 'solid';
    this.showEdges = false;
    this.showOutlines = false;
    this.showFaceLabels = false;
    this.materialSettings = { color: 0x6366F1, opacity: 1, metalness: 0.05, roughness: 0.6 };

    this.onSelectionChanged = () => {};
    this.onSceneChanged = () => {};
    this._suppressHistory = false;
  }

  get ui() {
    return this.app.ui;
  }

  _nextColor() {
    const c = PALETTE[this.paletteIndex % PALETTE.length];
    this.paletteIndex++;
    return c;
  }

  /* ---------- Materials ---------- */
  createMaterial(override = {}) {
    const color = override.color ?? this._nextColor();
    const opacity = override.opacity ?? this.materialSettings.opacity;
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      opacity,
      transparent: opacity < 1,
      metalness: override.metalness ?? this.materialSettings.metalness,
      roughness: override.roughness ?? this.materialSettings.roughness,
      flatShading: override.flatShading === true,
      side: THREE.DoubleSide,
    });
  }

  cloneMaterial(sourceMesh) {
    const m = sourceMesh.material;
    if (!m || Array.isArray(m)) return this.createMaterial();
    return new THREE.MeshStandardMaterial({
      color: m.color.clone(),
      opacity: m.opacity,
      transparent: m.transparent,
      metalness: m.metalness,
      roughness: m.roughness,
      flatShading: m.flatShading,
      wireframe: m.wireframe,
      side: THREE.DoubleSide,
    });
  }

  /* ---------- Registry ---------- */
  addObject(mesh, name, geometryMeta = { type: 'custom' }, opts = {}) {
    const id = opts.id ?? this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1;
    const baseName = name.replace(/\s+\d+$/, '');
    let displayName = opts.exactName ? name : null;
    if (!displayName) {
      if (!this.nextNameIndex[baseName]) this.nextNameIndex[baseName] = 0;
      const idx = this.nextNameIndex[baseName]++;
      displayName = idx === 0 ? baseName : `${baseName} ${idx}`;
    }

    const obj = {
      id,
      name: displayName,
      mesh,
      geometryMeta: { ...geometryMeta },
      visible: opts.visible !== false,
      castShadow: true,
      receiveShadow: true,
      position: mesh.position.clone(),
      rotation: mesh.rotation.clone(),
      scale: mesh.scale.clone(),
    };
    mesh.userData.objId = id;
    mesh.userData.objName = displayName;
    mesh.visible = obj.visible;
    this._applyShadowFlag(mesh, this.core.renderer.shadowMap.enabled);

    this.core.scene.add(mesh);
    this.objects.push(obj);

    // Apply active render mode & overlays
    this.applyRenderModeToObject(obj, this.currentRenderMode);
    if (this.showEdges) this.setEdgeHighlight(obj, true);
    if (this.showOutlines) this.setOutline(obj, true);
    if (this.showFaceLabels) this.setFaceLabels(obj, true);

    if (!this._suppressHistory && !opts.skipHistory) this.pushHistory();
    this.onSceneChanged();
    return obj;
  }

  _applyShadowFlag(root, enabled) {
    root.traverse((child) => {
      if (child.isMesh && !child.userData.isHelper) {
        child.castShadow = enabled;
        child.receiveShadow = enabled;
      }
    });
  }

  removeObject(obj, skipHistory = false) {
    this.core.detachTransformControls();
    this._clearHelpers(obj);
    this.core.scene.remove(obj.mesh);
    this.disposeObject3D(obj.mesh);
    this.objects = this.objects.filter((o) => o !== obj);
    this.selected.delete(obj);
    if (this.selected.size === 1) {
      this.core.attachTransformControls([...this.selected][0].mesh);
    } else {
      this.core.detachTransformControls();
    }
    if (!this._suppressHistory && !skipHistory) this.pushHistory();
    this.onSelectionChanged();
    this.onSceneChanged();
  }

  clearAll(skipHistory = false) {
    for (const obj of this.objects) {
      this._clearHelpers(obj);
      this.core.scene.remove(obj.mesh);
      this.disposeObject3D(obj.mesh);
    }
    this.objects = [];
    this.selected.clear();
    this.nextNameIndex = {};
    this.core.detachTransformControls();
    this.core.updateCuttingPlaneHelper(false);
    if (!this._suppressHistory && !skipHistory) this.pushHistory();
    this.onSelectionChanged();
    this.onSceneChanged();
  }

  getObjectByMesh(mesh) {
    return this.objects.find((o) => o.mesh === mesh);
  }

  getObjectById(id) {
    return this.objects.find((o) => o.id === id);
  }

  selectedObject() {
    if (this.selected.size === 1) return [...this.selected][0];
    return null;
  }

  select(obj, multi = false) {
    if (!obj) {
      if (!multi) this.selected.clear();
      this.core.detachTransformControls();
      this.onSelectionChanged();
      return;
    }
    if (multi) {
      this.selected.add(obj);
    } else {
      this.selected.clear();
      this.selected.add(obj);
    }
    this._refreshSelectionOutlines();
    if (this.selected.size === 1) {
      this.core.attachTransformControls([...this.selected][0].mesh);
    } else {
      this.core.detachTransformControls();
    }
    this.onSelectionChanged();
  }

  toggleSelect(obj) {
    if (this.selected.has(obj)) this.selected.delete(obj);
    else this.selected.add(obj);
    this._refreshSelectionOutlines();
    if (this.selected.size === 1) {
      this.core.attachTransformControls([...this.selected][0].mesh);
    } else {
      this.core.detachTransformControls();
    }
    this.onSelectionChanged();
  }

  deselectAll() {
    this.selected.clear();
    this._refreshSelectionOutlines();
    this.core.detachTransformControls();
    this.onSelectionChanged();
  }

  _refreshSelectionOutlines() {
    for (const o of this.objects) {
      const selOutline = o.mesh.userData.__selOutline;
      if (this.selected.has(o) && !o.mesh.isGroup) {
        if (!selOutline) {
          this._addSelectionBox(o);
        } else {
          selOutline.visible = true;
        }
      } else if (selOutline) {
        selOutline.visible = false;
      }
      // For groups, highlight bounding box
      if (o.mesh.isGroup) {
        if (this.selected.has(o)) this._addSelectionBox(o);
        else if (o.mesh.userData.__selOutline) o.mesh.userData.__selOutline.visible = false;
      }
    }
  }

  _addSelectionBox(obj) {
    if (obj.mesh.userData.__selOutline) {
      obj.mesh.remove(obj.mesh.userData.__selOutline);
      obj.mesh.userData.__selOutline.geometry?.dispose();
      obj.mesh.userData.__selOutline.material?.dispose();
      obj.mesh.userData.__selOutline = null;
    }
    if (obj.mesh.isMesh && obj.mesh.geometry) {
      const edges = new THREE.EdgesGeometry(obj.mesh.geometry, 25);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x4F46E5, transparent: true, opacity: 0.85 })
      );
      line.userData.isHelper = true;
      line.raycast = () => {};
      obj.mesh.add(line);
      obj.mesh.userData.__selOutline = line;
    }
  }

  _updateSelectionBoxForObject(obj) {
    if (obj.mesh.userData.__selOutline) {
      obj.mesh.remove(obj.mesh.userData.__selOutline);
      obj.mesh.userData.__selOutline.geometry?.dispose();
      obj.mesh.userData.__selOutline.material?.dispose();
      obj.mesh.userData.__selOutline = null;
    }
    if (this.selected.has(obj)) this._addSelectionBox(obj);
  }

  duplicateSelected() {
    const sel = [...this.selected];
    if (!sel.length) return [];
    const newObjs = [];
    this._suppressHistory = true;
    for (const obj of sel) {
      const clonedMesh = this._cloneObject3D(obj.mesh);
      clonedMesh.position.x += 0.7;
      clonedMesh.position.z += 0.7;
      clonedMesh.updateMatrixWorld(true);
      const c = this.addObject(clonedMesh, obj.name, { ...obj.geometryMeta });
      newObjs.push(c);
    }
    this._suppressHistory = false;
    this.selected.clear();
    for (const n of newObjs) this.selected.add(n);
    this._refreshSelectionOutlines();
    if (newObjs.length === 1) this.core.attachTransformControls(newObjs[0].mesh);
    this.pushHistory();
    this.onSelectionChanged();
    this.ui?.showToast(newObjs.length === 1 ? `Duplicated ${newObjs[0].name}` : `Duplicated ${newObjs.length} objects`);
    return newObjs;
  }

  duplicate(obj) {
    if (!obj) return null;
    this.select(obj, false);
    const res = this.duplicateSelected();
    return res[0] || null;
  }

  _cloneObject3D(src) {
    if (src.isGroup) {
      const g = new THREE.Group();
      g.position.copy(src.position);
      g.rotation.copy(src.rotation);
      g.scale.copy(src.scale);
      for (const child of src.children) {
        if (child.userData.isHelper) continue;
        g.add(this._cloneObject3D(child));
      }
      return g;
    }
    const geo = src.geometry.clone();
    const mat = this.cloneMaterial(src);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(src.position);
    m.rotation.copy(src.rotation);
    m.scale.copy(src.scale);
    return m;
  }

  deleteSelected() {
    const sel = [...this.selected];
    if (!sel.length) return;
    this._suppressHistory = true;
    for (const obj of sel) {
      this._clearHelpers(obj);
      this.core.scene.remove(obj.mesh);
      this.disposeObject3D(obj.mesh);
      this.objects = this.objects.filter((o) => o !== obj);
    }
    this.selected.clear();
    this.core.detachTransformControls();
    this._suppressHistory = false;
    this.pushHistory();
    this.onSelectionChanged();
    this.onSceneChanged();
    this.ui?.showToast(sel.length === 1 ? `Deleted ${sel[0].name}` : `Deleted ${sel.length} objects`);
  }

  /* ---------- Transforms & Object Ops ---------- */
  updateObjectTransform(obj) {
    const m = obj.mesh;
    obj.position.copy(m.position);
    obj.rotation.copy(m.rotation);
    obj.scale.copy(m.scale);
  }

  moveBy(obj, axis, delta) {
    obj.mesh.position[axis] += delta;
    obj.mesh.updateMatrixWorld(true);
    this.updateObjectTransform(obj);
    this.pushHistory();
    this.onSelectionChanged();
  }

  rotateBy(obj, axis, angleRad) {
    obj.mesh.rotation[axis] += angleRad;
    obj.mesh.updateMatrixWorld(true);
    this.updateObjectTransform(obj);
    this.pushHistory();
    this.onSelectionChanged();
  }

  snapToGrid(obj, step = 0.5) {
    const targets = obj ? [obj] : [...this.selected];
    if (!targets.length) return;
    for (const o of targets) {
      o.mesh.position.x = Math.round(o.mesh.position.x / step) * step;
      o.mesh.position.y = Math.round(o.mesh.position.y / step) * step;
      o.mesh.position.z = Math.round(o.mesh.position.z / step) * step;
      o.mesh.updateMatrixWorld(true);
      this.updateObjectTransform(o);
    }
    this.pushHistory();
    this.onSelectionChanged();
    this.ui?.showToast(`Snapped to ${step}m grid`);
  }

  mirrorObject(obj, axis) {
    const targets = obj ? [obj] : [...this.selected];
    if (!targets.length) return;
    for (const o of targets) {
      o.mesh.scale[axis] *= -1;
      o.mesh.updateMatrixWorld(true);
      this.updateObjectTransform(o);
    }
    this.pushHistory();
    this.onSelectionChanged();
    this.ui?.showToast(`Mirrored on ${axis.toUpperCase()} axis`);
  }

  groupSelected() {
    const sel = [...this.selected];
    if (sel.length < 2) {
      this.ui?.showToast('Select 2+ objects to group');
      return null;
    }
    const group = new THREE.Group();
    const box = new THREE.Box3();
    for (const o of sel) box.expandByObject(o.mesh);
    const center = box.getCenter(new THREE.Vector3());
    group.position.copy(center);
    this.core.scene.add(group);
    group.updateMatrixWorld(true);

    const childMetas = [];
    this._suppressHistory = true;
    this.core.detachTransformControls();
    for (const o of sel) {
      this._clearHelpers(o);
      group.attach(o.mesh);
      childMetas.push({ name: o.name, meta: o.geometryMeta });
      this.objects = this.objects.filter((x) => x !== o);
    }
    this.core.scene.remove(group);
    this.selected.clear();
    const groupObj = this.addObject(group, 'Group', { type: 'group', children: childMetas }, { skipHistory: true });
    this._suppressHistory = false;
    this.select(groupObj);
    this.pushHistory();
    this.ui?.showToast(`Grouped ${sel.length} objects`);
    return groupObj;
  }

  ungroupSelected() {
    const obj = this.selectedObject();
    if (!obj || !obj.mesh.isGroup) {
      this.ui?.showToast('Select a Group to ungroup');
      return [];
    }
    const group = obj.mesh;
    const children = group.children.filter((c) => !c.userData.isHelper);
    const childMetas = obj.geometryMeta?.children || [];
    const created = [];
    this._suppressHistory = true;
    this.core.detachTransformControls();
    this._clearHelpers(obj);
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      this.core.scene.attach(child);
      const cm = childMetas[i] || { name: child.userData.objName || 'Part', meta: { type: 'custom' } };
      const partObj = this.addObject(child, cm.name, cm.meta, { skipHistory: true });
      created.push(partObj);
    }
    this.core.scene.remove(group);
    this.objects = this.objects.filter((o) => o !== obj);
    this.selected.clear();
    for (const c of created) this.selected.add(c);
    this._suppressHistory = false;
    this._refreshSelectionOutlines();
    this.pushHistory();
    this.onSelectionChanged();
    this.onSceneChanged();
    this.ui?.showToast(`Ungrouped into ${created.length} objects`);
    return created;
  }

  alignSelected(axis = 'x', mode = 'center') {
    const sel = [...this.selected];
    if (sel.length < 2) {
      this.ui?.showToast('Select 2+ objects to align');
      return;
    }
    const boxes = sel.map((o) => ({ o, box: new THREE.Box3().setFromObject(o.mesh) }));
    const overall = new THREE.Box3();
    for (const { box } of boxes) overall.union(box);
    const target = mode === 'min' ? overall.min[axis] : mode === 'max' ? overall.max[axis] : (overall.min[axis] + overall.max[axis]) / 2;

    for (const { o, box } of boxes) {
      const cur = mode === 'min' ? box.min[axis] : mode === 'max' ? box.max[axis] : (box.min[axis] + box.max[axis]) / 2;
      o.mesh.position[axis] += target - cur;
      o.mesh.updateMatrixWorld(true);
      this.updateObjectTransform(o);
    }
    this.pushHistory();
    this.onSelectionChanged();
    this.ui?.showToast(`Aligned ${axis.toUpperCase()} (${mode})`);
  }

  distributeSelected(axis = 'x') {
    const sel = [...this.selected];
    if (sel.length < 3) {
      this.ui?.showToast('Select 3+ objects to distribute');
      return;
    }
    const items = sel.map((o) => {
      const box = new THREE.Box3().setFromObject(o.mesh);
      return { o, center: box.getCenter(new THREE.Vector3())[axis] };
    });
    items.sort((a, b) => a.center - b.center);
    const first = items[0].center;
    const last = items[items.length - 1].center;
    const step = (last - first) / (items.length - 1);
    for (let i = 1; i < items.length - 1; i++) {
      const target = first + step * i;
      items[i].o.mesh.position[axis] += target - items[i].center;
      items[i].o.mesh.updateMatrixWorld(true);
      this.updateObjectTransform(items[i].o);
    }
    this.pushHistory();
    this.onSelectionChanged();
    this.ui?.showToast(`Distributed evenly along ${axis.toUpperCase()}`);
  }

  /* ---------- Exact Shape Factory ---------- */
  createShape(type, size = 1, opts = {}) {
    const meta = { type, size };
    const built = this._buildGeometryForType(type, size);
    const material = this.createMaterial(opts.material);
    const mesh = new THREE.Mesh(built.geometry, material);

    // Rest object bottom flush on y = 0
    built.geometry.computeBoundingBox();
    const minY = built.geometry.boundingBox.min.y;
    mesh.position.set(opts.x ?? 0, -minY + (opts.y ?? 0), opts.z ?? 0);
    mesh.updateMatrixWorld(true);

    const obj = this.addObject(mesh, built.name, meta, opts);
    if (!opts.noSelect) {
      this.select(obj);
      if (!opts.noFocus) this.core.focusObject(obj);
      this.ui?.showToast(`Added ${obj.name}`);
    }
    return obj;
  }

  _buildGeometryForType(type, size = 1) {
    let geometry, name;
    switch (type) {
      case 'cube':
        geometry = new THREE.BoxGeometry(size, size, size);
        name = 'Cube'; break;
      case 'cuboid':
        geometry = new THREE.BoxGeometry(size * 1.6, size, size * 0.8);
        name = 'Cuboid'; break;
      case 'sphere':
        geometry = new THREE.SphereGeometry(size / 2, 24, 18);
        name = 'Sphere'; break;
      case 'hemisphere': {
        const r = size / 2;
        const dome = new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
        const cap = new THREE.CircleGeometry(r, 24);
        cap.rotateX(Math.PI / 2);
        geometry = mergeBufferGeometriesSimple([dome, cap]);
        dome.dispose(); cap.dispose();
        name = 'Hemisphere'; break;
      }
      case 'cylinder':
        geometry = new THREE.CylinderGeometry(size / 2, size / 2, size, 24);
        name = 'Cylinder'; break;
      case 'cone':
        geometry = new THREE.ConeGeometry(size / 2, size, 24);
        name = 'Cone'; break;
      case 'frustum':
        geometry = new THREE.CylinderGeometry(size / 3.2, size / 2, size, 24);
        name = 'Frustum of Cone'; break;
      case 'torus':
        geometry = new THREE.TorusGeometry(size * 0.38, size * 0.14, 16, 32);
        geometry.rotateX(Math.PI / 2);
        name = 'Torus'; break;
      case 'ellipsoid':
        geometry = new THREE.SphereGeometry(size / 2, 24, 18);
        geometry.scale(1.3, 0.7, 0.9);
        name = 'Ellipsoid'; break;
      case 'triangularPrism':
        geometry = this._prismGeometry(3, size);
        name = 'Triangular Prism'; break;
      case 'pentagonalPrism':
        geometry = this._prismGeometry(5, size);
        name = 'Pentagonal Prism'; break;
      case 'hexagonalPrism':
        geometry = this._prismGeometry(6, size);
        name = 'Hexagonal Prism'; break;
      case 'squarePyramid':
        geometry = this._pyramidGeometry(4, size);
        name = 'Square Pyramid'; break;
      case 'triangularPyramid':
        geometry = this._pyramidGeometry(3, size);
        name = 'Triangular Pyramid'; break;
      case 'pentagonalPyramid':
        geometry = this._pyramidGeometry(5, size);
        name = 'Pentagonal Pyramid'; break;
      case 'hexagonalPyramid':
        geometry = this._pyramidGeometry(6, size);
        name = 'Hexagonal Pyramid'; break;
      case 'tetrahedron':
        geometry = new THREE.TetrahedronGeometry(size * 0.65, 0);
        name = 'Tetrahedron'; break;
      case 'octahedron':
        geometry = new THREE.OctahedronGeometry(size * 0.6, 0);
        name = 'Octahedron'; break;
      case 'dodecahedron':
        geometry = new THREE.DodecahedronGeometry(size * 0.55, 0);
        name = 'Dodecahedron'; break;
      case 'icosahedron':
        geometry = new THREE.IcosahedronGeometry(size * 0.55, 0);
        name = 'Icosahedron'; break;
      default:
        geometry = new THREE.BoxGeometry(size, size, size);
        name = 'Cube';
    }
    return { geometry, name };
  }

  _prismGeometry(sides, size) {
    const r = size / 2;
    // CylinderGeometry with openEnded=false & radialSegments=sides creates an exact closed regular prism!
    const geo = new THREE.CylinderGeometry(r, r, size, sides, 1);
    if (sides === 4) geo.rotateY(Math.PI / 4);
    geo.computeVertexNormals();
    return geo;
  }

  _pyramidGeometry(sides, size) {
    const r = size / 2;
    const h = size;
    // ConeGeometry with radialSegments=sides creates an exact closed regular pyramid!
    const geo = new THREE.ConeGeometry(r, h, sides, 1);
    if (sides === 4) geo.rotateY(Math.PI / 4);
    geo.computeVertexNormals();
    return geo;
  }

  /* ---------- 2D Extruded Shapes ---------- */
  create2DShape(type, size = 1, depth = 0.4, opts = {}) {
    const { geometry, name } = this._build2DGeometry(type, size, depth);
    const material = this.createMaterial(opts.material);
    const mesh = new THREE.Mesh(geometry, material);
    geometry.computeBoundingBox();
    mesh.position.set(opts.x ?? 0, -geometry.boundingBox.min.y + (opts.y ?? 0), opts.z ?? 0);
    mesh.updateMatrixWorld(true);

    const obj = this.addObject(mesh, name, { type: '2d-extrude', subType: type, size, depth }, opts);
    if (!opts.noSelect) {
      this.select(obj);
      if (!opts.noFocus) this.core.focusObject(obj);
      this.ui?.showToast(`Added ${obj.name}`);
    }
    return obj;
  }

  _build2DGeometry(type, size = 1, depth = 0.4) {
    const shape = new THREE.Shape();
    const r = size / 2;
    let name = 'Extruded Shape';

    const polygon = (sides, rotOffset = -Math.PI / 2) => {
      for (let i = 0; i < sides; i++) {
        const a = rotOffset + (i * Math.PI * 2) / sides;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
    };

    switch (type) {
      case 'triangle':
        polygon(3, Math.PI / 2);
        name = 'Triangle (2D)'; break;
      case 'square':
        shape.moveTo(-r, -r); shape.lineTo(r, -r); shape.lineTo(r, r); shape.lineTo(-r, r); shape.closePath();
        name = 'Square (2D)'; break;
      case 'rectangle':
        shape.moveTo(-r * 1.4, -r * 0.8); shape.lineTo(r * 1.4, -r * 0.8);
        shape.lineTo(r * 1.4, r * 0.8); shape.lineTo(-r * 1.4, r * 0.8); shape.closePath();
        name = 'Rectangle (2D)'; break;
      case 'circle':
        shape.absarc(0, 0, r, 0, Math.PI * 2, false);
        name = 'Circle (2D)'; break;
      case 'pentagon':
        polygon(5, Math.PI / 2);
        name = 'Pentagon (2D)'; break;
      case 'hexagon':
        polygon(6, Math.PI / 2);
        name = 'Hexagon (2D)'; break;
      case 'octagon':
        polygon(8, Math.PI / 8);
        name = 'Octagon (2D)'; break;
      case 'star': {
        const outer = r;
        const inner = r * 0.44;
        for (let i = 0; i < 10; i++) {
          const a = Math.PI / 2 + (i * Math.PI) / 5;
          const rad = i % 2 === 0 ? outer : inner;
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (i === 0) shape.moveTo(x, y);
          else shape.lineTo(x, y);
        }
        shape.closePath();
        name = 'Star (2D)'; break;
      }
      case 'trapezium':
        shape.moveTo(-r * 1.2, -r * 0.75); shape.lineTo(r * 1.2, -r * 0.75);
        shape.lineTo(r * 0.65, r * 0.75); shape.lineTo(-r * 0.65, r * 0.75); shape.closePath();
        name = 'Trapezium (2D)'; break;
      case 'parallelogram':
        shape.moveTo(-r * 1.1, -r * 0.7); shape.lineTo(r * 0.8, -r * 0.7);
        shape.lineTo(r * 1.25, r * 0.7); shape.lineTo(-r * 0.65, r * 0.7); shape.closePath();
        name = 'Parallelogram (2D)'; break;
      default:
        shape.moveTo(-r, -r); shape.lineTo(r, -r); shape.lineTo(r, r); shape.lineTo(-r, r); shape.closePath();
    }

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.02, depth),
      bevelEnabled: false,
      curveSegments: 24,
    });
    geometry.translate(0, 0, -Math.max(0.02, depth) / 2);
    geometry.computeVertexNormals();
    return { geometry, name };
  }

  setExtrudeDepth(obj, depth) {
    if (!obj || obj.geometryMeta?.type !== '2d-extrude') return;
    const clamped = Math.max(0.02, Math.min(10, Number(depth) || 0.4));
    const { geometry } = this._build2DGeometry(obj.geometryMeta.subType, obj.geometryMeta.size || 1, clamped);
    obj.mesh.geometry.dispose();
    obj.mesh.geometry = geometry;
    obj.geometryMeta.depth = clamped;
    this._rebuildActiveHelpers(obj);
    this.pushHistory();
    this.onSelectionChanged();
  }

  /* ---------- Exact Geometry Metrics ---------- */
  computeMetrics(obj) {
    const meshes = [];
    obj.mesh.traverse((child) => {
      if (child.isMesh && !child.userData.isHelper && child.geometry) {
        meshes.push(child);
      }
    });

    obj.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj.mesh);
    const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());

    let surfaceArea = 0;
    let volume = 0;
    let triCount = 0;
    const uniqueVerts = new Set();
    const uniqueEdges = new Set();

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const cross = new THREE.Vector3();
    const tri = new THREE.Triangle();
    const vKey = (v) => `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
    const eKey = (k1, k2) => (k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`);

    for (const m of meshes) {
      const geo = m.geometry;
      const pos = geo.attributes.position;
      if (!pos) continue;
      const idx = geo.index;
      const matW = m.matrixWorld;
      const detSign = matW.determinant() < 0 ? -1 : 1;
      const count = idx ? idx.count : pos.count;

      for (let i = 0; i < count; i += 3) {
        const i0 = idx ? idx.getX(i) : i;
        const i1 = idx ? idx.getX(i + 1) : i + 1;
        const i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(matW);
        b.fromBufferAttribute(pos, i1).applyMatrix4(matW);
        c.fromBufferAttribute(pos, i2).applyMatrix4(matW);

        tri.set(a, b, c);
        surfaceArea += tri.getArea();
        cross.crossVectors(b, c);
        volume += (a.dot(cross) / 6) * detSign;
        triCount++;

        const ka = vKey(a); const kb = vKey(b); const kc = vKey(c);
        uniqueVerts.add(ka); uniqueVerts.add(kb); uniqueVerts.add(kc);
        uniqueEdges.add(eKey(ka, kb)); uniqueEdges.add(eKey(kb, kc)); uniqueEdges.add(eKey(kc, ka));
      }
    }

    volume = Math.abs(volume);

    // Analytic logical CAD V/E/F for clean UCEED learning
    const logical = this._logicalTopology(obj.geometryMeta);
    const faceCount = logical ? logical.F : triCount;
    const edgeCount = logical ? logical.E : uniqueEdges.size;
    const vertexCount = logical ? logical.V : uniqueVerts.size;

    return {
      vertexCount,
      edgeCount,
      faceCount,
      meshVertices: uniqueVerts.size,
      meshEdges: uniqueEdges.size,
      meshTriangles: triCount,
      isAnalytic: Boolean(logical),
      surfaceArea,
      volume,
      size,
      center,
    };
  }

  _logicalTopology(meta) {
    if (!meta) return null;
    switch (meta.type) {
      case 'cube':
      case 'cuboid': return { V: 8, E: 12, F: 6 };
      case 'triangularPrism': return { V: 6, E: 9, F: 5 };
      case 'pentagonalPrism': return { V: 10, E: 15, F: 7 };
      case 'hexagonalPrism': return { V: 12, E: 18, F: 8 };
      case 'squarePyramid': return { V: 5, E: 8, F: 5 };
      case 'triangularPyramid':
      case 'tetrahedron': return { V: 4, E: 6, F: 4 };
      case 'pentagonalPyramid': return { V: 6, E: 10, F: 6 };
      case 'hexagonalPyramid': return { V: 7, E: 12, F: 7 };
      case 'octahedron': return { V: 6, E: 12, F: 8 };
      case 'dodecahedron': return { V: 20, E: 30, F: 12 };
      case 'icosahedron': return { V: 12, E: 30, F: 20 };
      case 'cylinder': return { V: 0, E: 2, F: 3 }; // 2 circular edges, 2 flat + 1 curved face
      case 'cone': return { V: 1, E: 1, F: 2 }; // 1 apex, 1 circular edge, 1 flat + 1 curved
      case 'frustum': return { V: 0, E: 2, F: 3 };
      case 'hemisphere': return { V: 0, E: 1, F: 2 };
      case 'sphere':
      case 'ellipsoid':
      case 'torus': return { V: 0, E: 0, F: 1 };
      case '2d-extrude': {
        const sides = {
          triangle: 3, square: 4, rectangle: 4, pentagon: 5,
          hexagon: 6, octagon: 8, star: 10, trapezium: 4, parallelogram: 4,
        }[meta.subType];
        if (sides) return { V: sides * 2, E: sides * 3, F: sides + 2 };
        if (meta.subType === 'circle') return { V: 0, E: 2, F: 3 };
        return null;
      }
      default: return null;
    }
  }

  /* ---------- Appearance, Render Modes & Helpers ---------- */
  setRenderMode(mode) {
    this.currentRenderMode = mode;
    for (const o of this.objects) {
      this.applyRenderModeToObject(o, mode);
    }
  }

  applyRenderModeToObject(obj, mode) {
    // Clean previous mode overlay
    this._removeHelperByKey(obj, '__modeWire');

    obj.mesh.traverse((child) => {
      if (!child.isMesh || child.userData.isHelper) return;
      const mat = child.material;
      if (!mat || Array.isArray(mat)) return;

      mat.wireframe = false;
      mat.transparent = false;
      mat.opacity = mat.userData?.baseOpacity ?? 1;
      mat.depthWrite = true;
      mat.flatShading = false;

      switch (mode) {
        case 'solid':
          mat.transparent = mat.opacity < 1;
          break;
        case 'wireframe':
          mat.wireframe = true;
          break;
        case 'both':
          mat.transparent = mat.opacity < 1;
          break;
        case 'transparent':
          mat.transparent = true;
          mat.opacity = 0.38;
          mat.depthWrite = false;
          break;
        case 'xray':
          mat.transparent = true;
          mat.opacity = 0.16;
          mat.depthWrite = false;
          break;
        case 'flat':
          mat.flatShading = true;
          break;
        case 'smooth':
          mat.flatShading = false;
          break;
      }
      mat.needsUpdate = true;
    });

    if (mode === 'both' || mode === 'xray') {
      this._addModeWireOverlay(obj, mode === 'xray');
    }
  }

  _addModeWireOverlay(obj, xray = false) {
    if (!obj.mesh.isMesh || !obj.mesh.geometry) {
      obj.mesh.traverse((child) => {
        if (child.isMesh && !child.userData.isHelper && child.geometry) {
          const edges = new THREE.WireframeGeometry(child.geometry);
          const line = new THREE.LineSegments(
            edges,
            new THREE.LineBasicMaterial({
              color: xray ? 0x4F46E5 : 0x1E293B,
              transparent: true,
              opacity: xray ? 0.55 : 0.45,
              depthTest: !xray,
            })
          );
          line.userData.isHelper = true;
          line.raycast = () => {};
          child.add(line);
          if (!obj.mesh.userData.__modeWire) obj.mesh.userData.__modeWire = [];
          obj.mesh.userData.__modeWire.push(line);
        }
      });
      return;
    }
    const geo = xray ? new THREE.WireframeGeometry(obj.mesh.geometry) : new THREE.EdgesGeometry(obj.mesh.geometry, 15);
    const line = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        color: xray ? 0x4F46E5 : 0x1E293B,
        transparent: true,
        opacity: xray ? 0.55 : 0.55,
        depthTest: !xray,
      })
    );
    line.userData.isHelper = true;
    line.raycast = () => {};
    obj.mesh.add(line);
    obj.mesh.userData.__modeWire = [line];
  }

  setEdgeHighlight(obj, enable) {
    this._removeHelperByKey(obj, '__edgeHighlight');
    if (!enable) return;
    const list = [];
    obj.mesh.traverse((child) => {
      if (child.isMesh && !child.userData.isHelper && child.geometry) {
        const edges = new THREE.EdgesGeometry(child.geometry, 18);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: 0x1E293B, transparent: true, opacity: 0.9 })
        );
        line.userData.isHelper = true;
        line.raycast = () => {};
        child.add(line);
        list.push(line);
      }
    });
    obj.mesh.userData.__edgeHighlight = list;
  }

  setOutline(obj, enable) {
    this._removeHelperByKey(obj, '__outline');
    if (!enable) return;
    const list = [];
    obj.mesh.traverse((child) => {
      if (child.isMesh && !child.userData.isHelper && child.geometry) {
        const outMat = new THREE.MeshBasicMaterial({
          color: 0x4F46E5,
          side: THREE.BackSide,
          transparent: true,
          opacity: 0.35,
        });
        const outMesh = new THREE.Mesh(child.geometry, outMat);
        outMesh.scale.setScalar(1.045);
        outMesh.userData.isHelper = true;
        outMesh.raycast = () => {};
        child.add(outMesh);
        list.push(outMesh);
      }
    });
    obj.mesh.userData.__outline = list;
  }

  setFaceLabels(obj, enable) {
    this._removeHelperByKey(obj, '__faceLabels');
    if (!enable) return;
    if (!obj.mesh.isMesh || !obj.mesh.geometry) return;

    const geo = obj.mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;
    const idx = geo.index;
    const count = idx ? idx.count : pos.count;

    // Group coplanar adjacent normals into logical faces
    const groups = [];
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const n = new THREE.Vector3();
    const centroid = new THREE.Vector3();

    for (let i = 0; i < count; i += 3) {
      const i0 = idx ? idx.getX(i) : i;
      const i1 = idx ? idx.getX(i + 1) : i + 1;
      const i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      n.crossVectors(ab, ac);
      if (n.lengthSq() < 1e-10) continue;
      n.normalize();
      const d = n.dot(a);
      centroid.copy(a).add(b).add(c).divideScalar(3);

      let found = groups.find((g) => g.normal.dot(n) > 0.99 && Math.abs(g.d - d) < 0.02);
      if (!found) {
        if (groups.length >= 24) continue; // keep labels clean on curved solids
        found = { normal: n.clone(), d, sum: new THREE.Vector3(), count: 0 };
        groups.push(found);
      }
      found.sum.add(centroid);
      found.count++;
    }

    const list = [];
    groups.forEach((g, idxFace) => {
      const p = g.sum.divideScalar(g.count).addScaledVector(g.normal, 0.08);
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath(); ctx.arc(32, 32, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6ee7b7'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px Inter, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`F${idxFace + 1}`, 32, 33);
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(p);
      sprite.scale.set(0.32, 0.32, 1);
      sprite.userData.isHelper = true;
      sprite.renderOrder = 1000;
      sprite.raycast = () => {};
      obj.mesh.add(sprite);
      list.push(sprite);
    });
    obj.mesh.userData.__faceLabels = list;
  }

  highlightFace(obj, faceIndex) {
    this._removeHelperByKey(obj, '__faceHighlight');
    if (!obj || !obj.mesh.isMesh || faceIndex === undefined) return null;

    const geo = obj.mesh.geometry;
    const pos = geo.attributes.position;
    const idx = geo.index;
    const getV = (ti) => {
      const i = idx ? idx.getX(ti) : ti;
      return new THREE.Vector3().fromBufferAttribute(pos, i);
    };

    const a = getV(faceIndex * 3);
    const b = getV(faceIndex * 3 + 1);
    const c = getV(faceIndex * 3 + 2);
    const targetN = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const targetD = targetN.dot(a);

    // Collect all coplanar triangles matching this logical face
    const triPositions = [];
    const totalTris = (idx ? idx.count : pos.count) / 3;
    let matchedTris = 0;
    for (let t = 0; t < totalTris; t++) {
      const p0 = getV(t * 3);
      const p1 = getV(t * 3 + 1);
      const p2 = getV(t * 3 + 2);
      const n = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0));
      if (n.lengthSq() < 1e-10) continue;
      n.normalize();
      if (n.dot(targetN) > 0.995 && Math.abs(n.dot(p0) - targetD) < 0.015) {
        for (const p of [p0, p1, p2]) {
          triPositions.push(p.x + targetN.x * 0.004, p.y + targetN.y * 0.004, p.z + targetN.z * 0.004);
        }
        matchedTris++;
      }
    }

    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.Float32BufferAttribute(triPositions, 3));
    hGeo.computeVertexNormals();
    const hMesh = new THREE.Mesh(
      hGeo,
      new THREE.MeshBasicMaterial({
        color: 0xF59E0B,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    hMesh.userData.isHelper = true;
    hMesh.raycast = () => {};
    obj.mesh.add(hMesh);
    obj.mesh.userData.__faceHighlight = [hMesh];

    return {
      normal: targetN,
      trianglesInFace: matchedTris,
    };
  }

  _removeHelperByKey(obj, key) {
    const val = obj.mesh.userData[key];
    if (!val) return;
    const arr = Array.isArray(val) ? val : [val];
    for (const h of arr) {
      h.parent?.remove(h);
      if (h.geometry && h.geometry !== obj.mesh.geometry) h.geometry.dispose();
      if (h.material) {
        if (h.material.map) h.material.map.dispose();
        h.material.dispose();
      }
    }
    obj.mesh.userData[key] = null;
  }

  _clearHelpers(obj) {
    ['__selOutline', '__modeWire', '__edgeHighlight', '__outline', '__faceLabels', '__faceHighlight'].forEach((k) => {
      this._removeHelperByKey(obj, k);
    });
  }

  _rebuildActiveHelpers(obj) {
    this._updateSelectionBoxForObject(obj);
    this.applyRenderModeToObject(obj, this.currentRenderMode);
    if (this.showEdges) this.setEdgeHighlight(obj, true);
    if (this.showOutlines) this.setOutline(obj, true);
    if (this.showFaceLabels) this.setFaceLabels(obj, true);
  }

  /* ---------- CSG Boolean Operations ---------- */
  boolean(objA, objB, mode, keepOriginals = false) {
    if (!objA || !objB) {
      this.ui?.showToast('Select two objects for Boolean operation');
      return null;
    }
    const meshA = this._extractFirstMesh(objA.mesh);
    const meshB = this._extractFirstMesh(objB.mesh);
    if (!meshA || !meshB) {
      this.ui?.showToast('Boolean requires solid mesh objects');
      return null;
    }

    try {
      const csgA = CSG.fromMesh(meshA);
      const csgB = CSG.fromMesh(meshB);
      let result;
      if (mode === 'union') result = csgA.union(csgB);
      else if (mode === 'subtract') result = csgA.subtract(csgB);
      else result = csgA.intersect(csgB);

      const geometry = result.toGeometry();
      if (!geometry.attributes.position || geometry.attributes.position.count === 0) {
        this.ui?.showToast('Boolean produced empty region (objects may not overlap)');
        return null;
      }

      // Re-center geometry to its bounding box center for clean gizmo manipulation
      geometry.computeBoundingBox();
      const center = geometry.boundingBox.getCenter(new THREE.Vector3());
      geometry.translate(-center.x, -center.y, -center.z);

      const material = this.cloneMaterial(meshA);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(center);
      mesh.updateMatrixWorld(true);

      const labels = { union: 'Union', subtract: 'Difference', intersect: 'Intersection' };
      this._suppressHistory = true;
      this.core.detachTransformControls();
      if (!keepOriginals) {
        this._clearHelpers(objA); this.core.scene.remove(objA.mesh); this.disposeObject3D(objA.mesh);
        this._clearHelpers(objB); this.core.scene.remove(objB.mesh); this.disposeObject3D(objB.mesh);
        this.objects = this.objects.filter((o) => o !== objA && o !== objB);
        this.selected.delete(objA); this.selected.delete(objB);
      }
      const resObj = this.addObject(mesh, labels[mode], { type: 'custom', op: mode }, { skipHistory: true });
      this._suppressHistory = false;
      this.select(resObj);
      this.pushHistory();
      this.onSceneChanged();
      this.ui?.showToast(`Boolean ${labels[mode]} created`);
      return resObj;
    } catch (err) {
      console.error('CSG Boolean error:', err);
      this.ui?.showToast('Boolean operation failed');
      return null;
    }
  }

  _extractFirstMesh(obj3d) {
    if (obj3d.isMesh && !obj3d.userData.isHelper) return obj3d;
    let found = null;
    obj3d.traverse((c) => {
      if (!found && c.isMesh && !c.userData.isHelper) found = c;
    });
    return found;
  }

  /* ---------- Exact Sutherland-Hodgman Cutting & Cross-Section ---------- */
  computeCrossSection(obj, planeNormal = [0, 1, 0], planeOffset = 0) {
    const mesh = this._extractFirstMesh(obj.mesh);
    if (!mesh) return null;
    mesh.updateMatrixWorld(true);
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) return null;
    const idx = geo.index;

    const normal = new THREE.Vector3(...planeNormal).normalize();
    const plane = new THREE.Plane(normal, -planeOffset);

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const rawPoints = [];
    const count = idx ? idx.count : pos.count;

    const addEdgeHit = (p1, d1, p2, d2) => {
      if ((d1 < -1e-5 && d2 > 1e-5) || (d1 > 1e-5 && d2 < -1e-5)) {
        const t = d1 / (d1 - d2);
        rawPoints.push(new THREE.Vector3().lerpVectors(p1, p2, t));
      } else if (Math.abs(d1) <= 1e-5) {
        rawPoints.push(p1.clone());
      }
    };

    for (let i = 0; i < count; i += 3) {
      const i0 = idx ? idx.getX(i) : i;
      const i1 = idx ? idx.getX(i + 1) : i + 1;
      const i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      const da = plane.distanceToPoint(a);
      const db = plane.distanceToPoint(b);
      const dc = plane.distanceToPoint(c);
      if ((da > 1e-5 && db > 1e-5 && dc > 1e-5) || (da < -1e-5 && db < -1e-5 && dc < -1e-5)) continue;
      addEdgeHit(a, da, b, db);
      addEdgeHit(b, db, c, dc);
      addEdgeHit(c, dc, a, da);
    }

    // Deduplicate points
    const dedup = [];
    for (const p of rawPoints) {
      if (!dedup.some((q) => q.distanceToSquared(p) < 1e-6)) dedup.push(p);
    }
    if (dedup.length < 3) return null;

    // Build orthonormal plane basis (u, v)
    const refAxis = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(refAxis, normal).normalize();
    const v = new THREE.Vector3().crossVectors(normal, u).normalize();

    const centroid = dedup.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(dedup.length);

    // Order radially around centroid
    const with2D = dedup.map((p) => {
      const rel = new THREE.Vector3().subVectors(p, centroid);
      const x = rel.dot(u);
      const y = rel.dot(v);
      return { p, x, y, angle: Math.atan2(y, x) };
    });
    with2D.sort((p1, p2) => p1.angle - p2.angle);

    // Classify cross-section shape
    const shapeLabel = this._classifyPolygon2D(with2D.map((d) => ({ x: d.x, y: d.y })));

    // Compute 2D area via shoelace
    let area = 0;
    for (let i = 0; i < with2D.length; i++) {
      const p1 = with2D[i];
      const p2 = with2D[(i + 1) % with2D.length];
      area += p1.x * p2.y - p2.x * p1.y;
    }
    area = Math.abs(area) / 2;

    return {
      points3D: with2D.map((d) => d.p),
      points2D: with2D.map((d) => ({ x: d.x, y: d.y })),
      centroid,
      normal,
      u,
      v,
      shapeLabel,
      area,
    };
  }

  _classifyPolygon2D(pts) {
    if (pts.length < 3) return 'Line';
    // Simplify collinear vertices
    const corners = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const v1x = curr.x - prev.x, v1y = curr.y - prev.y;
      const v2x = next.x - curr.x, v2y = next.y - curr.y;
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      if (l1 < 1e-4 || l2 < 1e-4) continue;
      const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
      if (dot < 0.992) corners.push(curr);
    }

    const n = corners.length;
    if (n === 3) return 'Triangle';
    if (n === 4) {
      const lens = [0, 1, 2, 3].map((i) => {
        const p1 = corners[i], p2 = corners[(i + 1) % 4];
        return Math.hypot(p2.x - p1.x, p2.y - p1.y);
      });
      const ratio = Math.max(...lens) / Math.max(Math.min(...lens), 1e-4);
      const d1 = Math.hypot(corners[2].x - corners[0].x, corners[2].y - corners[0].y);
      const d2 = Math.hypot(corners[3].x - corners[1].x, corners[3].y - corners[1].y);
      const diagRatio = Math.max(d1, d2) / Math.max(Math.min(d1, d2), 1e-4);
      if (ratio < 1.06 && diagRatio < 1.06) return 'Square';
      if (diagRatio < 1.06) return 'Rectangle';
      return 'Quadrilateral';
    }
    if (n === 5) return 'Pentagon';
    if (n === 6) return 'Hexagon';
    if (n === 7) return 'Heptagon';
    if (n === 8) return 'Octagon';
    if (n > 10) {
      // Distinguish circle vs ellipse
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      }
      const rx = (maxX - minX) / 2;
      const ry = (maxY - minY) / 2;
      const ratio = Math.max(rx, ry) / Math.max(Math.min(rx, ry), 1e-4);
      return ratio < 1.08 ? 'Circle' : 'Ellipse';
    }
    return `${n}-gon`;
  }

  slice(obj, planeNormal = [0, 1, 0], planeOffset = 0, keep = 'both') {
    if (!obj) {
      this.ui?.showToast('Select an object to slice');
      return null;
    }
    const mesh = this._extractFirstMesh(obj.mesh);
    if (!mesh) return null;

    const normal = new THREE.Vector3(...planeNormal).normalize();
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 2) * 3.5;

    // Build half-space cutter box aligned to plane
    const cutterGeo = new THREE.BoxGeometry(maxDim, maxDim, maxDim);
    cutterGeo.translate(0, maxDim / 2, 0); // positive Y side is above plane
    const cutterMat = new THREE.MeshBasicMaterial();
    const cutter = new THREE.Mesh(cutterGeo, cutterMat);
    cutter.position.copy(normal.clone().multiplyScalar(planeOffset));
    cutter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    cutter.updateMatrixWorld(true);

    const csgObj = CSG.fromMesh(mesh);
    const csgCut = CSG.fromMesh(cutter);
    const section = this.computeCrossSection(obj, planeNormal, planeOffset);

    const created = [];
    this._suppressHistory = true;

    const buildHalf = (geo, suffix, shiftSign) => {
      if (!geo.attributes.position || geo.attributes.position.count === 0) return null;
      geo.computeBoundingBox();
      const center = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-center.x, -center.y, -center.z);
      const halfMesh = new THREE.Mesh(geo, this.cloneMaterial(mesh));
      halfMesh.position.copy(center);
      if (keep === 'both') {
        halfMesh.position.addScaledVector(normal, shiftSign * 0.22);
      }
      halfMesh.updateMatrixWorld(true);
      return this.addObject(halfMesh, `${obj.name} (${suffix})`, { type: 'custom', op: 'slice' }, { skipHistory: true });
    };

    try {
      if (keep === 'lower' || keep === 'both') {
        const lowerGeo = csgObj.subtract(csgCut).toGeometry();
        const o = buildHalf(lowerGeo, 'Bottom', -1);
        if (o) created.push(o);
      }
      if (keep === 'upper' || keep === 'both') {
        const upperGeo = csgObj.intersect(csgCut).toGeometry();
        const o = buildHalf(upperGeo, 'Top', 1);
        if (o) created.push(o);
      }
    } finally {
      cutterGeo.dispose();
      cutterMat.dispose();
      this._suppressHistory = false;
    }

    if (!created.length) {
      this.ui?.showToast('Cutting plane does not intersect object');
      return null;
    }

    this.core.detachTransformControls();
    this._clearHelpers(obj);
    this.core.scene.remove(obj.mesh);
    this.disposeObject3D(obj.mesh);
    this.objects = this.objects.filter((o) => o !== obj);
    this.selected.clear();
    for (const c of created) this.selected.add(c);
    this._refreshSelectionOutlines();
    if (created.length === 1) this.core.attachTransformControls(created[0].mesh);
    this.pushHistory();
    this.onSelectionChanged();
    this.onSceneChanged();
    this.ui?.showToast(`Sliced! Cross-section: ${section ? section.shapeLabel : 'Polygon'}`);
    return { halves: created, section };
  }

  /* ---------- Dispose ---------- */
  disposeObject3D(obj3d) {
    obj3d.traverse((c) => {
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else {
          if (c.material.map) c.material.map.dispose();
          c.material.dispose();
        }
      }
    });
  }

  /* ---------- History (Undo / Redo) ---------- */
  pushHistory() {
    if (this._suppressHistory) return;
    const state = this.serialize();
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(state);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    this.historyIndex = this.history.length - 1;
    // Auto-save active session
    try {
      localStorage.setItem('shapelab_autosave', JSON.stringify(state));
    } catch {}
  }

  serialize() {
    const serializeNode = (obj) => {
      const base = {
        id: obj.id,
        name: obj.name,
        visible: obj.visible,
        position: obj.mesh.position.toArray(),
        rotation: [obj.mesh.rotation.x, obj.mesh.rotation.y, obj.mesh.rotation.z],
        scale: obj.mesh.scale.toArray(),
        meta: JSON.parse(JSON.stringify(obj.geometryMeta || { type: 'custom' })),
      };
      if (obj.mesh.isGroup) {
        base.isGroup = true;
        base.groupChildren = obj.mesh.children
          .filter((c) => !c.userData.isHelper && c.isMesh)
          .map((c) => this._serializeMesh(c));
      } else {
        base.mesh = this._serializeMesh(obj.mesh);
      }
      return base;
    };

    return {
      version: 2,
      savedAt: Date.now(),
      objects: this.objects.map(serializeNode),
      selected: [...this.selected].map((o) => o.id),
    };
  }

  _serializeMesh(mesh) {
    const mat = mesh.material;
    const data = {
      position: mesh.position.toArray(),
      rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
      scale: mesh.scale.toArray(),
      material: {
        color: mat.color.getHex(),
        opacity: mat.opacity,
        metalness: mat.metalness,
        roughness: mat.roughness,
        flatShading: mat.flatShading,
      },
    };
    const pos = mesh.geometry?.attributes?.position;
    if (pos) {
      data.rawPositions = Array.from(pos.array, (v) => Number(v.toFixed(4)));
      if (mesh.geometry.index) {
        data.rawIndex = Array.from(mesh.geometry.index.array);
      }
    }
    return data;
  }

  restore(state) {
    if (!state || !Array.isArray(state.objects)) return;
    this._suppressHistory = true;
    for (const o of this.objects) {
      this._clearHelpers(o);
      this.core.scene.remove(o.mesh);
      this.disposeObject3D(o.mesh);
    }
    this.objects = [];
    this.selected.clear();
    this.core.detachTransformControls();

    const objMap = new Map();
    for (const s of state.objects) {
      let root = null;
      if (s.isGroup && Array.isArray(s.groupChildren)) {
        root = new THREE.Group();
        for (const cm of s.groupChildren) {
          root.add(this._deserializeMesh(cm));
        }
      } else if (s.mesh || s.material) {
        const matData = (s.mesh && s.mesh.material) || s.material;
        const isAnalytic = s.meta?.type && !['custom', 'import'].includes(s.meta.type);
        if (s.meta?.type === '2d-extrude') {
          const { geometry } = this._build2DGeometry(s.meta.subType, s.meta.size || 1, s.meta.depth || 0.4);
          root = new THREE.Mesh(geometry, this._matFromSerializable(matData));
        } else if (isAnalytic) {
          const { geometry } = this._buildGeometryForType(s.meta.type, s.meta.size || 1);
          root = new THREE.Mesh(geometry, this._matFromSerializable(matData));
        } else if (s.mesh) {
          root = this._deserializeMesh(s.mesh);
        }
      }
      if (!root) continue;
      root.position.fromArray(s.position || [0, 0, 0]);
      if (Array.isArray(s.rotation)) root.rotation.set(s.rotation[0], s.rotation[1], s.rotation[2]);
      root.scale.fromArray(s.scale || [1, 1, 1]);
      root.updateMatrixWorld(true);

      const obj = this.addObject(root, s.name || 'Object', s.meta || { type: 'custom' }, {
        id: s.id,
        exactName: true,
        visible: s.visible !== false,
        skipHistory: true,
      });
      objMap.set(s.id, obj);
    }

    for (const id of state.selected || []) {
      const o = objMap.get(id);
      if (o) this.selected.add(o);
    }
    this._refreshSelectionOutlines();
    if (this.selected.size === 1) this.core.attachTransformControls([...this.selected][0].mesh);
    this._suppressHistory = false;
    this.onSelectionChanged();
    this.onSceneChanged();
  }

  _deserializeMesh(data) {
    let geometry;
    if (data.rawPositions && data.rawPositions.length >= 9) {
      geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.rawPositions, 3));
      if (data.rawIndex && data.rawIndex.length >= 3) {
        geometry.setIndex(data.rawIndex);
      }
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    } else {
      geometry = new THREE.BoxGeometry(1, 1, 1);
    }
    const mesh = new THREE.Mesh(geometry, this._matFromSerializable(data.material));
    if (data.position) mesh.position.fromArray(data.position);
    if (data.rotation) mesh.rotation.set(data.rotation[0], data.rotation[1], data.rotation[2]);
    if (data.scale) mesh.scale.fromArray(data.scale);
    return mesh;
  }

  _matFromSerializable(s = {}) {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(s.color ?? 0x6366F1),
      opacity: s.opacity ?? 1,
      transparent: (s.opacity ?? 1) < 1,
      metalness: s.metalness ?? 0.1,
      roughness: s.roughness ?? 0.55,
      flatShading: s.flatShading === true,
      side: THREE.DoubleSide,
    });
  }
}
