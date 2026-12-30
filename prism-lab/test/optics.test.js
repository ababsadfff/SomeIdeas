import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  reflect,
  refract,
  incidenceAngle,
  snellRefractAngle,
  criticalAngle,
  cauchyIndex,
  traceScene,
  lensFocalLength,
  deg,
  rad,
  filterTransmit,
} from "../js/optics.js";

describe("reflection angles", () => {
  it("equals the incidence angle for a 45° mirror hit", () => {
    const dir = { x: 1, y: 0 };
    const normal = { x: -Math.SQRT1_2, y: Math.SQRT1_2 };
    const out = reflect(dir, normal);
    assert.ok(Math.abs(deg(incidenceAngle(dir, normal)) - 45) < 1e-6);
    assert.ok(Math.abs(out.x) < 1e-9);
    assert.ok(Math.abs(out.y - 1) < 1e-9);
  });

  it("records matching incidence and reflection angles in a traced scene", () => {
    const result = traceScene(
      {
        objects: [
          { id: "s", type: "source", x: 40, y: 200, rotation: 0, color: "red" },
          { id: "m", type: "mirror", x: 300, y: 200, length: 120, rotation: Math.PI / 4 },
          { id: "t", type: "target", x: 300, y: 420, radius: 20, require: "red" },
        ],
      },
      { spectrum: false }
    );
    const hit = result.interactions.find((it) => it.type === "reflect");
    assert.ok(hit);
    assert.ok(Math.abs(hit.incidenceDeg - 45) < 1e-6);
    assert.ok(Math.abs(hit.reflectionDeg - hit.incidenceDeg) < 1e-9);
    assert.equal(result.solved, true);
  });
});

describe("Snell's law refraction", () => {
  it("matches n1 sinθ1 = n2 sinθ2 for air to glass", () => {
    const incidence = rad(30);
    const expected = snellRefractAngle(incidence, 1, 1.5);
    const result = refract(
      { x: Math.cos(incidence), y: Math.sin(incidence) },
      { x: -1, y: 0 },
      1,
      1.5
    );
    assert.equal(result.tir, false);
    assert.ok(Math.abs(result.incidence - incidence) < 1e-9);
    assert.ok(Math.abs(result.refraction - expected) < 1e-9);
    assert.ok(Math.abs(deg(result.refraction) - 19.47122063449069) < 1e-6);
  });

  it("records entry and exit refraction angles on a glass slab", () => {
    const result = traceScene(
      {
        objects: [
          { id: "s", type: "source", x: 40, y: 200, rotation: Math.PI / 6, color: "red" },
          {
            id: "g",
            type: "glass",
            x: 280,
            y: 260,
            w: 160,
            h: 220,
            rotation: 0,
            n: 1.5,
            dispersion: false,
          },
        ],
      },
      { spectrum: false }
    );
    const refracts = result.interactions.filter((it) => it.type === "refract");
    assert.equal(refracts.length, 2);
    assert.ok(Math.abs(refracts[0].incidenceDeg - 30) < 1e-6);
    assert.ok(Math.abs(refracts[0].refractionDeg - 19.47122063449069) < 1e-5);
    assert.ok(Math.abs(refracts[1].incidenceDeg - 19.47122063449069) < 1e-5);
    assert.ok(Math.abs(refracts[1].refractionDeg - 30) < 1e-5);
  });
});

describe("critical angle and total internal reflection", () => {
  it("computes the glass-to-air critical angle", () => {
    const c = criticalAngle(1.5, 1);
    assert.ok(c != null);
    assert.ok(Math.abs(deg(c) - 41.810314895778596) < 1e-6);
  });

  it("refracts below the critical angle and TIRs above it", () => {
    const below = refract(
      { x: Math.cos(rad(30)), y: Math.sin(rad(30)) },
      { x: -1, y: 0 },
      1.5,
      1
    );
    const above = refract(
      { x: Math.cos(rad(50)), y: Math.sin(rad(50)) },
      { x: -1, y: 0 },
      1.5,
      1
    );
    assert.equal(below.tir, false);
    assert.ok(below.refraction != null);
    assert.equal(above.tir, true);
    assert.equal(above.refraction, null);
  });

  it("totally reflects inside a right-angle prism at 45°", () => {
    const result = traceScene(
      {
        objects: [
          { id: "s", type: "source", x: 40, y: 200, rotation: 0, color: "green" },
          {
            id: "p",
            type: "prism",
            prismKind: "right",
            x: 260,
            y: 200,
            size: 140,
            rotation: 0,
            n: 1.5,
            dispersion: false,
          },
        ],
      },
      { spectrum: false }
    );
    const tir = result.interactions.find((it) => it.type === "tir");
    assert.ok(tir);
    assert.equal(tir.tir, true);
    assert.ok(Math.abs(tir.incidenceDeg - 45) < 1e-4);
    assert.ok(tir.incidenceDeg > deg(criticalAngle(1.5, 1)));
  });
});

describe("prism chromatic dispersion", () => {
  it("gives shorter wavelengths a higher Cauchy index", () => {
    const nRed = cauchyIndex(680, 1.52, 0.02);
    const nBlue = cauchyIndex(450, 1.52, 0.02);
    assert.ok(nBlue > nRed);
  });

  it("splits white light into spectrally separated exit rays", () => {
    const result = traceScene(
      {
        objects: [
          { id: "s", type: "source", x: 40, y: 310, rotation: 0, color: "white" },
          {
            id: "p",
            type: "prism",
            prismKind: "equilateral",
            x: 280,
            y: 300,
            size: 150,
            rotation: 0.15,
            n: 1.52,
            cauchyB: 0.02,
          },
        ],
      },
      { spectrum: true }
    );
    const exits = result.segments.filter((s) => s.lambda && s.x1 > 300);
    const red = exits.find((s) => s.visualBand === "r");
    const blue = exits.find((s) => s.visualBand === "b");
    assert.ok(red && blue);
    const ang = (s) => Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    assert.ok(Math.abs(ang(blue) - ang(red)) > rad(2));
    const lambdas = new Set(exits.map((s) => s.lambda));
    assert.ok(lambdas.size >= 3);
  });
});

describe("lens focusing", () => {
  it("brings parallel rays through a converging lens to the focal point", () => {
    const lens = {
      id: "l",
      type: "lens",
      lensKind: "convex",
      x: 280,
      y: 300,
      length: 140,
      rotation: Math.PI / 2,
      n: 1.5,
      curvature: 90,
    };
    const f = lensFocalLength(lens);
    assert.ok(Math.abs(f - 90) < 1e-9);
    const result = traceScene(
      {
        objects: [
          {
            id: "s",
            type: "source",
            x: 40,
            y: 300,
            rotation: 0,
            color: "red",
            rayCount: 5,
            aperture: 80,
            spread: 0,
          },
          lens,
          { id: "t", type: "target", x: 280 + f, y: 300, radius: 12, require: "red", minHits: 5 },
        ],
      },
      { spectrum: false }
    );
    assert.equal(result.solved, true);
    const after = result.segments.filter((s) => s.x1 > 279.5 && s.x1 < 282);
    for (const s of after) {
      const dy = s.y2 - s.y1;
      const dx = s.x2 - s.x1;
      if (Math.abs(dy) < 1e-6) {
        assert.ok(Math.abs(s.y1 - 300) < 1e-6);
        continue;
      }
      const t = (300 - s.y1) / dy;
      const x = s.x1 + t * dx;
      assert.ok(Math.abs(x - (280 + f)) < 0.6);
    }
  });

  it("spreads parallel rays with a diverging lens", () => {
    const result = traceScene(
      {
        objects: [
          {
            id: "s",
            type: "source",
            x: 40,
            y: 300,
            rotation: 0,
            color: "blue",
            rayCount: 3,
            aperture: 60,
            spread: 0,
          },
          {
            id: "l",
            type: "lens",
            lensKind: "concave",
            x: 280,
            y: 300,
            length: 140,
            rotation: Math.PI / 2,
            n: 1.5,
            curvature: 90,
          },
        ],
      },
      { spectrum: false }
    );
    const after = result.segments.filter((s) => s.x1 > 279.5 && s.x1 < 282);
    const top = after.find((s) => s.y1 < 290);
    const bot = after.find((s) => s.y1 > 310);
    assert.ok(top && bot);
    assert.ok(top.y2 < top.y1);
    assert.ok(bot.y2 > bot.y1);
  });
});

describe("color filter transmission", () => {
  it("keeps only the matching band", () => {
    assert.deepEqual(filterTransmit(["r", "g", "b"], "red"), ["r"]);
    assert.deepEqual(filterTransmit(["r", "g", "b"], "cyan"), ["g", "b"]);
  });

  it("lets red light reach a red target and blocks green", () => {
    const result = traceScene(
      {
        objects: [
          { id: "s", type: "source", x: 40, y: 200, rotation: 0, color: "white" },
          {
            id: "f",
            type: "filter",
            x: 200,
            y: 200,
            length: 80,
            rotation: Math.PI / 2,
            filterColor: "red",
          },
          { id: "tr", type: "target", x: 360, y: 200, radius: 18, require: "red" },
          { id: "tg", type: "target", x: 360, y: 280, radius: 18, require: "green" },
        ],
      },
      { spectrum: false }
    );
    const red = result.targets.find((t) => t.id === "tr");
    const green = result.targets.find((t) => t.id === "tg");
    assert.equal(red.satisfied, true);
    assert.equal(green.satisfied, false);
    const after = result.segments.find((s) => s.x1 > 200);
    assert.deepEqual(after.bands, ["r"]);
  });
});
