// Tier-3 local fallback engine: pure-JS extractive summarization.
// No network, no model, no API key — always available, in browser and Node.
// This guarantees the app (and the judges' demo) works with zero setup.

const STOP = new Set((
  "the a an and or but if then else of at by for with about into through after over " +
  "is are was were be been being have has had do does did will would shall should can could " +
  "i you he she it we they this that these those am an as from to in on not no yes so such " +
  "的 了 是 在 和 与 或 也 都 就 还 又 把 被 让 给 向 从 对 中 上 下 前 后 里 外 个 们 这 那 有 无 为 以 及 其"
).split(/\s+/));

export function splitSentences(text) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return [];
  // Handles Latin sentence punctuation and CJK punctuation.
  const parts = clean.match(/[^.!?。！？]+[.!?。！？]+["'”’)]*|[^.!?。！？]+$/g);
  return (parts || [clean]).map((s) => s.trim()).filter(Boolean);
}

export function tokenize(text) {
  const latin = String(text).toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) || [];
  const cjk = String(text).match(/[\u4e00-\u9fff]{2,}/g) || [];
  const CJK_STOP = new Set("的了是 在和与或也都就还又把被让给向从对中上下前后里外个们这那有无为以");
  const cjkBigrams = [];
  for (const run of cjk)
    for (let i = 0; i + 1 < run.length; i++) {
      const bg = run.slice(i, i + 2);
      if (!CJK_STOP.has(bg[0]) && !CJK_STOP.has(bg[1])) cjkBigrams.push(bg);
    }
  return [...latin, ...cjkBigrams].filter((w) => w.length > 1 && !STOP.has(w));
}

export function summarizeLocal(text, maxSentences = 3) {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return "";
  if (sentences.length <= maxSentences) return sentences.join(" ");
  const freq = new Map();
  for (const w of tokenize(text)) freq.set(w, (freq.get(w) || 0) + 1);
  const maxF = Math.max(...freq.values(), 1);
  const scored = sentences.map((s, idx) => {
    const words = tokenize(s);
    let score = words.reduce((acc, w) => acc + (freq.get(w) || 0) / maxF, 0) / Math.max(words.length, 1);
    score *= 1 + 0.15 / (idx + 1); // slight lead bias: early sentences matter
    if (s.length > 240) score *= 0.8; // penalize rambling sentences
    return { s, idx, score };
  });
  const top = scored.sort((a, b) => b.score - a.score).slice(0, maxSentences).sort((a, b) => a.idx - b.idx);
  return top.map((t) => t.s).join(" ");
}

export function keywordsLocal(text, n = 8) {
  const freq = new Map();
  for (const w of tokenize(text)) freq.set(w, (freq.get(w) || 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w);
}
