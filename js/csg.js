/* ShapeLab 3D — Constructive Solid Geometry (BSP-tree Boolean Engine)
 * Clean iterative BSP implementation adapted from Evan Wallace's csg.js
 * for Three.js BufferGeometry (Union, Subtract, Intersect).
 */
import * as THREE from 'three';

const EPSILON = 1e-5;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

class CSGVertex {
  constructor(pos, normal) {
    this.pos = pos.clone();
    this.normal = normal ? normal.clone() : new THREE.Vector3(0, 1, 0);
  }
  clone() {
    return new CSGVertex(this.pos, this.normal);
  }
  flip() {
    this.normal.negate();
  }
  interpolate(other, t) {
    return new CSGVertex(
      new THREE.Vector3().lerpVectors(this.pos, other.pos, t),
      new THREE.Vector3().lerpVectors(this.normal, other.normal, t).normalize()
    );
  }
}

class CSGPlane {
  constructor(normal, w) {
    this.normal = normal.clone();
    this.w = w;
  }
  static fromPoints(a, b, c) {
    const n = new THREE.Vector3()
      .subVectors(b, a)
      .cross(new THREE.Vector3().subVectors(c, a));
    const len = n.length();
    if (len < 1e-10) return null;
    n.divideScalar(len);
    return new CSGPlane(n, n.dot(a));
  }
  clone() {
    return new CSGPlane(this.normal, this.w);
  }
  flip() {
    this.normal.negate();
    this.w = -this.w;
  }
  splitPolygon(polygon, coplanarFront, coplanarBack, front, back) {
    let polygonType = 0;
    const types = [];
    const verts = polygon.vertices;
    for (let i = 0; i < verts.length; i++) {
      const t = this.normal.dot(verts[i].pos) - this.w;
      const type = t < -EPSILON ? BACK : t > EPSILON ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }

    switch (polygonType) {
      case COPLANAR:
        if (this.normal.dot(polygon.plane.normal) > 0) coplanarFront.push(polygon);
        else coplanarBack.push(polygon);
        break;
      case FRONT:
        front.push(polygon);
        break;
      case BACK:
        back.push(polygon);
        break;
      case SPANNING: {
        const f = [];
        const b = [];
        for (let i = 0; i < verts.length; i++) {
          const j = (i + 1) % verts.length;
          const ti = types[i];
          const tj = types[j];
          const vi = verts[i];
          const vj = verts[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const denom = this.normal.dot(new THREE.Vector3().subVectors(vj.pos, vi.pos));
            const t = Math.abs(denom) > 1e-12 ? (this.w - this.normal.dot(vi.pos)) / denom : 0.5;
            const v = vi.interpolate(vj, Math.max(0, Math.min(1, t)));
            f.push(v);
            b.push(v.clone());
          }
        }
        if (f.length >= 3) {
          const pf = new CSGPolygon(f, polygon.shared);
          if (pf.plane) front.push(pf);
        }
        if (b.length >= 3) {
          const pb = new CSGPolygon(b, polygon.shared);
          if (pb.plane) back.push(pb);
        }
        break;
      }
    }
  }
}

class CSGPolygon {
  constructor(vertices, shared = null) {
    this.vertices = vertices;
    this.shared = shared;
    this.plane = vertices.length >= 3
      ? CSGPlane.fromPoints(vertices[0].pos, vertices[1].pos, vertices[2].pos)
      : null;
  }
  clone() {
    return new CSGPolygon(this.vertices.map((v) => v.clone()), this.shared);
  }
  flip() {
    this.vertices.reverse();
    for (const v of this.vertices) v.flip();
    if (this.plane) this.plane.flip();
  }
}

class BSPNode {
  constructor(polygons) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
    if (polygons && polygons.length) this.build(polygons);
  }
  clone() {
    const root = new BSPNode();
    const stack = [[this, root]];
    while (stack.length) {
      const [src, dst] = stack.pop();
      dst.plane = src.plane ? src.plane.clone() : null;
      dst.polygons = src.polygons.map((p) => p.clone());
      if (src.front) {
        dst.front = new BSPNode();
        stack.push([src.front, dst.front]);
      }
      if (src.back) {
        dst.back = new BSPNode();
        stack.push([src.back, dst.back]);
      }
    }
    return root;
  }
  invert() {
    const stack = [this];
    while (stack.length) {
      const node = stack.pop();
      for (const p of node.polygons) p.flip();
      if (node.plane) node.plane.flip();
      const tmp = node.front;
      node.front = node.back;
      node.back = tmp;
      if (node.front) stack.push(node.front);
      if (node.back) stack.push(node.back);
    }
  }
  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    const out = [];
    const stack = [[this, polygons]];
    while (stack.length) {
      const [node, polys] = stack.pop();
      if (!node.plane) {
        for (let i = 0; i < polys.length; i++) out.push(polys[i]);
        continue;
      }
      const front = [];
      const back = [];
      for (let i = 0; i < polys.length; i++) {
        node.plane.splitPolygon(polys[i], front, back, front, back);
      }
      if (front.length) {
        if (node.front) stack.push([node.front, front]);
        else for (let i = 0; i < front.length; i++) out.push(front[i]);
      }
      if (back.length) {
        if (node.back) stack.push([node.back, back]);
        // else drop polygons inside back void
      }
    }
    return out;
  }
  clipTo(bsp) {
    const stack = [this];
    while (stack.length) {
      const node = stack.pop();
      node.polygons = bsp.clipPolygons(node.polygons);
      if (node.front) stack.push(node.front);
      if (node.back) stack.push(node.back);
    }
  }
  allPolygons() {
    const out = [];
    const stack = [this];
    while (stack.length) {
      const node = stack.pop();
      for (let i = 0; i < node.polygons.length; i++) out.push(node.polygons[i]);
      if (node.front) stack.push(node.front);
      if (node.back) stack.push(node.back);
    }
    return out;
  }
  build(polygons) {
    if (!polygons.length) return;
    const stack = [[this, polygons]];
    while (stack.length) {
      const [node, polys] = stack.pop();
      if (!polys.length) continue;

      if (!node.plane) {
        // Pick a valid polygon near middle to balance tree
        let pivotIdx = Math.floor(polys.length / 2);
        let pivot = polys[pivotIdx];
        if (!pivot.plane) {
          pivot = polys.find((p) => p.plane);
          if (!pivot) continue;
        }
        node.plane = pivot.plane.clone();
      }

      const front = [];
      const back = [];
      for (let i = 0; i < polys.length; i++) {
        node.plane.splitPolygon(polys[i], node.polygons, node.polygons, front, back);
      }
      if (front.length) {
        if (!node.front) node.front = new BSPNode();
        stack.push([node.front, front]);
      }
      if (back.length) {
        if (!node.back) node.back = new BSPNode();
        stack.push([node.back, back]);
      }
    }
  }
}

export class CSG {
  constructor(polygons = []) {
    this.polygons = polygons;
  }

  clone() {
    return new CSG(this.polygons.map((p) => p.clone()));
  }

  static fromGeometry(geometry, matrix) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (matrix) geo.applyMatrix4(matrix);

    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const polygons = [];

    // Detect negative determinant (mirrored mesh) to keep outward winding
    const det = matrix ? matrix.determinant() : 1;
    const flipWinding = det < 0;

    for (let i = 0; i < pos.count; i += 3) {
      const verts = [];
      for (let j = 0; j < 3; j++) {
        const idx = flipWinding ? i + (2 - j) : i + j;
        const p = new THREE.Vector3(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
        const n = new THREE.Vector3(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
        if (flipWinding) n.negate();
        if (n.lengthSq() > 0) n.normalize();
        verts.push(new CSGVertex(p, n));
      }
      const poly = new CSGPolygon(verts);
      if (poly.plane) {
        // Compute flat normal from geometry winding
        const fn = poly.plane.normal;
        for (const v of poly.vertices) v.normal.copy(fn);
        polygons.push(poly);
      }
    }

    geo.dispose();
    return new CSG(polygons);
  }

  static fromMesh(mesh) {
    mesh.updateMatrixWorld(true);
    return CSG.fromGeometry(mesh.geometry, mesh.matrixWorld);
  }

  toGeometry() {
    const positions = [];
    const normals = [];
    for (const poly of this.polygons) {
      const verts = poly.vertices;
      if (verts.length < 3 || !poly.plane) continue;
      const fn = poly.plane.normal;
      for (let i = 1; i < verts.length - 1; i++) {
        const tri = [verts[0], verts[i], verts[i + 1]];
        // Filter degenerate triangles
        const e1 = new THREE.Vector3().subVectors(tri[1].pos, tri[0].pos);
        const e2 = new THREE.Vector3().subVectors(tri[2].pos, tri[0].pos);
        if (e1.cross(e2).lengthSq() < 1e-12) continue;
        for (const v of tri) {
          positions.push(v.pos.x, v.pos.y, v.pos.z);
          normals.push(fn.x, fn.y, fn.z);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  union(csg) {
    const a = new BSPNode(this.clone().polygons);
    const b = new BSPNode(csg.clone().polygons);
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    return new CSG(a.allPolygons());
  }

  subtract(csg) {
    const a = new BSPNode(this.clone().polygons);
    const b = new BSPNode(csg.clone().polygons);
    a.invert();
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    a.invert();
    return new CSG(a.allPolygons());
  }

  intersect(csg) {
    const a = new BSPNode(this.clone().polygons);
    const b = new BSPNode(csg.clone().polygons);
    a.invert();
    b.clipTo(a);
    b.invert();
    a.clipTo(b);
    b.clipTo(a);
    a.build(b.allPolygons());
    a.invert();
    return new CSG(a.allPolygons());
  }
}
