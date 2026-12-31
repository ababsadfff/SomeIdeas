/** 词元嵌入查找与正弦位置编码。 */

export function sinusoidalTable(maxSeq, dModel) {
  const table = new Float64Array(maxSeq * dModel);
  for (let pos = 0; pos < maxSeq; pos += 1) {
    for (let i = 0; i < dModel; i += 1) {
      const even = i % 2 === 0;
      const pair = Math.floor(i / 2);
      const denom = 10000 ** ((2 * pair) / dModel);
      const angle = pos / denom;
      table[pos * dModel + i] = even ? Math.sin(angle) : Math.cos(angle);
    }
  }
  return table;
}

export function lookupEmbedding(table, vocabSize, dModel, tokenId) {
  if (tokenId < 0 || tokenId >= vocabSize) {
    throw new Error("词元编号超出词表范围");
  }
  const out = new Float64Array(dModel);
  const off = tokenId * dModel;
  for (let i = 0; i < dModel; i += 1) out[i] = table[off + i];
  return out;
}

export function addPositional(tokenVec, peTable, dModel, pos) {
  const out = new Float64Array(dModel);
  const off = pos * dModel;
  for (let i = 0; i < dModel; i += 1) out[i] = tokenVec[i] + peTable[off + i];
  return out;
}

export function embedSequence(tokenIds, embTable, peTable, vocabSize, dModel) {
  const T = tokenIds.length;
  const tokens = new Float64Array(T * dModel);
  const positions = new Float64Array(T * dModel);
  const combined = new Float64Array(T * dModel);
  for (let t = 0; t < T; t += 1) {
    const id = tokenIds[t];
    if (id < 0 || id >= vocabSize) throw new Error("词元编号超出词表范围");
    for (let i = 0; i < dModel; i += 1) {
      const tok = embTable[id * dModel + i];
      const pe = peTable[t * dModel + i];
      tokens[t * dModel + i] = tok;
      positions[t * dModel + i] = pe;
      combined[t * dModel + i] = tok + pe;
    }
  }
  return { tokens, positions, combined, length: T, dModel };
}
