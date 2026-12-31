import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FAMILIES,
  burningShip,
  cloneView,
  complexToScreen,
  defaultView,
  julia,
  mandelbrot,
  newton,
  panByPixels,
  screenToComplex,
  zoomAt,
} from "../js/math.js";
import {
  CURATED_BOOKMARKS,
  parseBookmarkJson,
  roundTripBookmarks,
  serializeDocument,
  validateDocument,
} from "../js/bookmarks.js";
import { createHistory } from "../js/history.js";
import { PALETTES, colorizeSample, getPalette } from "../js/palettes.js";

describe("Mandelbrot interior / exterior", () => {
  it("classifies c = 0 as bounded", () => {
    const sample = mandelbrot(0, 0, 256);
    assert.equal(sample.escaped, false);
    assert.equal(sample.iter, 256);
  });

  it("classifies c = 2 as escaping", () => {
    const sample = mandelbrot(2, 0, 256);
    assert.equal(sample.escaped, true);
    assert.ok(sample.iter < 8);
  });
});

describe("smooth iteration continuity", () => {
  it("returns a continuous fractional escape time", () => {
    const a = mandelbrot(-0.8, 0.2, 256);
    const b = mandelbrot(-0.8008, 0.2004, 256);
    assert.equal(a.escaped, true);
    assert.equal(b.escaped, true);
    assert.equal(Number.isInteger(a.smooth), false);
    assert.ok(Math.abs(a.smooth - a.iter) < 2.5);
    assert.ok(Math.abs(a.smooth - b.smooth) < 1.25);
  });

  it("keeps neighboring exterior samples close along a short segment", () => {
    let prev = mandelbrot(-1.2, 0.3, 200);
    for (let i = 1; i <= 8; i += 1) {
      const next = mandelbrot(-1.2 + i * 0.0007, 0.3 + i * 0.0003, 200);
      if (prev.escaped && next.escaped) {
        assert.ok(Math.abs(next.smooth - prev.smooth) < 2);
      }
      prev = next;
    }
  });
});

describe("Julia set symmetry", () => {
  it("is invariant under z → −z for z² + c", () => {
    const cRe = -0.8;
    const cIm = 0.156;
    const points = [
      [0.3, 0.2],
      [-0.55, 0.41],
      [0.12, -0.67],
      [0.8, 0.05],
    ];
    for (const [x, y] of points) {
      const a = julia(x, y, cRe, cIm, 180);
      const b = julia(-x, -y, cRe, cIm, 180);
      assert.equal(a.escaped, b.escaped);
      assert.equal(a.iter, b.iter);
      if (a.escaped) {
        assert.ok(Math.abs(a.smooth - b.smooth) < 1e-9);
      }
    }
  });
});

describe("Burning Ship and Newton", () => {
  it("keeps the Burning Ship origin bounded and a far point escaping", () => {
    const origin = burningShip(0, 0, 128);
    const far = burningShip(2.5, 2.5, 128);
    assert.equal(origin.escaped, false);
    assert.equal(far.escaped, true);
  });

  it("converges Newton iteration of z³ − 1 = 0 to the three roots", () => {
    const nearOne = newton(1.05, 0.02, 40);
    const nearOmega = newton(-0.48, 0.84, 40);
    const nearOmega2 = newton(-0.52, -0.83, 40);
    assert.equal(nearOne.converged, true);
    assert.equal(nearOne.root, 0);
    assert.equal(nearOmega.converged, true);
    assert.equal(nearOmega.root, 1);
    assert.equal(nearOmega2.converged, true);
    assert.equal(nearOmega2.root, 2);
  });
});

describe("viewport coordinate transforms", () => {
  it("round-trips screen and complex coordinates", () => {
    const view = defaultView(FAMILIES.mandelbrot);
    const width = 800;
    const height = 600;
    const samples = [
      [0, 0],
      [400, 300],
      [799, 599],
      [120, 480],
    ];
    for (const [px, py] of samples) {
      const c = screenToComplex(px, py, width, height, view);
      const back = complexToScreen(c.x, c.y, width, height, view);
      assert.ok(Math.abs(back.px - px) < 1e-9);
      assert.ok(Math.abs(back.py - py) < 1e-9);
    }
  });

  it("zooms toward the cursor and pans in plane units", () => {
    const view = defaultView();
    const zoomed = zoomAt(view, 200, 150, 800, 600, 0.5);
    const before = screenToComplex(200, 150, 800, 600, view);
    const after = screenToComplex(200, 150, 800, 600, zoomed);
    assert.ok(Math.abs(before.x - after.x) < 1e-12);
    assert.ok(Math.abs(before.y - after.y) < 1e-12);
    assert.equal(zoomed.scale, view.scale * 0.5);

    const panned = panByPixels(view, 80, 0, 800, 600);
    assert.ok(panned.centerX < view.centerX);
  });
});

describe("JSON bookmark round-trip", () => {
  it("exports and re-imports custom bookmarks without loss", () => {
    const view = defaultView(FAMILIES.julia);
    view.juliaRe = -0.4;
    view.juliaIm = 0.6;
    const bookmarks = [
      {
        id: "mine-1",
        name: "私人螺旋",
        view: cloneView(view),
      },
    ];
    const restored = roundTripBookmarks(view, bookmarks);
    assert.equal(restored.app, "fractal-loom");
    assert.equal(restored.bookmarks.length, 1);
    assert.equal(restored.bookmarks[0].name, "私人螺旋");
    assert.equal(restored.bookmarks[0].view.juliaRe, -0.4);
    assert.equal(restored.view.family, FAMILIES.julia);
  });

  it("rejects invalid documents and accepts curated landmark names", () => {
    assert.throws(() => parseBookmarkJson("{"), /无法解析 JSON/);
    assert.throws(
      () => validateDocument({ app: "other", version: 1, bookmarks: [] }),
      /不是分形织机/,
    );
    const names = CURATED_BOOKMARKS.map((b) => b.name);
    assert.deepEqual(names, ["海马谷", "象谷", "迷你曼德勃罗", "双螺旋", "树枝状朱利亚"]);
    const payload = serializeDocument(defaultView(), CURATED_BOOKMARKS);
    const parsed = parseBookmarkJson(JSON.stringify(payload));
    assert.equal(parsed.bookmarks.length, 5);
  });
});

describe("history, palettes, and coloring", () => {
  it("undoes and redoes view snapshots", () => {
    const history = createHistory();
    const a = defaultView();
    const b = { ...a, scale: 1.2 };
    history.reset(a);
    history.push(b);
    assert.equal(history.canUndo(), true);
    const undone = history.undo();
    assert.equal(undone.scale, a.scale);
    const redone = history.redo();
    assert.equal(redone.scale, 1.2);
  });

  it("ships five curated palettes and colors escaped samples", () => {
    assert.equal(PALETTES.length, 5);
    assert.deepEqual(
      PALETTES.map((p) => p.name),
      ["极光深海", "浮世金墨", "星云紫霞", "烈焰熔岩", "水墨留白"],
    );
    const sample = mandelbrot(2, 0, 64);
    const rgb = colorizeSample(sample, "mandelbrot", getPalette("lava"), 0.1, 64);
    assert.equal(rgb.length, 3);
    assert.ok(rgb.every((v) => v >= 0 && v <= 255));
  });
});
