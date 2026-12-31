import {
  SCHEMA_VERSION,
  PART_TYPES,
  MACHINE_KINDS,
  GEAR_TEETH,
  PULLEY_RADII,
  BOARD_W,
  BOARD_H,
} from './constants.js';

const MAX_PARTS = 240;

function isNum(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function isInt(n) {
  return Number.isInteger(n);
}

function fail(message) {
  return { ok: false, error: message, data: null };
}

function validatePart(part, ids) {
  if (!part || typeof part !== 'object') return '零件必须是对象';
  if (!isInt(part.id) || part.id < 1) return '零件 id 无效';
  if (ids.has(part.id)) return `重复的零件 id：${part.id}`;
  ids.add(part.id);
  if (!PART_TYPES.includes(part.type)) return `未知零件类型：${part.type}`;

  if (part.type === 'belt') {
    if (!isInt(part.a) || !isInt(part.b) || part.a === part.b) return '皮带端点无效';
    if (typeof part.crossed !== 'boolean') return '皮带交叉标记无效';
    return null;
  }
  if (part.type === 'rod') {
    if (!isInt(part.a) || !isInt(part.b) || part.a === part.b) return '连杆端点无效';
    if (typeof part.crossed !== 'boolean') return '连杆交叉标记无效';
    if (!isNum(part.length) || part.length <= 0) return '连杆长度无效';
    return null;
  }
  if (part.type === 'crank') {
    if (!isInt(part.mountId)) return '曲柄安装轴无效';
    if (!isNum(part.length) || part.length <= 0) return '曲柄长度无效';
    if (!isNum(part.x) || !isNum(part.y)) return '曲柄坐标无效';
    return null;
  }

  if (!isNum(part.x) || !isNum(part.y)) return '坐标无效';
  if (part.x < -40 || part.y < -40 || part.x > BOARD_W + 40 || part.y > BOARD_H + 40) {
    return '坐标超出花园范围';
  }

  if (part.layer != null && (!isInt(part.layer) || part.layer < 0 || part.layer > 3)) {
    return '零件层无效';
  }

  if (part.type === 'gear') {
    if (!GEAR_TEETH.includes(part.teeth)) return '齿轮齿数无效';
    return null;
  }
  if (part.type === 'pulley') {
    if (!PULLEY_RADII.includes(part.radius) && !(isNum(part.radius) && part.radius >= 20 && part.radius <= 80)) {
      return '滑轮半径无效';
    }
    return null;
  }
  if (part.type === 'drive') {
    if (!GEAR_TEETH.includes(part.teeth)) return '发条齿数无效';
    if (!isNum(part.rpm) || part.rpm <= 0 || part.rpm > 240) return '发条转速无效';
    if (part.dir !== 1 && part.dir !== -1) return '发条转向无效';
    return null;
  }
  if (part.type === 'machine') {
    if (!MACHINE_KINDS.includes(part.kind)) return '花园机械种类无效';
    if (!GEAR_TEETH.includes(part.teeth)) return '机械输入齿数无效';
    if (!isNum(part.targetRpm) || part.targetRpm <= 0) return '目标转速无效';
    if (part.targetDir !== 1 && part.targetDir !== -1) return '目标转向无效';
    return null;
  }
  return null;
}

export function validateSave(raw) {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return fail('存档必须是 JSON 对象');
  }
  if (raw.version !== SCHEMA_VERSION) return fail('存档版本不受支持');
  if (raw.mode !== 'sandbox' && raw.mode !== 'level') return fail('存档模式无效');
  if (raw.mode === 'level' && (typeof raw.levelId !== 'string' || !raw.levelId)) {
    return fail('关卡存档缺少 levelId');
  }
  if (!raw.world || typeof raw.world !== 'object') return fail('缺少 world');
  if (!Array.isArray(raw.world.parts)) return fail('world.parts 必须是数组');
  if (raw.world.parts.length > MAX_PARTS) return fail('零件数量过多');
  if (!isInt(raw.world.nextId) || raw.world.nextId < 1) return fail('nextId 无效');

  const ids = new Set();
  for (const part of raw.world.parts) {
    const err = validatePart(part, ids);
    if (err) return fail(err);
  }

  const byId = new Map(raw.world.parts.map((p) => [p.id, p]));
  for (const part of raw.world.parts) {
    if (part.type === 'belt') {
      const a = byId.get(part.a);
      const b = byId.get(part.b);
      if (!a || !b || a.type !== 'pulley' || b.type !== 'pulley') {
        return fail('皮带必须连接两个滑轮');
      }
    }
    if (part.type === 'rod') {
      const a = byId.get(part.a);
      const b = byId.get(part.b);
      if (!a || !b || a.type !== 'crank' || b.type !== 'crank') {
        return fail('连杆必须连接两个曲柄');
      }
    }
    if (part.type === 'crank') {
      const mount = byId.get(part.mountId);
      if (!mount || !['drive', 'gear', 'machine', 'pulley'].includes(mount.type)) {
        return fail('曲柄必须安装在旋转零件上');
      }
    }
  }

  const maxId = raw.world.parts.reduce((m, p) => Math.max(m, p.id), 0);
  if (raw.world.nextId <= maxId) return fail('nextId 必须大于现有零件 id');

  return {
    ok: true,
    error: null,
    data: {
      version: SCHEMA_VERSION,
      mode: raw.mode,
      levelId: raw.mode === 'level' ? raw.levelId : null,
      world: {
        nextId: raw.world.nextId,
        parts: raw.world.parts.map((p) => ({ ...p })),
      },
    },
  };
}

export function exportSave({ mode, levelId, world }) {
  const payload = {
    version: SCHEMA_VERSION,
    mode,
    levelId: mode === 'level' ? levelId : null,
    world: {
      nextId: world.nextId,
      parts: world.parts.map((p) => ({ ...p })),
    },
  };
  const checked = validateSave(payload);
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  return JSON.stringify(checked.data, null, 2);
}

export function importSave(text) {
  if (typeof text !== 'string' || !text.trim()) return fail('导入内容为空');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail('JSON 无法解析');
  }
  return validateSave(parsed);
}

export function validateProgress(raw) {
  if (!raw || typeof raw !== 'object') return fail('进度损坏');
  const completed = Array.isArray(raw.completed)
    ? raw.completed.filter((id) => typeof id === 'string')
    : [];
  const unlocked = Array.isArray(raw.unlocked)
    ? raw.unlocked.filter((id) => typeof id === 'string')
    : [];
  return {
    ok: true,
    error: null,
    data: {
      completed,
      unlocked,
      lastLevelId: typeof raw.lastLevelId === 'string' ? raw.lastLevelId : null,
      sandbox: raw.sandbox && typeof raw.sandbox === 'object' ? raw.sandbox : null,
      levels: raw.levels && typeof raw.levels === 'object' ? raw.levels : {},
    },
  };
}
