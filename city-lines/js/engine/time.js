export function wrapHour(hour) {
  const h = Number(hour) % 24;
  return h < 0 ? h + 24 : h;
}

export function minutesToHour(minutes) {
  return wrapHour(minutes / 60);
}

export function formatClock(minutes) {
  const total = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function getDemandMultiplier(hour) {
  const h = wrapHour(hour);
  if (h >= 7 && h < 9) return 2.55;
  if (h >= 17 && h < 19) return 2.35;
  if (h >= 11.5 && h < 13.5) return 1.4;
  if (h >= 9 && h < 11.5) return 1.05;
  if (h >= 13.5 && h < 17) return 1.1;
  if (h >= 19 && h < 21.5) return 1.15;
  if (h < 6 || h >= 22.5) return 0.22;
  return 0.7;
}

export function isRushHour(hour) {
  const h = wrapHour(hour);
  return (h >= 7 && h < 9) || (h >= 17 && h < 19);
}

export function rushLabel(hour) {
  const h = wrapHour(hour);
  if (h >= 7 && h < 9) return "早高峰";
  if (h >= 17 && h < 19) return "晚高峰";
  if (h >= 11.5 && h < 13.5) return "午间出行";
  if (h < 6 || h >= 22.5) return "夜间低谷";
  return "平峰";
}

export function dayPeriod(hour) {
  const h = wrapHour(hour);
  if (h >= 5.5 && h < 8) return "dawn";
  if (h >= 8 && h < 17) return "day";
  if (h >= 17 && h < 19.5) return "dusk";
  return "night";
}
