import * as THREE from 'three';
import { HEX_LAYER_SPACING, HEX_SIZE, HEX_TILE_FILL } from '@mayhem/shared';

/** Flat-top hex prism — fill 1.0 packs edge-to-edge with layout spacing. */
export const TILE_RADIUS = HEX_SIZE * HEX_TILE_FILL;
/** Chunky plastic block depth — matches mockup extruded tiles. */
export const TILE_THICKNESS = 14;
/** Vertical gap between layer centers in 3D (synced with shared sim spacing). */
export const LAYER_GAP = HEX_LAYER_SPACING;
/** Outline shell scale on XZ so black borders read between packed tiles. */
export const TILE_OUTLINE_SCALE = 1.045;

export function simToWorld(x: number, y: number, layer: number): THREE.Vector3 {
  return new THREE.Vector3(x, -layer * LAYER_GAP, y);
}

let sharedHex: THREE.BufferGeometry | null = null;
let sharedOutline: THREE.BufferGeometry | null = null;

/** Soft-beveled hex prism — plastic toy block, lean tessellation. */
export function getHexGeometry(): THREE.BufferGeometry {
  if (!sharedHex) {
    sharedHex = buildBeveledHex(TILE_RADIUS, TILE_THICKNESS);
  }
  return sharedHex;
}

/**
 * Thin top-face hex ring for black border lines (instanced Mesh, 1 draw).
 * Keeps edges readable when tiles pack flush.
 */
export function getHexOutlineGeometry(): THREE.BufferGeometry {
  if (!sharedOutline) {
    sharedOutline = buildHexEdgeRing(TILE_RADIUS * 0.995, TILE_THICKNESS * 0.52, 1.15);
  }
  return sharedOutline;
}

function buildBeveledHex(radius: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // Minimal bevel so fill≈1.0 stays visually edge-to-edge
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.55, thickness * 0.04),
    bevelSize: Math.min(0.45, radius * 0.012),
    bevelOffset: 0,
    bevelSegments: 1,
    curveSegments: 1,
  });

  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  geo.translate(0, -cy, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Six thin quads along the hex perimeter, sitting near the top face. */
function buildHexEdgeRing(radius: number, y: number, width: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const halfW = width * 0.5;
  const halfH = 0.55;

  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI / 6 + (i * Math.PI) / 3;
    const a1 = Math.PI / 6 + (((i + 1) % 6) * Math.PI) / 3;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * halfW;
    const nz = (dx / len) * halfW;

    const base = positions.length / 3;
    // Quad extruded slightly inward/outward + tiny vertical thickness
    positions.push(
      x0 + nx,
      y + halfH,
      z0 + nz,
      x0 - nx,
      y + halfH,
      z0 - nz,
      x1 - nx,
      y + halfH,
      z1 - nz,
      x1 + nx,
      y + halfH,
      z1 + nz,
      x0 + nx,
      y - halfH,
      z0 + nz,
      x0 - nx,
      y - halfH,
      z0 - nz,
      x1 - nx,
      y - halfH,
      z1 - nz,
      x1 + nx,
      y - halfH,
      z1 + nz
    );
    // top
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    // bottom
    indices.push(base + 4, base + 7, base + 6, base + 4, base + 6, base + 5);
    // outer
    indices.push(base, base + 3, base + 7, base, base + 7, base + 4);
    // inner
    indices.push(base + 1, base + 5, base + 6, base + 1, base + 6, base + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function disposeSharedGeometry() {
  sharedHex?.dispose();
  sharedHex = null;
  sharedOutline?.dispose();
  sharedOutline = null;
}
