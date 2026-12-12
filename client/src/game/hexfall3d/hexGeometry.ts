import * as THREE from 'three';
import { HEX_SIZE, HEX_TILE_FILL } from '@mayhem/shared';

/** Flat-top hex prism (beveled extrusion). Smaller than HEX_SIZE → visible gutters. */
export const TILE_RADIUS = HEX_SIZE * HEX_TILE_FILL;
/** Chunky plastic block depth — matches mockup extruded tiles. */
export const TILE_THICKNESS = 14;
/** Vertical gap between layer centers in 3D (overview must show all layers). */
export const LAYER_GAP = 38;

export function simToWorld(x: number, y: number, layer: number): THREE.Vector3 {
  return new THREE.Vector3(x, -layer * LAYER_GAP, y);
}

let sharedHex: THREE.BufferGeometry | null = null;
let sharedHexEdges: THREE.BufferGeometry | null = null;

/** Soft-beveled hex prism — plastic toy block, not a flat plane. */
export function getHexGeometry(): THREE.BufferGeometry {
  if (!sharedHex) {
    sharedHex = buildBeveledHex(TILE_RADIUS, TILE_THICKNESS);
  }
  return sharedHex;
}

/** Thin rim outline geo for gold/cyan edge catch-light. */
export function getHexEdgeGeometry(): THREE.BufferGeometry {
  if (!sharedHexEdges) {
    const edges = new THREE.EdgesGeometry(getHexGeometry(), 28);
    sharedHexEdges = edges;
  }
  return sharedHexEdges;
}

function buildBeveledHex(radius: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Flat-top hex in XY before extrude (matches flat-top axial layout)
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // Lower bevelSegments / no heavy tessellation — big win vs clearcoat Physical mats
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(1.8, thickness * 0.14),
    bevelSize: Math.min(1.5, radius * 0.055),
    bevelOffset: 0,
    bevelSegments: 1,
    curveSegments: 1,
  });

  // Extrude along +Z → stand upright on Y, centered like old cylinder
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  geo.translate(0, -cy, 0);
  geo.computeVertexNormals();
  return geo;
}

export function disposeSharedGeometry() {
  sharedHex?.dispose();
  sharedHex = null;
  sharedHexEdges?.dispose();
  sharedHexEdges = null;
}
