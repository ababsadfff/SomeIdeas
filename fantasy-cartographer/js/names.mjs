import { createRng } from './rng.mjs';

export const LANDMARK_TYPES = {
  castle: { id: 'castle', label: '城堡', suffixes: ['堡', '城', '关', '塞', '垒'] },
  ruins: { id: 'ruins', label: '遗迹', suffixes: ['墟', '冢', '殿', '坛', '祠'] },
  harbor: { id: 'harbor', label: '港口', suffixes: ['港', '津', '渡', '湾', '浦'] },
  tower: { id: 'tower', label: '魔法塔', suffixes: ['塔', '阁', '观', '台', '阙'] },
  village: { id: 'village', label: '村落', suffixes: ['村', '庄', '寨', '屯', '里'] },
  lighthouse: { id: 'lighthouse', label: '灯塔', suffixes: ['灯', '岬', '矶', '礁', '望'] },
};

const PREFIXES = [
  '苍', '玄', '青', '赤', '白', '墨', '云', '霜', '雾', '星',
  '月', '龙', '凤', '灵', '古', '幽', '寒', '炎', '碧', '金',
  '银', '翠', '岚', '夜', '晨', '暮', '风', '雪', '雷', '虹',
];

const MIDDLES = [
  '风', '岚', '影', '泉', '谷', '岭', '川', '原', '林', '海',
  '渊', '峰', '崖', '泽', '野', '汀', '洲', '峡', '坞', '陵',
  '溪', '岩', '沙', '潮', '辉', '歌', '梦', '羽', '晶', '珀',
];

const REALM_SUFFIXES = ['王国', '领地', '荒原', '群岛', '海疆', '秘境', '边境', '高原'];

const TITLE_HEADS = [
  '中洲', '西境', '北荒', '南海', '东陵', '云中', '雾隐', '星落',
  '龙脊', '月影', '霜原', '古渡', '苍穹', '碧波', '赤岩', '玄谷',
];

const TITLE_TAILS = [
  '舆图', '手卷', '海图', '山河志', '行旅图', '秘境图', '王国图', '航路图',
];

function isChineseChar(ch) {
  const code = ch.codePointAt(0);
  return code >= 0x4e00 && code <= 0x9fff;
}

export function containsChinese(text) {
  return [...String(text)].some(isChineseChar);
}

export function generatePlaceName(seedOrRng, type = 'village') {
  const rng = typeof seedOrRng === 'function' ? seedOrRng : createRng(seedOrRng);
  const spec = LANDMARK_TYPES[type] || LANDMARK_TYPES.village;
  const pattern = rng.int(4);
  const a = rng.pick(PREFIXES);
  const b = rng.pick(MIDDLES);
  const c = rng.pick(PREFIXES);
  const suffix = rng.pick(spec.suffixes);

  if (pattern === 0) return `${a}${b}${suffix}`;
  if (pattern === 1) return `${a}${c}${suffix}`;
  if (pattern === 2) return `${a}${b}${c}${suffix}`;
  return `${b}${a}${suffix}`;
}

export function generateRealmName(seedOrRng) {
  const rng = typeof seedOrRng === 'function' ? seedOrRng : createRng(seedOrRng);
  return `${rng.pick(PREFIXES)}${rng.pick(MIDDLES)}${rng.pick(REALM_SUFFIXES)}`;
}

export function generateMapTitle(seedOrRng) {
  const rng = typeof seedOrRng === 'function' ? seedOrRng : createRng(seedOrRng);
  return `${rng.pick(TITLE_HEADS)}${rng.pick(TITLE_TAILS)}`;
}

export function listLandmarkTypes() {
  return Object.values(LANDMARK_TYPES);
}
