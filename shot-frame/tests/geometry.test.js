import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExportScale,
  computeLayout,
  fitPreviewSize,
  hasPerspective,
  parseAspectRatio,
  projectCardCorners,
} from '../js/geometry.js';

describe('aspect ratio parsing', () => {
  it('maps named presets to numeric ratios', () => {
    assert.equal(parseAspectRatio('auto'), null);
    assert.equal(parseAspectRatio('16:9'), 16 / 9);
    assert.equal(parseAspectRatio('4:3'), 4 / 3);
    assert.equal(parseAspectRatio('1:1'), 1);
    assert.equal(parseAspectRatio('3:4'), 3 / 4);
    assert.equal(parseAspectRatio('xiaohongshu'), 3 / 4);
    assert.equal(parseAspectRatio('twitter'), 16 / 9);
  });
});

describe('layout padding and aspect ratio', () => {
  it('auto canvas wraps scaled content plus padding', () => {
    const layout = computeLayout({
      contentWidth: 800,
      contentHeight: 500,
      padding: 40,
      aspectRatio: 'auto',
      scale: 1,
    });
    assert.equal(layout.width, 880);
    assert.equal(layout.height, 580);
    assert.equal(layout.contentX, 40);
    assert.equal(layout.contentY, 40);
    assert.equal(layout.contentWidth, 800);
    assert.equal(layout.contentHeight, 500);
  });

  it('scale shrinks content and keeps it centered', () => {
    const layout = computeLayout({
      contentWidth: 1000,
      contentHeight: 500,
      padding: 50,
      scale: 0.5,
    });
    assert.equal(layout.contentWidth, 500);
    assert.equal(layout.contentHeight, 250);
    assert.equal(layout.width, 600);
    assert.equal(layout.height, 350);
    assert.equal(layout.contentX, 50);
    assert.equal(layout.contentY, 50);
  });

  it('16:9 expands the shorter side while keeping padding', () => {
    const layout = computeLayout({
      contentWidth: 800,
      contentHeight: 800,
      padding: 0,
      aspectRatio: '16:9',
      scale: 1,
    });
    assert.ok(Math.abs(layout.width / layout.height - 16 / 9) < 1e-9);
    assert.equal(layout.height, 800);
    assert.ok(layout.width > 800);
    assert.equal(layout.contentX, (layout.width - 800) / 2);
  });

  it('1:1 produces a square canvas', () => {
    const layout = computeLayout({
      contentWidth: 900,
      contentHeight: 400,
      padding: 20,
      aspectRatio: '1:1',
      scale: 1,
    });
    assert.equal(layout.width, layout.height);
    assert.equal(layout.width, 940);
  });

  it('Xiaohongshu 3:4 is portrait', () => {
    const layout = computeLayout({
      contentWidth: 800,
      contentHeight: 500,
      padding: 30,
      aspectRatio: '3:4',
      scale: 1,
    });
    assert.ok(Math.abs(layout.width / layout.height - 3 / 4) < 1e-9);
    assert.ok(layout.height > layout.width);
  });

  it('caption band increases height and keeps content above the caption', () => {
    const layout = computeLayout({
      contentWidth: 400,
      contentHeight: 200,
      padding: 20,
      captionBand: 56,
    });
    assert.equal(layout.height, 296);
    assert.equal(layout.contentY, 20);
  });

  it('export scale multiplies pixel dimensions', () => {
    const layout = computeLayout({
      contentWidth: 400,
      contentHeight: 200,
      padding: 20,
      scale: 1,
    });
    const exported = applyExportScale(layout, 2);
    assert.equal(exported.width, 880);
    assert.equal(exported.height, 480);
    assert.equal(exported.contentX, 40);
  });

  it('preview fit never upscales beyond the layout', () => {
    const fit = fitPreviewSize(1200, 800, 600, 600);
    assert.equal(fit.factor, 0.5);
    assert.equal(fit.width, 600);
    assert.equal(fit.height, 400);
  });
});

describe('perspective helpers', () => {
  it('detects tilt and isometric mode', () => {
    assert.equal(hasPerspective({ tiltX: 0, tiltY: 0, isometric: false }), false);
    assert.equal(hasPerspective({ tiltX: 8, tiltY: 0 }), true);
    assert.equal(hasPerspective({ isometric: true }), true);
  });

  it('projects four card corners around the center', () => {
    const corners = projectCardCorners({
      width: 200,
      height: 100,
      tiltX: 0,
      tiltY: 0,
      cx: 300,
      cy: 200,
    });
    assert.equal(corners.length, 4);
    assert.equal(corners[0].x, 200);
    assert.equal(corners[0].y, 150);
    assert.equal(corners[2].x, 400);
    assert.equal(corners[2].y, 250);
  });
});
