// 游戏进度管理 - localStorage 持久化
const STORAGE_KEY = "word-safari-progress";

const DEFAULT_PROGRESS = {
  stars: {},
  stickers: [],
  unlockedLevel: 1,
  daily: {},
};

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PROGRESS, ...parsed };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function resetProgress() {
  localStorage.removeItem(STORAGE_KEY);
  return { ...DEFAULT_PROGRESS };
}

export function getStars(progress, levelId) {
  return progress.stars[levelId] || 0;
}

export function updateProgress(progress, level, correctCount, totalCount) {
  const newProgress = { ...progress };
  const stars = correctCount === totalCount ? 3 : correctCount >= Math.ceil(totalCount * 0.6) ? 2 : 1;
  
  const prevStars = newProgress.stars[level.id] || 0;
  if (stars > prevStars) {
    newProgress.stars[level.id] = stars;
  }
  
  if (level.sticker && !newProgress.stickers.includes(level.sticker)) {
    newProgress.stickers.push(level.sticker);
  }
  
  if (level.id !== "daily" && typeof level.id === "number") {
    if (level.id >= newProgress.unlockedLevel && stars >= 1) {
      newProgress.unlockedLevel = Math.min(level.id + 1, 6);
    }
  }
  
  saveProgress(newProgress);
  return newProgress;
}

export function updateDailyProgress(progress, dateKey, correctCount, totalCount) {
  const newProgress = { ...progress };
  const stars = correctCount === totalCount ? 3 : correctCount >= Math.ceil(totalCount * 0.6) ? 2 : 1;
  
  newProgress.daily[dateKey] = {
    stars,
    correct: correctCount,
    total: totalCount,
    date: dateKey,
  };
  
  const sticker = "🏆";
  if (stars >= 2 && !newProgress.stickers.includes(sticker)) {
    newProgress.stickers.push(sticker);
  }
  
  saveProgress(newProgress);
  return newProgress;
}

// 判题逻辑
export function isCorrect(question, value) {
  if (!question || value === null || value === undefined) return false;
  
  switch (question.type) {
    case "picToWord":
    case "scrambleWord":
    case "missingLetter":
      return value === question.answer;
    
    case "categorySort": {
      // value is an object: { categoryName: [words] }
      if (!value || typeof value !== "object") return false;
      const answer = question.answer;
      for (const cat of Object.keys(answer)) {
        const userWords = (value[cat] || []).slice().sort();
        const correctWords = (answer[cat] || []).slice().sort();
        if (userWords.length !== correctWords.length) return false;
        for (let i = 0; i < userWords.length; i++) {
          if (userWords[i] !== correctWords[i]) return false;
        }
      }
      return true;
    }
    
    case "sentenceBuild": {
      // value is an array of words in order
      if (!Array.isArray(value) || !Array.isArray(question.answerOrder)) return false;
      if (value.length !== question.answerOrder.length) return false;
      for (let i = 0; i < value.length; i++) {
        if (value[i] !== question.answerOrder[i]) return false;
      }
      return true;
    }
    
    default:
      return false;
  }
}

export function getEncouragement(correct, total) {
  const ratio = correct / total;
  if (ratio === 1) return { text: "太棒了！全对！", emoji: "🌟🌟🌟", english: "Perfect! You are amazing!" };
  if (ratio >= 0.8) return { text: "非常棒！", emoji: "🌟🌟", english: "Great job! Keep going!" };
  if (ratio >= 0.6) return { text: "做得不错！", emoji: "🌟", english: "Good work! Try again for more stars!" };
  if (ratio >= 0.4) return { text: "继续加油！", emoji: "💪", english: "Keep practicing! You can do it!" };
  return { text: "别灰心，多练几遍！", emoji: "📚", english: "Don't give up! Practice makes perfect!" };
}
