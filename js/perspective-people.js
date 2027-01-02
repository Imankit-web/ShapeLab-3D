/* ShapeLab 3D — human figures and scale ruler for the Perspective Adjustment Tool (uses ragdoll.js) */
import * as THREE from 'three';
import { disposeObjectTree } from './mini-viewport.js';
import { RAGDOLL_COLORS, RAGDOLL_POSES, buildRagdollMesh, buildScaleReference } from './ragdoll.js';

const P = (label, x, z, rotY, pose) => ({ label, x, z, rotY, pose });
/* Spots and slider limits that match the room, street and block in environments.js. */
const PLACES = {
  interior: {
    x: [-3.8, 3.8], z: [-4.8, 4.8], ruler: [-2.4, -2.6],
    spots: [P('Near camera', -1.6, 2.3, 165), P('Beside table', 1.9, -0.3, -90), P('At chair', 0, 0.42, 180, 'sitting'), P('By door', 2.4, -4.4, 0), P('Near window', -3.4, -1.6, 90)],
    start: [[1, 'standing', 1.72], [2, 'sitting', 1.68]],
  },
  exterior: {
    x: [-7, 7], z: [-40, 14], ruler: [-4.8, 6],
    spots: [P('Foreground', -5.2, 9, 170), P('Mid street', 5.2, -6, -20), P('Far street', -5, -22, 180), P('House door', 6.8, 1.9, -90), P('Crossing road', 0.2, 7, 90, 'walking')],
    start: [[0, 'standing', 1.75], [1, 'walking', 1.68], [2, 'standing', 1.72]],
  },
  block: {
    x: [-5, 5], z: [-5, 5], ruler: [-1.9, 0.6],
    spots: [P('Beside block', 1.7, 0.4, 0), P('In front', 0, 2.2, 180), P('Behind', 0, -2.6, 0)],
    start: [],
  },
};

export function createPeople(panel, { onChange }) {
  const lists = {};
  let nextId = 1, envKey = 'interior', env = null, group = null, selectedId = null, ruler = false;

  const figure = (spot, pose, height, n, color) => ({
    id: nextId++, name: `Person ${n}`, pose, height, x: spot.x, z: spot.z, rotY: spot.rotY,
    headYaw: 0, headPitch: 0, armSwing: 0, legSwing: 0, color: RAGDOLL_COLORS[color % RAGDOLL_COLORS.length],
  });
  const list = () => (lists[envKey] ||= PLACES[envKey].start.map(([s, pose, h], i) => figure(PLACES[envKey].spots[s], pose, h, i + 1, i)));
  const current = () => list().find((f) => f.id === selectedId) || null;

  const SLIDERS = [
    ['height', 'Height', 1.1, 2.1, 0.02, (v) => `${v.toFixed(2)} m`],
    ['x', 'Position left / right', 0, 0, 0.1, (v) => `${v.toFixed(1)} m`],
    ['z', 'Position near / far', 0, 0, 0.1, (v) => `${v.toFixed(1)} m`],
    ['rotY', 'Body rotate', -180, 180, 5, (v) => `${Math.round(v)}°`],
    ['headYaw', 'Head turn', -60, 60, 2, (v) => `${Math.round(v)}°`],
    ['armSwing', 'Arm swing', -60, 60, 2, (v) => `${Math.round(v)}°`],
    ['legSwing', 'Leg swing', -45, 45, 2, (v) => `${Math.round(v)}°`],
  ];
  panel.innerHTML = `
    <div class="canvas-card-head"><strong>Human figures: scale and depth</strong>
      <div class="ctrl-row">
        <button class="soft-btn" data-add="standing">+ Standing</button><button class="soft-btn" data-add="walking">+ Walking</button><button class="soft-btn" data-add="sitting">+ Sitting</button>
        <button class="soft-btn" id="pp-dup">Duplicate</button><button class="soft-btn danger" id="pp-del">Remove</button>
        <label class="toggle-item"><input type="checkbox" id="pp-ruler" /> Scale ruler</label>
      </div></div>
    <div class="pp-body">
      <div class="ctrl-row" id="pp-list"></div>
      <div id="pp-edit">
        <div class="ctrl-row" id="pp-spots"></div>
        <div class="ctrl-row">${Object.entries(RAGDOLL_POSES).map(([k, p]) => `<button class="soft-btn" data-pose="${k}">${p.label}</button>`).join('')}</div>
        <div class="rd-controls-grid">${SLIDERS.map(([k, label, min, max, step]) => `
          <div class="ctrl-group"><div class="ctrl-label"><span>${label}</span><strong id="pp-${k}-v"></strong></div>
          <input type="range" id="pp-${k}" min="${min}" max="${max}" step="${step}" aria-label="${label}" /></div>`).join('')}</div>
      </div>
    </div>`;
  const $ = (id) => panel.querySelector(`#pp-${id}`);

  function buildMeshes() {
    if (group) {
      env.selectables = env.selectables.filter((o) => o.userData.ragdollId === undefined);
      group.parent?.remove(group);
      disposeObjectTree(group);
    }
    group = new THREE.Group();
    for (const f of list()) {
      const mesh = buildRagdollMesh(f);
      mesh.userData.name = f.name;
      mesh.userData.joints.halo.visible = f.id === selectedId;
      env.selectables.push(mesh);
      group.add(mesh);
    }
    if (ruler) {
      const r = buildScaleReference();
      r.position.set(PLACES[envKey].ruler[0], 0, PLACES[envKey].ruler[1]);
      group.add(r);
    }
    env.group.add(group);
  }

  function renderPanel() {
    const sel = current();
    $('list').innerHTML = list().length
      ? list().map((f) => `<button class="soft-btn ${f.id === selectedId ? 'active' : ''}" data-fig="${f.id}"><span class="comp-dot" style="background:${f.color}"></span> ${f.name} (${f.height.toFixed(2)} m)</button>`).join('')
      : '<span class="mini-hint">No figures here yet. Add one to compare sizes.</span>';
    $('edit').hidden = !sel;
    $('dup').disabled = $('del').disabled = !sel;
    if (!sel) return;
    panel.querySelectorAll('[data-pose]').forEach((b) => b.classList.toggle('active', b.dataset.pose === sel.pose));
    for (const [k, , , , , format] of SLIDERS) {
      const input = $(k);
      if (k === 'x' || k === 'z') [input.min, input.max] = PLACES[envKey][k];
      if (document.activeElement !== input) input.value = sel[k];
      $(`${k}-v`).textContent = format(sel[k]);
    }
  }

  const changed = () => { onChange(); buildMeshes(); renderPanel(); };
  const add = (props) => {
    const n = list().reduce((max, f) => Math.max(max, +f.name.split(' ')[1]), 0) + 1;
    const spot = PLACES[envKey].spots[(n - 1) % PLACES[envKey].spots.length];
    const f = { ...figure(spot, 'standing', 1.72, n, n - 1), ...props };
    list().push(f);
    selectedId = f.id;
    changed();
  };

  panel.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => add({ pose: b.dataset.add })));
  $('dup').addEventListener('click', () => {
    const s = current();
    if (!s) return;
    const { id, name, color, ...rest } = s;
    add({ ...rest, x: Math.min(PLACES[envKey].x[1], +(s.x + 0.8).toFixed(1)) });
  });
  $('del').addEventListener('click', () => {
    lists[envKey] = list().filter((f) => f.id !== selectedId);
    selectedId = lists[envKey][0]?.id ?? null;
    changed();
  });
  $('ruler').addEventListener('change', (e) => { ruler = e.target.checked; changed(); });
  $('list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fig]');
    if (b) { selectedId = +b.dataset.fig; changed(); }
  });
  $('spots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-spot]'), s = current();
    if (!b || !s) return;
    const { label, pose, ...at } = PLACES[envKey].spots[+b.dataset.spot];
    Object.assign(s, at, pose ? { pose } : {});
    changed();
  });
  panel.querySelectorAll('[data-pose]').forEach((b) => b.addEventListener('click', () => {
    const s = current();
    if (s) { s.pose = b.dataset.pose; changed(); }
  }));
  for (const [k] of SLIDERS) $(k).addEventListener('input', (e) => {
    const s = current();
    if (s) { s[k] = +e.target.value; changed(); }
  });

  return {
    attach(newEnv, key) {
      env = newEnv; envKey = key; group = null;
      selectedId = list()[0]?.id ?? null;
      $('spots').innerHTML = '<span class="ctrl-label">Place at</span>' + PLACES[key].spots.map((s, i) => `<button class="soft-btn" data-spot="${i}">${s.label}</button>`).join('');
      buildMeshes();
      renderPanel();
    },
    select(id) {
      if (id === selectedId) return;
      selectedId = id;
      group.children.forEach((m) => { if (m.userData.joints) m.userData.joints.halo.visible = m.userData.ragdollId === id; });
      renderPanel();
    },
  };
}
