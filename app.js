// ==================== STATE & STORAGE ====================

const STORAGE_KEYS = {
  mastered: 'cq_study_mastered_v1',
  wrong: 'cq_study_wrong_v1',
  history: 'cq_study_history_v1'
};

const CAT_LABELS = {
  all: '綜合測驗',
  ci: '詞的體制',
  qu: '曲的體制',
  syntax: '句子成分'
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

const state = {
  activeTab: 'overview',
  ciIdx: 0,
  syntaxIdx: 0,
  syntaxMode: 'full', // full | trunk | plain

  // Flashcards
  fcFilter: 'all',
  fcDeck: [...FLASHCARDS],
  fcIndex: 0,
  masteredIds: new Set(loadJSON(STORAGE_KEYS.mastered, [])),

  // Quiz
  qCategory: 'all',
  wrongIds: new Set(loadJSON(STORAGE_KEYS.wrong, [])),
  history: loadJSON(STORAGE_KEYS.history, []),
  quiz: null // active quiz session
};

// ==================== NAVIGATION ====================

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.tab-btn').forEach(btn => {
    const isActive = btn.dataset.tab === tabId;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === `tab-${tabId}`);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initNavigation() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.goto));
  });
}

function updateHeaderStats() {
  const masteredCount = state.masteredIds.size;
  document.getElementById('statMastered').textContent = `${masteredCount} / ${FLASHCARDS.length}`;

  if (state.history.length > 0) {
    const best = Math.max(...state.history.map(h => h.percent));
    document.getElementById('statBest').textContent = `${best}%`;
  } else {
    document.getElementById('statBest').textContent = '--';
  }

  const wrongBadge = document.getElementById('wrongBadge');
  const retryWrongBtn = document.getElementById('retryWrongBtn');
  const wrongCountText = document.getElementById('wrongCountText');
  const wrongCount = state.wrongIds.size;

  if (wrongCount > 0) {
    wrongBadge.hidden = false;
    wrongBadge.textContent = String(wrongCount);
    retryWrongBtn.hidden = false;
    wrongCountText.textContent = String(wrongCount);
  } else {
    wrongBadge.hidden = true;
    retryWrongBtn.hidden = true;
  }
}

// ==================== CI DISSECTOR ====================

function renderCiDissector() {
  const selector = document.getElementById('ciSelector');
  const stage = document.getElementById('ciStage');

  selector.innerHTML = CI_EXAMPLES.map((item, i) => `
    <button class="pill-btn ${i === state.ciIdx ? 'active' : ''}" data-ci-idx="${i}">
      ${item.label}
    </button>
  `).join('');

  selector.querySelectorAll('.pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.ciIdx = Number(btn.dataset.ciIdx);
      renderCiDissector();
    });
  });

  const cur = CI_EXAMPLES[state.ciIdx];
  stage.innerHTML = `
    <div class="dissect-title">
      <span class="dissect-chip chip-pai">詞牌：${cur.cipai}</span>
      <span class="dissect-chip chip-ti">詞題：${cur.citi}</span>
    </div>
    <div class="dissect-meta">
      <span class="meta-tag"><strong>作者：</strong>${cur.author}</span>
      <span class="meta-tag"><strong>字數：</strong>${cur.wordCount}</span>
      <span class="meta-tag"><strong>分段：</strong>${cur.stanza}</span>
      <span class="meta-tag"><strong>流派：</strong>${cur.school}</span>
    </div>
    <p class="dissect-quote">${cur.quote}</p>
    <p class="example-note" style="margin:0;"><strong>考點提示：</strong>${cur.note}</p>
  `;
}

// ==================== QU CHENZI MICROSCOPE ====================

function renderChenziExamples() {
  const container = document.getElementById('chenziExamples');
  const highlight = document.getElementById('toggleChenzi').checked;

  container.classList.toggle('chenzi-highlight', highlight);
  container.innerHTML = CHENZI_EXAMPLES.map(ex => {
    const lineHtml = ex.segments.map(seg =>
      seg.cz ? `<span class="cz-word" title="襯字（不計入正字）">${seg.text}</span>` : `<span>${seg.text}</span>`
    ).join('');

    return `
      <div class="chenzi-card">
        <div class="chenzi-source">${ex.source}</div>
        <div class="chenzi-line">${lineHtml}</div>
        <p class="chenzi-note">${ex.note}</p>
      </div>
    `;
  }).join('');
}

// ==================== SYNTAX ANALYZER ====================

function formatToken(tok, mode) {
  if (tok.role === 'punct') return `<span>${tok.text}</span>`;
  if (mode === 'plain') return `<span class="tok">${tok.text}</span>`;

  const isTrunk = tok.role === 'subj' || tok.role === 'pred' || tok.role === 'obj' || tok.keepInTrunk;
  if (mode === 'trunk') {
    if (!isTrunk) return `<span class="tok tok-dim">${tok.text}</span>`;
    const cls = tok.role === 'subj' ? 'hl-subj' : tok.role === 'pred' ? 'hl-pred' : tok.role === 'obj' ? 'hl-obj' : 'hl-adv';
    return `<span class="tok ${cls}">${tok.text}</span>`;
  }

  // full mode with symbols
  switch (tok.role) {
    case 'subj': return `<span class="tok hl-subj" title="${tok.label}">${tok.text}</span>`;
    case 'pred': return `<span class="tok hl-pred" title="${tok.label}">${tok.text}</span>`;
    case 'obj': return `<span class="tok hl-obj" title="${tok.label}">${tok.text}</span>`;
    case 'attr': return `<span class="tok hl-attr" title="${tok.label}">(${tok.text})</span>`;
    case 'adv': return `<span class="tok hl-adv" title="${tok.label}">[${tok.text}]</span>`;
    case 'comp': return `<span class="tok hl-comp" title="${tok.label}">&lt;${tok.text}&gt;</span>`;
    default: return `<span class="tok">${tok.text}</span>`;
  }
}

function renderSyntaxAnalyzer() {
  const selector = document.getElementById('sentenceSelector');
  const stage = document.getElementById('analyzerStage');

  selector.innerHTML = SYNTAX_SENTENCES.map((s, i) => `
    <button class="pill-btn ${i === state.syntaxIdx ? 'active' : ''}" data-s-idx="${i}">
      ${s.label}
    </button>
  `).join('');

  selector.querySelectorAll('.pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.syntaxIdx = Number(btn.dataset.sIdx);
      renderSyntaxAnalyzer();
    });
  });

  const cur = SYNTAX_SENTENCES[state.syntaxIdx];
  const sentenceHtml = cur.tokens.map(t => formatToken(t, state.syntaxMode)).join('');
  const breakdownHtml = cur.tokens
    .filter(t => t.role !== 'punct')
    .map(t => `<span class="bd-item"><strong class="role-${t.role}">${t.text}</strong>：${t.label}</span>`)
    .join('');

  stage.innerHTML = `
    <div class="analyzed-sentence">${sentenceHtml}</div>
    ${state.syntaxMode === 'plain'
      ? `<p class="example-note" style="margin:0;">先試著在心裡找出主語、謂語、賓語和修飾成分，再切換上方「完整成分標註」或「只看句子主幹」核對答案！</p>`
      : `
        <div class="trunk-banner">
          <strong>句子主幹：</strong>${cur.trunk}
          <br /><span class="example-note">${cur.tip}</span>
        </div>
        <div class="breakdown-grid">${breakdownHtml}</div>
      `
    }
  `;
}

function initSyntaxModePills() {
  document.querySelectorAll('#syntaxModePills .pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.syntaxMode = btn.dataset.mode;
      document.querySelectorAll('#syntaxModePills .pill-btn').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderSyntaxAnalyzer();
    });
  });
}

// ==================== FLASHCARDS ====================

function buildFlashcardDeck() {
  if (state.fcFilter === 'all') {
    state.fcDeck = [...FLASHCARDS];
  } else if (state.fcFilter === 'unmastered') {
    state.fcDeck = FLASHCARDS.filter(c => !state.masteredIds.has(c.id));
  } else {
    state.fcDeck = FLASHCARDS.filter(c => c.cat === state.fcFilter);
  }
  state.fcIndex = 0;
  renderFlashcard();
}

function renderFlashcard() {
  const cardEl = document.getElementById('flashcard');
  const counterEl = document.getElementById('fcCounter');
  const statusEl = document.getElementById('fcMasterStatus');
  const badgeEl = document.getElementById('fcCatBadge');
  const qEl = document.getElementById('fcQuestion');
  const aEl = document.getElementById('fcAnswer');
  const tipEl = document.getElementById('fcTip');

  cardEl.classList.remove('flipped');

  if (state.fcDeck.length === 0) {
    counterEl.textContent = '0 / 0 張';
    statusEl.textContent = '全部已掌握';
    statusEl.classList.add('mastered');
    badgeEl.textContent = '恭喜完成';
    qEl.textContent = '這個分類的所有閃卡你都已掌握！';
    aEl.textContent = '可以切換其他分類，或去「刷題測驗」挑戰滿分。';
    tipEl.textContent = '';
    return;
  }

  const card = state.fcDeck[state.fcIndex];
  const isMastered = state.masteredIds.has(card.id);

  counterEl.textContent = `第 ${state.fcIndex + 1} / ${state.fcDeck.length} 張`;
  statusEl.textContent = isMastered ? '✓ 已掌握' : '未掌握';
  statusEl.classList.toggle('mastered', isMastered);

  badgeEl.textContent = CAT_LABELS[card.cat] || card.cat;
  qEl.textContent = card.q;
  aEl.textContent = card.a;
  tipEl.textContent = card.tip ? `記憶提示：${card.tip}` : '';
}

function initFlashcards() {
  const cardEl = document.getElementById('flashcard');
  const toggleFlip = () => {
    if (state.fcDeck.length > 0) cardEl.classList.toggle('flipped');
  };

  cardEl.addEventListener('click', toggleFlip);
  cardEl.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      toggleFlip();
    }
  });

  document.getElementById('fcPrevBtn').addEventListener('click', () => {
    if (state.fcDeck.length === 0) return;
    state.fcIndex = (state.fcIndex - 1 + state.fcDeck.length) % state.fcDeck.length;
    renderFlashcard();
  });

  document.getElementById('fcNextBtn').addEventListener('click', () => {
    if (state.fcDeck.length === 0) return;
    state.fcIndex = (state.fcIndex + 1) % state.fcDeck.length;
    renderFlashcard();
  });

  document.getElementById('fcMasterBtn').addEventListener('click', () => {
    if (state.fcDeck.length === 0) return;
    const card = state.fcDeck[state.fcIndex];
    state.masteredIds.add(card.id);
    saveJSON(STORAGE_KEYS.mastered, [...state.masteredIds]);
    updateHeaderStats();

    if (state.fcFilter === 'unmastered') {
      state.fcDeck.splice(state.fcIndex, 1);
      if (state.fcIndex >= state.fcDeck.length) state.fcIndex = 0;
    } else {
      state.fcIndex = (state.fcIndex + 1) % state.fcDeck.length;
    }
    renderFlashcard();
  });

  document.getElementById('fcNeedReviewBtn').addEventListener('click', () => {
    if (state.fcDeck.length === 0) return;
    const card = state.fcDeck[state.fcIndex];
    state.masteredIds.delete(card.id);
    saveJSON(STORAGE_KEYS.mastered, [...state.masteredIds]);
    updateHeaderStats();
    state.fcIndex = (state.fcIndex + 1) % state.fcDeck.length;
    renderFlashcard();
  });

  document.querySelectorAll('#fcFilters .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.fcFilter = btn.dataset.cat;
      document.querySelectorAll('#fcFilters .filter-btn').forEach(b => b.classList.toggle('active', b === btn));
      buildFlashcardDeck();
    });
  });

  document.getElementById('fcShuffleBtn').addEventListener('click', () => {
    shuffleArray(state.fcDeck);
    state.fcIndex = 0;
    renderFlashcard();
  });

  document.getElementById('fcResetBtn').addEventListener('click', () => {
    state.masteredIds.clear();
    saveJSON(STORAGE_KEYS.mastered, []);
    updateHeaderStats();
    buildFlashcardDeck();
  });

  // Global keyboard shortcuts when flashcards tab is active
  document.addEventListener('keydown', e => {
    if (state.activeTab !== 'flashcards') return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      toggleFlip();
    } else if (e.code === 'ArrowRight') {
      document.getElementById('fcNextBtn').click();
    } else if (e.code === 'ArrowLeft') {
      document.getElementById('fcPrevBtn').click();
    }
  });
}

// ==================== QUIZ ENGINE ====================

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function renderQuizHistory() {
  const listEl = document.getElementById('quizHistoryList');
  if (state.history.length === 0) {
    listEl.innerHTML = '<p class="empty-msg">暫無測驗紀錄，快來完成第一次小測吧！</p>';
    return;
  }

  listEl.innerHTML = state.history.slice(0, 8).map(item => `
    <div class="history-item">
      <div>
        <strong>${item.title}</strong>
        <div class="example-note">${item.date}</div>
      </div>
      <div>
        <strong style="color:${item.percent >= 80 ? 'var(--ok)' : item.percent >= 60 ? 'var(--gold)' : 'var(--bad)'}">
          ${item.percent}%
        </strong>
        <span class="example-note">(${item.correct}/${item.total})</span>
      </div>
    </div>
  `).join('');
}

function startQuiz({ onlyWrongIds = null } = {}) {
  const doShuffle = document.getElementById('quizShuffleCheck').checked;
  let pool;
  let title;

  if (onlyWrongIds && onlyWrongIds.length > 0) {
    const idSet = new Set(onlyWrongIds);
    pool = QUIZ_QUESTIONS.filter(q => idSet.has(q.id));
    title = '錯題重練';
  } else {
    pool = state.qCategory === 'all'
      ? [...QUIZ_QUESTIONS]
      : QUIZ_QUESTIONS.filter(q => q.cat === state.qCategory);
    title = CAT_LABELS[state.qCategory] || '模擬測驗';
  }

  if (doShuffle) shuffleArray(pool);

  const countVal = document.getElementById('quizCountSelect').value;
  if (!onlyWrongIds && countVal !== 'all') {
    pool = pool.slice(0, Number(countVal));
  }

  // Prepare per-question shuffled options
  const prepared = pool.map(q => {
    const opts = q.options.map((text, idx) => ({ text, isCorrect: idx === q.answer }));
    if (doShuffle) shuffleArray(opts);
    return { ...q, shuffledOptions: opts };
  });

  state.quiz = {
    title,
    questions: prepared,
    index: 0,
    score: 0,
    answered: false,
    records: []
  };

  document.getElementById('quizSetupView').hidden = true;
  document.getElementById('quizResultView').hidden = true;
  document.getElementById('quizActiveView').hidden = false;

  renderQuizQuestion();
}

function renderQuizQuestion() {
  const session = state.quiz;
  const q = session.questions[session.index];
  session.answered = false;

  document.getElementById('qCatTag').textContent = CAT_LABELS[q.cat] || q.cat;
  document.getElementById('qProgressText').textContent = `第 ${session.index + 1} / ${session.questions.length} 題`;
  document.getElementById('qLiveScore').textContent = `目前得分：${session.score}`;
  document.getElementById('qProgressBar').style.width = `${(session.index / session.questions.length) * 100}%`;

  document.getElementById('qPrompt').textContent = q.q;
  const expEl = document.getElementById('qExplanation');
  expEl.hidden = true;
  expEl.innerHTML = '';

  const nextBtn = document.getElementById('qNextBtn');
  nextBtn.hidden = true;
  nextBtn.textContent = session.index === session.questions.length - 1 ? '查看成績報告 →' : '下一題 →';

  const letters = ['A', 'B', 'C', 'D'];
  const optionsEl = document.getElementById('qOptions');
  optionsEl.innerHTML = q.shuffledOptions.map((opt, idx) => `
    <button class="q-opt-btn" data-opt-idx="${idx}">
      <span class="q-opt-letter">${letters[idx]}.</span>
      <span>${opt.text}</span>
    </button>
  `).join('');

  optionsEl.querySelectorAll('.q-opt-btn').forEach(btn => {
    btn.addEventListener('click', () => handleAnswer(Number(btn.dataset.optIdx)));
  });
}

function handleAnswer(chosenIdx) {
  const session = state.quiz;
  if (session.answered) return;
  session.answered = true;

  const q = session.questions[session.index];
  const chosen = q.shuffledOptions[chosenIdx];
  const isCorrect = chosen.isCorrect;

  if (isCorrect) {
    session.score += 1;
    state.wrongIds.delete(q.id);
  } else {
    state.wrongIds.add(q.id);
  }
  saveJSON(STORAGE_KEYS.wrong, [...state.wrongIds]);
  updateHeaderStats();

  const correctOpt = q.shuffledOptions.find(o => o.isCorrect);
  session.records.push({
    id: q.id,
    q: q.q,
    chosenText: chosen.text,
    correctText: correctOpt.text,
    isCorrect,
    exp: q.exp
  });

  document.querySelectorAll('#qOptions .q-opt-btn').forEach((btn, idx) => {
    btn.disabled = true;
    const opt = q.shuffledOptions[idx];
    if (opt.isCorrect) btn.classList.add('correct');
    else if (idx === chosenIdx) btn.classList.add('wrong');
  });

  document.getElementById('qLiveScore').textContent = `目前得分：${session.score}`;
  document.getElementById('qProgressBar').style.width = `${((session.index + 1) / session.questions.length) * 100}%`;

  const expEl = document.getElementById('qExplanation');
  expEl.hidden = false;
  expEl.innerHTML = `
    <strong>${isCorrect ? '✓ 答對了！' : '✗ 答錯了'}</strong>
    ${!isCorrect ? ` 正確答案：<strong>${correctOpt.text}</strong>。` : ''}
    <div style="margin-top:4px;">${q.exp}</div>
  `;

  document.getElementById('qNextBtn').hidden = false;
}

function finishQuiz() {
  const session = state.quiz;
  const total = session.questions.length;
  const correct = session.score;
  const percent = Math.round((correct / total) * 100);

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  state.history.unshift({ title: session.title, correct, total, percent, date: dateStr });
  state.history = state.history.slice(0, 20);
  saveJSON(STORAGE_KEYS.history, state.history);
  updateHeaderStats();
  renderQuizHistory();

  document.getElementById('quizActiveView').hidden = true;
  document.getElementById('quizResultView').hidden = false;

  document.getElementById('resultPercent').textContent = `${percent}%`;
  document.getElementById('resultFraction').textContent = `${correct} / ${total} 題正確`;

  let comment = '繼續加油！先把下面的錯題解析看一遍，再按「重練錯題」很快就能熟透。';
  if (percent === 100) comment = '滿分通關！詞體制、曲體制與句子成分已經完全掌握！';
  else if (percent >= 85) comment = '表現非常出色！再複習一下少數失分題，考試穩拿高分。';
  else if (percent >= 65) comment = '基礎不錯！集中鞏固錯題與對比表，分數很快能衝上 90%+。';
  document.getElementById('resultComment').textContent = comment;

  const sessionWrongIds = session.records.filter(r => !r.isCorrect).map(r => r.id);
  const retryBtn = document.getElementById('resultRetryWrongBtn');
  retryBtn.hidden = sessionWrongIds.length === 0;
  retryBtn.onclick = () => startQuiz({ onlyWrongIds: sessionWrongIds });

  const reviewEl = document.getElementById('resultReviewList');
  reviewEl.innerHTML = session.records.map((rec, i) => `
    <div class="review-item ${rec.isCorrect ? 'rev-ok' : 'rev-bad'}">
      <div><strong>${i + 1}. ${rec.q}</strong></div>
      <div style="margin-top:4px;">
        你的答案：<strong>${rec.chosenText}</strong>
        ${rec.isCorrect ? '（✓ 正確）' : `｜正確答案：<strong>${rec.correctText}</strong>`}
      </div>
      <div class="example-note" style="margin-top:4px;">解析：${rec.exp}</div>
    </div>
  `).join('');
}

function initQuiz() {
  document.querySelectorAll('#quizCategoryGroup .choice-card').forEach(card => {
    card.addEventListener('click', () => {
      state.qCategory = card.dataset.qcat;
      document.querySelectorAll('#quizCategoryGroup .choice-card').forEach(c => c.classList.toggle('active', c === card));
    });
  });

  document.getElementById('startQuizBtn').addEventListener('click', () => startQuiz());
  document.getElementById('retryWrongBtn').addEventListener('click', () => {
    startQuiz({ onlyWrongIds: [...state.wrongIds] });
  });

  document.getElementById('qNextBtn').addEventListener('click', () => {
    const session = state.quiz;
    if (session.index < session.questions.length - 1) {
      session.index += 1;
      renderQuizQuestion();
    } else {
      finishQuiz();
    }
  });

  document.getElementById('quitQuizBtn').addEventListener('click', () => {
    document.getElementById('quizActiveView').hidden = true;
    document.getElementById('quizSetupView').hidden = false;
  });

  document.getElementById('resultRestartBtn').addEventListener('click', () => startQuiz());
  document.getElementById('resultBackBtn').addEventListener('click', () => {
    document.getElementById('quizResultView').hidden = true;
    document.getElementById('quizSetupView').hidden = false;
  });

  document.getElementById('clearHistoryBtn').addEventListener('click', () => {
    state.history = [];
    saveJSON(STORAGE_KEYS.history, []);
    updateHeaderStats();
    renderQuizHistory();
  });

  renderQuizHistory();
}

// ==================== BOOTSTRAP ====================

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  renderCiDissector();
  renderChenziExamples();
  document.getElementById('toggleChenzi').addEventListener('change', renderChenziExamples);
  initSyntaxModePills();
  renderSyntaxAnalyzer();
  initFlashcards();
  buildFlashcardDeck();
  initQuiz();
  updateHeaderStats();
});
