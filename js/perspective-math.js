/* ShapeLab 3D — Pure camera/projection maths (no DOM), shared by the Perspective Adjustment Tool. */

export const DEG = Math.PI / 180;
export const SENSORS = {
  ff: { label: 'Full frame (36 × 24 mm)', w: 36, h: 24 },
  apsc: { label: 'APS-C (23.5 × 15.6 mm)', w: 23.5, h: 15.6 },
  m43: { label: 'Micro 4/3 (17.3 × 13 mm)', w: 17.3, h: 13 },
  one: { label: '1-inch (13.2 × 8.8 mm)', w: 13.2, h: 8.8 },
};

export const fovFromFocal = (focal, size) => (2 * Math.atan(size / (2 * focal))) / DEG;
export const focalFromFov = (fov, size) => size / (2 * Math.tan((fov * DEG) / 2));

/* yaw 0 looks toward −Z, positive turns right. pitch positive looks up. No roll. */
export function basis(yaw, pitch) {
  const y = yaw * DEG, p = pitch * DEG;
  return {
    forward: [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)],
    right: [Math.cos(y), 0, Math.sin(y)],
    up: [-Math.sin(y) * Math.sin(p), Math.cos(p), Math.cos(y) * Math.sin(p)],
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/* Vanishing point of a world direction in normalised device coordinates, or null when the
   direction is parallel to the picture plane (those lines stay parallel on screen). */
export function vanishingPoint(dir, yaw, pitch, vfov, aspect) {
  const b = basis(yaw, pitch);
  const depth = dot(dir, b.forward);
  if (Math.abs(depth) < 0.004) return null;
  const t = Math.tan((vfov * DEG) / 2);
  return { x: dot(dir, b.right) / depth / (t * aspect), y: dot(dir, b.up) / depth / t };
}

export function perspectiveType(yaw, pitch) {
  return Object.values(AXES).filter((a) => vanishingPoint(a, yaw, pitch, 50, 1)).length;
}

export const horizonNdcY = (pitch, vfov) => -Math.tan(pitch * DEG) / Math.tan((vfov * DEG) / 2);

/* Parallel projection: how long a unit edge along each axis appears, and the name of the result. */
export function axonometric(yaw, pitch) {
  const { forward } = basis(yaw, pitch);
  const s = forward.map((f) => Math.sqrt(Math.max(0, 1 - f * f)));
  const same = (a, b) => Math.abs(a - b) < 0.004;
  const eq = [same(s[0], s[1]), same(s[1], s[2]), same(s[0], s[2])].filter(Boolean).length;
  let name = eq === 3 ? 'Isometric' : eq >= 1 ? 'Dimetric' : 'Trimetric';
  if (forward.some((f) => Math.abs(Math.abs(f) - 1) < 1e-3)) name = 'Orthographic (straight-on view)';
  else if (forward.some((f) => Math.abs(f) < 1e-3)) name = 'Orthographic (side-on to one axis)';
  return { x: s[0], y: s[1], z: s[2], name };
}

export const PARALLEL_VIEWS = {
  ortho: { label: 'Orthographic', yaw: 0, pitch: 0 },
  isometric: { label: 'Isometric', yaw: -45, pitch: -Math.atan(Math.SQRT1_2) / DEG },
  dimetric: { label: 'Dimetric', yaw: -20.705, pitch: -19.471 },
  trimetric: { label: 'Trimetric', yaw: -58, pitch: -28 },
};
