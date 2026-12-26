/* ShapeLab 3D — UI Layer: Properties, Outliner, Tools, Slicing Bar, Exporters/Importers, Shortcuts */
import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DEG = Math.PI / 180;
const PROJECTS_KEY = 'shapelab_projects_v2';

export class UI {
  constructor(app) {
    this.app = app;
    this.objMgr = app.objMgr;
    this.core = app.core;

    this.propsBody = document.getElementById('props-body');
    this.geomBody = document.getElementById('geom-body');
    this.outlinerBody = document.getElementById('outliner-body');
    this.selectionBadge = document.getElementById('selection-badge');
    this.btCoords = document.getElementById('bt-coords');
    this.btView = document.getElementById('bt-view');
    this.btCount = document.getElementById('bt-count');
    this.btMode = document.getElementById('bt-mode');
    this.faceInfoEl = document.getElementById('face-pick-info');

    this.transformMode = 'translate';
    this.axisConstraint = null;
    this.sliceBarOpen = false;
    this.sliceState = { axis: 'y', offset: 0.5, tilt: 0, keep: 'both' };

    this._toastTimer = null;
    this._lastBottomKey = '';

    this._bindTransform();
    this._bindAppearance();
    this._bindSliceBar();
    this._bindModals();
    this._bindViewportHUD();
    this._bindKeyboard();
    this._bindDrawers();

    // Wire face pick callback
    this.core.onFaceClicked = (obj, faceIndex) => {
      const info = this.objMgr.highlightFace(obj, faceIndex);
      if (info && this.faceInfoEl) {
        const n = info.normal;
        this.faceInfoEl.style.display = 'block';
        this.faceInfoEl.textContent = `Face highlighted on ${obj.name} — Normal (${n.x.toFixed(2)}, ${n.y.toFixed(2)}, ${n.z.toFixed(2)}) • ${info.trianglesInFace} tris`;
      }
    };
  }

  /* ---------- Selection / Outliner / Properties ---------- */
  onSelectionChanged(lightweight = false) {
    const obj = this.objMgr.selectedObject();
    const count = this.objMgr.selected.size;
    this.selectionBadge.textContent = count === 0 ? '0 selected' : count === 1 ? `1 selected: ${obj.name}` : `${count} selected`;

    if (lightweight && obj) {
      this._updateTransformReadout(obj);
      this._syncPropertyInputs(obj);
      this._renderGeometry(obj);
      return;
    }

    this._updateOutliner();

    if (count === 0) {
      this.propsBody.innerHTML = '<div class="prop-empty">Click any object in the viewport or outliner to inspect &amp; edit.</div>';
      this.geomBody.innerHTML = '<div class="prop-empty">No object selected</div>';
      this._updateTransformReadout(null);
      return;
    }

    if (count > 1) {
      this.propsBody.innerHTML = `
        <div class="prop-empty">${count} objects selected. Use <strong>Group</strong>, <strong>Align</strong>, <strong>Distribute</strong>, or <strong>Boolean</strong> tools on the left.</div>
      `;
      this.geomBody.innerHTML = `<div class="prop-empty">Multi-selection (${count} objects)</div>`;
      this._updateTransformReadout(null);
      return;
    }

    this._syncAppearanceControls(obj);
    this._renderProperties(obj);
    this._renderGeometry(obj);
    this._updateTransformReadout(obj);
    if (this.sliceBarOpen) this._updateSlicePreview();
  }

  onSceneChanged() {
    this._updateOutliner();
    this.updateBottomBar();
  }

  _updateOutliner() {
    if (!this.outlinerBody) return;
    if (!this.objMgr.objects.length) {
      this.outlinerBody.innerHTML = '<div class="prop-empty">Scene is empty — pick a shape from the left library.</div>';
      return;
    }
    this.outlinerBody.innerHTML = this.objMgr.objects.map((o) => {
      const sel = this.objMgr.selected.has(o) ? 'outliner-selected' : '';
      const tag = o.mesh.isGroup ? 'GRP' : (o.geometryMeta?.type === '2d-extrude' ? '2D' : '3D');
      return `
        <div class="outliner-row ${sel}" data-id="${o.id}">
          <span class="outliner-tag">${tag}</span>
          <span class="outliner-name">${this._escapeHtml(o.name)}</span>
          <button class="outliner-eye ${o.visible ? '' : 'hidden-obj'}" data-eye="${o.id}" title="Toggle visibility">${o.visible ? '👁' : '🚫'}</button>
        </div>
      `;
    }).join('');

    this.outlinerBody.querySelectorAll('.outliner-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.outliner-eye')) return;
        const id = Number(row.dataset.id);
        const obj = this.objMgr.getObjectById(id);
        if (!obj) return;
        if (e.shiftKey || e.ctrlKey || e.metaKey) this.objMgr.toggleSelect(obj);
        else this.objMgr.select(obj, false);
      });
    });
    this.outlinerBody.querySelectorAll('.outliner-eye').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.dataset.eye);
        const obj = this.objMgr.getObjectById(id);
        if (!obj) return;
        obj.visible = !obj.visible;
        obj.mesh.visible = obj.visible;
        this._updateOutliner();
      });
    });
  }

  _escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  _renderProperties(obj) {
    const m = obj.mesh;
    const meta = obj.geometryMeta || {};
    const metrics = this.objMgr.computeMetrics(obj);
    const sz = metrics.size;
    const isRound = ['sphere', 'hemisphere', 'cylinder', 'cone', 'frustum', 'torus', 'ellipsoid'].includes(meta.type);
    const radius = isRound ? (Math.max(sz.x, sz.z) / 2) : null;
    const diameter = radius !== null ? radius * 2 : null;
    const isExtrude = meta.type === '2d-extrude';

    this.propsBody.innerHTML = `
      <div class="prop-section">
        <div class="prop-field">
          <label for="pi-name">Name</label>
          <input type="text" id="pi-name" value="${this._escapeHtml(obj.name)}" />
        </div>
        <div class="prop-grid-3">
          <div class="prop-mini"><label>W (X)</label><input type="number" step="0.1" min="0.05" id="pi-w" value="${sz.x.toFixed(2)}" /></div>
          <div class="prop-mini"><label>H (Y)</label><input type="number" step="0.1" min="0.05" id="pi-h" value="${sz.y.toFixed(2)}" /></div>
          <div class="prop-mini"><label>D (Z)</label><input type="number" step="0.1" min="0.05" id="pi-d" value="${sz.z.toFixed(2)}" /></div>
        </div>
        ${radius !== null ? `
        <div class="prop-grid-2">
          <div class="prop-mini"><label>Radius</label><span class="prop-static">${radius.toFixed(2)}</span></div>
          <div class="prop-mini"><label>Diameter</label><span class="prop-static">${diameter.toFixed(2)}</span></div>
        </div>` : ''}
        ${isExtrude ? `
        <div class="prop-extrude-row">
          <label for="pi-extrude">Extrude Depth: <strong id="pi-ext-val">${(meta.depth || 0.4).toFixed(2)}</strong></label>
          <input type="range" id="pi-extrude" min="0.05" max="4" step="0.05" value="${meta.depth || 0.4}" />
        </div>` : ''}
        <div class="prop-subhead">Position (X, Y, Z)</div>
        <div class="prop-grid-3">
          <div class="prop-mini"><label class="ax-x-lbl">X</label><input type="number" step="0.1" id="pi-px" value="${m.position.x.toFixed(2)}" /></div>
          <div class="prop-mini"><label class="ax-y-lbl">Y</label><input type="number" step="0.1" id="pi-py" value="${m.position.y.toFixed(2)}" /></div>
          <div class="prop-mini"><label class="ax-z-lbl">Z</label><input type="number" step="0.1" id="pi-pz" value="${m.position.z.toFixed(2)}" /></div>
        </div>
        <div class="prop-subhead">Rotation (deg)</div>
        <div class="prop-grid-3">
          <div class="prop-mini"><label class="ax-x-lbl">X°</label><input type="number" step="5" id="pi-rx" value="${(m.rotation.x / DEG).toFixed(1)}" /></div>
          <div class="prop-mini"><label class="ax-y-lbl">Y°</label><input type="number" step="5" id="pi-ry" value="${(m.rotation.y / DEG).toFixed(1)}" /></div>
          <div class="prop-mini"><label class="ax-z-lbl">Z°</label><input type="number" step="5" id="pi-rz" value="${(m.rotation.z / DEG).toFixed(1)}" /></div>
        </div>
      </div>
    `;

    // Bind live edits
    document.getElementById('pi-name').addEventListener('change', (e) => {
      const val = e.target.value.trim();
      if (!val) return;
      obj.name = val;
      obj.mesh.userData.objName = val;
      this.objMgr.pushHistory();
      this._updateOutliner();
      this.selectionBadge.textContent = `1 selected: ${obj.name}`;
    });

    const bindPos = (id, axis) => {
      document.getElementById(id).addEventListener('change', (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isNaN(v)) return;
        obj.mesh.position[axis] = v;
        obj.mesh.updateMatrixWorld(true);
        this.objMgr.updateObjectTransform(obj);
        this.objMgr.pushHistory();
        this._updateTransformReadout(obj);
      });
    };
    bindPos('pi-px', 'x'); bindPos('pi-py', 'y'); bindPos('pi-pz', 'z');

    const bindRot = (id, axis) => {
      document.getElementById(id).addEventListener('change', (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isNaN(v)) return;
        obj.mesh.rotation[axis] = v * DEG;
        obj.mesh.updateMatrixWorld(true);
        this.objMgr.updateObjectTransform(obj);
        this.objMgr.pushHistory();
        this._updateTransformReadout(obj);
        this._renderGeometry(obj);
      });
    };
    bindRot('pi-rx', 'x'); bindRot('pi-ry', 'y'); bindRot('pi-rz', 'z');

    const bindDim = (id, axis) => {
      document.getElementById(id).addEventListener('change', (e) => {
        const targetVal = Math.max(0.05, parseFloat(e.target.value) || 0.05);
        const curSize = this.objMgr.computeMetrics(obj).size[axis];
        if (curSize > 1e-4) {
          obj.mesh.scale[axis] *= targetVal / curSize;
          obj.mesh.updateMatrixWorld(true);
          this.objMgr.updateObjectTransform(obj);
          this.objMgr.pushHistory();
          this._renderProperties(obj);
          this._renderGeometry(obj);
          this._updateTransformReadout(obj);
        }
      });
    };
    bindDim('pi-w', 'x'); bindDim('pi-h', 'y'); bindDim('pi-d', 'z');

    const extSlider = document.getElementById('pi-extrude');
    if (extSlider) {
      extSlider.addEventListener('input', (e) => {
        const d = parseFloat(e.target.value);
        document.getElementById('pi-ext-val').textContent = d.toFixed(2);
        this.objMgr.setExtrudeDepth(obj, d);
      });
    }
  }

  _syncPropertyInputs(obj) {
    const px = document.getElementById('pi-px');
    if (!px) return;
    const m = obj.mesh;
    if (document.activeElement !== px) px.value = m.position.x.toFixed(2);
    const py = document.getElementById('pi-py');
    if (py && document.activeElement !== py) py.value = m.position.y.toFixed(2);
    const pz = document.getElementById('pi-pz');
    if (pz && document.activeElement !== pz) pz.value = m.position.z.toFixed(2);
    const rx = document.getElementById('pi-rx');
    if (rx && document.activeElement !== rx) rx.value = (m.rotation.x / DEG).toFixed(1);
    const ry = document.getElementById('pi-ry');
    if (ry && document.activeElement !== ry) ry.value = (m.rotation.y / DEG).toFixed(1);
    const rz = document.getElementById('pi-rz');
    if (rz && document.activeElement !== rz) rz.value = (m.rotation.z / DEG).toFixed(1);
  }

  _syncAppearanceControls(obj) {
    const mesh = this.objMgr._extractFirstMesh(obj.mesh);
    if (!mesh || !mesh.material) return;
    const mat = mesh.material;
    document.getElementById('ap-color').value = `#${mat.color.getHexString()}`;
    document.getElementById('ap-opacity').value = mat.userData?.baseOpacity ?? mat.opacity;
    document.getElementById('ap-metalness').value = mat.metalness;
    document.getElementById('ap-roughness').value = mat.roughness;
  }

  _renderGeometry(obj) {
    const m = this.objMgr.computeMetrics(obj);
    const euler = m.isAnalytic && m.vertexCount > 0 ? m.vertexCount - m.edgeCount + m.faceCount : null;
    this.geomBody.innerHTML = `
      <div class="prop-section">
        <div class="metric-grid">
          <div class="metric-card"><span>Faces</span><strong>${m.faceCount}</strong></div>
          <div class="metric-card"><span>Edges</span><strong>${m.edgeCount}</strong></div>
          <div class="metric-card"><span>Vertices</span><strong>${m.vertexCount}</strong></div>
        </div>
        ${euler !== null ? `<div class="prop-row"><span class="prop-label">Euler (V−E+F)</span><span class="prop-val accent">${euler}</span></div>` : ''}
        <div class="prop-row"><span class="prop-label">Surface Area</span><span class="prop-val">${m.surfaceArea.toFixed(3)} u²</span></div>
        <div class="prop-row"><span class="prop-label">Volume</span><span class="prop-val">${m.volume.toFixed(3)} u³</span></div>
        <div class="prop-row"><span class="prop-label">Bounding Box</span><span class="prop-val">${m.size.x.toFixed(2)} × ${m.size.y.toFixed(2)} × ${m.size.z.toFixed(2)}</span></div>
        <div class="prop-row"><span class="prop-label">Triangles</span><span class="prop-val">${m.meshTriangles}</span></div>
      </div>
    `;
  }

  _updateTransformReadout(obj) {
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    if (!obj) {
      set('tv-px', '0.00'); set('tv-py', '0.00'); set('tv-pz', '0.00');
      set('tv-rx', '0.0°'); set('tv-ry', '0.0°'); set('tv-rz', '0.0°');
      set('tv-sx', '1.00'); set('tv-sy', '1.00'); set('tv-sz', '1.00');
      return;
    }
    const m = obj.mesh;
    set('tv-px', m.position.x.toFixed(2)); set('tv-py', m.position.y.toFixed(2)); set('tv-pz', m.position.z.toFixed(2));
    set('tv-rx', (m.rotation.x / DEG).toFixed(1) + '°'); set('tv-ry', (m.rotation.y / DEG).toFixed(1) + '°'); set('tv-rz', (m.rotation.z / DEG).toFixed(1) + '°');
    set('tv-sx', m.scale.x.toFixed(2)); set('tv-sy', m.scale.y.toFixed(2)); set('tv-sz', m.scale.z.toFixed(2));
  }

  /* ---------- Appearance ---------- */
  _bindAppearance() {
    const applyMat = () => {
      const sel = [...this.objMgr.selected];
      if (!sel.length) return;
      const color = document.getElementById('ap-color').value;
      const opacity = parseFloat(document.getElementById('ap-opacity').value);
      const metalness = parseFloat(document.getElementById('ap-metalness').value);
      const roughness = parseFloat(document.getElementById('ap-roughness').value);

      for (const obj of sel) {
        obj.mesh.traverse((child) => {
          if (!child.isMesh || child.userData.isHelper) return;
          const mat = child.material;
          mat.color.set(color);
          mat.opacity = opacity;
          mat.userData.baseOpacity = opacity;
          mat.transparent = opacity < 1 || ['transparent', 'xray'].includes(this.objMgr.currentRenderMode);
          mat.metalness = metalness;
          mat.roughness = roughness;
          mat.needsUpdate = true;
        });
      }
      this.objMgr.materialSettings.color = new THREE.Color(color).getHex();
    };

    document.getElementById('ap-color').addEventListener('input', applyMat);
    document.getElementById('ap-color').addEventListener('change', () => this.objMgr.pushHistory());
    document.getElementById('ap-opacity').addEventListener('input', applyMat);
    document.getElementById('ap-metalness').addEventListener('input', applyMat);
    document.getElementById('ap-roughness').addEventListener('input', applyMat);

    const modeMap = {
      'rm-solid': 'solid',
      'rm-wireframe': 'wireframe',
      'rm-both': 'both',
      'rm-transparent': 'transparent',
      'rm-xray': 'xray',
      'rm-flat': 'flat',
      'rm-smooth': 'smooth',
    };
    const modeLabels = {
      solid: 'Solid', wireframe: 'Wireframe', both: 'Solid+Wire',
      transparent: 'Transparent', xray: 'X-Ray', flat: 'Flat', smooth: 'Smooth',
    };
    for (const [id, mode] of Object.entries(modeMap)) {
      document.getElementById(id).addEventListener('click', () => {
        this._setSegmentActive('rm-', id);
        this.objMgr.setRenderMode(mode);
        this.btMode.textContent = `Mode: ${modeLabels[mode]}`;
      });
    }

    // Lighting presets & intensity
    document.getElementById('lg-default').addEventListener('click', () => {
      this._setSegmentActive('lg-', 'lg-default');
      this.core.setLighting('default');
    });
    document.getElementById('lg-bright').addEventListener('click', () => {
      this._setSegmentActive('lg-', 'lg-bright');
      this.core.setLighting('bright');
    });
    document.getElementById('lg-dramatic').addEventListener('click', () => {
      this._setSegmentActive('lg-', 'lg-dramatic');
      this.core.setLighting('dramatic');
    });
    document.getElementById('lg-intensity')?.addEventListener('input', (e) => {
      this.core.setLighting(this.core.lightPreset, parseFloat(e.target.value));
    });

    // Shadows
    document.getElementById('sh-on').addEventListener('click', () => {
      this._setSegmentActive('sh-', 'sh-on');
      this.core.setShadows(true);
    });
    document.getElementById('sh-off').addEventListener('click', () => {
      this._setSegmentActive('sh-', 'sh-off');
      this.core.setShadows(false);
    });

    // Visual overlays
    document.getElementById('ov-grid')?.addEventListener('change', (e) => this.core.setGridVisible(e.target.checked));
    document.getElementById('ov-axes')?.addEventListener('change', (e) => this.core.setAxesVisible(e.target.checked));
    document.getElementById('ov-edges')?.addEventListener('change', (e) => {
      this.objMgr.showEdges = e.target.checked;
      this.objMgr.objects.forEach((o) => this.objMgr.setEdgeHighlight(o, e.target.checked));
    });
    document.getElementById('ov-outlines')?.addEventListener('change', (e) => {
      this.objMgr.showOutlines = e.target.checked;
      this.objMgr.objects.forEach((o) => this.objMgr.setOutline(o, e.target.checked));
    });
    document.getElementById('ov-labels')?.addEventListener('change', (e) => {
      this.objMgr.showFaceLabels = e.target.checked;
      this.objMgr.objects.forEach((o) => this.objMgr.setFaceLabels(o, e.target.checked));
    });
    document.getElementById('ov-facepick')?.addEventListener('change', (e) => {
      this.core.faceHighlightMode = e.target.checked;
      if (this.faceInfoEl) {
        this.faceInfoEl.style.display = e.target.checked ? 'block' : 'none';
        this.faceInfoEl.textContent = e.target.checked ? 'Face Pick Mode ON — Click any face on a 3D solid to highlight it.' : '';
      }
      if (!e.target.checked) {
        this.objMgr.objects.forEach((o) => this.objMgr._removeHelperByKey(o, '__faceHighlight'));
      }
    });
  }

  _setSegmentActive(prefix, activeId) {
    document.querySelectorAll(`[id^="${prefix}"]`).forEach((el) => {
      el.classList.toggle('seg-active', el.id === activeId);
      el.classList.toggle('tm-active', el.id === activeId);
    });
  }

  /* ---------- Transform panel ---------- */
  _bindTransform() {
    document.getElementById('tm-translate').addEventListener('click', () => this._setTransformMode('translate'));
    document.getElementById('tm-rotate').addEventListener('click', () => this._setTransformMode('rotate'));
    document.getElementById('tm-scale').addEventListener('click', () => this._setTransformMode('scale'));

    document.getElementById('ax-x').addEventListener('click', () => this._toggleAxis('x'));
    document.getElementById('ax-y').addEventListener('click', () => this._toggleAxis('y'));
    document.getElementById('ax-z').addEventListener('click', () => this._toggleAxis('z'));

    // Quick exact angle rotation
    document.querySelectorAll('[data-rot-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const obj = this.objMgr.selectedObject();
        if (!obj) { this.showToast('Select an object first'); return; }
        const deg = Number(btn.dataset.rotStep);
        const axis = this.axisConstraint || 'y';
        this.objMgr.rotateBy(obj, axis, deg * DEG);
        this.showToast(`Rotated ${deg}° on ${axis.toUpperCase()}`);
      });
    });

    // Snap grid toggle
    document.getElementById('chk-snap')?.addEventListener('change', (e) => {
      this.core.setSnapEnabled(e.target.checked, 0.5);
      this.showToast(e.target.checked ? 'Grid snap enabled (0.5m)' : 'Grid snap disabled');
    });

    document.getElementById('btn-duplicate').addEventListener('click', () => this.objMgr.duplicateSelected());
    document.getElementById('btn-delete').addEventListener('click', () => this.objMgr.deleteSelected());
    document.getElementById('btn-reset-obj').addEventListener('click', () => {
      const obj = this.objMgr.selectedObject();
      if (!obj) return;
      obj.mesh.position.set(0, 0.5, 0);
      obj.mesh.rotation.set(0, 0, 0);
      obj.mesh.scale.set(1, 1, 1);
      obj.mesh.updateMatrixWorld(true);
      this.objMgr.updateObjectTransform(obj);
      this.objMgr.pushHistory();
      this.onSelectionChanged();
    });
  }

  _setTransformMode(mode) {
    this.transformMode = mode;
    this.core.transformControls.setMode(mode);
    const id = mode === 'translate' ? 'tm-translate' : mode === 'rotate' ? 'tm-rotate' : 'tm-scale';
    document.querySelectorAll('.tm-btn').forEach((b) => b.classList.toggle('tm-active', b.id === id));
  }

  _toggleAxis(axis) {
    if (this.axisConstraint === axis) {
      this.axisConstraint = null;
      this.core.transformControls.showX = true;
      this.core.transformControls.showY = true;
      this.core.transformControls.showZ = true;
    } else {
      this.axisConstraint = axis;
      this.core.transformControls.showX = axis === 'x';
      this.core.transformControls.showY = axis === 'y';
      this.core.transformControls.showZ = axis === 'z';
    }
    document.querySelectorAll('.ax-btn').forEach((el) => el.classList.toggle('active', el.id === `ax-${this.axisConstraint}`));
  }

  /* ---------- Interactive Cutting Plane Bar ---------- */
  _bindSliceBar() {
    const bar = document.getElementById('slice-bar');
    if (!bar) return;
    document.getElementById('sb-close').addEventListener('click', () => this.closeSliceBar());
    document.getElementById('sb-axis').addEventListener('change', (e) => {
      this.sliceState.axis = e.target.value;
      this._updateSlicePreview();
    });
    document.getElementById('sb-offset').addEventListener('input', (e) => {
      this.sliceState.offset = parseFloat(e.target.value);
      document.getElementById('sb-offset-val').textContent = this.sliceState.offset.toFixed(2);
      this._updateSlicePreview();
    });
    document.getElementById('sb-tilt').addEventListener('input', (e) => {
      this.sliceState.tilt = parseFloat(e.target.value);
      document.getElementById('sb-tilt-val').textContent = `${this.sliceState.tilt}°`;
      this._updateSlicePreview();
    });
    document.getElementById('sb-keep').addEventListener('change', (e) => {
      this.sliceState.keep = e.target.value;
    });
    document.getElementById('sb-apply').addEventListener('click', () => {
      const obj = this.objMgr.selectedObject();
      if (!obj) { this.showToast('Select an object to slice'); return; }
      const n = this._currentSliceNormal();
      this.objMgr.slice(obj, n, this.sliceState.offset, this.sliceState.keep);
      this.closeSliceBar();
    });
  }

  _currentSliceNormal() {
    const { axis, tilt } = this.sliceState;
    const rad = tilt * DEG;
    if (axis === 'y') return [Math.sin(rad), Math.cos(rad), 0];
    if (axis === 'x') return [Math.cos(rad), Math.sin(rad), 0];
    return [0, Math.sin(rad), Math.cos(rad)];
  }

  openSliceBar() {
    const obj = this.objMgr.selectedObject();
    if (!obj) { this.showToast('Select an object to slice first'); return; }
    const box = new THREE.Box3().setFromObject(obj.mesh);
    const center = box.getCenter(new THREE.Vector3());
    this.sliceState.offset = Number(center[this.sliceState.axis].toFixed(2));
    document.getElementById('sb-offset').value = this.sliceState.offset;
    document.getElementById('sb-offset-val').textContent = this.sliceState.offset.toFixed(2);
    document.getElementById('slice-bar').style.display = 'flex';
    this.sliceBarOpen = true;
    this._updateSlicePreview();
  }

  closeSliceBar() {
    document.getElementById('slice-bar').style.display = 'none';
    this.sliceBarOpen = false;
    this.core.updateCuttingPlaneHelper(false);
  }

  _updateSlicePreview() {
    const n = this._currentSliceNormal();
    this.core.updateCuttingPlaneHelper(true, n, this.sliceState.offset);
    const obj = this.objMgr.selectedObject();
    const label = document.getElementById('sb-shape');
    if (!obj || !label) return;
    const sec = this.objMgr.computeCrossSection(obj, n, this.sliceState.offset);
    label.textContent = sec ? `Section: ${sec.shapeLabel} (${sec.area.toFixed(2)} u²)` : 'No intersection';
  }

  /* ---------- Viewport Quick View Buttons ---------- */
  _bindViewportHUD() {
    document.querySelectorAll('[data-cam-view]').forEach((btn) => {
      btn.addEventListener('click', () => this.core.setCameraView(btn.dataset.camView));
    });
  }

  /* ---------- Modals: Export, Import, Save/Load Projects ---------- */
  _bindModals() {
    // Export
    let exportFormat = 'stl';
    document.getElementById('ef-stl').addEventListener('click', () => { exportFormat = 'stl'; this._setSegmentActive('ef-', 'ef-stl'); });
    document.getElementById('ef-obj').addEventListener('click', () => { exportFormat = 'obj'; this._setSegmentActive('ef-', 'ef-obj'); });
    document.getElementById('ef-glb').addEventListener('click', () => { exportFormat = 'glb'; this._setSegmentActive('ef-', 'ef-glb'); });
    document.getElementById('ef-cancel').addEventListener('click', () => document.getElementById('export-modal').style.display = 'none');
    document.getElementById('ef-download').addEventListener('click', () => this._export(exportFormat));

    // Import
    document.getElementById('if-cancel').addEventListener('click', () => document.getElementById('import-modal').style.display = 'none');
    document.getElementById('if-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (f) this._importFile(f);
      e.target.value = '';
    });

    // Projects modal
    document.getElementById('pm-cancel')?.addEventListener('click', () => document.getElementById('projects-modal').style.display = 'none');
    document.getElementById('pm-save-new')?.addEventListener('click', () => {
      const nameInput = document.getElementById('pm-name');
      const name = (nameInput.value.trim() || `Project ${new Date().toLocaleTimeString()}`);
      this.saveNamedProject(name);
      nameInput.value = '';
      this._renderProjectsList();
    });
  }

  openExport() { document.getElementById('export-modal').style.display = 'flex'; }
  openImport() { document.getElementById('import-modal').style.display = 'flex'; }
  openProjects() {
    this._renderProjectsList();
    document.getElementById('projects-modal').style.display = 'flex';
  }

  _getSavedProjects() {
    try {
      return JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]');
    } catch { return []; }
  }

  saveNamedProject(name) {
    const list = this._getSavedProjects();
    const state = this.objMgr.serialize();
    list.unshift({ id: Date.now(), name, savedAt: new Date().toLocaleString(), count: state.objects.length, state });
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(list.slice(0, 20)));
    localStorage.setItem('shapelab_project', JSON.stringify(state));
    this.showToast(`Saved "${name}"`);
  }

  _renderProjectsList() {
    const wrap = document.getElementById('pm-list');
    if (!wrap) return;
    const list = this._getSavedProjects();
    if (!list.length) {
      wrap.innerHTML = '<div class="prop-empty">No saved projects yet. Enter a name above to save your scene locally.</div>';
      return;
    }
    wrap.innerHTML = list.map((p) => `
      <div class="pm-row">
        <div>
          <strong>${this._escapeHtml(p.name)}</strong>
          <div class="pm-meta">${p.count} objects • ${this._escapeHtml(p.savedAt)}</div>
        </div>
        <div class="pm-actions">
          <button class="tb-btn small" data-load-proj="${p.id}">Load</button>
          <button class="tb-btn small danger" data-del-proj="${p.id}">Delete</button>
        </div>
      </div>
    `).join('');

    wrap.querySelectorAll('[data-load-proj]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = this._getSavedProjects().find((x) => x.id === Number(b.dataset.loadProj));
        if (p) {
          this.objMgr.restore(p.state);
          this.objMgr.pushHistory();
          document.getElementById('projects-modal').style.display = 'none';
          this.showToast(`Loaded "${p.name}"`);
        }
      });
    });
    wrap.querySelectorAll('[data-del-proj]').forEach((b) => {
      b.addEventListener('click', () => {
        const next = this._getSavedProjects().filter((x) => x.id !== Number(b.dataset.delProj));
        localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
        this._renderProjectsList();
      });
    });
  }

  _buildExportGroup(scope) {
    const g = new THREE.Group();
    const sources = scope === 'selected' && this.objMgr.selected.size > 0
      ? [...this.objMgr.selected]
      : this.objMgr.objects;
    for (const o of sources) {
      o.mesh.traverse((c) => {
        if (c.isMesh && !c.userData.isHelper) {
          const clone = new THREE.Mesh(c.geometry.clone(), c.material.clone());
          c.updateMatrixWorld(true);
          clone.applyMatrix4(c.matrixWorld);
          clone.name = o.name;
          g.add(clone);
        }
      });
    }
    return g;
  }

  _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _export(format) {
    const scope = document.getElementById('ef-scope')?.value || 'scene';
    const sources = scope === 'selected' ? [...this.objMgr.selected] : this.objMgr.objects;
    if (!sources.length) {
      this.showToast('Nothing to export — add an object first');
      return;
    }

    const exportGroup = this._buildExportGroup(scope);
    const baseName = sources.length === 1 ? sources[0].name.replace(/\s+/g, '_') : 'shapelab_scene';

    if (format === 'stl') {
      const exporter = new STLExporter();
      const result = exporter.parse(exportGroup, { binary: false });
      this._downloadBlob(new Blob([result], { type: 'application/sla' }), `${baseName}.stl`);
      this.objMgr.disposeObject3D(exportGroup);
      document.getElementById('export-modal').style.display = 'none';
      this.showToast(`Exported ${baseName}.stl`);
    } else if (format === 'obj') {
      const exporter = new OBJExporter();
      const result = exporter.parse(exportGroup);
      this._downloadBlob(new Blob([result], { type: 'text/plain' }), `${baseName}.obj`);
      this.objMgr.disposeObject3D(exportGroup);
      document.getElementById('export-modal').style.display = 'none';
      this.showToast(`Exported ${baseName}.obj`);
    } else if (format === 'glb') {
      const exporter = new GLTFExporter();
      exporter.parse(
        exportGroup,
        (binary) => {
          this._downloadBlob(new Blob([binary], { type: 'model/gltf-binary' }), `${baseName}.glb`);
          this.objMgr.disposeObject3D(exportGroup);
          document.getElementById('export-modal').style.display = 'none';
          this.showToast(`Exported ${baseName}.glb`);
        },
        (err) => {
          console.error('GLB export error:', err);
          this.showToast('GLB export failed');
          this.objMgr.disposeObject3D(exportGroup);
        },
        { binary: true }
      );
    }
  }

  _importFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        if (ext === 'stl') {
          const geo = new STLLoader().parse(e.target.result);
          geo.computeVertexNormals();
          geo.computeBoundingBox();
          const c = geo.boundingBox.getCenter(new THREE.Vector3());
          geo.translate(-c.x, -geo.boundingBox.min.y, -c.z);
          const mesh = new THREE.Mesh(geo, this.objMgr.createMaterial());
          const obj = this.objMgr.addObject(mesh, baseName, { type: 'import' });
          this.objMgr.select(obj);
          this.core.focusObject(obj);
          this.showToast(`Imported ${file.name}`);
        } else if (ext === 'obj') {
          const group = new OBJLoader().parse(e.target.result);
          const mat = this.objMgr.createMaterial();
          group.traverse((c) => { if (c.isMesh) c.material = mat.clone(); });
          const box = new THREE.Box3().setFromObject(group);
          group.position.y -= box.min.y;
          const obj = this.objMgr.addObject(group, baseName, { type: 'import' });
          this.objMgr.select(obj);
          this.core.focusObject(obj);
          this.showToast(`Imported ${file.name}`);
        } else if (ext === 'gltf' || ext === 'glb') {
          new GLTFLoader().parse(
            e.target.result,
            '',
            (gltf) => {
              const root = gltf.scene;
              const box = new THREE.Box3().setFromObject(root);
              root.position.y -= box.min.y;
              const obj = this.objMgr.addObject(root, baseName, { type: 'import' });
              this.objMgr.select(obj);
              this.core.focusObject(obj);
              this.showToast(`Imported ${file.name}`);
            },
            (err) => {
              console.error(err);
              this.showToast('Failed to parse GLTF/GLB file');
            }
          );
        } else {
          this.showToast('Unsupported format. Use .stl, .obj, .gltf, or .glb');
        }
      } catch (err) {
        console.error('Import error:', err);
        this.showToast('Failed to import model');
      }
      document.getElementById('import-modal').style.display = 'none';
    };

    if (ext === 'obj') reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  }

  /* ---------- Bottom bar ---------- */
  updateBottomBar() {
    const obj = this.objMgr.selectedObject();
    const coords = obj
      ? `X: ${obj.mesh.position.x.toFixed(2)}  Y: ${obj.mesh.position.y.toFixed(2)}  Z: ${obj.mesh.position.z.toFixed(2)}`
      : `X: 0.00  Y: 0.00  Z: 0.00`;
    const view = this.core.isOrthographic ? 'Orthographic' : 'Perspective';
    const count = `Objects: ${this.objMgr.objects.length}`;
    const key = `${coords}|${view}|${count}`;
    if (key === this._lastBottomKey) return;
    this._lastBottomKey = key;
    this.btCoords.textContent = coords;
    this.btView.textContent = view;
    this.btCount.textContent = count;
  }

  /* ---------- Responsive Mobile/Tablet Drawers ---------- */
  _bindDrawers() {
    document.getElementById('toggle-left-sidebar')?.addEventListener('click', () => {
      document.querySelector('.sidebar.left').classList.toggle('drawer-open');
      document.querySelector('.sidebar.right').classList.remove('drawer-open');
    });
    document.getElementById('toggle-right-sidebar')?.addEventListener('click', () => {
      document.querySelector('.sidebar.right').classList.toggle('drawer-open');
      document.querySelector('.sidebar.left').classList.remove('drawer-open');
    });
  }

  showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------- Keyboard Shortcuts ---------- */
  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.app.uceedActive) {
        if (e.key === 'Escape') this.app.uceed.close();
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      const obj = this.objMgr.selectedObject();
      const k = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      } else if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        this.redo();
      } else if ((e.ctrlKey || e.metaKey) && k === 'd') {
        e.preventDefault();
        this.objMgr.duplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && k === 's') {
        e.preventDefault();
        this.app.save();
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        this.objMgr.deleteSelected();
      } else if (k === 'f') {
        e.preventDefault();
        if (obj) this.core.focusObject(obj);
        else this.core.resetCamera();
      } else if (k === 'g') {
        e.preventDefault();
        this._setTransformMode('translate');
      } else if (k === 'r') {
        e.preventDefault();
        this._setTransformMode('rotate');
      } else if (k === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        this._setTransformMode('scale');
      } else if (['x', 'y', 'z'].includes(k)) {
        e.preventDefault();
        this._toggleAxis(k);
      } else if (k === 'escape') {
        this.objMgr.deselectAll();
        this.closeSliceBar();
      }
    });
  }

  undo() {
    if (this.objMgr.historyIndex <= 0) {
      this.showToast('Nothing to undo');
      return;
    }
    this.objMgr.historyIndex--;
    this.objMgr.restore(this.objMgr.history[this.objMgr.historyIndex]);
    this.showToast('Undo');
  }

  redo() {
    if (this.objMgr.historyIndex >= this.objMgr.history.length - 1) {
      this.showToast('Nothing to redo');
      return;
    }
    this.objMgr.historyIndex++;
    this.objMgr.restore(this.objMgr.history[this.objMgr.historyIndex]);
    this.showToast('Redo');
  }
}
