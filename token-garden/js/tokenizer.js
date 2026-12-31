/**
 * 字符分词与 BPE 风格合并。
 * 中文按 Unicode 码位切分，英文同样从字符起步，便于逐步展示合并。
 */

export const SPECIAL_TOKENS = ["<pad>", "<bos>", "<eos>", "<unk>"];
export const PAD_ID = 0;
export const BOS_ID = 1;
export const EOS_ID = 2;
export const UNK_ID = 3;

const PAIR_SEP = "\u0001";

export function splitChars(text) {
  return Array.from(String(text ?? ""));
}

export function pairKey(left, right) {
  return `${left}${PAIR_SEP}${right}`;
}

export function splitPairKey(key) {
  const idx = key.indexOf(PAIR_SEP);
  return [key.slice(0, idx), key.slice(idx + 1)];
}

export function countPairs(tokens) {
  const counts = new Map();
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const key = pairKey(tokens[i], tokens[i + 1]);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function bestPair(counts) {
  let best = null;
  let bestCount = 0;
  for (const [key, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && (best === null || key < best))) {
      best = key;
      bestCount = count;
    }
  }
  if (!best || bestCount < 2) return null;
  const [left, right] = splitPairKey(best);
  return { left, right, merged: left + right, count: bestCount, key: best };
}

export function applyMerge(tokens, left, right, merged) {
  const out = [];
  for (let i = 0; i < tokens.length; ) {
    if (i < tokens.length - 1 && tokens[i] === left && tokens[i + 1] === right) {
      out.push(merged);
      i += 2;
    } else {
      out.push(tokens[i]);
      i += 1;
    }
  }
  return out;
}

export function trainBpe(text, numMerges = 8) {
  const source = String(text ?? "");
  let tokens = splitChars(source);
  const merges = [];
  const steps = [
    {
      index: 0,
      tokens: tokens.slice(),
      merge: null,
      pairCounts: serializeCounts(countPairs(tokens)),
    },
  ];

  const limit = Math.max(0, Math.floor(numMerges));
  for (let step = 1; step <= limit; step += 1) {
    const counts = countPairs(tokens);
    const chosen = bestPair(counts);
    if (!chosen) break;
    tokens = applyMerge(tokens, chosen.left, chosen.right, chosen.merged);
    const merge = {
      left: chosen.left,
      right: chosen.right,
      merged: chosen.merged,
      count: chosen.count,
      rank: merges.length,
    };
    merges.push(merge);
    steps.push({
      index: step,
      tokens: tokens.slice(),
      merge,
      pairCounts: serializeCounts(countPairs(tokens)),
    });
  }

  return {
    source,
    merges,
    steps,
    tokens: tokens.slice(),
    vocab: buildVocabFromMerges(source, merges),
  };
}

export function applyMerges(chars, merges) {
  let tokens = chars.slice();
  for (const merge of merges) {
    tokens = applyMerge(tokens, merge.left, merge.right, merge.merged);
  }
  return tokens;
}

export function buildVocabFromMerges(text, merges) {
  const tokens = [];
  const seen = new Set();
  for (const special of SPECIAL_TOKENS) {
    tokens.push(special);
    seen.add(special);
  }
  for (const ch of splitChars(text)) {
    if (!seen.has(ch)) {
      tokens.push(ch);
      seen.add(ch);
    }
  }
  for (const merge of merges) {
    if (!seen.has(merge.merged)) {
      tokens.push(merge.merged);
      seen.add(merge.merged);
    }
  }
  return createVocab(tokens);
}

export function buildCharVocab(texts) {
  const tokens = SPECIAL_TOKENS.slice();
  const seen = new Set(tokens);
  const chars = [];
  for (const text of texts) {
    for (const ch of splitChars(text)) {
      if (!seen.has(ch)) {
        seen.add(ch);
        chars.push(ch);
      }
    }
  }
  chars.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return createVocab(tokens.concat(chars));
}

export function createVocab(idToToken) {
  const tokenToId = new Map();
  for (let i = 0; i < idToToken.length; i += 1) tokenToId.set(idToToken[i], i);
  return {
    idToToken: idToToken.slice(),
    tokenToId,
    size: idToToken.length,
  };
}

export function encodeTokens(tokens, vocab) {
  const ids = [];
  for (const token of tokens) {
    ids.push(vocab.tokenToId.has(token) ? vocab.tokenToId.get(token) : UNK_ID);
  }
  return ids;
}

export function decodeIds(ids, vocab) {
  let out = "";
  for (const id of ids) {
    const token = vocab.idToToken[id];
    if (token == null) continue;
    if (token === "<pad>" || token === "<bos>" || token === "<eos>") continue;
    if (token === "<unk>") {
      out += "�";
      continue;
    }
    out += token;
  }
  return out;
}

export function tokenizeCharacters(text, vocab) {
  const tokens = splitChars(text);
  const ids = encodeTokens(tokens, vocab);
  return tokens.map((token, i) => ({ token, id: ids[i], index: i }));
}

export function tokenizeBpe(text, merges, vocab) {
  const tokens = applyMerges(splitChars(text), merges);
  const ids = encodeTokens(tokens, vocab);
  return tokens.map((token, i) => ({ token, id: ids[i], index: i }));
}

export function vocabToJSON(vocab) {
  return { idToToken: vocab.idToToken.slice() };
}

export function vocabFromJSON(data) {
  if (!data || !Array.isArray(data.idToToken) || data.idToToken.length < SPECIAL_TOKENS.length) {
    throw new Error("词表格式无效");
  }
  for (let i = 0; i < SPECIAL_TOKENS.length; i += 1) {
    if (data.idToToken[i] !== SPECIAL_TOKENS[i]) throw new Error("词表缺少特殊词元");
  }
  for (const token of data.idToToken) {
    if (typeof token !== "string" || token.length === 0) throw new Error("词表含有非法词元");
  }
  return createVocab(data.idToToken);
}

export function mergesToJSON(merges) {
  return merges.map((m) => ({
    left: m.left,
    right: m.right,
    merged: m.merged,
    count: m.count,
    rank: m.rank,
  }));
}

export function mergesFromJSON(data) {
  if (!Array.isArray(data)) throw new Error("合并规则必须是数组");
  return data.map((item, index) => {
    if (!item || typeof item.left !== "string" || typeof item.right !== "string") {
      throw new Error("合并规则字段无效");
    }
    const merged = typeof item.merged === "string" ? item.merged : item.left + item.right;
    if (merged !== item.left + item.right) throw new Error("合并结果与左右词元不一致");
    return {
      left: item.left,
      right: item.right,
      merged,
      count: Number.isFinite(item.count) ? item.count : 0,
      rank: Number.isInteger(item.rank) ? item.rank : index,
    };
  });
}

function serializeCounts(counts) {
  return [...counts.entries()]
    .map(([key, count]) => {
      const [left, right] = splitPairKey(key);
      return { left, right, count };
    })
    .sort((a, b) => b.count - a.count || pairKey(a.left, a.right).localeCompare(pairKey(b.left, b.right)));
}
