import { useState, useEffect, useCallback } from "react";
import { levels, DAILY_LEVEL } from "./data/levels.js";
import { generateLevelQuestions, generateDailyChallenge, getTodayKey } from "./data/questionGenerator.js";
import { categoryNames } from "./data/vocabulary.js";
import {
  loadProgress, saveProgress, resetProgress, getStars,
  updateProgress, updateDailyProgress, isCorrect, getEncouragement,
} from "./utils/game.js";

// ============ 格式化正确答案 ============
function formatCorrectAnswer(question) {
  switch (question.type) {
    case "picToWord":
    case "scrambleWord":
      return `正确答案：${question.answer}`;
    case "missingLetter":
      return `正确答案：${question.display.replace("_", question.answer)} → ${question.answer}`;
    case "categorySort": {
      const lines = Object.entries(question.answer).map(([cat, words]) => {
        const label = question.categories.find(c => c.name === cat)?.label || cat;
        return `${label}：${words.join("、")}`;
      });
      return `正确分类：\n${lines.join("\n")}`;
    }
    case "sentenceBuild":
      return `正确句子：${question.answerOrder.join(" ")}（${question.translation}）`;
    default:
      return `正确答案：${question.answer}`;
  }
}

// ============ 主组件 ============
export default function App() {
  const [screen, setScreen] = useState("home");
  const [progress, setProgress] = useState(() => loadProgress());
  const [activeLevelId, setActiveLevelId] = useState(1);
  const [activeLevelOverride, setActiveLevelOverride] = useState(null);
  const [activeQuestions, setActiveQuestions] = useState([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [result, setResult] = useState(null);
  const [categorySelections, setCategorySelections] = useState({});
  const [sentenceOrder, setSentenceOrder] = useState([]);
  const [sentenceUsedWords, setSentenceUsedWords] = useState(new Set());

  const startLevel = useCallback((level) => {
    let questions = [];
    try {
      questions = generateLevelQuestions(level, level.generator?.count || 5);
      if (questions.length === 0) throw new Error("no questions");
    } catch {
      questions = level.questions || [];
    }
    setActiveLevelOverride(level);
    setActiveQuestions(questions);
    setActiveLevelId(level.id);
    setQuestionIndex(0);
    setCorrectCount(0);
    setFeedback(null);
    setResult(null);
    setCategorySelections({});
    setSentenceOrder([]);
    setSentenceUsedWords(new Set());
    setScreen("play");
  }, []);

  const startDailyChallenge = useCallback(() => {
    const { level, questions, dateKey } = generateDailyChallenge();
    setActiveLevelOverride({ ...level, dateKey });
    setActiveQuestions(questions);
    setActiveLevelId("daily");
    setQuestionIndex(0);
    setCorrectCount(0);
    setFeedback(null);
    setResult(null);
    setCategorySelections({});
    setSentenceOrder([]);
    setSentenceUsedWords(new Set());
    setScreen("play");
  }, []);

  const handleAnswer = useCallback((value) => {
    const question = activeQuestions[questionIndex];
    if (!question) return;
    const correct = isCorrect(question, value);
    
    if (correct) {
      setCorrectCount((c) => c + 1);
      setFeedback({ correct: true, text: "回答正确！", emoji: "🎉" });
      // 答对：1.5秒后自动跳下一题
      setTimeout(() => {
        advanceQuestion(true);
      }, 1500);
    } else {
      const answerDisplay = formatCorrectAnswer(question);
      setFeedback({ correct: false, text: answerDisplay, emoji: "💡" });
      // 答错：不自动跳，等用户手动点击"下一题"
    }
  }, [activeQuestions, questionIndex, correctCount, activeLevelOverride, progress]);

  const advanceQuestion = useCallback((wasCorrect) => {
    if (questionIndex + 1 < activeQuestions.length) {
      setQuestionIndex((i) => i + 1);
      setFeedback(null);
      setCategorySelections({});
      setSentenceOrder([]);
      setSentenceUsedWords(new Set());
    } else {
      const finalCorrect = wasCorrect ? correctCount + 1 : correctCount;
      const total = activeQuestions.length;
      const activeLevel = activeLevelOverride;
      
      if (activeLevel?.isDaily) {
        const newProgress = updateDailyProgress(progress, activeLevel.dateKey, finalCorrect, total);
        setProgress(newProgress);
      } else if (activeLevel) {
        const newProgress = updateProgress(progress, activeLevel, finalCorrect, total);
        setProgress(newProgress);
      }
      
      setResult({ correct: finalCorrect, total });
      setScreen("result");
    }
  }, [activeQuestions, questionIndex, correctCount, activeLevelOverride, progress]);

  const handleReset = useCallback(() => {
    const p = resetProgress();
    setProgress(p);
    setScreen("home");
  }, []);

  const activeLevel = activeLevelOverride || levels.find((l) => l.id === activeLevelId) || levels[0];

  return (
    <div className="app">
      {screen === "home" && (
        <HomeScreen progress={progress} onPlay={() => setScreen("map")} onDaily={startDailyChallenge} onReset={handleReset} />
      )}
      {screen === "map" && (
        <MapScreen progress={progress} onBack={() => setScreen("home")} onPlay={startLevel} />
      )}
      {screen === "play" && (
        <PlayScreen
          level={activeLevel}
          questions={activeQuestions}
          questionIndex={questionIndex}
          feedback={feedback}
          onAnswer={handleAnswer}
          onNext={() => advanceQuestion(false)}
          onBack={() => {
            if (activeLevel?.isDaily) setScreen("home");
            else setScreen("map");
          }}
          categorySelections={categorySelections}
          setCategorySelections={setCategorySelections}
          sentenceOrder={sentenceOrder}
          setSentenceOrder={setSentenceOrder}
          sentenceUsedWords={sentenceUsedWords}
          setSentenceUsedWords={setSentenceUsedWords}
        />
      )}
      {screen === "result" && (
        <ResultScreen
          level={activeLevel}
          result={result}
          onBack={() => {
            if (activeLevel?.isDaily) setScreen("home");
            else setScreen("map");
          }}
          onReplay={() => startLevel(activeLevel)}
          onHome={() => setScreen("home")}
        />
      )}
    </div>
  );
}

// ============ 首页 ============
function HomeScreen({ progress, onPlay, onDaily, onReset }) {
  const todayKey = getTodayKey();
  const dailyDone = progress.daily?.[todayKey];
  const totalStars = Object.values(progress.stars).reduce((a, b) => a + b, 0);
  const totalStickers = progress.stickers.length;

  return (
    <div className="home-screen">
      <div className="home-hero">
        <div className="home-title">
          <h1>🦁 单词探险</h1>
          <p className="home-subtitle">Word Safari</p>
          <p className="home-desc">和小动物们一起探险，学英语，赢徽章！</p>
        </div>
        <div className="home-stats">
          <div className="stat-badge">
            <span className="stat-icon">⭐</span>
            <span className="stat-value">{totalStars}</span>
          </div>
          <div className="stat-badge">
            <span className="stat-icon">🏅</span>
            <span className="stat-value">{totalStickers}</span>
          </div>
        </div>
      </div>

      <div className="home-actions">
        <button className="btn btn-primary btn-large" onClick={onPlay}>
          🗺️ 开始探险
        </button>
        <button className="btn btn-daily btn-large" onClick={onDaily}>
          {dailyDone ? `✅ 今日已完成 (${dailyDone.correct}/${dailyDone.total})` : "🏆 每日挑战"}
        </button>
        <button className="btn btn-text" onClick={() => {
          if (confirm("确定要重置所有进度吗？星星和贴纸都会消失哦！")) onReset();
        }}>
          🔄 重置进度
        </button>
      </div>

      <div className="home-footer">
        <p>📚 220+词汇 · 基于人教版小学英语教材</p>
      </div>
    </div>
  );
}

// ============ 关卡地图 ============
function MapScreen({ progress, onBack, onPlay }) {
  return (
    <div className="map-screen">
      <Header title="选择探险关卡" onBack={onBack} />
      <div className="level-grid">
        {levels.map((level) => {
          const stars = getStars(progress, level.id);
          const unlocked = level.id <= progress.unlockedLevel;
          return (
            <div
              key={level.id}
              className={`level-card ${level.color} ${unlocked ? "" : "locked"}`}
              onClick={() => unlocked && onPlay(level)}
            >
              <div className="level-card-top">
                <span className="level-number">第{level.id}关</span>
                <span className="level-emoji">{level.animalEmoji}</span>
              </div>
              <h3 className="level-title">{level.title}</h3>
              <p className="level-subtitle">{level.subtitle}</p>
              <p className="level-mission">{level.mission}</p>
              <div className="level-stars">
                {stars > 0 ? "⭐".repeat(stars) : "☆☆☆"}
              </div>
              {unlocked ? (
                <div className="level-play">▶ 开始</div>
              ) : (
                <div className="level-lock">🔒 通关上一关解锁</div>
              )}
            </div>
          );
        })}
      </div>
      <StickerBook stickers={progress.stickers} />
    </div>
  );
}

// ============ 游戏画面 ============
function PlayScreen({ level, questions, questionIndex, feedback, onAnswer, onNext, onBack, categorySelections, setCategorySelections, sentenceOrder, setSentenceOrder, sentenceUsedWords, setSentenceUsedWords }) {
  const question = questions[questionIndex];
  if (!question) return null;
  const total = questions.length;
  const isLast = questionIndex + 1 >= total;

  return (
    <div className={`play-screen theme-${level.color}`}>
      <Header title={level.title} onBack={onBack} />
      
      <div className="play-top">
        <div className="play-character">
          <span className="char-emoji">{level.animalEmoji}</span>
          <span className="char-name">{level.animal}</span>
        </div>
        <FootprintTrail current={questionIndex + 1} total={total} />
      </div>

      <div className="question-area">
        <QuestionInput
          question={question}
          feedback={feedback}
          onAnswer={onAnswer}
          categorySelections={categorySelections}
          setCategorySelections={setCategorySelections}
          sentenceOrder={sentenceOrder}
          setSentenceOrder={setSentenceOrder}
          sentenceUsedWords={sentenceUsedWords}
          setSentenceUsedWords={setSentenceUsedWords}
        />
      </div>

      {feedback && (
        <div className={`<think>edback ${feedback.correct ? "correct" : "wrong"}`}>
          <span className="feedback-emoji">{feedback.emoji}</span>
          <div className="feedback-content">
            {feedback.correct ? (
              <span className="feedback-text">{feedback.text}</span>
            ) : (
              <>
                <span className="feedback-text wrong-label">答错了，看看正确答案 👇</span>
                <span className="feedback-answer">{feedback.text}</span>
              </>
            )}
          </div>
          {!feedback.correct && (
            <button className="next-btn" onClick={onNext}>
              {isLast ? "查看结果 →" : "下一题 →"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ============ 题目输入组件 ============
function QuestionInput({ question, feedback, onAnswer, categorySelections, setCategorySelections, sentenceOrder, setSentenceOrder, sentenceUsedWords, setSentenceUsedWords }) {
  if (!question) return null;

  switch (question.type) {
    case "picToWord":
      return <PicToWordInput question={question} feedback={feedback} onAnswer={onAnswer} />;
    case "missingLetter":
      return <MissingLetterInput question={question} feedback={feedback} onAnswer={onAnswer} />;
    case "scrambleWord":
      return <ScrambleWordInput question={question} feedback={feedback} onAnswer={onAnswer} />;
    case "categorySort":
      return <CategorySortInput question={question} feedback={feedback} onAnswer={onAnswer} selections={categorySelections} setSelections={setCategorySelections} />;
    case "sentenceBuild":
      return <SentenceBuildInput question={question} feedback={feedback} onAnswer={onAnswer} order={sentenceOrder} setOrder={setSentenceOrder} usedWords={sentenceUsedWords} setUsedWords={setSentenceUsedWords} />;
    default:
      return null;
  }
}

// --- picToWord ---
function PicToWordInput({ question, feedback, onAnswer }) {
  return (
    <div className="question-input pic-to-word">
      <div className="question-prompt">
        <span className="prompt-emoji">{question.emoji}</span>
        <p className="prompt-zh">{question.zhHint}</p>
        <p className="prompt-instruction">选出正确的英文单词</p>
      </div>
      <div className="option-grid">
        {question.options.map((opt) => (
          <button
            key={opt}
            className="option-btn word-option"
            disabled={!!feedback}
            onClick={() => onAnswer(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
      <HintBar hint={question.hint} />
    </div>
  );
}

// --- missingLetter ---
function MissingLetterInput({ question, feedback, onAnswer }) {
  return (
    <div className="question-input missing-letter">
      <div className="question-prompt">
        <span className="prompt-emoji">{question.emoji}</span>
        <p className="prompt-zh">{question.zhHint}</p>
        <div className="word-display">{question.display}</div>
        <p className="prompt-instruction">选出缺失的字母</p>
      </div>
      <div className="option-grid letter-grid">
        {question.options.map((opt) => (
          <button
            key={opt}
            className="option-btn letter-option"
            disabled={!!feedback}
            onClick={() => onAnswer(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
      <HintBar hint={question.hint} />
    </div>
  );
}

// --- scrambleWord ---
function ScrambleWordInput({ question, feedback, onAnswer }) {
  return (
    <div className="question-input scramble-word">
      <div className="question-prompt">
        <span className="prompt-emoji">{question.emoji}</span>
        <p className="prompt-zh">{question.zhHint}</p>
        <div className="scrambled-display">
          {question.scrambled.split("").map((ch, i) => (
            <span key={i} className="scramble-letter">{ch}</span>
          ))}
        </div>
        <p className="prompt-instruction">选出正确的拼写</p>
      </div>
      <div className="option-grid">
        {question.options.map((opt) => (
          <button
            key={opt}
            className="option-btn word-option"
            disabled={!!feedback}
            onClick={() => onAnswer(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
      <HintBar hint={question.hint} />
    </div>
  );
}

// --- categorySort ---
function CategorySortInput({ question, feedback, onAnswer, selections, setSelections }) {
  const [selectedWord, setSelectedWord] = useState(null);
  const [placed, setPlaced] = useState(new Set());

  const handleWordClick = (word) => {
    if (placed.has(word) || feedback) return;
    setSelectedWord(word);
  };

  const handleCategoryClick = (catName) => {
    if (!selectedWord || feedback) return;
    const newSelections = { ...selections };
    if (!newSelections[catName]) newSelections[catName] = [];
    newSelections[catName].push(selectedWord);
    setSelections(newSelections);
    setPlaced(new Set([...placed, selectedWord]));
    setSelectedWord(null);

    // check if all placed
    if (new Set([...placed, selectedWord]).size === question.allWords.length) {
      setTimeout(() => onAnswer(newSelections), 300);
    }
  };

  return (
    <div className="question-input category-sort">
      <div className="question-prompt">
        <p className="prompt-instruction">把单词放到正确的类别筐里！</p>
        {selectedWord && <p className="selected-word">选中：{selectedWord} 👆点下面的类别</p>}
      </div>
      <div className="category-baskets">
        {question.categories.map((cat) => (
          <div
            key={cat.name}
            className={`basket ${selectedWord ? "active" : ""}`}
            onClick={() => handleCategoryClick(cat.name)}
          >
            <div className="basket-header">
              <span className="basket-emoji">{cat.emoji}</span>
              <span className="basket-label">{cat.label}</span>
            </div>
            <div className="basket-words">
              {(selections[cat.name] || []).map((w) => (
                <span key={w} className="placed-word">{w}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="word-pool">
        {question.allWords.map((word) => (
          <button
            key={word}
            className={`pool-word ${placed.has(word) ? "placed" : ""} ${selectedWord === word ? "selected" : ""}`}
            disabled={placed.has(word) || !!feedback}
            onClick={() => handleWordClick(word)}
          >
            {word}
          </button>
        ))}
      </div>
      <HintBar hint={question.hint} />
    </div>
  );
}

// --- sentenceBuild ---
function SentenceBuildInput({ question, feedback, onAnswer, order, setOrder, usedWords, setUsedWords }) {
  const handleWordClick = (word, index) => {
    if (usedWords.has(index) || feedback) return;
    const newOrder = [...order, word];
    setOrder(newOrder);
    setUsedWords(new Set([...usedWords, index]));

    if (newOrder.length === question.words.length) {
      setTimeout(() => onAnswer(newOrder), 300);
    }
  };

  const handleSentenceWordClick = (idx) => {
    if (feedback) return;
    // remove word at position idx
    const removed = order[idx];
    const newOrder = order.filter((_, i) => i !== idx);
    setOrder(newOrder);
    // find the original index of the removed word
    const origIdx = question.words.findIndex((w, i) => w === removed && !newOrder.includes(w));
    const newUsed = new Set(usedWords);
    if (origIdx >= 0) newUsed.delete(origIdx);
    setUsedWords(newUsed);
  };

  return (
    <div className="question-input sentence-build">
      <div className="question-prompt">
        <p className="prompt-instruction">按正确顺序点击单词，组成句子！</p>
        <p className="translation-hint">目标意思：{question.translation}</p>
      </div>
      <div className="sentence-area">
        {order.length === 0 ? (
          <span className="sentence-placeholder">点击下面的单词来造句...</span>
        ) : (
          order.map((word, idx) => (
            <span key={idx} className="sentence-word" onClick={() => handleSentenceWordClick(idx)}>
              {word}
            </span>
          ))
        )}
      </div>
      <div className="word-tiles">
        {question.words.map((word, idx) => (
          <button
            key={idx}
            className={`word-tile ${usedWords.has(idx) ? "used" : ""}`}
            disabled={usedWords.has(idx) || !!feedback}
            onClick={() => handleWordClick(word, idx)}
          >
            {word}
          </button>
        ))}
      </div>
      <HintBar hint={question.hint} />
    </div>
  );
}

// ============ 辅助组件 ============
function Header({ title, onBack }) {
  return (
    <div className="header">
      <button className="btn btn-back" onClick={onBack}>← 返回</button>
      <h2 className="header-title">{title}</h2>
      <div className="header-spacer" />
    </div>
  );
}

function FootprintTrail({ current, total }) {
  return (
    <div className="footprint-trail">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={`footprint ${i < current ? "active" : ""}`}>
          {i < current ? "🐾" : "·"}
        </span>
      ))}
      <span className="trail-count">{current}/{total}</span>
    </div>
  );
}

function HintBar({ hint }) {
  return (
    <div className="hint-bar">
      <span className="hint-icon">💡</span>
      <span className="hint-text">{hint}</span>
    </div>
  );
}

function StickerBook({ stickers }) {
  return (
    <div className="sticker-book">
      <h3>🏅 探险贴纸册</h3>
      <div className="sticker-grid">
        {stickers.length === 0 ? (
          <p className="sticker-empty">完成关卡获得贴纸！</p>
        ) : (
          stickers.map((s, i) => (
            <span key={i} className="sticker">{s}</span>
          ))
        )}
      </div>
    </div>
  );
}

// ============ 结果页 ============
function ResultScreen({ level, result, onBack, onReplay, onHome }) {
  if (!result) return null;
  const enc = getEncouragement(result.correct, result.total);
  const stars = result.correct === result.total ? 3 : result.correct >= Math.ceil(result.total * 0.6) ? 2 : 1;

  return (
    <div className={`result-screen theme-${level.color}`}>
      <div className="result-card">
        <div className="result-emoji">{enc.emoji}</div>
        <h2 className="result-title">{enc.text}</h2>
        <p className="result-english">{enc.english}</p>
        <div className="result-stars">
          {Array.from({ length: 3 }).map((_, i) => (
            <span key={i} className={`star ${i < stars ? "earned" : ""}`}>⭐</span>
          ))}
        </div>
        <div className="result-score">
          <span className="score-num">{result.correct}</span>
          <span className="score-sep">/</span>
          <span className="score-total">{result.total}</span>
        </div>
        <p className="result-treasure">🏅 获得：{level.treasure}</p>
        <div className="result-actions">
          {!level.isDaily && (
            <button className="btn btn-primary" onClick={onReplay}>🔄 再玩一次</button>
          )}
          {level.isDaily ? (
            <button className="btn btn-primary" onClick={onHome}>🏠 回首页</button>
          ) : (
            <>
              <button className="btn btn-secondary" onClick={onBack}>🗺️ 关卡选择</button>
              <button className="btn btn-text" onClick={onHome}>🏠 回首页</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
