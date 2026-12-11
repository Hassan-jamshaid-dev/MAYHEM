import * as THREE from 'three';
import { HEX_SIZE } from '@mayhem/shared';

/** Flat-top hex prism (top face + extruded sides). */
export const TILE_RADIUS = HEX_SIZE * 0.92;
export const TILE_THICKNESS = 11;
/** Vertical gap between layer top faces in 3D. */
export const LAYER_GAP = 36;

export function simToWorld(x: number, y: number, layer: number): THREE.Vector3 {
  return new THREE.Vector3(x, -layer * LAYER_GAP, y);
}

/** Shared cylinder geometry — 6 radial segments = hexagon. */
let sharedHex: THREE.CylinderGeometry | null = null;

export function getHexGeometry(): THREE.CylinderGeometry {
  if (!sharedHex) {
    sharedHex = new THREE.CylinderGeometry(TILE_RADIUS, TILE_RADIUS, TILE_THICKNESS, 6);
    // Flat-top orientation: rotate so a flat edge faces ±Z (matches flat-top axial layout)
    sharedHex.rotateY(Math.PI / 6);
  }
  return sharedHex;
}

export function disposeSharedGeometry() {
  sharedHex?.dispose();
  sharedHex = null;
}
