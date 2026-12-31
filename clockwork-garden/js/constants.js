/** Shared geometry and catalog constants for Clockwork Garden. */

export const GRID = 20;
export const MODULE = 10;
export const MESH_TOL = 3.2;
export const COLLIDE_EPS = 2.4;
export const SHAFT_EPS = 1.2;
export const RPM_TOL = 0.08;
export const OMEGA_TOL = 1e-4;

export const BOARD_COLS = 52;
export const BOARD_ROWS = 32;
export const BOARD_W = BOARD_COLS * GRID;
export const BOARD_H = BOARD_ROWS * GRID;

export const GEAR_TEETH = [8, 12, 16, 24];
export const PULLEY_RADII = [30, 40, 50];
export const CRANK_LEN = 36;

export const SAVE_KEY = 'clockwork-garden-v1';
export const SCHEMA_VERSION = 1;

export const PART_TYPES = [
  'drive',
  'machine',
  'gear',
  'pulley',
  'belt',
  'crank',
  'rod',
];

export const MACHINE_KINDS = ['fountain', 'clock', 'mill', 'sprinkler'];

export const MACHINE_LABELS = {
  fountain: '喷泉水车',
  clock: '自动花钟',
  mill: '风铃磨坊',
  sprinkler: '洒水花洒',
};

export const DIR_CW = 1;
export const DIR_CCW = -1;

export function pitchRadius(teeth) {
  return (MODULE * teeth) / 2;
}

export function dirLabel(dir) {
  return dir >= 0 ? '顺时针' : '逆时针';
}

export function gx(n) {
  return n * GRID;
}

export function gy(n) {
  return n * GRID;
}
