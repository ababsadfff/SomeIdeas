/**
 * 观测计划的本地保存、读取与 JSON 导入导出。
 * 不依赖网络；浏览器中使用 localStorage，测试可注入内存存储。
 */

export const PLAN_STORAGE_KEY = "starwatch-studio.plans.v1";
export const PLAN_VERSION = 1;

export function createEmptyPlan(overrides = {}) {
  return {
    version: PLAN_VERSION,
    id: overrides.id || `plan-${Date.now()}`,
    name: overrides.name || "未命名计划",
    savedAt: overrides.savedAt || new Date().toISOString(),
    location: {
      name: "北京",
      lat: 39.9042,
      lon: 116.4074,
      utcOffset: 8,
      ...(overrides.location || {}),
    },
    datetime: {
      date: "2026-12-30",
      time: "21:30",
      ...(overrides.datetime || {}),
    },
    photo: {
      focalMm: 24,
      sensor: "ff",
      crop: 1,
      aperture: 2.8,
      iso: 1600,
      pixelPitchUm: 5.94,
      trailHours: 2,
      trailExposure: 30,
      trailInterval: 1,
      ...(overrides.photo || {}),
    },
    layers: {
      constellations: true,
      constellationNames: true,
      starLabels: true,
      grid: true,
      cardinals: true,
      sunMoon: true,
      milkyWay: true,
      ...(overrides.layers || {}),
    },
    view: {
      rotationDeg: 0,
      dragMode: "rotate",
      ...(overrides.view || {}),
    },
    notes: overrides.notes || "",
  };
}

export function serializePlan(plan) {
  const normalized = createEmptyPlan(plan);
  return JSON.stringify(normalized, null, 2);
}

export function parsePlan(jsonText) {
  const data = typeof jsonText === "string" ? JSON.parse(jsonText) : jsonText;
  if (!data || typeof data !== "object") {
    throw new Error("计划 JSON 无效");
  }
  if (!data.location || typeof data.location.lat !== "number" || typeof data.location.lon !== "number") {
    throw new Error("计划缺少有效的地点坐标");
  }
  if (!data.datetime || !data.datetime.date || !data.datetime.time) {
    throw new Error("计划缺少日期或时间");
  }
  return createEmptyPlan({
    ...data,
    location: data.location,
    datetime: data.datetime,
    photo: data.photo,
    layers: data.layers,
    view: data.view,
  });
}

export function serializePlanBundle(plans) {
  return JSON.stringify(
    {
      version: PLAN_VERSION,
      exportedAt: new Date().toISOString(),
      plans: plans.map((p) => parsePlan(p)),
    },
    null,
    2
  );
}

export function parsePlanBundle(jsonText) {
  const data = typeof jsonText === "string" ? JSON.parse(jsonText) : jsonText;
  if (Array.isArray(data)) return data.map((p) => parsePlan(p));
  if (data && Array.isArray(data.plans)) return data.plans.map((p) => parsePlan(p));
  return [parsePlan(data)];
}

export function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

export function loadPlans(storage) {
  const raw = storage.getItem(PLAN_STORAGE_KEY);
  if (!raw) return [];
  try {
    return parsePlanBundle(raw);
  } catch {
    return [];
  }
}

export function savePlans(storage, plans) {
  storage.setItem(PLAN_STORAGE_KEY, serializePlanBundle(plans));
  return plans;
}

export function upsertPlan(storage, plan) {
  const plans = loadPlans(storage);
  const next = parsePlan(plan);
  const idx = plans.findIndex((p) => p.id === next.id);
  if (idx >= 0) plans[idx] = next;
  else plans.unshift(next);
  savePlans(storage, plans);
  return plans;
}

export function deletePlan(storage, id) {
  const plans = loadPlans(storage).filter((p) => p.id !== id);
  savePlans(storage, plans);
  return plans;
}
