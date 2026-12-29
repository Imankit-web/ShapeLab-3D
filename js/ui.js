/* ShapeLab 3D — Playground UI: Simple Student Controls, Uniform & Directional Scaling, Rotation, Face Pick & File IO */
import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DEG = Math.PI / 180;
const PROJECTS_KEY = 'shapelab_projects_v2';
const SWATCHES = ['#6366F1', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#0EA5E9', '#8B5CF6', '#F97316', '#64748B'];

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
    this.btCount = document.getElementById('bt-count');
    this.faceInfoEl = document.getElementById('face-pick-info');

    this.transformMode = 'translate';
    this.uniformLocked = true;
    this.sliceBarOpen = false;
    this.sliceState = { axis: 'y', offset: 0.5, tilt: 0, keep: 'both' };

    this._toastTimer = null;
    this._lastStatusKey = '';

    this._bindTransformHUD();
    this._bindLightingPanel();
    this._bindDisplayControls();
    this._bindSliceBar();
    this._bindModals();
    this._bindViewportHUD();
    this._bindFileMenu();
    this._bindKeyboard();
    this._bindDrawers();

    this.core.onFaceClicked = (obj, faceIndex) => {
      const info = this.objMgr.highlightFace(obj, faceIndex);
      if (info && this.faceInfoEl) {
        const n = info.normal;
        const dir = Math.abs(n.y) > 0.7 ? (n.y > 0 ? 'Top' : 'Bottom') : Math.abs(n.x) > 0.7 ? (n.x > 0 ? 'Right' : 'Left') : (n.z > 0 ? 'Front' : 'Back');
        this.faceInfoEl.hidden = false;
        this.faceInfoEl.textContent = `Selected ${dir} face on ${obj.name} · Normal (${n.x.toFixed(2)}, ${n.y.toFixed(2)}, ${n.z.toFixed(2)})`;
      }
    };
  }

  /* ---------- Selection / Inspector / Outliner ---------- */
  onSelectionChanged(lightweight = false) {
    const obj = this.objMgr.selectedObject();
    const count = this.objMgr.selected.size;
    if (this.selectionBadge) {
      this.selectionBadge.textContent = count === 0 ? '0 selected' : count === 1 ? `Selected: ${obj.name}` : `${count} selected`;
    }

    if (lightweight && obj) {
      this._syncPropertyInputs(obj);
      this._renderGeometry(obj);
      return;
    }

    this._updateOutliner();

    if (count === 0) {
      this.propsBody.innerHTML = `
        <div class="empty-state">
          <strong>No shape selected</strong>
          <p>Click any shape in the workspace, or pick one from the left library.</p>
        </div>`;
      this.geomBody.innerHTML = '<div class="empty-state compact">Select a shape to inspect its faces, edges, vertices, area, and volume.</div>';
      return;
    }

    if (count > 1) {
      this.propsBody.innerHTML = `
        <div class="empty-state">
          <strong>${count} shapes selected</strong>
          <p>Use <strong>Combine</strong>, <strong>Cut Out</strong>, <strong>Group</strong>, or <strong>Align</strong> below.</p>
        </div>`;
      this.geomBody.innerHTML = `<div class="empty-state compact">Multiple selection (${count} objects)</div>`;
      return;
    }

    this._syncAppearanceControls(obj);
    this._renderProperties(obj);
    this._renderGeometry(obj);
    if (this.sliceBarOpen) this._updateSlicePreview();
  }

  onSceneChanged() {
    this._updateOutliner();
    this.updateBottomBar();
  }

  _updateOutliner() {
    if (!this.outlinerBody) return;
    if (!this.objMgr.objects.length) {
      this.outlinerBody.innerHTML = '<div class="empty-state compact">No shapes yet.</div>';
      return;
    }
    this.outlinerBody.innerHTML = this.objMgr.objects.map((o) => {
      const sel = this.objMgr.selected.has(o) ? 'outliner-selected' : '';
      const tag = o.mesh.isGroup ? 'GRP' : (o.geometryMeta?.type === '2d-extrude' ? '2D' : '3D');
      return `
        <div class="outliner-row ${sel}" data-id="${o.id}">
          <span class="outliner-tag">${tag}</span>
          <span class="outliner-name">${this._escapeHtml(o.name)}</span>
          <button class="outliner-eye ${o.visible ? '' : 'hidden-obj'}" data-eye="${o.id}" title="Show or hide">${o.visible ? '●' : '○'}</button>
        </div>`;
    }).join('');

    this.outlinerBody.querySelectorAll('.outliner-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.outliner-eye')) return;
        const obj = this.objMgr.getObjectById(Number(row.dataset.id));
        if (!obj) return;
        if (e.shiftKey || e.ctrlKey || e.metaKey) this.objMgr.toggleSelect(obj);
        else this.objMgr.select(obj, false);
      });
    });
    this.outlinerBody.querySelectorAll('.outliner-eye').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const obj = this.objMgr.getObjectById(Number(btn.dataset.eye));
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

  _getUniformScale(obj) {
    const s = obj.mesh.scale;
    const avg = (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3;
    return avg > 1e-4 ? avg : 1;
  }

  _renderProperties(obj) {
    const m = obj.mesh;
    const meta = obj.geometryMeta || {};
    const metrics = this.objMgr.computeMetrics(obj);
    const sz = metrics.size;
    const uScale = this._getUniformScale(obj);
    const isExtrude = meta.type === '2d-extrude';
    const curHex = `#${(this.objMgr._extractFirstMesh(m)?.material?.color?.getHexString() || '6366f1')}`.toUpperCase();

    this.propsBody.innerHTML = `
      <div class="prop-section">
        <div class="prop-field">
          <label for="pi-name">Name</label>
          <input type="text" id="pi-name" value="${this._escapeHtml(obj.name)}" />
        </div>

        <div class="swatch-row" aria-label="Shape color">
          ${SWATCHES.map((hex) => `<button class="swatch-btn ${hex.toUpperCase() === curHex ? 'active' : ''}" data-color="${hex}" style="background:${hex}" title="${hex}"></button>`).join('')}
        </div>

        <!-- Uniform & Directional Scale Bar -->
        <div class="scale-card">
          <div class="scale-card-head">
            <span class="scale-card-title">Size (All Directions)</span>
            <button class="lock-btn ${this.uniformLocked ? 'locked' : ''}" id="btn-scale-lock" title="Lock proportions">${this.uniformLocked ? 'Locked' : 'Free'}</button>
          </div>
          <div class="scale-bar-row">
            <button class="scale-step-btn" id="btn-size-dec" title="Smaller">−</button>
            <input type="range" id="pi-size" min="0.2" max="4" step="0.05" value="${Math.min(4, Math.max(0.2, uScale)).toFixed(2)}" />
            <button class="scale-step-btn" id="btn-size-inc" title="Larger">+</button>
            <input type="number" class="scale-num-input" id="pi-size-num" min="0.1" max="20" step="0.05" value="${uScale.toFixed(2)}" />
          </div>
          <div class="dir-scale-row">
            <label class="ax-x-lbl">Width</label>
            <input type="range" id="pi-sx" min="0.2" max="4" step="0.05" value="${Math.min(4, Math.max(0.2, Math.abs(m.scale.x))).toFixed(2)}" />
            <span id="lbl-sx">${sz.x.toFixed(2)}</span>
          </div>
          <div class="dir-scale-row">
            <label class="ax-y-lbl">Height</label>
            <input type="range" id="pi-sy" min="0.2" max="4" step="0.05" value="${Math.min(4, Math.max(0.2, Math.abs(m.scale.y))).toFixed(2)}" />
            <span id="lbl-sy">${sz.y.toFixed(2)}</span>
          </div>
          <div class="dir-scale-row">
            <label class="ax-z-lbl">Depth</label>
            <input type="range" id="pi-sz" min="0.2" max="4" step="0.05" value="${Math.min(4, Math.max(0.2, Math.abs(m.scale.z))).toFixed(2)}" />
            <span id="lbl-sz">${sz.z.toFixed(2)}</span>
          </div>
          <div class="ctrl-row" style="justify-content:flex-end">
            <button class="ghost-btn small" id="btn-size-reset">Reset Size (1.0×)</button>
          </div>
        </div>

        ${isExtrude ? `
        <div class="prop-extrude-row">
          <label for="pi-extrude">2D Extrude Depth: <strong id="pi-ext-val">${(meta.depth || 0.4).toFixed(2)}</strong></label>
          <input type="range" id="pi-extrude" min="0.05" max="4" step="0.05" value="${meta.depth || 0.4}" />
        </div>` : ''}

        <!-- Directional Move (along ±X, ±Y, ±Z) -->
        <div class="prop-subhead"><span>Move Along Axis</span></div>
        <div class="dir-nudge-grid">
          <div class="dir-nudge-pair">
            <button class="soft-btn" data-mv="x,-0.5" title="Move Left (−X)">−X</button>
            <button class="soft-btn" data-mv="x,0.5" title="Move Right (+X)">+X</button>
          </div>
          <div class="dir-nudge-pair">
            <button class="soft-btn" data-mv="y,-0.5" title="Move Down (−Y)">−Y</button>
            <button class="soft-btn" data-mv="y,0.5" title="Move Up (+Y)">+Y</button>
          </div>
          <div class="dir-nudge-pair">
            <button class="soft-btn" data-mv="z,-0.5" title="Move Back (−Z)">−Z</button>
            <button class="soft-btn" data-mv="z,0.5" title="Move Front (+Z)">+Z</button>
          </div>
        </div>

        <!-- Simple Rotation Buttons -->
        <div class="prop-subhead">
          <span>Rotate Around Axis</span>
          <select id="pi-rot-axis" style="font-size:11px;padding:1px 4px;border:1px solid var(--border);border-radius:5px;background:var(--bg);color:var(--text)">
            <option value="y" selected>Y (Up / Turn)</option>
            <option value="x">X (Right / Pitch)</option>
            <option value="z">Z (Front / Roll)</option>
          </select>
        </div>
        <div class="rot-controls-row">
          <button class="soft-btn" data-rot="-90" title="Anticlockwise 90°">↺ 90°</button>
          <button class="soft-btn" data-rot="45" title="Clockwise 45°">↻ 45°</button>
          <button class="soft-btn" data-rot="90" title="Clockwise 90°">↻ 90°</button>
          <button class="soft-btn" data-rot="180" title="Turn 180°">180°</button>
          <button class="soft-btn" data-rot="270" title="Turn 270°">270°</button>
          <button class="soft-btn" data-rot="360" title="Full 360°">360°</button>
          <button class="soft-btn" id="btn-rot-axis-beam" title="Highlight axis in 3D">Show Axis</button>
          <button class="soft-btn" id="btn-rot-reset" title="Reset rotation">Reset</button>
        </div>

        <!-- Exact Numbers (collapsible so beginners aren't overwhelmed) -->
        <details class="prop-details">
          <summary>Exact Position &amp; Angle</summary>
          <div class="prop-details-body">
            <div class="prop-grid-3">
              <div class="prop-mini"><label class="ax-x-lbl">Pos X</label><input type="number" step="0.1" id="pi-px" value="${m.position.x.toFixed(2)}" /></div>
              <div class="prop-mini"><label class="ax-y-lbl">Pos Y</label><input type="number" step="0.1" id="pi-py" value="${m.position.y.toFixed(2)}" /></div>
              <div class="prop-mini"><label class="ax-z-lbl">Pos Z</label><input type="number" step="0.1" id="pi-pz" value="${m.position.z.toFixed(2)}" /></div>
            </div>
            <div class="prop-grid-3">
              <div class="prop-mini"><label class="ax-x-lbl">Rot X°</label><input type="number" step="5" id="pi-rx" value="${(m.rotation.x / DEG).toFixed(1)}" /></div>
              <div class="prop-mini"><label class="ax-y-lbl">Rot Y°</label><input type="number" step="5" id="pi-ry" value="${(m.rotation.y / DEG).toFixed(1)}" /></div>
              <div class="prop-mini"><label class="ax-z-lbl">Rot Z°</label><input type="number" step="5" id="pi-rz" value="${(m.rotation.z / DEG).toFixed(1)}" /></div>
            </div>
          </div>
        </details>
      </div>
    `;

    // Rename
    document.getElementById('pi-name').addEventListener('change', (e) => {
      const val = e.target.value.trim();
      if (!val) return;
      obj.name = val;
      obj.mesh.userData.objName = val;
      this.objMgr.pushHistory();
      this._updateOutliner();
      this.selectionBadge.textContent = `Selected: ${obj.name}`;
    });

    // Swatches
    this.propsBody.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.color;
        document.getElementById('ap-color').value = hex;
        obj.mesh.traverse((child) => {
          if (child.isMesh && !child.userData.isHelper) child.material.color.set(hex);
        });
        this.objMgr.materialSettings.color = new THREE.Color(hex).getHex();
        this.propsBody.querySelectorAll('.swatch-btn').forEach((s) => s.classList.toggle('active', s === btn));
        this.objMgr.pushHistory();
      });
    });

    // Uniform / Directional Scaling logic
    const sizeSlider = document.getElementById('pi-size');
    const sizeNum = document.getElementById('pi-size-num');
    const sxSlider = document.getElementById('pi-sx');
    const sySlider = document.getElementById('pi-sy');
    const szSlider = document.getElementById('pi-sz');
    let baseScale = null;
    let baseFactor = 1;

    const captureBase = () => {
      baseScale = obj.mesh.scale.clone();
      baseFactor = this._getUniformScale(obj) || 1;
    };

    const refreshScaleReadouts = () => {
      const curM = this.objMgr.computeMetrics(obj);
      const u = this._getUniformScale(obj);
      if (document.activeElement !== sizeSlider) sizeSlider.value = Math.min(4, Math.max(0.2, u)).toFixed(2);
      if (document.activeElement !== sizeNum) sizeNum.value = u.toFixed(2);
      if (document.activeElement !== sxSlider) sxSlider.value = Math.min(4, Math.max(0.2, Math.abs(obj.mesh.scale.x))).toFixed(2);
      if (document.activeElement !== sySlider) sySlider.value = Math.min(4, Math.max(0.2, Math.abs(obj.mesh.scale.y))).toFixed(2);
      if (document.activeElement !== szSlider) szSlider.value = Math.min(4, Math.max(0.2, Math.abs(obj.mesh.scale.z))).toFixed(2);
      document.getElementById('lbl-sx').textContent = curM.size.x.toFixed(2);
      document.getElementById('lbl-sy').textContent = curM.size.y.toFixed(2);
      document.getElementById('lbl-sz').textContent = curM.size.z.toFixed(2);
      this._renderGeometry(obj);
    };

    const applyUniform = (factor, push = false) => {
      const clamped = Math.max(0.1, Math.min(20, factor));
      if (!baseScale) captureBase();
      const ratio = clamped / baseFactor;
      obj.mesh.scale.set(baseScale.x * ratio, baseScale.y * ratio, baseScale.z * ratio);
      obj.mesh.updateMatrixWorld(true);
      this.objMgr.updateObjectTransform(obj);
      refreshScaleReadouts();
      if (push) { this.objMgr.pushHistory(); baseScale = null; }
    };

    sizeSlider.addEventListener('pointerdown', captureBase);
    sizeSlider.addEventListener('input', (e) => applyUniform(parseFloat(e.target.value), false));
    sizeSlider.addEventListener('change', (e) => applyUniform(parseFloat(e.target.value), true));
    sizeNum.addEventListener('focus', captureBase);
    sizeNum.addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isNaN(v)) applyUniform(v, true);
    });
    document.getElementById('btn-size-dec').addEventListener('click', () => {
      captureBase(); applyUniform(Math.max(0.1, +(baseFactor - 0.15).toFixed(2)), true);
    });
    document.getElementById('btn-size-inc').addEventListener('click', () => {
      captureBase(); applyUniform(Math.min(20, +(baseFactor + 0.15).toFixed(2)), true);
    });
    document.getElementById('btn-size-reset').addEventListener('click', () => {
      obj.mesh.scale.set(Math.sign(obj.mesh.scale.x) || 1, Math.sign(obj.mesh.scale.y) || 1, Math.sign(obj.mesh.scale.z) || 1);
      obj.mesh.updateMatrixWorld(true);
      this.objMgr.updateObjectTransform(obj);
      this.objMgr.pushHistory();
      refreshScaleReadouts();
      this.showToast('Size reset to 1.0×');
    });
    document.getElementById('btn-scale-lock').addEventListener('click', (e) => {
      this.uniformLocked = !this.uniformLocked;
      e.target.classList.toggle('locked', this.uniformLocked);
      e.target.textContent = this.uniformLocked ? 'Locked' : 'Free';
    });

    const bindDirScale = (el, axis) => {
      el.addEventListener('pointerdown', captureBase);
      const applyDir = (val, push) => {
        const clamped = Math.max(0.1, Math.min(20, val));
        if (this.uniformLocked) {
          const prevMag = Math.abs(obj.mesh.scale[axis]) || 1;
          const ratio = clamped / prevMag;
          obj.mesh.scale.multiplyScalar(ratio);
        } else {
          const sign = Math.sign(obj.mesh.scale[axis]) || 1;
          obj.mesh.scale[axis] = sign * clamped;
        }
        obj.mesh.updateMatrixWorld(true);
        this.objMgr.updateObjectTransform(obj);
        refreshScaleReadouts();
        if (push) { this.objMgr.pushHistory(); baseScale = null; }
      };
      el.addEventListener('input', (e) => applyDir(parseFloat(e.target.value), false));
      el.addEventListener('change', (e) => applyDir(parseFloat(e.target.value), true));
    };
    bindDirScale(sxSlider, 'x');
    bindDirScale(sySlider, 'y');
    bindDirScale(szSlider, 'z');

    // Directional move nudge buttons
    this.propsBody.querySelectorAll('[data-mv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [axis, delta] = btn.dataset.mv.split(',');
        this.objMgr.moveBy(obj, axis, parseFloat(delta));
        this.core.highlightAxis(axis, obj.mesh.position);
      });
    });

    // Axis highlight beam toggle
    document.getElementById('btn-rot-axis-beam')?.addEventListener('click', (e) => {
      const axis = document.getElementById('pi-rot-axis').value;
      const active = e.target.classList.toggle('active');
      this.core.highlightAxis(active ? axis : null, obj.mesh.position);
    });
    document.getElementById('pi-rot-axis')?.addEventListener('change', (e) => {
      if (document.getElementById('btn-rot-axis-beam')?.classList.contains('active')) {
        this.core.highlightAxis(e.target.value, obj.mesh.position);
      }
    });

    // Quick rotate buttons
    this.propsBody.querySelectorAll('[data-rot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const axis = document.getElementById('pi-rot-axis').value;
        const deg = Number(btn.dataset.rot);
        this.objMgr.rotateBy(obj, axis, deg * DEG);
        this.core.highlightAxis(axis, obj.mesh.position);
        this.showToast(`Rotated ${deg > 0 ? '+' : ''}${deg}° around ${axis.toUpperCase()}`);
      });
    });
    document.getElementById('btn-rot-reset').addEventListener('click', () => {
      obj.mesh.rotation.set(0, 0, 0);
      obj.mesh.updateMatrixWorld(true);
      this.objMgr.updateObjectTransform(obj);
      this.objMgr.pushHistory();
      this.onSelectionChanged();
      this.showToast('Rotation reset');
    });

    // Exact pos / rot inputs
    ['x', 'y', 'z'].forEach((axis) => {
      document.getElementById(`pi-p${axis}`).addEventListener('change', (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isNaN(v)) return;
        obj.mesh.position[axis] = v;
        obj.mesh.updateMatrixWorld(true);
        this.objMgr.updateObjectTransform(obj);
        this.objMgr.pushHistory();
      });
      document.getElementById(`pi-r${axis}`).addEventListener('change', (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isNaN(v)) return;
        obj.mesh.rotation[axis] = v * DEG;
        obj.mesh.updateMatrixWorld(true);
        this.objMgr.updateObjectTransform(obj);
        this.objMgr.pushHistory();
      });
    });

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
    const m = obj.mesh;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = v; };
    setVal('pi-px', m.position.x.toFixed(2));
    setVal('pi-py', m.position.y.toFixed(2));
    setVal('pi-pz', m.position.z.toFixed(2));
    setVal('pi-rx', (m.rotation.x / DEG).toFixed(1));
    setVal('pi-ry', (m.rotation.y / DEG).toFixed(1));
    setVal('pi-rz', (m.rotation.z / DEG).toFixed(1));
    const u = this._getUniformScale(obj);
    setVal('pi-size', Math.min(4, Math.max(0.2, u)).toFixed(2));
    setVal('pi-size-num', u.toFixed(2));
    setVal('pi-sx', Math.min(4, Math.max(0.2, Math.abs(m.scale.x))).toFixed(2));
    setVal('pi-sy', Math.min(4, Math.max(0.2, Math.abs(m.scale.y))).toFixed(2));
    setVal('pi-sz', Math.min(4, Math.max(0.2, Math.abs(m.scale.z))).toFixed(2));
    const sz = this.objMgr.computeMetrics(obj).size;
    const lx = document.getElementById('lbl-sx'); if (lx) lx.textContent = sz.x.toFixed(2);
    const ly = document.getElementById('lbl-sy'); if (ly) ly.textContent = sz.y.toFixed(2);
    const lz = document.getElementById('lbl-sz'); if (lz) lz.textContent = sz.z.toFixed(2);
  }

  _syncAppearanceControls(obj) {
    const mesh = this.objMgr._extractFirstMesh(obj.mesh);
    if (!mesh || !mesh.material) return;
    document.getElementById('ap-color').value = `#${mesh.material.color.getHexString()}`;
    document.getElementById('ap-opacity').value = mesh.material.userData?.baseOpacity ?? mesh.material.opacity;
  }

  _renderGeometry(obj) {
    const m = this.objMgr.computeMetrics(obj);
    const euler = m.isAnalytic && m.vertexCount > 0 ? m.vertexCount - m.edgeCount + m.faceCount : null;
    this.geomBody.innerHTML = `
      <div class="metric-grid">
        <div class="metric-card"><span>Faces</span><strong>${m.faceCount}</strong></div>
        <div class="metric-card"><span>Edges</span><strong>${m.edgeCount}</strong></div>
        <div class="metric-card"><span>Vertices</span><strong>${m.vertexCount}</strong></div>
      </div>
      ${euler !== null ? `<div class="fact-row"><span>Euler (V − E + F)</span><strong>${euler}</strong></div>` : ''}
      <div class="fact-row"><span>Surface Area</span><strong>${m.surfaceArea.toFixed(2)} u²</strong></div>
      <div class="fact-row"><span>Volume</span><strong>${m.volume.toFixed(2)} u³</strong></div>
      <div class="fact-row"><span>Dimensions (W×H×D)</span><strong>${m.size.x.toFixed(2)} × ${m.size.y.toFixed(2)} × ${m.size.z.toFixed(2)}</strong></div>
    `;
  }

  /* ---------- Integrated Lighting & Shadows (in Shape Playground) ---------- */
  _bindLightingPanel() {
    const sync = () => {
      const enabled = document.getElementById('pg-light-on')?.checked ?? true;
      const az = +(document.getElementById('pg-light-az')?.value ?? 45);
      const el = +(document.getElementById('pg-light-el')?.value ?? 52);
      const inten = +(document.getElementById('pg-light-int')?.value ?? 1.35);
      const dist = +(document.getElementById('pg-light-dist')?.value ?? 11);
      const sop = +(document.getElementById('pg-shadow-op')?.value ?? 0.18);
      const ssoft = +(document.getElementById('pg-shadow-soft')?.value ?? 3);
      const col = document.getElementById('pg-light-col')?.value ?? '#FFFFFF';
      const ind = document.getElementById('pg-light-ind')?.checked ?? true;
      const shadows = document.getElementById('chk-shadows')?.checked ?? true;

      const setT = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
      setT('pg-light-az-v', `${az}°`);
      setT('pg-light-el-v', `${el}°`);
      setT('pg-light-int-v', inten.toFixed(1));
      setT('pg-light-dist-v', dist.toFixed(1));
      setT('pg-shadow-op-v', sop.toFixed(2));
      setT('pg-shadow-soft-v', ssoft.toFixed(1));
      const ratio = (1 / Math.tan((el * Math.PI) / 180)).toFixed(2);
      setT('pg-shadow-ratio', shadows && enabled
        ? `Shadow ratio ≈ ${ratio}× height (points toward ${(az + 180) % 360}°)`
        : 'Shadows disabled');

      this.core.applyLightState({
        enabled, azimuth: az, elevation: el, intensity: inten,
        distance: dist, shadowOpacity: sop, shadowSoftness: ssoft,
        color: col, showIndicator: ind, shadowsEnabled: shadows,
      });
    };

    ['pg-light-on', 'pg-light-az', 'pg-light-el', 'pg-light-int', 'pg-light-dist', 'pg-shadow-op', 'pg-shadow-soft', 'pg-light-col', 'pg-light-ind'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', sync);
      document.getElementById(id)?.addEventListener('change', sync);
    });
    document.getElementById('chk-shadows')?.addEventListener('change', sync);

    document.getElementById('pg-light-cw')?.addEventListener('click', () => {
      const inp = document.getElementById('pg-light-az');
      if (inp) { inp.value = (+inp.value + 30) % 360; sync(); }
    });
    document.getElementById('pg-light-ccw')?.addEventListener('click', () => {
      const inp = document.getElementById('pg-light-az');
      if (inp) { inp.value = (+inp.value + 330) % 360; sync(); }
    });
    document.querySelectorAll('.pg-lpre').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pg-lpre').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const az = document.getElementById('pg-light-az');
        const el = document.getElementById('pg-light-el');
        if (az) az.value = btn.dataset.az;
        if (el) el.value = btn.dataset.el;
        sync();
      });
    });
    sync();
  }

  /* ---------- Display & Helpers ---------- */
  _bindDisplayControls() {
    const applyMat = () => {
      const sel = [...this.objMgr.selected];
      if (!sel.length) return;
      const color = document.getElementById('ap-color').value;
      const opacity = parseFloat(document.getElementById('ap-opacity').value);
      for (const obj of sel) {
        obj.mesh.traverse((c) => {
          if (!c.isMesh || c.userData.isHelper) return;
          c.material.color.set(color);
          c.material.opacity = opacity;
          c.material.userData.baseOpacity = opacity;
          c.material.transparent = opacity < 1 || ['transparent', 'xray'].includes(this.objMgr.currentRenderMode);
          c.material.needsUpdate = true;
        });
      }
      this.objMgr.materialSettings.color = new THREE.Color(color).getHex();
    };
    document.getElementById('ap-color').addEventListener('input', applyMat);
    document.getElementById('ap-opacity').addEventListener('input', applyMat);

    const modes = {
      'rm-solid': 'solid', 'rm-wireframe': 'wireframe', 'rm-both': 'both',
      'rm-transparent': 'transparent', 'rm-xray': 'xray', 'rm-flat': 'flat', 'rm-smooth': 'smooth',
    };
    for (const [id, mode] of Object.entries(modes)) {
      document.getElementById(id).addEventListener('click', () => {
        document.querySelectorAll('#render-modes .seg-btn').forEach((b) => b.classList.toggle('active', b.id === id));
        this.objMgr.setRenderMode(mode);
      });
    }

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
      this.faceInfoEl.hidden = !e.target.checked;
      if (e.target.checked) this.faceInfoEl.textContent = 'Face Pick Mode ON — Click any face on a 3D shape to highlight it.';
      else this.objMgr.objects.forEach((o) => this.objMgr._removeHelperByKey(o, '__faceHighlight'));
    });
    document.getElementById('chk-snap')?.addEventListener('change', (e) => {
      this.core.setSnapEnabled(e.target.checked, 0.5);
      this.showToast(e.target.checked ? 'Auto Snap ON (0.5 grid)' : 'Auto Snap OFF');
    });
    document.getElementById('chk-shadows')?.addEventListener('change', (e) => this.core.setShadows(e.target.checked));
  }

  /* ---------- Floating Transform HUD ---------- */
  _bindTransformHUD() {
    document.getElementById('tm-translate').addEventListener('click', () => this._setTransformMode('translate'));
    document.getElementById('tm-rotate').addEventListener('click', () => this._setTransformMode('rotate'));
    document.getElementById('tm-scale').addEventListener('click', () => this._setTransformMode('scale'));
    document.getElementById('btn-hud-dup').addEventListener('click', () => this.objMgr.duplicateSelected());
    document.getElementById('btn-hud-del').addEventListener('click', () => this.objMgr.deleteSelected());
    document.getElementById('tool-slice').addEventListener('click', () => this.openSliceBar());
  }

  _setTransformMode(mode) {
    this.transformMode = mode;
    this.core.transformControls.setMode(mode);
    const id = mode === 'translate' ? 'tm-translate' : mode === 'rotate' ? 'tm-rotate' : 'tm-scale';
    ['tm-translate', 'tm-rotate', 'tm-scale'].forEach((k) => {
      document.getElementById(k).classList.toggle('active', k === id);
    });
  }

  /* ---------- Slice Plane Bar (Precision & Reduced Sensitivity) ---------- */
  _bindSliceBar() {
    let fineMode = false;
    const syncPos = (val) => {
      const sl = document.getElementById('sb-offset');
      const min = parseFloat(sl.min);
      const max = parseFloat(sl.max);
      const clamped = Math.max(min, Math.min(max, Math.round(val * 100) / 100));
      this.sliceState.offset = clamped;
      sl.value = clamped;
      const num = document.getElementById('sb-offset-num');
      if (num && document.activeElement !== num) num.value = clamped.toFixed(2);
      this._updateSlicePreview();
    };
    const syncTilt = (val) => {
      const sl = document.getElementById('sb-tilt');
      const step = fineMode ? 0.1 : 1;
      const rounded = Math.max(-90, Math.min(90, Math.round(val / step) * step));
      const fixed = fineMode ? Number(rounded.toFixed(1)) : Math.round(rounded);
      this.sliceState.tilt = fixed;
      sl.value = fixed;
      const num = document.getElementById('sb-tilt-num');
      if (num && document.activeElement !== num) num.value = fineMode ? fixed.toFixed(1) : String(fixed);
      this._updateSlicePreview();
    };

    document.getElementById('sb-close').addEventListener('click', () => this.closeSliceBar());
    document.getElementById('sb-axis').addEventListener('change', (e) => {
      this.sliceState.axis = e.target.value;
      this._fitSliceBounds();
      this._updateSlicePreview();
    });
    document.getElementById('sb-offset').addEventListener('input', (e) => syncPos(parseFloat(e.target.value)));
    document.getElementById('sb-offset-num').addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isNaN(v)) syncPos(v);
    });
    document.getElementById('sb-off-dec').addEventListener('click', () => syncPos(this.sliceState.offset - (fineMode ? 0.01 : 0.05)));
    document.getElementById('sb-off-inc').addEventListener('click', () => syncPos(this.sliceState.offset + (fineMode ? 0.01 : 0.05)));

    document.getElementById('sb-tilt').addEventListener('input', (e) => syncTilt(parseFloat(e.target.value)));
    document.getElementById('sb-tilt-num').addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isNaN(v)) syncTilt(v);
    });
    document.getElementById('sb-tilt-dec').addEventListener('click', () => syncTilt(this.sliceState.tilt - (fineMode ? 0.1 : 1)));
    document.getElementById('sb-tilt-inc').addEventListener('click', () => syncTilt(this.sliceState.tilt + (fineMode ? 0.1 : 1)));
    document.getElementById('sb-fine').addEventListener('change', (e) => {
      fineMode = e.target.checked;
      const step = fineMode ? '0.1' : '1';
      document.getElementById('sb-tilt').step = step;
      document.getElementById('sb-tilt-num').step = step;
      syncTilt(this.sliceState.tilt);
    });

    document.getElementById('sb-keep').addEventListener('change', (e) => { this.sliceState.keep = e.target.value; });
    document.getElementById('sb-apply').addEventListener('click', () => {
      const obj = this.objMgr.selectedObject();
      if (!obj) { this.showToast('Select a shape to cut'); return; }
      this.objMgr.slice(obj, this._currentSliceNormal(), this.sliceState.offset, this.sliceState.keep);
      this.closeSliceBar();
    });
  }

  _fitSliceBounds() {
    const obj = this.objMgr.selectedObject();
    if (!obj) return;
    const box = new THREE.Box3().setFromObject(obj.mesh);
    const axis = this.sliceState.axis;
    const min = Math.floor((box.min[axis] - 0.3) * 100) / 100;
    const max = Math.ceil((box.max[axis] + 0.3) * 100) / 100;
    const sl = document.getElementById('sb-offset');
    sl.min = String(min);
    sl.max = String(max);
    const center = box.getCenter(new THREE.Vector3());
    this.sliceState.offset = Number(center[axis].toFixed(2));
    sl.value = this.sliceState.offset;
    const num = document.getElementById('sb-offset-num');
    if (num) num.value = this.sliceState.offset.toFixed(2);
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
    if (!obj) { this.showToast('Select a shape to slice first'); return; }
    this._fitSliceBounds();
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
    label.textContent = sec ? `Cross-section: ${sec.shapeLabel} (${sec.area.toFixed(2)} u²)` : 'No intersection';
  }

  /* ---------- Camera View Buttons ---------- */
  _bindViewportHUD() {
    document.querySelectorAll('[data-cam-view]').forEach((btn) => {
      btn.addEventListener('click', () => this.core.setCameraView(btn.dataset.camView));
    });
    document.getElementById('cam-persp').addEventListener('click', () => {
      this.core.setCameraMode(false);
      document.getElementById('cam-persp').classList.add('active');
      document.getElementById('cam-ortho').classList.remove('active');
    });
    document.getElementById('cam-ortho').addEventListener('click', () => {
      this.core.setCameraMode(true);
      document.getElementById('cam-ortho').classList.add('active');
      document.getElementById('cam-persp').classList.remove('active');
    });
    document.getElementById('btn-reset-cam').addEventListener('click', () => this.core.resetCamera());
  }

  /* ---------- File Dropdown Menu ---------- */
  _bindFileMenu() {
    const btn = document.getElementById('btn-project-menu');
    const menu = document.getElementById('project-menu');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.hidden;
      menu.hidden = !willOpen;
      btn.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', () => {
      if (!menu.hidden) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    });
    menu.addEventListener('click', () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); });
  }

  /* ---------- Modals ---------- */
  _bindModals() {
    let exportFormat = 'stl';
    const setExp = (fmt, id) => {
      exportFormat = fmt;
      ['ef-stl', 'ef-obj', 'ef-glb'].forEach((k) => document.getElementById(k).classList.toggle('active', k === id));
    };
    document.getElementById('ef-stl').addEventListener('click', () => setExp('stl', 'ef-stl'));
    document.getElementById('ef-obj').addEventListener('click', () => setExp('obj', 'ef-obj'));
    document.getElementById('ef-glb').addEventListener('click', () => setExp('glb', 'ef-glb'));
    const closeExp = () => document.getElementById('export-modal').style.display = 'none';
    document.getElementById('ef-cancel').addEventListener('click', closeExp);
    document.getElementById('ef-close-x').addEventListener('click', closeExp);
    document.getElementById('ef-download').addEventListener('click', () => this._export(exportFormat));

    const closeImp = () => document.getElementById('import-modal').style.display = 'none';
    document.getElementById('if-cancel').addEventListener('click', closeImp);
    document.getElementById('if-close-x').addEventListener('click', closeImp);
    document.getElementById('if-file').addEventListener('change', (e) => {
      if (e.target.files[0]) this._importFile(e.target.files[0]);
      e.target.value = '';
    });

    const closePm = () => document.getElementById('projects-modal').style.display = 'none';
    document.getElementById('pm-cancel').addEventListener('click', closePm);
    document.getElementById('pm-close-x').addEventListener('click', closePm);
    document.getElementById('pm-save-new').addEventListener('click', () => {
      const inp = document.getElementById('pm-name');
      this.saveNamedProject(inp.value.trim() || `Scene ${new Date().toLocaleTimeString()}`);
      inp.value = '';
      this._renderProjectsList();
    });
  }

  openExport() { document.getElementById('export-modal').style.display = 'flex'; }
  openImport() { document.getElementById('import-modal').style.display = 'flex'; }
  openProjects() { this._renderProjectsList(); document.getElementById('projects-modal').style.display = 'flex'; }

  _getSavedProjects() {
    try { return JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]'); } catch { return []; }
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
    const list = this._getSavedProjects();
    if (!list.length) { wrap.innerHTML = '<div class="empty-state compact">No saved scenes yet.</div>'; return; }
    wrap.innerHTML = list.map((p) => `
      <div class="pm-row">
        <div><strong>${this._escapeHtml(p.name)}</strong><div class="pm-meta">${p.count} shapes · ${this._escapeHtml(p.savedAt)}</div></div>
        <div class="pm-actions">
          <button class="outline-btn small" data-load-proj="${p.id}">Open</button>
          <button class="soft-btn small danger" data-del-proj="${p.id}">Delete</button>
        </div>
      </div>`).join('');
    wrap.querySelectorAll('[data-load-proj]').forEach((b) => b.addEventListener('click', () => {
      const p = this._getSavedProjects().find((x) => x.id === Number(b.dataset.loadProj));
      if (p) { this.objMgr.restore(p.state); this.objMgr.pushHistory(); document.getElementById('projects-modal').style.display = 'none'; this.showToast(`Loaded "${p.name}"`); }
    }));
    wrap.querySelectorAll('[data-del-proj]').forEach((b) => b.addEventListener('click', () => {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(this._getSavedProjects().filter((x) => x.id !== Number(b.dataset.delProj))));
      this._renderProjectsList();
    }));
  }

  _buildExportGroup(scope) {
    const g = new THREE.Group();
    const sources = scope === 'selected' && this.objMgr.selected.size > 0 ? [...this.objMgr.selected] : this.objMgr.objects;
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
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _export(format) {
    const scope = document.getElementById('ef-scope')?.value || 'scene';
    const sources = scope === 'selected' ? [...this.objMgr.selected] : this.objMgr.objects;
    if (!sources.length) { this.showToast('Add a shape before exporting'); return; }
    const g = this._buildExportGroup(scope);
    const base = sources.length === 1 ? sources[0].name.replace(/\s+/g, '_') : 'shapelab_scene';
    if (format === 'stl') {
      const res = new STLExporter().parse(g, { binary: false });
      this._downloadBlob(new Blob([res], { type: 'application/sla' }), `${base}.stl`);
      this.objMgr.disposeObject3D(g);
      document.getElementById('export-modal').style.display = 'none';
      this.showToast(`Exported ${base}.stl`);
    } else if (format === 'obj') {
      const res = new OBJExporter().parse(g);
      this._downloadBlob(new Blob([res], { type: 'text/plain' }), `${base}.obj`);
      this.objMgr.disposeObject3D(g);
      document.getElementById('export-modal').style.display = 'none';
      this.showToast(`Exported ${base}.obj`);
    } else {
      new GLTFExporter().parse(g, (bin) => {
        this._downloadBlob(new Blob([bin], { type: 'model/gltf-binary' }), `${base}.glb`);
        this.objMgr.disposeObject3D(g);
        document.getElementById('export-modal').style.display = 'none';
        this.showToast(`Exported ${base}.glb`);
      }, () => { this.objMgr.disposeObject3D(g); this.showToast('Export failed'); }, { binary: true });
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
          geo.computeVertexNormals(); geo.computeBoundingBox();
          const c = geo.boundingBox.getCenter(new THREE.Vector3());
          geo.translate(-c.x, -geo.boundingBox.min.y, -c.z);
          const obj = this.objMgr.addObject(new THREE.Mesh(geo, this.objMgr.createMaterial()), baseName, { type: 'import' });
          this.objMgr.select(obj); this.core.focusObject(obj);
        } else if (ext === 'obj') {
          const group = new OBJLoader().parse(e.target.result);
          const mat = this.objMgr.createMaterial();
          group.traverse((c) => { if (c.isMesh) c.material = mat.clone(); });
          group.position.y -= new THREE.Box3().setFromObject(group).min.y;
          const obj = this.objMgr.addObject(group, baseName, { type: 'import' });
          this.objMgr.select(obj); this.core.focusObject(obj);
        } else if (ext === 'gltf' || ext === 'glb') {
          new GLTFLoader().parse(e.target.result, '', (gltf) => {
            const root = gltf.scene;
            root.position.y -= new THREE.Box3().setFromObject(root).min.y;
            const obj = this.objMgr.addObject(root, baseName, { type: 'import' });
            this.objMgr.select(obj); this.core.focusObject(obj);
          });
        }
        this.showToast(`Imported ${file.name}`);
      } catch { this.showToast('Could not import file'); }
      document.getElementById('import-modal').style.display = 'none';
    };
    if (ext === 'obj') reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  }

  updateBottomBar() {
    const count = `Objects: ${this.objMgr.objects.length}`;
    const dir = this.core.getViewingDirectionLabel ? this.core.getViewingDirectionLabel() : '';
    const key = `${count}|${dir}`;
    if (key === this._lastStatusKey) return;
    this._lastStatusKey = key;
    if (this.btCount) this.btCount.textContent = count;
    const dirEl = document.getElementById('orient-dir');
    if (dirEl && dir) dirEl.textContent = `View: ${dir}`;
  }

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

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.app.activeSection !== 'playground') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); this.redo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); this.objMgr.duplicateSelected(); }
      else if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); this.app.save(); }
      else if (k === 'delete' || k === 'backspace') { e.preventDefault(); this.objMgr.deleteSelected(); }
      else if (k === 'f') { e.preventDefault(); const o = this.objMgr.selectedObject(); o ? this.core.focusObject(o) : this.core.resetCamera(); }
      else if (k === 'g') { e.preventDefault(); this._setTransformMode('translate'); }
      else if (k === 'r') { e.preventDefault(); this._setTransformMode('rotate'); }
      else if (k === 's' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this._setTransformMode('scale'); }
      else if (k === 'escape') { this.objMgr.deselectAll(); this.closeSliceBar(); }
    });
  }

  undo() {
    if (this.objMgr.historyIndex <= 0) { this.showToast('Nothing to undo'); return; }
    this.objMgr.historyIndex--;
    this.objMgr.restore(this.objMgr.history[this.objMgr.historyIndex]);
    this.showToast('Undo');
  }

  redo() {
    if (this.objMgr.historyIndex >= this.objMgr.history.length - 1) { this.showToast('Nothing to redo'); return; }
    this.objMgr.historyIndex++;
    this.objMgr.restore(this.objMgr.history[this.objMgr.historyIndex]);
    this.showToast('Redo');
  }
}
