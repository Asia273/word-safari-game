// 题目生成器 - 5种题型 + 每日挑战
// 使用 mulberry32 + FNV hash 实现种子化随机
import { vocabulary, getWordsByCategory, getWordsByCategories, categoryNames } from "./vocabulary.js";
import { DAILY_LEVEL } from "./levels.js";

// ============ PRNG ============

function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRandom(seedText) {
  return mulberry32(hashString(seedText));
}

function numberBetween(random, min, max) {
  return Math.floor(random() * (max - min + 1)) + min;
}

function shuffle(items, random) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============ 题型生成器 ============

// 1. picToWord: 看图选词
function makePicToWordQuestion(categories, random, id) {
  const words = getWordsByCategories(categories);
  const correct = words[numberBetween(random, 0, words.length - 1)];
  
  // 从不同类别中取干扰项
  const allCats = Object.keys(vocabulary);
  const otherCats = allCats.filter((c) => !categories.includes(c));
  const distractorPool = getWordsByCategories(otherCats).filter((w) => w.en !== correct.en);
  const distractors = shuffle(distractorPool, random).slice(0, 2);
  
  const options = shuffle([correct, ...distractors], random).map((w) => w.en);
  
  return {
    id,
    type: "picToWord",
    emoji: correct.emoji,
    zhHint: correct.zh,
    options,
    answer: correct.en,
    hint: `这是"${correct.zh}"的英文`,
  };
}

// 2. missingLetter: 缺字母
function makeMissingLetterQuestion(categories, random, id) {
  const words = getWordsByCategories(categories).filter((w) => w.en.replace(/\s/g, "").length >= 3 && w.en.replace(/\s/g, "").length <= 7);
  if (words.length === 0) {
    // fallback to all words
    const all = Object.values(vocabulary).flat().filter((w) => w.en.replace(/\s/g, "").length >= 3 && w.en.replace(/\s/g, "").length <= 7);
    const word = all[numberBetween(random, 0, all.length - 1)];
    return buildMissingLetter(word, random, id);
  }
  const word = words[numberBetween(random, 0, words.length - 1)];
  return buildMissingLetter(word, random, id);
}

function buildMissingLetter(word, random, id) {
  const cleanWord = word.en.replace(/\s/g, "");
  if (cleanWord.length < 3) {
    // too short, fallback
    return makePicToWordQuestion(["animals"], random, id);
  }
  // hide a letter (not the first one, prefer middle)
  const hideIndex = numberBetween(random, 1, cleanWord.length - 1);
  const missingLetter = cleanWord[hideIndex];
  const display = cleanWord.substring(0, hideIndex) + "_" + cleanWord.substring(hideIndex + 1);
  
  // generate distractor letters
  const alphabet = "abcdefghijklmnopqrstuvwxyz".split("");
  const distractors = shuffle(alphabet.filter((l) => l !== missingLetter), random).slice(0, 2);
  const options = shuffle([missingLetter, ...distractors], random);
  
  return {
    id,
    type: "missingLetter",
    display,
    zhHint: word.zh,
    emoji: word.emoji,
    options,
    answer: missingLetter,
    hint: `想想"${word.zh}"怎么拼写`,
  };
}

// 3. scrambleWord: 打乱字母选拼写
function makeScrambleWordQuestion(categories, random, id) {
  const words = getWordsByCategories(categories).filter((w) => {
    const clean = w.en.replace(/\s/g, "");
    return clean.length >= 3 && clean.length <= 6;
  });
  if (words.length === 0) {
    const all = Object.values(vocabulary).flat().filter((w) => {
      const clean = w.en.replace(/\s/g, "");
      return clean.length >= 3 && clean.length <= 6;
    });
    const word = all[numberBetween(random, 0, all.length - 1)];
    return buildScrambleWord(word, random, id);
  }
  const word = words[numberBetween(random, 0, words.length - 1)];
  return buildScrambleWord(word, random, id);
}

function buildScrambleWord(word, random, id) {
  const correct = word.en.replace(/\s/g, "");
  const letters = correct.split("");
  let scrambled = shuffle(letters, random).join("");
  // ensure scrambled is different
  let tries = 0;
  while (scrambled === correct && tries < 5) {
    scrambled = shuffle(letters, random).join("");
    tries++;
  }
  
  // generate distractors (anagram-like)
  const distractors = [shuffle(letters, random).join(""), shuffle(letters, random).join("")];
  const options = shuffle([correct, ...distractors], random);
  
  return {
    id,
    type: "scrambleWord",
    scrambled,
    zhHint: word.zh,
    emoji: word.emoji,
    options,
    answer: correct,
    hint: `这是"${word.zh}"的英文`,
  };
}

// 4. categorySort: 单词分类
function makeCategorySortQuestion(categoryPairs, random, id) {
  const pair = categoryPairs[numberBetween(random, 0, categoryPairs.length - 1)];
  const [cat1, cat2] = pair;
  
  const words1 = shuffle(getWordsByCategory(cat1), random).slice(0, 3);
  const words2 = shuffle(getWordsByCategory(cat2), random).slice(0, 3);
  
  const allWords = shuffle([...words1, ...words2], random).map((w) => w.en);
  
  return {
    id,
    type: "categorySort",
    categories: [
      { name: cat1, label: categoryNames[cat1] || cat1, emoji: words1[0]?.emoji || "📦" },
      { name: cat2, label: categoryNames[cat2] || cat2, emoji: words2[0]?.emoji || "📦" },
    ],
    allWords,
    answer: {
      [cat1]: words1.map((w) => w.en),
      [cat2]: words2.map((w) => w.en),
    },
    hint: `把单词分到正确的类别里`,
  };
}

// 5. sentenceBuild: 组句子
const SENTENCE_TEMPLATES = [
  { words: ["I", "like", "cats"], translation: "我喜欢猫。", hint: "先说谁(I)，再说喜欢什么" },
  { words: ["I", "see", "a", "bird"], translation: "我看见一只鸟。", hint: "先说我(I)，再说看见什么" },
  { words: ["The", "sun", "is", "hot"], translation: "太阳很热。", hint: "The开头，说太阳很热" },
  { words: ["I", "can", "run"], translation: "我会跑。", hint: "先说我(I)，再说会什么" },
  { words: ["She", "has", "a", "hat"], translation: "她有一顶帽子。", hint: "先说她(She)，再说有什么" },
  { words: ["I", "like", "apples"], translation: "我喜欢苹果。", hint: "先说我(I)，再说喜欢什么" },
  { words: ["He", "is", "tall"], translation: "他很高。", hint: "先说他(He)，再说什么特征" },
  { words: ["I", "see", "a", "dog"], translation: "我看见一只狗。", hint: "先说我(I)，再说看见什么" },
  { words: ["The", "cat", "is", "big"], translation: "那只猫很大。", hint: "The开头，说猫很大" },
  { words: ["I", "can", "swim"], translation: "我会游泳。", hint: "先说我(I)，再说会什么" },
  { words: ["She", "has", "a", "cat"], translation: "她有一只猫。", hint: "先说她(She)，再说有什么" },
  { words: ["The", "dog", "can", "run"], translation: "那只狗会跑。", hint: "The开头，说狗会跑" },
  { words: ["I", "like", "bananas"], translation: "我喜欢香蕉。", hint: "先说我(I)，再说喜欢什么" },
  { words: ["He", "has", "a", "ball"], translation: "他有一个球。", hint: "先说他(He)，再说有什么" },
  { words: ["The", "bird", "can", "fly"], translation: "那只鸟会飞。", hint: "The开头，说鸟会飞" },
  { words: ["I", "see", "a", "fish"], translation: "我看见一条鱼。", hint: "先说我(I)，再说看见什么" },
  { words: ["She", "is", "happy"], translation: "她很快乐。", hint: "先说她(She)，再说什么心情" },
  { words: ["The", "sun", "is", "big"], translation: "太阳很大。", hint: "The开头，说太阳很大" },
  { words: ["I", "can", "sing"], translation: "我会唱歌。", hint: "先说我(I)，再说会什么" },
  { words: ["He", "has", "a", "dog"], translation: "他有一只狗。", hint: "先说他(He)，再说有什么" },
];

function makeSentenceBuildQuestion(random, id) {
  const template = SENTENCE_TEMPLATES[numberBetween(random, 0, SENTENCE_TEMPLATES.length - 1)];
  const shuffled = shuffle(template.words, random);
  
  return {
    id,
    type: "sentenceBuild",
    words: shuffled,
    answerOrder: template.words,
    translation: template.translation,
    hint: template.hint,
  };
}

// ============ 混合模式 ============

function makeMixedColorQuestion(categories, random, id) {
  // 交替使用 picToWord 和 missingLetter
  if (random() < 0.5) {
    return makePicToWordQuestion(categories, random, id);
  } else {
    return makeMissingLetterQuestion(categories, random, id);
  }
}

// ============ 分派器 ============

export function makeQuestionByMode(mode, random, id, extra = {}) {
  switch (mode) {
    case "picToWord":
      return makePicToWordQuestion(extra.categories || ["animals"], random, id);
    case "missingLetter":
      return makeMissingLetterQuestion(extra.categories || ["nature", "colors"], random, id);
    case "scrambleWord":
      return makeScrambleWordQuestion(extra.categories || ["food"], random, id);
    case "categorySort": {
      const pairs = extra.categoryPairs || [
        ["body", "actions"],
        ["animals", "food"],
        ["colors", "animals"],
        ["actions", "food"],
        ["colors", "clothes"],
        ["numbers", "animals"],
        ["school", "transport"],
        ["nature", "weather"],
        ["drinks", "food"],
        ["people", "family"],
      ];
      return makeCategorySortQuestion(pairs, random, id);
    }
    case "sentenceBuild":
      return makeSentenceBuildQuestion(random, id);
    case "mixedColor":
      return makeMixedColorQuestion(extra.categories || ["colors"], random, id);
    default:
      return makePicToWordQuestion(["animals"], random, id);
  }
}

// ============ 关卡题目生成 ============

export function generateLevelQuestions(level, count) {
  const random = Math.random;
  const questions = [];
  for (let i = 0; i < count; i++) {
    const q = makeQuestionByMode(
      level.generator.mode,
      random,
      `lvl${level.id}-q${i + 1}`,
      { categories: level.generator.categories || [], categoryPairs: level.generator.categoryPairs }
    );
    questions.push(q);
  }
  return questions;
}

// ============ 每日挑战 ============

export function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function generateDailyChallenge(dateKey) {
  if (!dateKey) dateKey = getTodayKey();
  const random = createRandom(`word-safari-daily-${dateKey}`);
  
  const modes = [
    { mode: "picToWord", extra: { categories: ["animals", "food", "colors"] } },
    { mode: "missingLetter", extra: { categories: ["nature", "body", "school"] } },
    { mode: "scrambleWord", extra: { categories: ["food", "clothes", "transport"] } },
    { mode: "categorySort", extra: {} },
    { mode: "sentenceBuild", extra: {} },
  ];
  
  const questions = modes.map((m, idx) =>
    makeQuestionByMode(m.mode, random, `daily-${dateKey}-${idx}`, m.extra)
  );
  
  return { level: { ...DAILY_LEVEL }, questions, dateKey };
}
