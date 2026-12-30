/**
 * 天文摄影参数计算器。
 * 500 法则与 NPF 法则均为经验近似，实际锐度还取决于视宁度、对焦、跟踪与后期。
 */

export const SENSOR_PRESETS = Object.freeze({
  ff: { id: "ff", nameZh: "全画幅 Full Frame", crop: 1, pixelPitchUm: 5.94 },
  apsc: { id: "apsc", nameZh: "APS-C", crop: 1.5, pixelPitchUm: 3.9 },
  m43: { id: "m43", nameZh: "M4/3", crop: 2, pixelPitchUm: 3.3 },
  phone: { id: "phone", nameZh: "手机等效", crop: 6.0, pixelPitchUm: 1.4 },
});

export function cropFactorFromSensor(sensorId) {
  return SENSOR_PRESETS[sensorId]?.crop ?? 1;
}

export function pixelPitchFromSensor(sensorId) {
  return SENSOR_PRESETS[sensorId]?.pixelPitchUm ?? 5.94;
}

/**
 * 500 法则：最长曝光秒 ≈ 500 / (焦距 × 裁切系数)
 * 用于避免赤道附近恒星拖线的粗略上限。
 */
export function ruleOf500(focalMm, cropFactor) {
  if (!(focalMm > 0) || !(cropFactor > 0)) {
    throw new Error("焦距与裁切系数必须为正数");
  }
  return 500 / (focalMm * cropFactor);
}

/**
 * NPF 简化式（Michaud）：
 * t ≈ (16.9 × 光圈 + 0.1 × 焦距 + 13.7 × 像元尺寸μm) / 焦距
 * 未乘赤纬余弦，给出偏保守的全天通用上限。
 */
export function npfSeconds({ aperture, focalMm, pixelPitchUm }) {
  if (!(aperture > 0) || !(focalMm > 0) || !(pixelPitchUm > 0)) {
    throw new Error("光圈、焦距与像元尺寸必须为正数");
  }
  return (16.9 * aperture + 0.1 * focalMm + 13.7 * pixelPitchUm) / focalMm;
}

/** 考虑目标赤纬后的 NPF：高赤纬周日运动更慢，允许更长曝光。 */
export function npfSecondsWithDec({ aperture, focalMm, pixelPitchUm, decDeg = 0 }) {
  const base = npfSeconds({ aperture, focalMm, pixelPitchUm });
  const cosDec = Math.cos((decDeg * Math.PI) / 180);
  const denom = Math.max(0.15, Math.abs(cosDec));
  return base / denom;
}

/** EV100 = log2(N² / t) */
export function ev100(aperture, seconds) {
  if (!(aperture > 0) || !(seconds > 0)) throw new Error("光圈与曝光时间必须为正数");
  return Math.log2((aperture * aperture) / seconds);
}

/** 将 EV100 换算到给定 ISO 的 EV。 */
export function evAtIso(ev100Value, iso) {
  if (!(iso > 0)) throw new Error("ISO 必须为正数");
  return ev100Value - Math.log2(iso / 100);
}

/**
 * 夜空亮度经验指引。
 * 银河摄影常见组合大约落在 EV100 −6 到 −8 附近（视光污染而定）。
 * 场景判断宜使用不少于约 15 秒的参考曝光，避免超广角短曝光把 EV 抬得过高。
 */
export function brightnessGuidance({ aperture, seconds, iso, moonIllumination = 0 }) {
  const ev = ev100(aperture, seconds);
  const evIso = evAtIso(ev, iso);
  // 相对 ISO 100 的集光量：ISO、曝光时间与光圈共同决定夜空记录能力。
  const gain = -evIso;
  let scene = "城市 / 严重光污染";
  let hint = "当前组合集光较少，更适合暮光、亮星或城市夜景。若要拍银河，请提高 ISO、延长曝光或使用更大光圈。";
  if (gain >= 3 && gain < 5) {
    scene = "郊区夜空";
    hint = "可拍摄亮星与部分星座，银河对比度通常有限。";
  } else if (gain >= 5 && gain < 7.5) {
    scene = "乡村 / 暗空银河";
    hint = "常见银河曝光区间。注意检查直方图，保留地面暗部。";
  } else if (gain >= 7.5) {
    scene = "极暗空或高感深空";
    hint = "集光能力很强，适合暗弱目标或叠加。注意星点是否因曝光过长而拖线。";
  }
  if (moonIllumination > 0.55) {
    hint += " 当前月光较强，银河与暗星云对比度会下降。";
  } else if (moonIllumination > 0.25) {
    hint += " 月光中等，前景可能被照亮，银河核心仍可尝试。";
  }
  return {
    ev100: ev,
    evIso,
    scene,
    hint,
    gain,
    suggestedIso:
      gain >= 7 ? 3200 : gain >= 5 ? 1600 : gain >= 3 ? 800 : 400,
  };
}

/**
 * 星轨规划。
 * 地球相对恒星约 15.041°/小时。
 */
export function starTrailPlan({
  durationHours,
  exposureSeconds,
  intervalSeconds = 1,
  declinationDeg = 0,
}) {
  if (!(durationHours > 0) || !(exposureSeconds > 0) || intervalSeconds < 0) {
    throw new Error("星轨时长与单张曝光必须为正，间隔不能为负");
  }
  const siderealDegPerHour = 15.041;
  const arcDeg = siderealDegPerHour * durationHours * Math.cos((declinationDeg * Math.PI) / 180);
  const cycle = exposureSeconds + intervalSeconds;
  const totalSeconds = durationHours * 3600;
  const shotCount = Math.max(1, Math.floor(totalSeconds / cycle));
  const polarArcDeg = siderealDegPerHour * durationHours;
  return {
    arcDeg,
    polarArcDeg,
    shotCount,
    totalSeconds,
    cycleSeconds: cycle,
    coverageSeconds: shotCount * cycle,
    note: "弧长按目标赤纬的周日运动估算；靠近北天极的星轨更短、更圆。",
  };
}

export function photographyAdvice({
  focalMm,
  cropFactor,
  aperture,
  iso,
  pixelPitchUm,
  moonIllumination = 0,
  decDeg = 0,
}) {
  const t500 = ruleOf500(focalMm, cropFactor);
  const tNpf = npfSeconds({ aperture, focalMm, pixelPitchUm });
  const tNpfDec = npfSecondsWithDec({ aperture, focalMm, pixelPitchUm, decDeg });
  const recommended = Math.min(t500, tNpf);
  const brightness = brightnessGuidance({
    aperture,
    seconds: Math.max(recommended, 15),
    iso,
    moonIllumination,
  });
  return {
    rule500Seconds: t500,
    npfSeconds: tNpf,
    npfDecSeconds: tNpfDec,
    recommendedSeconds: recommended,
    equivalentFocalMm: focalMm * cropFactor,
    brightness,
    summaryZh: `建议点状星曝光不超过约 ${recommended.toFixed(1)} 秒（取 500 法则与 NPF 的较严值）。`,
  };
}
