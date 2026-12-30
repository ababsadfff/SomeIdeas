import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_IDS, framedSize, getFrameMetrics, trafficLightPositions } from '../js/frames.js';

describe('frame metrics', () => {
  it('lists the required frame styles', () => {
    assert.deepEqual(FRAME_IDS, ['rounded', 'macos-light', 'macos-dark', 'browser', 'mobile']);
  });

  it('rounded card has no window chrome', () => {
    const metrics = getFrameMetrics('rounded');
    assert.equal(metrics.chromeTop, 0);
    assert.equal(metrics.trafficLights, false);
    assert.equal(metrics.titleBar, false);
    assert.equal(metrics.addressBar, false);
  });

  it('macOS frames include traffic lights and a title bar', () => {
    const light = getFrameMetrics('macos-light', { title: '演示窗口' });
    const dark = getFrameMetrics('macos-dark');
    assert.equal(light.titleBar, true);
    assert.equal(light.trafficLights, true);
    assert.equal(light.theme, 'light');
    assert.equal(dark.theme, 'dark');
    assert.equal(light.title, '演示窗口');
    assert.equal(trafficLightPositions(light).length, 3);
  });

  it('browser frame includes an address bar', () => {
    const metrics = getFrameMetrics('browser', { url: 'https://example.com' });
    assert.equal(metrics.addressBar, true);
    assert.ok(metrics.chromeTop > 38);
    assert.equal(metrics.url, 'https://example.com');
  });

  it('mobile frame uses a thicker bezel and larger radius', () => {
    const metrics = getFrameMetrics('mobile');
    assert.equal(metrics.mobile, true);
    assert.ok(metrics.bezel >= 12);
    assert.ok(metrics.radius >= 36);
    assert.ok(metrics.chromeLeft > 0);
  });

  it('glass bezel increases outer size', () => {
    const plain = getFrameMetrics('rounded', { glassBezel: false });
    const glass = getFrameMetrics('rounded', { glassBezel: true, bezelWidth: 12 });
    const plainSize = framedSize(800, 500, plain);
    const glassSize = framedSize(800, 500, glass);
    assert.equal(plain.bezel, 0);
    assert.equal(glass.bezel, 12);
    assert.equal(glassSize.width, plainSize.width + 24);
    assert.equal(glassSize.height, plainSize.height + 24);
  });

  it('framed size includes chrome and image origin', () => {
    const metrics = getFrameMetrics('macos-light');
    const size = framedSize(1000, 640, metrics);
    assert.equal(size.width, 1000);
    assert.equal(size.height, 678);
    assert.equal(size.imageX, 0);
    assert.equal(size.imageY, 38);
  });

  it('unknown frame ids fall back to rounded', () => {
    const metrics = getFrameMetrics('unknown');
    assert.equal(metrics.id, 'rounded');
  });
});
