import {
  equatorialToHorizontal,
  milkyWayBandSamples,
  spectralColor,
} from "./astro.mjs";
import { STARS, CONSTELLATIONS, STAR_BY_ID, constellationCentroid } from "./catalog.mjs";

const MW_SAMPLES = milkyWayBandSamples(3.5);
const CENTROIDS = CONSTELLATIONS.map((c) => ({ ...c, centroid: constellationCentroid(c) }));

export function createSkyRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  let lastHits = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const rect = canvas.getBoundingClientRect();
    const size = Math.max(280, Math.floor(Math.min(rect.width, rect.height) || rect.width));
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width: rect.width, height: rect.height, size, dpr };
  }

  function project(alt, az, layout, rotationDeg) {
    if (alt < -6) return null;
    const z = ((90 - alt) * Math.PI) / 180;
    const rNorm = Math.tan(z / 2) / Math.tan(Math.PI / 4);
    if (rNorm > 1.12) return null;
    const azr = ((az + rotationDeg) * Math.PI) / 180;
    // 仰视星图：北向上、东在左、西在右。
    return {
      x: layout.cx - layout.radius * rNorm * Math.sin(azr),
      y: layout.cy - layout.radius * rNorm * Math.cos(azr),
      rNorm,
      visible: alt >= 0,
    };
  }

  function drawSkyBackground(layout) {
    const { cx, cy, radius, width, height } = layout;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const dome = ctx.createRadialGradient(cx, cy - radius * 0.15, radius * 0.05, cx, cy, radius);
    dome.addColorStop(0, "#10182e");
    dome.addColorStop(0.7, "#0a1224");
    dome.addColorStop(1, "#152038");
    ctx.fillStyle = dome;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // 程序化微弱星尘
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 180; i++) {
      const a = (i * 137.508) % 360;
      const r = ((i * 47) % 1000) / 1000;
      const x = cx + Math.cos(a) * r * radius;
      const y = cy + Math.sin(a * 1.7) * r * radius;
      ctx.fillStyle = i % 5 === 0 ? "#dbe7ff" : "#9fb0d0";
      ctx.fillRect(x, y, 1.1, 1.1);
    }
    ctx.restore();
  }

  function drawMilkyWay(layout, snapshot, rotationDeg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < MW_SAMPLES.length; i++) {
      const sample = MW_SAMPLES[i];
      const next = MW_SAMPLES[(i + 1) % MW_SAMPLES.length];
      const pts = [sample.outerNeg, sample.innerNeg, sample.center, sample.innerPos, sample.outerPos].map(
        (eq) => {
          const hz = equatorialToHorizontal(eq.raHours, eq.decDeg, layout.lat, snapshot.lstHours);
          return { hz, p: project(hz.altitude, hz.azimuth, layout, rotationDeg) };
        }
      );
      const npts = [next.outerNeg, next.innerNeg, next.center, next.innerPos, next.outerPos].map((eq) => {
        const hz = equatorialToHorizontal(eq.raHours, eq.decDeg, layout.lat, snapshot.lstHours);
        return { hz, p: project(hz.altitude, hz.azimuth, layout, rotationDeg) };
      });
      if (!pts[2].p || !npts[2].p) continue;
      if (pts[2].hz.altitude < -4 && npts[2].hz.altitude < -4) continue;
      const alpha = 0.045 + 0.13 * sample.brightness;
      ctx.beginPath();
      const ring = [pts[0].p, pts[4].p, npts[4].p, npts[0].p];
      if (ring.some((p) => !p)) continue;
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let k = 1; k < ring.length; k++) ctx.lineTo(ring[k].x, ring[k].y);
      ctx.closePath();
      ctx.fillStyle = `rgba(186, 206, 255, ${alpha})`;
      ctx.fill();

      ctx.beginPath();
      const core = [pts[1].p, pts[3].p, npts[3].p, npts[1].p];
      if (core.every(Boolean)) {
        ctx.moveTo(core[0].x, core[0].y);
        for (let k = 1; k < core.length; k++) ctx.lineTo(core[k].x, core[k].y);
        ctx.closePath();
        ctx.fillStyle = `rgba(232, 214, 255, ${alpha * 1.15})`;
        ctx.fill();
      }
    }

    const coreP = project(
      snapshot.galacticCenter.altitude,
      snapshot.galacticCenter.azimuth,
      layout,
      rotationDeg
    );
    if (coreP && snapshot.galacticCenter.altitude > -2) {
      const g = ctx.createRadialGradient(coreP.x, coreP.y, 2, coreP.x, coreP.y, 28);
      g.addColorStop(0, "rgba(255, 214, 170, 0.55)");
      g.addColorStop(1, "rgba(255, 214, 170, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(coreP.x, coreP.y, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 226, 186, 0.9)";
      ctx.font = "11px 'Songti SC', 'Noto Serif SC', serif";
      ctx.fillText("银心", coreP.x + 8, coreP.y - 8);
    }
    ctx.restore();
  }

  function drawGrid(layout, rotationDeg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(168, 190, 230, 0.18)";
    ctx.lineWidth = 1;
    for (const alt of [0, 30, 60]) {
      ctx.beginPath();
      let started = false;
      for (let az = 0; az <= 360; az += 3) {
        const p = project(alt, az, layout, rotationDeg);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    for (let az = 0; az < 360; az += 30) {
      ctx.beginPath();
      let started = false;
      for (let alt = 0; alt <= 90; alt += 3) {
        const p = project(alt, az, layout, rotationDeg);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCardinals(layout, rotationDeg) {
    const labels = [
      { az: 0, text: "北" },
      { az: 90, text: "东" },
      { az: 180, text: "南" },
      { az: 270, text: "西" },
    ];
    ctx.font = "600 14px 'PingFang SC', 'Noto Sans SC', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const item of labels) {
      const p = project(-1.5, item.az, layout, rotationDeg);
      if (!p) continue;
      ctx.fillStyle = item.text === "北" ? "#f0c27a" : "#d5def2";
      ctx.fillText(item.text, p.x, p.y);
    }
  }

  function drawConstellations(layout, snapshot, rotationDeg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(232, 196, 132, 0.55)";
    ctx.lineWidth = 1.15;
    for (const c of CONSTELLATIONS) {
      for (const [a, b] of c.lines) {
        const sa = STAR_BY_ID[a];
        const sb = STAR_BY_ID[b];
        if (!sa || !sb) continue;
        const ha = equatorialToHorizontal(sa.ra, sa.dec, layout.lat, snapshot.lstHours);
        const hb = equatorialToHorizontal(sb.ra, sb.dec, layout.lat, snapshot.lstHours);
        if (ha.altitude < -2 || hb.altitude < -2) continue;
        const pa = project(ha.altitude, ha.azimuth, layout, rotationDeg);
        const pb = project(hb.altitude, hb.azimuth, layout, rotationDeg);
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawConstellationNames(layout, snapshot, rotationDeg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.font = "12px 'Songti SC', 'Noto Serif SC', serif";
    ctx.fillStyle = "rgba(240, 214, 164, 0.88)";
    ctx.textAlign = "center";
    const placed = [];
    for (const c of CENTROIDS) {
      const hz = equatorialToHorizontal(
        c.centroid.raHours,
        c.centroid.decDeg,
        layout.lat,
        snapshot.lstHours
      );
      if (hz.altitude < 8) continue;
      const p = project(hz.altitude, hz.azimuth, layout, rotationDeg);
      if (!p) continue;
      const crowded = placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 36);
      if (crowded) continue;
      placed.push(p);
      ctx.fillText(c.nameZh, p.x, p.y - 10);
    }
    ctx.restore();
  }

  function starRadius(mag) {
    return Math.max(0.7, 3.4 - mag * 0.55);
  }

  function drawStars(layout, snapshot, rotationDeg, showLabels) {
    lastHits = [];
    ctx.save();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius, 0, Math.PI * 2);
    ctx.clip();
    const ordered = [...STARS].sort((a, b) => b.mag - a.mag);
    for (const star of ordered) {
      const hz = equatorialToHorizontal(star.ra, star.dec, layout.lat, snapshot.lstHours);
      if (hz.altitude < -1) continue;
      const p = project(hz.altitude, hz.azimuth, layout, rotationDeg);
      if (!p) continue;
      const r = starRadius(star.mag);
      const color = spectralColor(star.spect);
      if (star.mag < 1.6) {
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.2);
        glow.addColorStop(0, color);
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      lastHits.push({ star, x: p.x, y: p.y, r: Math.max(8, r + 5), hz });
      if (showLabels && star.mag <= 1.7) {
        ctx.fillStyle = "rgba(226, 234, 255, 0.9)";
        ctx.font = "11px 'PingFang SC', 'Noto Sans SC', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(star.nameZh.split(" / ")[0], p.x + r + 4, p.y - 3);
      }
    }
    ctx.restore();
  }

  function drawSunMoon(layout, snapshot, rotationDeg) {
    const sunP = project(snapshot.sun.altitude, snapshot.sun.azimuth, layout, rotationDeg);
    if (sunP && snapshot.sun.altitude > -8) {
      ctx.save();
      ctx.globalAlpha = snapshot.sun.altitude > 0 ? 1 : 0.45;
      const g = ctx.createRadialGradient(sunP.x, sunP.y, 2, sunP.x, sunP.y, 16);
      g.addColorStop(0, "#fff4c4");
      g.addColorStop(0.4, "#ffcc66");
      g.addColorStop(1, "rgba(255, 180, 60, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sunP.x, sunP.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe08a";
      ctx.beginPath();
      ctx.arc(sunP.x, sunP.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe9b0";
      ctx.font = "11px sans-serif";
      ctx.fillText("日", sunP.x + 9, sunP.y - 8);
      ctx.restore();
    }

    const moonP = project(snapshot.moon.altitude, snapshot.moon.azimuth, layout, rotationDeg);
    if (moonP && snapshot.moon.altitude > -8) {
      const r = 8;
      ctx.save();
      ctx.globalAlpha = snapshot.moon.altitude > 0 ? 1 : 0.5;
      ctx.beginPath();
      ctx.arc(moonP.x, moonP.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#d9dde8";
      ctx.fill();
      const illum = snapshot.moon.phase.illumination;
      const waxing = snapshot.moon.phase.waxing;
      ctx.beginPath();
      ctx.arc(moonP.x, moonP.y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "rgba(8, 12, 22, 0.82)";
      const shadowOffset = (waxing ? 1 : -1) * (1 - illum) * r * 1.6;
      ctx.beginPath();
      ctx.arc(moonP.x + shadowOffset, moonP.y, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#e8eefc";
      ctx.font = "11px sans-serif";
      ctx.fillText("月", moonP.x + 10, moonP.y - 8);
    }
  }

  function drawRim(layout) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(212, 165, 116, 0.85)";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.radius + 7, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(212, 165, 116, 0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function render(state) {
    const metrics = resize();
    const width = metrics.width;
    const height = metrics.height;
    const radius = Math.min(width, height) * 0.45;
    const layout = {
      width,
      height,
      cx: width / 2,
      cy: height / 2,
      radius,
      lat: state.lat,
    };
    drawSkyBackground(layout);
    if (state.layers.milkyWay) drawMilkyWay(layout, state.snapshot, state.rotationDeg);
    if (state.layers.grid) drawGrid(layout, state.rotationDeg);
    if (state.layers.constellations) {
      drawConstellations(layout, state.snapshot, state.rotationDeg);
    }
    if (state.layers.constellationNames) {
      drawConstellationNames(layout, state.snapshot, state.rotationDeg);
    }
    drawStars(layout, state.snapshot, state.rotationDeg, state.layers.starLabels);
    if (state.layers.sunMoon) drawSunMoon(layout, state.snapshot, state.rotationDeg);
    if (state.layers.cardinals) drawCardinals(layout, state.rotationDeg);
    drawRim(layout);
    return layout;
  }

  function hitTest(x, y) {
    let best = null;
    let bestD = 14;
    for (const hit of lastHits) {
      const d = Math.hypot(hit.x - x, hit.y - y);
      if (d < bestD) {
        bestD = d;
        best = hit;
      }
    }
    return best;
  }

  function exportPng(state, summaryLines) {
    const srcW = canvas.width;
    const srcH = canvas.height;
    const out = document.createElement("canvas");
    const pad = 28;
    const summaryH = 210;
    out.width = srcW;
    out.height = srcH + summaryH;
    const octx = out.getContext("2d");
    octx.fillStyle = "#070b14";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    octx.fillStyle = "#10182a";
    octx.fillRect(0, srcH, out.width, summaryH);
    octx.fillStyle = "#f0c27a";
    octx.font = `${Math.round(22 * (window.devicePixelRatio || 1))}px 'Songti SC', serif`;
    octx.fillText("观星计划本 · 夜空摘要", pad, srcH + 36);
    octx.fillStyle = "#d5def2";
    octx.font = `${Math.round(14 * (window.devicePixelRatio || 1))}px 'PingFang SC', sans-serif`;
    summaryLines.forEach((line, i) => {
      octx.fillText(line, pad, srcH + 68 + i * 22);
    });
    return out.toDataURL("image/png");
  }

  return { render, hitTest, exportPng, resize };
}
