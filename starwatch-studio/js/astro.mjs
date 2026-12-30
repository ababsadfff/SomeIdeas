/**
 * 观星计划本 — 离线天文计算引擎
 *
 * 全部为紧凑解析近似，适合教学、规划和可视化，不能替代专业星历。
 * 角度：内部计算多用度；赤经对外同时提供小时与度。
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const J2000 = 2451545.0;

/** 银心近似赤道坐标（J2000）：17h45m, −29° */
export const GALACTIC_CENTER = Object.freeze({
  raHours: 17 + 45 / 60,
  raDeg: (17 + 45 / 60) * 15,
  decDeg: -29,
});

export function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

export function wrap360(deg) {
  const x = deg % 360;
  return x < 0 ? x + 360 : x;
}

export function wrap24(hours) {
  const x = hours % 24;
  return x < 0 ? x + 24 : x;
}

export function wrap180(deg) {
  let x = wrap360(deg);
  if (x > 180) x -= 360;
  return x;
}

export function sind(d) {
  return Math.sin(d * DEG);
}
export function cosd(d) {
  return Math.cos(d * DEG);
}
export function tand(d) {
  return Math.tan(d * DEG);
}
export function asind(x) {
  return Math.asin(clamp(x, -1, 1)) * RAD;
}
export function acosd(x) {
  return Math.acos(clamp(x, -1, 1)) * RAD;
}
export function atan2d(y, x) {
  return Math.atan2(y, x) * RAD;
}

export function hoursToHms(hours) {
  const h = wrap24(hours);
  const hh = Math.floor(h);
  const mFloat = (h - hh) * 60;
  const mm = Math.floor(mFloat);
  const ss = (mFloat - mm) * 60;
  return { h: hh, m: mm, s: ss };
}

export function formatHms(hours, withSeconds = false) {
  const { h, m, s } = hoursToHms(hours);
  const pad = (n) => String(n).padStart(2, "0");
  if (withSeconds) return `${pad(h)}:${pad(m)}:${pad(Math.round(s))}`;
  return `${pad(h)}:${pad(m)}`;
}

export function formatDeg(deg, digits = 1) {
  const sign = deg < 0 ? "−" : "";
  return `${sign}${Math.abs(deg).toFixed(digits)}°`;
}

export function raHoursToDeg(raHours) {
  return wrap360(raHours * 15);
}

export function raDegToHours(raDeg) {
  return wrap24(raDeg / 15);
}

/**
 * 公历日期时间 → 儒略日。
 * year/month/day 为 UTC 日历；utHours 为当日世界时（可含分秒小数）。
 * Meeus《天文算法》第 7 章。
 */
export function julianDate(year, month, day, utHours = 0) {
  let Y = year;
  let M = month;
  if (M <= 2) {
    Y -= 1;
    M += 12;
  }
  const A = Math.floor(Y / 100);
  const B = 2 - A + Math.floor(A / 4);
  const dayFraction = day + utHours / 24;
  return (
    Math.floor(365.25 * (Y + 4716)) +
    Math.floor(30.6001 * (M + 1)) +
    dayFraction +
    B -
    1524.5
  );
}

export function julianDateFromUtc(date) {
  return julianDate(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours() +
      date.getUTCMinutes() / 60 +
      date.getUTCSeconds() / 3600 +
      date.getUTCMilliseconds() / 3.6e6
  );
}

/**
 * 地方民用时 → 儒略日。
 * utcOffsetHours：东经为正，例如中国标准时间 +8。
 */
export function julianDateFromLocal(year, month, day, hour, minute, utcOffsetHours, second = 0) {
  const localHours = hour + minute / 60 + second / 3600;
  let ut = localHours - utcOffsetHours;
  let Y = year;
  let M = month;
  let D = day;
  while (ut < 0) {
    ut += 24;
    const prev = addCalendarDays(Y, M, D, -1);
    Y = prev.year;
    M = prev.month;
    D = prev.day;
  }
  while (ut >= 24) {
    ut -= 24;
    const next = addCalendarDays(Y, M, D, 1);
    Y = next.year;
    M = next.month;
    D = next.day;
  }
  return julianDate(Y, M, D, ut);
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function addCalendarDays(year, month, day, delta) {
  let Y = year;
  let M = month;
  let D = day + delta;
  while (D > daysInMonth(Y, M)) {
    D -= daysInMonth(Y, M);
    M += 1;
    if (M > 12) {
      M = 1;
      Y += 1;
    }
  }
  while (D < 1) {
    M -= 1;
    if (M < 1) {
      M = 12;
      Y -= 1;
    }
    D += daysInMonth(Y, M);
  }
  return { year: Y, month: M, day: D };
}

export function parseIsoDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new Error("日期格式应为 YYYY-MM-DD");
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function parseTime(hhmm) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hhmm);
  if (!m) throw new Error("时间格式应为 HH:MM");
  return { hour: Number(m[1]), minute: Number(m[2]), second: Number(m[3] || 0) };
}

export function formatIsoDate(year, month, day) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function formatClock(hour, minute) {
  const pad = (n) => String(n).padStart(2, "0");
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return `${pad(h)}:${pad(Math.floor(minute))}`;
}

/** 儒略世纪数（自 J2000.0） */
export function julianCenturies(jd) {
  return (jd - J2000) / 36525;
}

/**
 * 格林尼治平恒星时 GMST，单位小时。
 * IAU 1982 / Meeus 近似，忽略章动（平恒星时）。
 */
export function greenwichMeanSiderealTime(jd) {
  const T = julianCenturies(jd);
  const gmstDeg =
    280.46061837 +
    360.98564736629 * (jd - J2000) +
    0.000387933 * T * T -
    (T * T * T) / 38710000;
  return wrap24(gmstDeg / 15);
}

/** 地方平恒星时 LST，单位小时。东经为正。 */
export function localSiderealTime(jd, longitudeDeg) {
  return wrap24(greenwichMeanSiderealTime(jd) + longitudeDeg / 15);
}

/**
 * 赤道坐标 (RA, Dec) → 地平坐标 (高度, 方位)。
 * raHours：赤经（小时）；decDeg：赤纬（度）；
 * latDeg：观测纬度；lstHours：地方恒星时（小时）。
 * 方位角：北为 0°，东为 90°，顺时针增加。
 */
export function equatorialToHorizontal(raHours, decDeg, latDeg, lstHours) {
  const haDeg = wrap180((lstHours - raHours) * 15);
  const sinAlt =
    sind(decDeg) * sind(latDeg) + cosd(decDeg) * cosd(latDeg) * cosd(haDeg);
  const altDeg = asind(sinAlt);
  const cosAlt = cosd(altDeg);
  let azDeg;
  if (Math.abs(cosAlt) < 1e-12) {
    azDeg = 0;
  } else {
    const cosAz =
      (sind(decDeg) - sind(altDeg) * sind(latDeg)) / (cosAlt * cosd(latDeg));
    azDeg = acosd(cosAz);
    if (sind(haDeg) > 0) azDeg = 360 - azDeg;
  }
  return {
    altitude: altDeg,
    azimuth: wrap360(azDeg),
    hourAngleDeg: haDeg,
  };
}

/** 黄赤交角近似（度） */
export function meanObliquity(jd) {
  const T = julianCenturies(jd);
  return 23.439291 - 0.0130042 * T - 1.64e-7 * T * T + 5.04e-7 * T * T * T;
}

export function eclipticToEquatorial(lonDeg, latDeg, jd) {
  const eps = meanObliquity(jd);
  const sinDec = sind(latDeg) * cosd(eps) + cosd(latDeg) * sind(eps) * sind(lonDeg);
  const dec = asind(sinDec);
  const y = sind(lonDeg) * cosd(eps) - tand(latDeg) * sind(eps);
  const x = cosd(lonDeg);
  const ra = wrap360(atan2d(y, x));
  return { raDeg: ra, raHours: ra / 15, decDeg: dec };
}

/**
 * 太阳几何黄经与距离的低精度近似（Meeus 第 25 章简化）。
 * 精度约 0.01°，足以驱动暮光窗口与可视化。
 */
export function solarEcliptic(jd) {
  const n = jd - J2000;
  const L = wrap360(280.46 + 0.9856474 * n);
  const g = wrap360(357.528 + 0.9856003 * n);
  const lambda = wrap360(L + 1.915 * sind(g) + 0.02 * sind(2 * g));
  const R = 1.00014 - 0.01671 * cosd(g) - 0.00014 * cosd(2 * g);
  return { meanLongitude: L, meanAnomaly: g, longitude: lambda, radiusAU: R, latitude: 0 };
}

export function solarEquatorial(jd) {
  const ecl = solarEcliptic(jd);
  const eq = eclipticToEquatorial(ecl.longitude, 0, jd);
  return { ...eq, eclipticLongitude: ecl.longitude, radiusAU: ecl.radiusAU };
}

/**
 * 月球低精度黄道坐标（Meeus 第 47 章主项截断）。
 * 黄经误差通常小于约 0.3°，用于月相、高度与银河干扰估计。
 */
export function lunarEcliptic(jd) {
  const T = julianCenturies(jd);
  const Lp = wrap360(218.3164477 + 481267.88123421 * T);
  const D = wrap360(297.8501921 + 445267.1114034 * T);
  const M = wrap360(357.5291092 + 35999.0502909 * T);
  const Mp = wrap360(134.9633964 + 477198.8675055 * T);
  const F = wrap360(93.272095 + 483202.0175233 * T);

  const lon =
    Lp +
    6.289 * sind(Mp) +
    1.274 * sind(2 * D - Mp) +
    0.658 * sind(2 * D) +
    0.214 * sind(2 * Mp) -
    0.186 * sind(M) -
    0.114 * sind(2 * F) +
    0.059 * sind(2 * D - 2 * Mp) +
    0.057 * sind(2 * D - M - Mp) +
    0.053 * sind(2 * D + Mp) +
    0.046 * sind(2 * D - M) -
    0.041 * sind(M - Mp) -
    0.035 * sind(D) -
    0.031 * sind(M + Mp);

  const lat =
    5.128 * sind(F) +
    0.281 * sind(Mp + F) +
    0.278 * sind(Mp - F) +
    0.173 * sind(2 * D - F) +
    0.055 * sind(2 * D - Mp + F) +
    0.046 * sind(2 * D - Mp - F) +
    0.033 * sind(2 * D + F) +
    0.017 * sind(2 * Mp + F);

  const distKm =
    385000.56 -
    20905.355 * cosd(Mp) -
    3699.111 * cosd(2 * D - Mp) -
    2955.968 * cosd(2 * D) -
    569.925 * cosd(2 * Mp);

  return {
    longitude: wrap360(lon),
    latitude: lat,
    distanceKm: distKm,
    meanLongitude: Lp,
    elongation: D,
    meanAnomaly: Mp,
  };
}

export function lunarEquatorial(jd) {
  const ecl = lunarEcliptic(jd);
  const eq = eclipticToEquatorial(ecl.longitude, ecl.latitude, jd);
  return { ...eq, ...ecl };
}

/**
 * 月相：照明比例 0–1，相位角，以及中文月相名。
 * 照明比例 k ≈ (1 − cos i) / 2，i 为相位角。
 */
export function moonPhase(jd) {
  const sun = solarEcliptic(jd);
  const moon = lunarEcliptic(jd);
  const dLon = wrap180(moon.longitude - sun.longitude);
  const i = acosd(cosd(moon.latitude) * cosd(dLon));
  const illumination = (1 - cosd(i)) / 2;
  const age = wrap360(dLon); // 0 新月 → 180 满月
  const waxing = dLon >= 0;
  return {
    illumination,
    illuminationPercent: illumination * 100,
    phaseAngleDeg: i,
    elongationDeg: dLon,
    ageDeg: age,
    waxing,
    nameZh: moonPhaseName(illumination, waxing, Math.abs(dLon)),
    nameEn: moonPhaseNameEn(illumination, waxing, Math.abs(dLon)),
  };
}

export function moonPhaseName(illumination, waxing, absElongation) {
  if (illumination < 0.03 || absElongation < 12) return "新月";
  if (illumination > 0.97 || absElongation > 168) return "满月";
  if (Math.abs(illumination - 0.5) < 0.06) return waxing ? "上弦月" : "下弦月";
  if (illumination < 0.5) return waxing ? "娥眉月" : "残月";
  return waxing ? "盈凸月" : "亏凸月";
}

function moonPhaseNameEn(illumination, waxing, absElongation) {
  if (illumination < 0.03 || absElongation < 12) return "New Moon";
  if (illumination > 0.97 || absElongation > 168) return "Full Moon";
  if (Math.abs(illumination - 0.5) < 0.06) return waxing ? "First Quarter" : "Last Quarter";
  if (illumination < 0.5) return waxing ? "Waxing Crescent" : "Waning Crescent";
  return waxing ? "Waxing Gibbous" : "Waning Gibbous";
}

export function bodyHorizontal(eq, jd, latDeg, lonDeg) {
  const lst = localSiderealTime(jd, lonDeg);
  return equatorialToHorizontal(eq.raHours, eq.decDeg, latDeg, lst);
}

export function sunHorizontal(jd, latDeg, lonDeg) {
  return bodyHorizontal(solarEquatorial(jd), jd, latDeg, lonDeg);
}

export function moonHorizontal(jd, latDeg, lonDeg) {
  return bodyHorizontal(lunarEquatorial(jd), jd, latDeg, lonDeg);
}

export function galacticCenterHorizontal(jd, latDeg, lonDeg) {
  const lst = localSiderealTime(jd, lonDeg);
  return equatorialToHorizontal(
    GALACTIC_CENTER.raHours,
    GALACTIC_CENTER.decDeg,
    latDeg,
    lst
  );
}

/**
 * 银道坐标 → 赤道坐标（J2000 北极约定）。
 * l, b 单位度。
 */
export function galacticToEquatorial(lDeg, bDeg) {
  const raNGP = 192.85948;
  const decNGP = 27.12825;
  const lNCP = 122.93192;
  const sinDec =
    sind(bDeg) * sind(decNGP) + cosd(bDeg) * cosd(decNGP) * cosd(lNCP - lDeg);
  const dec = asind(sinDec);
  const y = cosd(bDeg) * sind(lNCP - lDeg);
  const x =
    sind(bDeg) * cosd(decNGP) - cosd(bDeg) * sind(decNGP) * cosd(lNCP - lDeg);
  const ra = wrap360(raNGP + atan2d(y, x));
  return { raDeg: ra, raHours: ra / 15, decDeg: dec };
}

/** 采样银道面，用于绘制银河带。 */
export function milkyWayBandSamples(stepDeg = 4) {
  const samples = [];
  for (let l = 0; l < 360; l += stepDeg) {
    const coreBoost = Math.exp(-0.5 * (wrap180(l) / 38) ** 2);
    samples.push({
      l,
      center: galacticToEquatorial(l, 0),
      innerPos: galacticToEquatorial(l, 6),
      innerNeg: galacticToEquatorial(l, -6),
      outerPos: galacticToEquatorial(l, 14),
      outerNeg: galacticToEquatorial(l, -14),
      brightness: 0.28 + 0.72 * coreBoost,
    });
  }
  return samples;
}

function interpolateCrossing(t0, a0, t1, a1, target) {
  if (a1 === a0) return t0;
  const f = (target - a0) / (a1 - a0);
  return t0 + (t1 - t0) * clamp(f, 0, 1);
}

function minutesToClock(totalMinutes) {
  if (totalMinutes == null || Number.isNaN(totalMinutes)) return null;
  let m = totalMinutes;
  let dayOffset = 0;
  while (m < 0) {
    m += 1440;
    dayOffset -= 1;
  }
  while (m >= 1440) {
    m -= 1440;
    dayOffset += 1;
  }
  const hour = Math.floor(m / 60);
  const minute = m - hour * 60;
  return {
    minutes: totalMinutes,
    dayOffset,
    hour,
    minute,
    clock: formatClock(hour, minute),
    label: `${dayOffset === 0 ? "" : dayOffset > 0 ? "次日 " : "前日 "}${formatClock(hour, Math.round(minute))}`,
  };
}

/**
 * 扫描地方日 0:00–24:00（并向两侧扩展），求太阳高度穿越给定阈值的时刻。
 * 返回地方时分钟数（可超出 0–1440）。
 */
export function scanAltitudeCrossings({
  year,
  month,
  day,
  utcOffsetHours,
  latDeg,
  lonDeg,
  body = "sun",
  startMinute = -180,
  endMinute = 1620,
  stepMinute = 2,
}) {
  const samples = [];
  for (let m = startMinute; m <= endMinute; m += stepMinute) {
    const jd = localMinuteToJd(year, month, day, m, utcOffsetHours);
    const hz =
      body === "moon"
        ? moonHorizontal(jd, latDeg, lonDeg)
        : sunHorizontal(jd, latDeg, lonDeg);
    samples.push({ minute: m, altitude: hz.altitude, azimuth: hz.azimuth, jd });
  }
  return samples;
}

export function localMinuteToJd(year, month, day, minuteOfDay, utcOffsetHours) {
  let m = minuteOfDay;
  let Y = year;
  let M = month;
  let D = day;
  while (m < 0) {
    m += 1440;
    const prev = addCalendarDays(Y, M, D, -1);
    Y = prev.year;
    M = prev.month;
    D = prev.day;
  }
  while (m >= 1440) {
    m -= 1440;
    const next = addCalendarDays(Y, M, D, 1);
    Y = next.year;
    M = next.month;
    D = next.day;
  }
  const hour = Math.floor(m / 60);
  const minute = m - hour * 60;
  return julianDateFromLocal(Y, M, D, hour, minute, utcOffsetHours);
}

function findCrossings(samples, target, direction) {
  const hits = [];
  for (let i = 1; i < samples.length; i++) {
    const a0 = samples[i - 1].altitude;
    const a1 = samples[i].altitude;
    const rising = a0 < target && a1 >= target;
    const setting = a0 > target && a1 <= target;
    if ((direction === "rise" && rising) || (direction === "set" && setting) || (direction === "any" && (rising || setting))) {
      hits.push({
        minute: interpolateCrossing(samples[i - 1].minute, a0, samples[i].minute, a1, target),
        direction: rising ? "rise" : "set",
        altitude: target,
      });
    }
  }
  return hits;
}

function pickNearest(hits, aroundMinute, prefer) {
  if (!hits.length) return null;
  const filtered = prefer ? hits.filter((h) => h.direction === prefer) : hits;
  const pool = filtered.length ? filtered : hits;
  return pool.reduce((best, cur) =>
    Math.abs(cur.minute - aroundMinute) < Math.abs(best.minute - aroundMinute) ? cur : best
  );
}

/**
 * 暮光与黑夜窗口。
 * 民用 −6°、航海 −12°、天文 −18°。完全黑夜：太阳低于 −18°。
 */
export function twilightWindows({ year, month, day, utcOffsetHours, latDeg, lonDeg }) {
  const samples = scanAltitudeCrossings({
    year,
    month,
    day,
    utcOffsetHours,
    latDeg,
    lonDeg,
    body: "sun",
    startMinute: -240,
    endMinute: 1680,
    stepMinute: 2,
  });

  const sunrise = pickNearest(findCrossings(samples, -0.833, "rise"), 360, "rise");
  const sunset = pickNearest(findCrossings(samples, -0.833, "set"), 1080, "set");
  const civilDawn = pickNearest(findCrossings(samples, -6, "rise"), 330, "rise");
  const civilDusk = pickNearest(findCrossings(samples, -6, "set"), 1110, "set");
  const nauticalDawn = pickNearest(findCrossings(samples, -12, "rise"), 300, "rise");
  const nauticalDusk = pickNearest(findCrossings(samples, -12, "set"), 1140, "set");
  const astroDawn = pickNearest(findCrossings(samples, -18, "rise"), 270, "rise");
  const astroDusk = pickNearest(findCrossings(samples, -18, "set"), 1170, "set");

  const moonSamples = scanAltitudeCrossings({
    year,
    month,
    day,
    utcOffsetHours,
    latDeg,
    lonDeg,
    body: "moon",
    startMinute: -240,
    endMinute: 1680,
    stepMinute: 4,
  });
  const moonrise = pickNearest(findCrossings(moonSamples, 0.125, "rise"), 720, "rise");
  const moonset = pickNearest(findCrossings(moonSamples, 0.125, "set"), 720, "set");

  const noonJd = julianDateFromLocal(year, month, day, 12, 0, utcOffsetHours);
  const midnightJd = julianDateFromLocal(year, month, day, 0, 0, utcOffsetHours);
  const sunNoon = sunHorizontal(noonJd, latDeg, lonDeg);
  const sunMidnight = sunHorizontal(midnightJd, latDeg, lonDeg);

  const nightStart = astroDusk ? astroDusk.minute : nauticalDusk ? nauticalDusk.minute : sunset ? sunset.minute : null;
  let nightEnd = astroDawn ? astroDawn.minute : nauticalDawn ? nauticalDawn.minute : sunrise ? sunrise.minute : null;
  if (nightStart != null && nightEnd != null && nightEnd < nightStart) nightEnd += 1440;

  const polarDay = samples.every((s) => s.minute >= 0 && s.minute <= 1440 ? s.altitude > -0.833 : true) && sunMidnight.altitude > -0.833;
  const polarNight = samples.filter((s) => s.minute >= 0 && s.minute <= 1440).every((s) => s.altitude < -0.833);

  return {
    sunrise: sunrise ? minutesToClock(sunrise.minute) : null,
    sunset: sunset ? minutesToClock(sunset.minute) : null,
    civilDawn: civilDawn ? minutesToClock(civilDawn.minute) : null,
    civilDusk: civilDusk ? minutesToClock(civilDusk.minute) : null,
    nauticalDawn: nauticalDawn ? minutesToClock(nauticalDawn.minute) : null,
    nauticalDusk: nauticalDusk ? minutesToClock(nauticalDusk.minute) : null,
    astroDawn: astroDawn ? minutesToClock(astroDawn.minute) : null,
    astroDusk: astroDusk ? minutesToClock(astroDusk.minute) : null,
    moonrise: moonrise ? minutesToClock(moonrise.minute) : null,
    moonset: moonset ? minutesToClock(moonset.minute) : null,
    nightWindow:
      nightStart != null && nightEnd != null
        ? {
            start: minutesToClock(nightStart),
            end: minutesToClock(nightEnd),
            durationHours: (nightEnd - nightStart) / 60,
          }
        : null,
    sunNoonAltitude: sunNoon.altitude,
    sunMidnightAltitude: sunMidnight.altitude,
    polarDay,
    polarNight,
    samples,
  };
}

/**
 * 银河 / 银心可见性近似。
 * 条件：太阳低于 −18°（完全黑夜），银心高度足够，月亮干扰可接受。
 */
export function milkyWayVisibility({
  year,
  month,
  day,
  utcOffsetHours,
  latDeg,
  lonDeg,
  minCoreAlt = 8,
}) {
  const twilight = twilightWindows({ year, month, day, utcOffsetHours, latDeg, lonDeg });
  const start = twilight.nightWindow ? twilight.nightWindow.start.minutes : 18 * 60;
  let end = twilight.nightWindow ? twilight.nightWindow.end.minutes : 30 * 60;
  if (end < start) end += 1440;

  const windows = [];
  let current = null;
  let best = { score: -1, minute: null, coreAlt: -90, moonIllum: 0, moonAlt: -90 };

  for (let m = start; m <= end; m += 5) {
    const jd = localMinuteToJd(year, month, day, m, utcOffsetHours);
    const sun = sunHorizontal(jd, latDeg, lonDeg);
    const moonHz = moonHorizontal(jd, latDeg, lonDeg);
    const phase = moonPhase(jd);
    const core = galacticCenterHorizontal(jd, latDeg, lonDeg);
    const dark = sun.altitude <= -18;
    const moonUp = moonHz.altitude > 0;
    const moonPenalty = moonUp ? phase.illumination * clamp((moonHz.altitude + 5) / 50, 0, 1) : 0;
    const coreScore = clamp((core.altitude - minCoreAlt) / 40, 0, 1);
    const score = dark ? coreScore * (1 - 0.75 * moonPenalty) : 0;
    const visible = dark && core.altitude >= minCoreAlt && moonPenalty < 0.72;

    if (score > best.score) {
      best = {
        score,
        minute: m,
        coreAlt: core.altitude,
        moonIllum: phase.illumination,
        moonAlt: moonHz.altitude,
        sunAlt: sun.altitude,
      };
    }

    if (visible) {
      if (!current) current = { start: m, end: m, peakScore: score, peakMinute: m };
      else {
        current.end = m;
        if (score > current.peakScore) {
          current.peakScore = score;
          current.peakMinute = m;
        }
      }
    } else if (current) {
      windows.push(current);
      current = null;
    }
  }
  if (current) windows.push(current);

  const jdNowHint = localMinuteToJd(year, month, day, 22 * 60, utcOffsetHours);
  const phaseTonight = moonPhase(jdNowHint);

  let quality = "不可见";
  if (best.score > 0.72) quality = "优良";
  else if (best.score > 0.45) quality = "尚可";
  else if (best.score > 0.18) quality = "较差";
  else if (best.coreAlt > 0) quality = "银心在地平上但条件不足";

  return {
    quality,
    best: {
      ...best,
      clock: best.minute != null ? minutesToClock(best.minute) : null,
    },
    windows: windows.map((w) => ({
      start: minutesToClock(w.start),
      end: minutesToClock(w.end),
      peak: minutesToClock(w.peakMinute),
      peakScore: w.peakScore,
      durationHours: (w.end - w.start) / 60,
    })),
    moon: phaseTonight,
    note: "银心采用 17h45m, −29° 的固定赤道坐标；可见窗口综合完全黑夜、银心高度与月光干扰，属于规划用近似。",
  };
}

export function skySnapshot({
  year,
  month,
  day,
  hour,
  minute,
  utcOffsetHours,
  latDeg,
  lonDeg,
}) {
  const jd = julianDateFromLocal(year, month, day, hour, minute, utcOffsetHours);
  const lst = localSiderealTime(jd, lonDeg);
  const gmst = greenwichMeanSiderealTime(jd);
  const sunEq = solarEquatorial(jd);
  const moonEq = lunarEquatorial(jd);
  const sunHz = equatorialToHorizontal(sunEq.raHours, sunEq.decDeg, latDeg, lst);
  const moonHz = equatorialToHorizontal(moonEq.raHours, moonEq.decDeg, latDeg, lst);
  const coreHz = equatorialToHorizontal(
    GALACTIC_CENTER.raHours,
    GALACTIC_CENTER.decDeg,
    latDeg,
    lst
  );
  const phase = moonPhase(jd);
  return {
    jd,
    gmstHours: gmst,
    lstHours: lst,
    sun: { ...sunEq, ...sunHz },
    moon: { ...moonEq, ...moonHz, phase },
    galacticCenter: { ...GALACTIC_CENTER, ...coreHz },
  };
}

export const LOCATION_PRESETS = Object.freeze([
  { id: "beijing", name: "北京", lat: 39.9042, lon: 116.4074, utcOffset: 8 },
  { id: "shanghai", name: "上海", lat: 31.2304, lon: 121.4737, utcOffset: 8 },
  { id: "chengdu", name: "成都", lat: 30.5728, lon: 104.0668, utcOffset: 8 },
  { id: "lasa", name: "拉萨", lat: 29.652, lon: 91.1721, utcOffset: 8 },
  { id: "lijiang", name: "丽江", lat: 26.8721, lon: 100.2299, utcOffset: 8 },
  { id: "mohe", name: "漠河", lat: 52.9721, lon: 122.5386, utcOffset: 8 },
  { id: "tokyo", name: "东京", lat: 35.6762, lon: 139.6503, utcOffset: 9 },
  { id: "greenwich", name: "格林尼治", lat: 51.4769, lon: 0.0005, utcOffset: 0 },
]);

export function spectralColor(spect) {
  const c = (spect || "A").trim().charAt(0).toUpperCase();
  switch (c) {
    case "O":
      return "#9bb0ff";
    case "B":
      return "#aabfff";
    case "A":
      return "#cad7ff";
    case "F":
      return "#f8f7ff";
    case "G":
      return "#fff4ea";
    case "K":
      return "#ffd2a1";
    case "M":
      return "#ffcc6f";
    default:
      return "#e8eefc";
  }
}
