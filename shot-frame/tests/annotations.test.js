import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAnnotation,
  createHistory,
  deserializeAnnotations,
  findAnnotationAt,
  moveAnnotation,
  nextCalloutNumber,
  pushHistory,
  redoHistory,
  serializeAnnotations,
  undoHistory,
} from '../js/annotations.js';

describe('annotation clamping', () => {
  it('clamps arrow endpoints to the canvas', () => {
    const arrow = clampAnnotation(
      { id: 'a1', type: 'arrow', x1: -20, y1: 10, x2: 900, y2: 700 },
      800,
      600,
    );
    assert.equal(arrow.x1, 0);
    assert.equal(arrow.y1, 10);
    assert.equal(arrow.x2, 800);
    assert.equal(arrow.y2, 600);
  });

  it('normalizes and clamps highlight boxes', () => {
    const box = clampAnnotation(
      { id: 'h1', type: 'highlight', x: 780, y: 20, w: 80, h: 40 },
      800,
      600,
    );
    assert.equal(box.x, 780);
    assert.equal(box.w, 20);
    assert.equal(box.h, 40);
  });

  it('clamps callout badges and keeps a positive number', () => {
    const badge = clampAnnotation(
      { id: 'c1', type: 'callout', x: -4, y: 999, number: 0 },
      400,
      300,
    );
    assert.equal(badge.x, 0);
    assert.equal(badge.y, 300);
    assert.equal(badge.number, 1);
  });

  it('defaults redact mode to mosaic', () => {
    const redact = clampAnnotation(
      { id: 'r1', type: 'redact', x: 10, y: 10, w: 40, h: 20 },
      200,
      200,
    );
    assert.equal(redact.mode, 'mosaic');
  });

  it('rejects unknown annotation types', () => {
    assert.equal(clampAnnotation({ type: 'stamp', x: 1, y: 1 }, 100, 100), null);
  });
});

describe('annotation serialization', () => {
  it('round-trips a mixed annotation list', () => {
    const source = [
      { id: 'a1', type: 'arrow', color: '#e24b3b', x1: 10, y1: 12, x2: 80, y2: 90 },
      { id: 'h1', type: 'highlight', color: '#e8a54b', x: 20, y: 20, w: 50, h: 30 },
      { id: 'c1', type: 'callout', color: '#c4452d', x: 40, y: 40, number: 2 },
      { id: 'r1', type: 'redact', color: '#111111', x: 8, y: 8, w: 24, h: 16, mode: 'blur' },
    ];
    const json = JSON.stringify(serializeAnnotations(source));
    const restored = deserializeAnnotations(json, 200, 200);
    assert.equal(restored.ok, true);
    assert.equal(restored.annotations.length, 4);
    assert.equal(restored.annotations[3].mode, 'blur');
    assert.equal(restored.annotations[2].number, 2);
  });

  it('rejects invalid JSON and non-array payloads', () => {
    assert.equal(deserializeAnnotations('{', 100, 100).ok, false);
    assert.equal(deserializeAnnotations({ type: 'arrow' }, 100, 100).ok, false);
  });
});

describe('callouts, hit testing, and history', () => {
  it('increments numbered badges', () => {
    assert.equal(nextCalloutNumber([]), 1);
    assert.equal(nextCalloutNumber([{ type: 'callout', number: 1 }, { type: 'callout', number: 3 }]), 4);
  });

  it('finds the topmost annotation under a point', () => {
    const list = [
      { id: 'h1', type: 'highlight', x: 0, y: 0, w: 80, h: 80 },
      { id: 'c1', type: 'callout', x: 40, y: 40, number: 1 },
    ];
    assert.equal(findAnnotationAt(list, 40, 40).id, 'c1');
  });

  it('moves and re-clamps an annotation', () => {
    const moved = moveAnnotation(
      { id: 'c1', type: 'callout', x: 10, y: 10, number: 1 },
      500,
      0,
      100,
      100,
    );
    assert.equal(moved.x, 100);
    assert.equal(moved.y, 10);
  });

  it('undo and redo restore annotation snapshots', () => {
    let history = createHistory();
    const empty = [];
    const one = [{ id: 'c1', type: 'callout', x: 1, y: 1, number: 1 }];
    history = pushHistory(history, empty);
    const undone = undoHistory(history, one);
    assert.equal(undone.changed, true);
    assert.deepEqual(undone.snapshot, empty);
    const redone = redoHistory(undone.history, undone.snapshot);
    assert.equal(redone.changed, true);
    assert.equal(redone.snapshot[0].id, 'c1');
  });
});
