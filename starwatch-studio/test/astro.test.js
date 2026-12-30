import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  J2000,
  julianDate,
  julianDateFromLocal,
  greenwichMeanSiderealTime,
  localSiderealTime,
  equatorialToHorizontal,
  solarEquatorial,
  moonPhase,
  sunHorizontal,
  twilightWindows,
  milkyWayVisibility,
  galacticToEquatorial,
  GALACTIC_CENTER,
} from "../js/astro.mjs";
import { STARS, CONSTELLATIONS, STAR_BY_ID, validateCatalog } from "../js/catalog.mjs";

describe("儒略日与恒星时", () => {
  it("J2000.0 历元 JD = 2451545.0", () => {
    const jd = julianDate(2000, 1, 1, 12);
    assert.equal(jd, J2000);
    assert.equal(jd, 2451545.0);
  });

  it("地方时换算：北京 20:00 UTC+8 等于当日 12:00 UTC", () => {
    const jdLocal = julianDateFromLocal(2000, 1, 1, 20, 0, 8);
    assert.equal(jdLocal, 2451545.0);
  });

  it("J2000.0 的 GMST 约为 18.697 小时", () => {
    const gmst = greenwichMeanSiderealTime(2451545.0);
    assert.ok(Math.abs(gmst - 18.697374558) < 1e-6, `GMST=${gmst}`);
  });

  it("东经 120° 的 LST 比 GMST 快 8 小时", () => {
    const jd = 2451545.0;
    const gmst = greenwichMeanSiderealTime(jd);
    const lst = localSiderealTime(jd, 120);
    const diff = ((lst - gmst + 24) % 24);
    assert.ok(Math.abs(diff - 8) < 1e-9);
  });
});

describe("赤道到地平转换", () => {
  it("北半球北极星高度接近观测纬度", () => {
    const polaris = STAR_BY_ID.pola;
    const lat = 39.9042;
    const lst = 8.5;
    const hz = equatorialToHorizontal(polaris.ra, polaris.dec, lat, lst);
    assert.ok(
      Math.abs(hz.altitude - lat) < 1.2,
      `北极星高度 ${hz.altitude} 应接近纬度 ${lat}`
    );
  });

  it("上中天且赤纬低于纬度时，方位接近正南 180°", () => {
    const hz = equatorialToHorizontal(6, 0, 40, 6);
    assert.ok(Math.abs(hz.hourAngleDeg) < 1e-9);
    assert.ok(Math.abs(hz.azimuth - 180) < 0.5, `az=${hz.azimuth}`);
    assert.ok(hz.altitude > 49 && hz.altitude < 51);
  });
});

describe("太阳与月亮近似星历", () => {
  it("春分附近太阳赤纬接近 0°", () => {
    // 2024-03-20 03:06 UTC 附近为春分
    const jd = julianDate(2024, 3, 20, 3.1);
    const sun = solarEquatorial(jd);
    assert.ok(Math.abs(sun.decDeg) < 0.6, `春分赤纬 ${sun.decDeg}`);
  });

  it("夏至附近太阳赤纬接近 +23.4°", () => {
    const jd = julianDate(2024, 6, 20, 20.85);
    const sun = solarEquatorial(jd);
    assert.ok(Math.abs(sun.decDeg - 23.44) < 0.6, `夏至赤纬 ${sun.decDeg}`);
  });

  it("已知新月日期照明比例很低", () => {
    // 2024-01-11 11:57 UTC
    const phase = moonPhase(julianDate(2024, 1, 11, 12));
    assert.ok(phase.illumination < 0.08, `新月照明 ${phase.illumination}`);
    assert.equal(phase.nameZh, "新月");
  });

  it("已知满月日期照明比例很高", () => {
    // 2024-01-25 17:54 UTC
    const phase = moonPhase(julianDate(2024, 1, 25, 18));
    assert.ok(phase.illumination > 0.92, `满月照明 ${phase.illumination}`);
    assert.equal(phase.nameZh, "满月");
  });
});

describe("暮光顺序与银河窗口", () => {
  it("中纬度冬季暮光时刻按日落→民用→航海→天文排列", () => {
    const tw = twilightWindows({
      year: 2024,
      month: 12,
      day: 21,
      utcOffsetHours: 8,
      latDeg: 39.9042,
      lonDeg: 116.4074,
    });
    assert.ok(tw.sunset && tw.civilDusk && tw.nauticalDusk && tw.astroDusk);
    assert.ok(tw.sunrise && tw.civilDawn && tw.nauticalDawn && tw.astroDawn);
    assert.ok(tw.sunset.minutes < tw.civilDusk.minutes);
    assert.ok(tw.civilDusk.minutes < tw.nauticalDusk.minutes);
    assert.ok(tw.nauticalDusk.minutes < tw.astroDusk.minutes);
    assert.ok(tw.astroDawn.minutes < tw.nauticalDawn.minutes);
    assert.ok(tw.nauticalDawn.minutes < tw.civilDawn.minutes);
    assert.ok(tw.civilDawn.minutes < tw.sunrise.minutes);
    assert.ok(tw.nightWindow.durationHours > 8);
  });

  it("北京正午太阳高度为正，子夜为负", () => {
    const noon = sunHorizontal(julianDateFromLocal(2024, 6, 21, 12, 0, 8), 39.9, 116.4);
    const midnight = sunHorizontal(julianDateFromLocal(2024, 6, 21, 0, 0, 8), 39.9, 116.4);
    assert.ok(noon.altitude > 60);
    assert.ok(midnight.altitude < 0);
  });

  it("银心坐标与银道转换可用，夏夜北京可评估银河窗口", () => {
    const eq = galacticToEquatorial(0, 0);
    assert.ok(Math.abs(eq.raHours - GALACTIC_CENTER.raHours) < 0.3);
    assert.ok(Math.abs(eq.decDeg - GALACTIC_CENTER.decDeg) < 1.5);
    const mw = milkyWayVisibility({
      year: 2024,
      month: 7,
      day: 15,
      utcOffsetHours: 8,
      latDeg: 39.9042,
      lonDeg: 116.4074,
    });
    assert.ok(typeof mw.quality === "string");
    assert.ok(mw.best.coreAlt !== undefined);
  });
});

describe("星表与星座", () => {
  it("收录主要亮星与指定中文星座，连线端点均存在", () => {
    assert.ok(STARS.length >= 80);
    const names = CONSTELLATIONS.map((c) => c.nameZh);
    for (const need of ["猎户座", "大熊座", "仙后座", "天蝎座", "天鹅座", "天琴座", "金牛座", "双子座", "狮子座", "人马座"]) {
      assert.ok(names.includes(need), `缺少 ${need}`);
    }
    assert.deepEqual(validateCatalog(), []);
    assert.ok(STAR_BY_ID.pola);
    assert.ok(STAR_BY_ID.sir.mag < 0);
  });
});
