/* Логика тренажёра. Без сборки и зависимостей: всё работает из файла и на GitHub Pages. */
(function () {
  'use strict';
  var DATA = window.KARTOSHKA;
  var TASKS = DATA.tasks;
  var NUMERIC = TASKS.filter(function (t) { return t.kind !== 'эссе'; });
  var STORE = 'kartoshka-v1';
  var QUEST_STORE = 'kartoshka-quest-v1';
  var BOARD_STORE = 'kartoshka-leaderboard-v1';
  var NAME_STORE = 'kartoshka-user';
  var POINTS_ROOT = 10;   // первая попытка без подсказки
  var POINTS_KEPT = 4;    // первая попытка с подсказкой
  var PENALTY_HINT = 3;   // подсказка, если ответ ещё не сдан
  var POINTS_REDO = 2;    // станция сдана со второй попытки и дальше
  var STREAK_BONUS = 3;   // каждая третья станция подряд с первой попытки

  /* ---------- состояние ---------- */
  var progress = load();
  function load() {
    try {
      var p = JSON.parse(localStorage.getItem(STORE) || '{}');
      return { solved: p.solved || {}, topics: p.topics || {}, tries: p.tries || 0, clean: p.clean || 0 };
    } catch (e) {
      return { solved: {}, topics: {}, tries: 0, clean: 0 };
    }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(progress)); } catch (e) { /* приватный режим */ }
  }
  var quest = loadQuest();
  function loadQuest() {
    try {
      var q = JSON.parse(localStorage.getItem(QUEST_STORE) || '{}');
      return { score: q.score || 0, streak: q.streak || 0, best: q.best || 0, stations: q.stations || {}, examBest: q.examBest || 0 };
    } catch (e) {
      return { score: 0, streak: 0, best: 0, stations: {}, examBest: 0 };
    }
  }
  function saveQuest() {
    try { localStorage.setItem(QUEST_STORE, JSON.stringify(quest)); } catch (e) { /* приватный режим */ }
  }
  quest.reset = function () {
    quest.score = 0; quest.streak = 0; quest.best = 0; quest.stations = {}; quest.examBest = 0;
    saveQuest();
  };

  /* ---------- участники и лидерборд ---------- */
  var board = loadBoard();
  function loadBoard() {
    try {
      var rows = JSON.parse(localStorage.getItem(BOARD_STORE) || '{}');
      return rows && typeof rows === 'object' ? rows : {};
    } catch (e) {
      return {};
    }
  }
  function saveBoard() {
    try { localStorage.setItem(BOARD_STORE, JSON.stringify(board)); } catch (e) { /* приватный режим */ }
  }
  function userName() {
    try { return (localStorage.getItem(NAME_STORE) || '').trim().slice(0, 40); } catch (e) { return ''; }
  }
  function setUserName(name) {
    try { localStorage.setItem(NAME_STORE, name); } catch (e) { /* приватный режим */ }
    renderWho();
  }
  // Снимок текущего результата под именем участника: место пересчитывается при каждом сохранении.
  function postScore() {
    var name = userName();
    if (!name) return;
    var rows = Object.keys(board).map(function (n) { return board[n]; });
    var better = rows.filter(function (r) { return r.name !== name && (r.score > quest.score || (r.score === quest.score && r.solved > stationDone())); }).length;
    board[name] = {
      name: name,
      score: quest.score,
      solved: stationDone(),
      stars: Object.keys(quest.stations).reduce(function (n, id) { return n + starsOf(quest.stations[id].score); }, 0),
      exam: quest.examBest,
      at: Date.now(),
      place: better + 1,
    };
    saveBoard();
    renderBoard();
  }
  function renderWho() {
    var name = userName();
    var chip = $('nav-user');
    if (chip) chip.textContent = name || 'не указан';
    var start = $('start-btn');
    if (start) start.textContent = name ? 'Начать решать' : 'Ввести имя';
  }
  function openGate() {
    var dlg = $('gate');
    if (!dlg) return false;
    $('gate-name').value = userName();
    if (typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
    else dlg.setAttribute('open', 'true');
    $('gate-name').focus();
    $('gate-name').select();
    return true;
  }
  function closeGate() {
    var dlg = $('gate');
    if (!dlg) return;
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  }
  function saveName() {
    var v = ($('gate-name').value || '').replace(/\s+/g, ' ').trim();
    if (!v) { $('gate-name').setAttribute('aria-invalid', 'true'); $('gate-name').focus(); return false; }
    $('gate-name').removeAttribute('aria-invalid');
    setUserName(v.slice(0, 40));
    postScore();
    closeGate();
    return true;
  }
  function fmtDate(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  function renderBoard() {
    var rows = Object.keys(board).map(function (n) { return board[n]; });
    rows.sort(function (a, b) { return b.score - a.score || b.exam - a.exam || a.at - b.at; });
    var me = userName();
    var body = $('lead-body'), empty = $('lead-empty');
    if (!body) return;
    body.innerHTML = rows.map(function (r, i) {
      var place = i === 0 ? 'лидер' : i === 1 ? 'второе' : i === 2 ? 'третье' : String(i + 1);
      return '<tr' + (r.name === me ? ' class="is-me"' : '') + '>' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td>' + esc(r.name) + (r.name === me ? ' <span class="lead__you">вы</span>' : '') + '<span class="lead__when">' + fmtDate(r.at) + '</span></td>' +
        '<td class="num">' + r.score + '</td>' +
        '<td class="num">' + r.solved + ' / ' + TASKS.length + '</td>' +
        '<td>' + (r.exam ? r.exam + ' %' : 'не сдан') + '</td>' +
        '<td>' + esc(place) + '</td>' +
        '<td class="lead__act"><button type="button" class="quiet" data-remove="' + esc(r.name) + '">удалить</button></td>' +
        '</tr>';
    }).join('');
    empty.hidden = rows.length > 0;
  }

  /* ---------- утилиты ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fmt(n, digits) {
    if (n === null || n === undefined || isNaN(n)) return '–';
    var d = digits === undefined ? 2 : digits;
    return Number(n).toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: d });
  }
  function parseNum(raw) {
    if (!raw) return NaN;
    var s = String(raw).trim().replace(/\s/g, '').replace(',', '.');
    if (!/^\d*\.?\d+$|^\d+\.?$/.test(s)) return NaN;
    return parseFloat(s);
  }
  function tol(t) {
    if (typeof t.tol === 'number') return t.tol;
    return t.kind === 'проценты' ? 0.1 : 0.01;
  }
  function unitSuffix(t) { return t.unit ? ' ' + t.unit : ''; }
  function topicOf(t) { return t.theme || 'Задачи на проценты'; }
  function calcText(s) {
    return s.label + (s.note && !s.labelOnly ? ' \u2192 ' + s.note : '');
  }

  /* ---------- задачи: выбор, режимы ---------- */
  var state = {
    mode: 'single',
    current: 0,
    filter: 'all',
    trainQueue: [],
    exam: null,
    timer: null,
    frozenLeft: null,
  };
  var views = { task: $('view-task'), exam: $('view-exam'), result: $('view-result') };

  function show(view) {
    views.task.hidden = view !== 'task';
    views.exam.hidden = view !== 'exam';
    views.result.hidden = view !== 'result';
  }

  /* ---------- квест: карта станций и счёт ---------- */
  // Мелодии квеста: без звука очки и звёзды читаются только глазами.
  function beep(kind) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!beep.ctx) beep.ctx = new AC();
      var ctx = beep.ctx;
      if (ctx.state === 'suspended') ctx.resume();
      var seq = {
        right: [[660, 0], [880, 0.09]],
        wrong: [[220, 0], [165, 0.1]],
        star: [[1046, 0], [1318, 0.08]],
      }[kind] || [[440, 0]];
      seq.forEach(function (n) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = n[0];
        var t = ctx.currentTime + n[1];
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.06, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 0.18);
      });
    } catch (e) { /* браузер без звука тоже умеет */ }
  }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) beep = function () {};

  function pluralPoints(n) { return n % 10 === 1 && n % 100 !== 11 ? 'очко' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'очка' : 'очков'); }
  function starsOf(score) { return score >= 10 ? 3 : score >= 6 ? 2 : score > 0 ? 1 : 0; }
  function starText(n) { return ['', '★', '★★', '★★★'][n]; }
  function stationDone(id) { return id ? !!quest.stations[id] : Object.keys(quest.stations).length; }
  function solvedCount() { return Object.keys(progress.solved).length; }

  function renderMap() {
    var ol = $('map');
    ol.innerHTML = '';
    TASKS.forEach(function (t, i) {
      var st = quest.stations[t.id];
      var li = document.createElement('li');
      li.style.setProperty('--i', i);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'map__node' + (st ? '' : ' is-locked');
      b.dataset.idx = i;
      b.dataset.done = st ? 'true' : 'false';
      b.dataset.boss = t.kind === 'эссе' ? 'true' : 'false';
      b.setAttribute('aria-current', i === state.current && state.mode === 'single' ? 'true' : 'false');
      b.innerHTML = '<span class="map__num">' + String(i + 1).padStart(2, '0') + (st ? ' · сдана' : '') + '</span>' +
        '<span class="map__title">' + esc(t.title) + '</span>' +
        (st ? '<span class="map__stars">' + starText(starsOf(st.score)) + '</span>' : '');
      li.appendChild(b);
      ol.appendChild(li);
    });
    var cur = ol.querySelector('.map__node[aria-current="true"]');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }

  function renderHud(compact) {
    $('hud-score').textContent = quest.score;
    $('hud-streak').textContent = quest.streak;
    $('hud-stations').textContent = stationDone();
    $('hud-stations-total').textContent = TASKS.length;
    $('hud-stars').textContent = Object.keys(quest.stations).reduce(function (n, id) { return n + starsOf(quest.stations[id].score); }, 0);
    $('hud-meter').style.transform = 'scaleX(' + (stationDone() / TASKS.length) + ')';
    // на телефоне карта и условие не влезают в один экран вместе
    var hud = document.querySelector('.quest__status');
    if (hud) hud.hidden = !!compact;
  }

  function renderList() { renderMap(); renderHud(); }

  // Подсказка стоит очков: открыть «решение по шагам» ещё дороже.
  var hintSpent = {};
  function spendHint(t, what, cost) {
    var key = t.id + ':' + what;
    if (hintSpent[key]) return 0;
    hintSpent[key] = true;
    if (stationDone(t.id)) return 0;
    quest.score = Math.max(0, quest.score - cost);
    quest.streak = 0;
    saveQuest();
    renderHud();
    postScore();
    return cost;
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('.mode').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.mode === mode);
      b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false');
    });
    stopTimer();
    if (mode === 'exam') { startExam(); return; }
    show('task');
    if (mode === 'train') {
      state.trainQueue = NUMERIC.map(function (t) { return TASKS.indexOf(t); }).sort(function () { return Math.random() - 0.5; });
      state.current = state.trainQueue[0];
      
    } else {
      
    }
    renderTask();
    renderList();
  }

  function firstOpen() {
    var i = TASKS.findIndex(function (t) { return !quest.stations[t.id]; });
    return i < 0 ? 0 : i;
  }
  function nextInTrain() {
    if (state.mode !== 'train') { state.current = firstOpen(); renderTask(); renderList(); return; }
    var pos = state.trainQueue.indexOf(state.current);
    if (pos < 0 || pos === state.trainQueue.length - 1) {
      state.trainQueue = NUMERIC.map(function (t) { return TASKS.indexOf(t); }).sort(function () { return Math.random() - 0.5; });
      pos = -1;
    }
    state.current = state.trainQueue[pos + 1];
    renderTask();
    renderList();
  }

  /* ---------- карточка задачи ---------- */
  var currentIsEssay = false;
  function renderTask() {
    var t = TASKS[state.current];
    show('task');
    currentIsEssay = t.kind === 'эссе';
    $('task-pos').innerHTML = 'Задача ' + (state.current + 1) + ' из ' + TASKS.length +
      (t.kind === 'эссе' ? ' · <b>босс</b>' : '') +
      (quest.stations[t.id] ? ' · сдана на ' + starText(starsOf(quest.stations[t.id].score)) : '');
    $('task-theme').textContent = 'Тема: ' + topicOf(t);
    $('task-title').textContent = t.title;
    $('task-text').innerHTML = t.text;
    $('task-given').innerHTML = '';
    t.given.forEach(function (g) {
      var d = document.createElement('div');
      d.innerHTML = '<dt>' + esc(g[0]) + '</dt><dd>' + esc(typeof g[1] === 'number' ? fmt(g[1], 3) : g[1]) + (g[2] ? ' <span class="unit">' + esc(g[2]) + '</span>' : '') + '</dd>';
      $('task-given').appendChild(d);
    });
    $('answer-row').hidden = currentIsEssay;
    $('essay-row').hidden = !currentIsEssay;
    $('answer-label').innerHTML = 'Ответ' + (t.ask ? ': ' + esc(t.ask) : '');
    $('answer-unit').textContent = unitSuffix(t);
    $('answer').value = '';
    $('answer').removeAttribute('aria-invalid');
    $('essay').value = '';
    $('answer-help').hidden = currentIsEssay;
    $('answer-help').textContent = 'Ответ можно вписать с запятой или точкой, до двух знаков после запятой.' + (t.unit ? ' Укажите массу в ' + t.unit + '.' : '');
    $('verdict').hidden = true;
    $('verdict').className = 'verdict';
    $('reward').hidden = true;
    $('reward').innerHTML = '';
    $('hint-text').hidden = true;
    $('hint').hidden = !t.hint;
    $('hint').textContent = 'Подсказка (−' + PENALTY_HINT + ' очка)';
    $('hint').disabled = false;
    $('solution').open = false;
    var steps = $('steps');
    steps.innerHTML = '';
    t.steps.forEach(function (s, i) {
      var li = document.createElement('li');
      var body = '<p>' + esc(s.t) + '</p>';
      if (s.label) body += '<p class="calc-line" data-expr="' + esc(s.f) + '">' + esc(calcText(s)) + '</p>';
      body += s.note && s.labelOnly ? '<span class="note">' + esc(s.note) + '</span>' : '';
      li.innerHTML = '<span class="n">' + (i + 1) + '</span><div>' + body + '</div>';
      steps.appendChild(li);
    });
    $('formula').textContent = t.formula || '';
    $('formula').hidden = !t.formula;
    var link = $('solution-link');
    if (t.kind === 'эссе') {
      link.hidden = false;
      link.innerHTML = 'Полный эталонный ответ: <a href="pages/' + t.id + '.html">открыть страницу примера</a>.';
    } else {
      link.hidden = true;
      link.innerHTML = '';
    }
    $('next').hidden = state.mode === 'single';
    $('next-essay').hidden = state.mode === 'single';
    if (!currentIsEssay) $('check').textContent = state.mode === 'single' ? 'Проверить' : 'Проверить и дальше';
    var narrow = window.matchMedia('(max-width: 60rem)').matches;
    renderHud(narrow);
    if (!currentIsEssay && !narrow) $('answer').focus({ preventScroll: true });
  }

  function registerSolved(t, firstTry) {
    progress.tries += 1;
    if (!progress.solved[t.id]) progress.solved[t.id] = true;
    if (firstTry) progress.clean += 1;
    var topic = topicOf(t);
    if (!progress.topics[topic]) progress.topics[topic] = { solved: {}, total: 0, done: false };
    progress.topics[topic].solved[t.id] = true;
    save();
    renderList();
    renderProgress();
  }

  function showVerdict(kind, html) {
    var v = $('verdict');
    v.className = 'verdict verdict--' + kind;
    v.innerHTML = html;
    v.hidden = false;
  }

  function checkNumeric(e) {
    e.preventDefault();
    var t = TASKS[state.current];
    var raw = $('answer').value;
    var val = parseNum(raw);
    if (isNaN(val)) {
      $('answer').setAttribute('aria-invalid', 'true');
      $('answer').focus();
      showVerdict('info', 'Введите число, например 24 или 24,5.');
      return;
    }
    $('answer').removeAttribute('aria-invalid');
    var diff = Math.abs(val - t.answer);
    var firstTry = !progress.solved[t.id];
    if (diff <= tol(t) + 1e-9) {
      showVerdict('ok', 'Верно: ' + fmt(t.answer, 2) + unitSuffix(t) + '.');
      registerSolved(t, firstTry);
      awardStation(t, firstTry);
      return;
    }
    // близко: ошибка в последних знаках или перепутаны килограммы и проценты
    var near = diff <= Math.max(0.06, t.answer * 0.01);
    if (near) {
      showVerdict('near', 'Почти. Ваш ответ ' + fmt(val, 2) + ', эталон — ' + fmt(t.answer, 2) + unitSuffix(t) + '. Проверьте округление и порядок действий.');
    } else if (t.kind === 'проценты' && Math.abs(val - t.answer * 10) < 0.11) {
      showVerdict('no', 'Похоже, проценты записаны долей: 0,3 — это 30 %. Ответ ждёт число процентов.');
    } else {
      showVerdict('no', 'Не сходится. Ваш ответ ' + fmt(val, 2) + unitSuffix(t) + ', а нужно ' + fmt(t.answer, 2) + unitSuffix(t) + '. Сняли баллы и обнулили серию: откройте подсказку и найдите, от какого числа берётся процент.');
    }
    beep('wrong');
    if (!stationDone(t.id)) {
      quest.streak = 0;
      quest.score = Math.max(0, quest.score - 2);
      saveQuest();
      renderHud();
    }
  }

  /* Очки за станцию: первая попытка без подсказки — 10, с подсказкой — 4, повтор — 2. Каждая третья подряд +3. */
  function awardStation(t, firstTry) {
    var prev = quest.stations[t.id];
    var base = firstTry ? (hintSpent[t.id + ':hint'] || hintSpent[t.id + ':solution'] ? POINTS_KEPT : POINTS_ROOT) : POINTS_REDO;
    var gained = prev ? Math.max(0, base - prev.score) : base;
    if (!prev) quest.streak += 1;
    var bonus = 0;
    if (quest.streak > 0 && quest.streak % 3 === 0) { bonus = STREAK_BONUS; gained += bonus; }
    quest.score += gained;
    quest.stations[t.id] = { score: Math.max(prev ? prev.score : 0, base + bonus), at: Date.now() };
    if (quest.score > quest.best) quest.best = quest.score;
    saveQuest();
    beep('star');
    var stars = starsOf(quest.stations[t.id].score);
    $('reward').innerHTML = '<span class="reward__pts">+' + gained + ' ' + pluralPoints(gained) + '</span>' +
      '<span class="reward__stars" aria-label="' + stars + ' из 3 звёзд">' + starText(stars) + '</span>' +
      (bonus ? '<span class="reward__streak">серия ' + quest.streak + ' · бонус +' + bonus + '</span>' : '<span class="reward__streak">серия ' + quest.streak + ' подряд</span>') +
      (userName() ? '' : ' <button type="button" class="btn btn--ghost btn--sm" data-gate="save">Сохранить в лидерборд</button>');
    $('reward').hidden = false;
    renderList();
    postScore();
  }

  function checkEssay(e) {
    e.preventDefault();
    var t = TASKS[state.current];
    var text = $('essay').value.toLowerCase();
    if (!text.trim()) {
      showVerdict('info', 'Напишите ответ своими словами хотя бы одним предложением.');
      $('essay').focus();
      return;
    }
    var got = t.essayKeywords.filter(function (group) {
      return group.some(function (w) { return w.length < 3 || text.indexOf(w) >= 0; });
    });
    var firstTry = !progress.solved[t.id];
    if (got.length >= Math.ceil(t.essayKeywords.length * 0.6)) {
      showVerdict('ok', 'Разбор принят: вы затронули ' + got.length + ' из ' + t.essayKeywords.length + ' ключевых моментов. Сравните с эталоном ниже.');
      registerSolved(t, firstTry);
      awardStation(t, firstTry);
      $('solution').open = true;
    } else {
      beep('wrong');
      showVerdict('near', 'В ответе ' + got.length + ' из ' + t.essayKeywords.length + ' ключевых моментов. Добавьте, что именно происходит с массой и с технологией, и сравните с эталоном.');
      $('solution').open = true;
    }
  }

  /* ---------- экзамен ---------- */
  var EXAM_MINUTES = 15;
  var EXAM_PAUSE = 60000;
  function startExam() {
    var pool = NUMERIC.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 10);
    state.exam = { pool: pool, answers: pool.map(function () { return ''; }), idx: 0, started: Date.now(), done: false, tries: {} };
    state.frozenLeft = null;
    show('exam');
    renderExam();
    startTimer();
  }
  function startTimer() {
    stopTimer();
    tick();
    state.timer = setInterval(tick, 250);
  }
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
  function examLeft() {
    if (state.frozenLeft !== null) return state.frozenLeft;
    if (!state.exam) return EXAM_MINUTES * 60;
    return Math.max(0, EXAM_MINUTES * 60 - (Date.now() - state.exam.started) / 1000);
  }
  function freezeExam() { state.frozenLeft = examLeft(); stopTimer(); }
  function tick() {
    if (state.frozenLeft !== null) return;
    var ex = state.exam;
    if (!ex || ex.done) { stopTimer(); return; }
    var left = examLeft();
    var m = Math.floor(left / 60), sec = Math.floor(left % 60);
    $('exam-clock').textContent = 'Осталось ' + m + ':' + String(sec).padStart(2, '0');
    document.querySelector('.card--exam').classList.toggle('is-low', left < 60);
    if (left <= 0) { freezeExam(); finishExam(); }
  }
  function renderExam() {
    var ex = state.exam, t = ex.pool[ex.idx];
    $('exam-pos').textContent = 'Задача ' + (ex.idx + 1) + ' из ' + ex.pool.length;
    $('exam-title').textContent = t.title;
    $('exam-text').innerHTML = t.text;
    $('exam-given').innerHTML = '';
    t.given.forEach(function (g) {
      var d = document.createElement('div');
      d.innerHTML = '<dt>' + esc(g[0]) + '</dt><dd>' + esc(typeof g[1] === 'number' ? fmt(g[1], 3) : g[1]) + (g[2] ? ' <span class="unit">' + esc(g[2]) + '</span>' : '') + '</dd>';
      $('exam-given').appendChild(d);
    });
    $('exam-unit').textContent = unitSuffix(t);
    $('exam-answer').value = ex.answers[ex.idx] || '';
    $('exam-prev').disabled = ex.idx === 0;
    $('exam-try').textContent = ex.idx === ex.pool.length - 1 ? 'Проверить и получить ведомость' : 'Проверить и зафиксировать';
    $('exam-next').textContent = 'Следующая';
    $('exam-finish').textContent = ex.idx === ex.pool.length - 1 ? 'Проверить и получить ведомость' : 'Закончить и открыть ведомость';
    $('exam-bar').style.transform = 'scaleX(' + ((ex.idx + (ex.tries[t.id] ? 1 : 0)) / ex.pool.length) + ')';
    $('exam-answer').focus({ preventScroll: true });
    $('exam-clock').setAttribute('aria-live', 'off');
  }
  function saveExamAnswer() { if (state.exam) state.exam.answers[state.exam.idx] = $('exam-answer').value; }
  function moveExam(d) {
    saveExamAnswer();
    var ex = state.exam;
    ex.idx = Math.min(ex.pool.length - 1, Math.max(0, ex.idx + d));
    renderExam();
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function tryExam() {
    var ex = state.exam;
    if (!ex || ex.done) return;
    saveExamAnswer();
    if (!parseNum(ex.answers[ex.idx])) { $('exam-answer').focus({ preventScroll: true }); return; }
    ex.tries[ex.pool[ex.idx].id] = true;
    if (ex.answers[ex.idx] === '') ex.answers[ex.idx] = $('exam-answer').value;
    beep('right');
    if (ex.idx < ex.pool.length - 1) moveExam(1);
    else finishExam();
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function tryExam() {
    var ex = state.exam;
    if (!ex || ex.done) return;
    saveExamAnswer();
    if (!parseNum(ex.answers[ex.idx])) { $('exam-answer').focus({ preventScroll: true }); return; }
    ex.tries[ex.pool[ex.idx].id] = true;
    if (ex.answers[ex.idx] === '') ex.answers[ex.idx] = $('exam-answer').value;
    beep('right');
    if (ex.idx < ex.pool.length - 1) moveExam(1);
    else finishExam();
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function tryExam() {
    var ex = state.exam;
    if (!ex || ex.done) return;
    saveExamAnswer();
    if (!parseNum(ex.answers[ex.idx])) { $('exam-answer').focus({ preventScroll: true }); return; }
    ex.tries[ex.pool[ex.idx].id] = true;
    beep('right');
    if (ex.idx < ex.pool.length - 1) moveExam(1);
    else finishExam();
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function tryExam() {
    var ex = state.exam;
    if (!ex || ex.done) return;
    saveExamAnswer();
    if (!parseNum(ex.answers[ex.idx])) { $('exam-answer').focus({ preventScroll: true }); return; }
    ex.tries[ex.pool[ex.idx].id] = true;
    if (ex.answers[ex.idx] === '') ex.answers[ex.idx] = $('exam-answer').value;
    beep('right');
    if (ex.idx < ex.pool.length - 1) moveExam(1);
    else finishExam();
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function tryExam() {
    var ex = state.exam;
    if (!ex || ex.done) return;
    saveExamAnswer();
    if (!parseNum(ex.answers[ex.idx])) { $('exam-answer').focus({ preventScroll: true }); return; }
    ex.tries[ex.pool[ex.idx].id] = true;
    if (ex.answers[ex.idx] === '') ex.answers[ex.idx] = $('exam-answer').value;
    beep('right');
    if (ex.idx < ex.pool.length - 1) moveExam(1);
    else finishExam();
  }
  function finishExam() {
    if (!state.exam || state.exam.done) return;
    saveExamAnswer();
    state.exam.done = true;
    freezeExam();
    var ex = state.exam, rows = [], right = 0;
    for (var k = 0; k < ex.tries.length; k += 1) ex.answers.push('');
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
      if (!v) { rows.push({ t: t, ok: false, my: '', skipped: true }); return; }
      var ok = !isNaN(v) && Math.abs(v - t.answer) <= tol(t) + 1e-9;
      if (ok) right += 1;
      progress.tries += 1;
      if (!progress.solved[t.id]) progress.solved[t.id] = true;
      var topic = topicOf(t);
      if (!progress.topics[topic]) progress.topics[topic] = { solved: {} };
      progress.topics[topic].solved[t.id] = true;
      rows.push({ t: t, ok: ok, my: ex.answers[i] });
    });
    save();
    renderList();
    renderProgress();
    var pct = Math.round((right / ex.pool.length) * 100);
    var passed = pct >= 70;
    var bonus = right * 5;
    var record = false;
    if (passed) {
      quest.score += bonus;
      if (quest.best < quest.score) quest.best = quest.score;
      if (pct > quest.examBest) { quest.examBest = pct; record = true; }
      if (record) { quest.examBest = pct; }
      saveQuest();
      postScore();
      beep('star');
    }
    renderHud();
    show('result');
    beep('star');
    $('result-title').textContent = passed ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-note').textContent = (passed ? 'Экзамен сдан: +' + bonus + ' очков.' : 'Нужно 70 % или больше. Попробуйте ещё раз.') +
      (record ? ' Новый рекорд процента.' : quest.examBest ? ' Лучший процент: ' + quest.examBest + ' %.' : '');
    $('result-list').innerHTML = rows.map(function (r) {
      var mark = r.ok ? 'верно' : (r.skipped ? 'не отвечено' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t));
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + mark + '</span></li>';
    }).join('');
  }
  function tryExam() {
    var ex = state.exam;
    if (!ex || ex.done) return;
    saveExamAnswer();
    if (!parseNum(ex.answers[ex.idx])) { $('exam-answer').focus({ preventScroll: true }); return; }
    ex.tries[ex.pool[ex.idx].id] = true;
    beep('right');
    if (ex.idx < ex.pool.length - 1) moveExam(1);
    else finishExam();
  }

  /* ---------- прогресс ---------- */
  function renderProgress() {
    var solved = Object.keys(progress.solved).length;
    $('stat-solved').textContent = solved;
    $('stat-total').textContent = TASKS.length;
    $('stat-tries').textContent = progress.tries;
    $('stat-clean').textContent = progress.clean;
    var stars = Object.keys(quest.stations).reduce(function (n, id) { return n + starsOf(quest.stations[id].score); }, 0);
    $('stat-stars').textContent = stars + ' из ' + TASKS.length * 3;
    $('stat-quest').textContent = quest.score;
    var byTopic = {};
    TASKS.forEach(function (t) {
      var k = topicOf(t);
      if (!byTopic[k]) byTopic[k] = { total: 0, done: 0 };
      byTopic[k].total += 1;
      if (progress.solved[t.id]) byTopic[k].done += 1;
    });
    $('prog-topics').innerHTML = Object.keys(byTopic).map(function (k) {
      var v = byTopic[k];
      return '<tr><td>' + esc(k) + '</td><td class="num">' + v.done + '</td><td class="num">' + v.total + '</td></tr>';
    }).join('');
  }

  /* ---------- калькулятор отходов внизу страницы ---------- */
  var MONTHS = [
    ['Январь', 35], ['Февраль', 35], ['Март', 40], ['Апрель', 40], ['Май', 40], ['Июнь', 40],
    ['Июль', 40], ['Август', 40], ['Сентябрь', 25], ['Октябрь', 25], ['Ноябрь', 30], ['Декабрь', 30],
  ];
  var HEAT = 3;
  function calc() {
    var gross = parseNum($('calc-gross').value);
    var waste = Number($('calc-month').value);
    if (isNaN(gross)) gross = 0;
    var wasteKg = gross * waste / 100;
    var netto = gross - wasteKg;
    var lossKg = netto * HEAT / 100;
    var out = netto - lossKg;
    $('calc-waste').textContent = fmt(wasteKg) + ' кг';
    $('calc-waste').dataset.flag = '';
    $('calc-netto').textContent = fmt(netto);
    $('calc-loss').textContent = fmt(lossKg) + ' кг';
    $('calc-out').textContent = fmt(out);
    $('calc-note-step').textContent = 'Отходы ' + waste + ' % на массу брутто, потери при варке ' + HEAT + ' % от нетто. От брутто до выхода ' + fmt(gross ? out / gross * 100 : 0) + ' %.';
  }
  // Второй калькулятор: любой продукт из таблицы норм, только очистка.
  function calcOther() {
    var gross = parseNum($('calc-gross-other').value);
    var sel = $('calc-product');
    if (isNaN(gross)) gross = 0;
    if (!sel.options.length) return;
    var waste = Number(sel.options[sel.selectedIndex].getAttribute('data-waste'));
    var wasteKg = gross * waste / 100;
    $('calc-waste-other').textContent = fmt(wasteKg) + ' кг';
    $('calc-netto-other').textContent = fmt(gross - wasteKg);
    $('calc-product-note').textContent = sel.options[sel.selectedIndex].text + ': отходы ' + waste + ' % на массу брутто.';
  }

  /* ---------- нормы: таблицы ---------- */
  function fillTable(id, rows) {
    $(id).innerHTML = rows.map(function (r) {
      return '<tr><td>' + esc(r[0]) + '</td><td class="num">' + String(r[1]).replace('.', ',') + '</td></tr>';
    }).join('');
  }

  /* ---------- события ---------- */
  function bind() {
    document.querySelectorAll('.mode').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.dataset.mode); });
    });
    document.querySelectorAll('[data-start]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!userName()) { state.pending = true; if (!openGate()) { state.pending = false; } return; }
        setMode('single');
        $('work').scrollIntoView({ block: 'start', behavior: 'smooth' });
        $('answer').focus({ preventScroll: true });
      });
    });
    $('map').addEventListener('click', function (e) {
      var b = e.target.closest('.map__node');
      if (!b) return;
      state.mode = 'single';
      document.querySelectorAll('.mode').forEach(function (m) {
        m.classList.toggle('is-on', m.dataset.mode === 'single');
        m.setAttribute('aria-pressed', m.dataset.mode === 'single' ? 'true' : 'false');
      });
      state.current = Number(b.dataset.idx);
      renderTask();
      renderList();
      if (window.matchMedia('(max-width: 60rem)').matches) $('work').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $('gate-form').addEventListener('submit', function (e) {
      e.preventDefault();
      saveName();
    });
    $('gate-form').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); saveName(); }
    });
    $('gate-cancel').addEventListener('click', closeGate);
    $('lead-join').addEventListener('click', openGate);
    $('nav-user').addEventListener('click', openGate);
    $('lead-clear').addEventListener('click', function () {
      if (!window.confirm('Удалить все результаты из лидерборда в этом браузере?')) return;
      board = {};
      saveBoard();
      renderBoard();
    });
    $('lead-body').addEventListener('click', function (e) {
      var b = e.target.closest('[data-remove]');
      if (!b) return;
      var name = b.getAttribute('data-remove');
      if (!window.confirm('Удалить результат участника «' + name + '»?')) return;
      delete board[name];
      saveBoard();
      renderBoard();
    });
    $('reward').addEventListener('click', function (e) {
      if (e.target.closest('[data-gate]')) openGate();
    });
    $('answer-form').addEventListener('submit', function (e) { return currentIsEssay ? checkEssay(e) : checkNumeric(e); });
    $('next').addEventListener('click', nextInTrain);
    $('next-essay').addEventListener('click', nextInTrain);
    $('hint').addEventListener('click', function () {
      var t = TASKS[state.current];
      var spent = spendHint(t, 'hint', PENALTY_HINT);
      $('hint-text').textContent = (t.hint || '') + (spent ? ' (−' + spent + ' очков)' : '');
      $('hint-text').hidden = false;
      $('hint').textContent = 'Подсказка показана';
      $('hint').disabled = true;
    });
    $('exam-prev').addEventListener('click', function () { moveExam(-1); });
    $('exam-next').addEventListener('click', function () { moveExam(1); });
    $('exam-try').addEventListener('click', tryExam);

    $('exam-finish').addEventListener('click', finishExam);
    $('exam-answer').addEventListener('input', saveExamAnswer);
    $('start-exam').addEventListener('click', function () {
      setMode('exam');
      $('work').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $('result-again').addEventListener('click', startExam);
    $('result-single').addEventListener('click', function () { setMode('single'); });
    $('reset-progress').addEventListener('click', function () {
      if (!window.confirm('Сбросить весь прогресс в этом браузере?')) return;
      progress = { solved: {}, topics: {}, tries: 0, clean: 0 };
      save();
      quest.reset();
      hintSpent = {};
      postScore();
      renderList();
      renderProgress();
      renderTask();
    });
    $('calc-form').addEventListener('input', calc);
    $('calc-form').addEventListener('change', calc);
    $('calc-form-other').addEventListener('input', calcOther);
    $('calc-form-other').addEventListener('change', calcOther);
    $('solution').addEventListener('toggle', function () {
      if ($('solution').open) spendHint(TASKS[state.current], 'solution', PENALTY_HINT);
    });
    /* текст кнопки задан в разметке */
  }

  /* ---------- запуск ---------- */
  function init() {
    $('calc-month').innerHTML = MONTHS.map(function (m) {
      return '<option value="' + m[1] + '"' + (m[0] === 'Ноябрь' ? ' selected' : '') + '>' + m[0] + '</option>';
    }).join('');
    $('stat-total').textContent = TASKS.length;
    $('calc-product').innerHTML = DATA.norms.cold.rows.map(function (r) {
      return '<option data-waste="' + r[1] + '">' + esc(r[0]) + '</option>';
    }).join('');
    renderWho();
    renderBoard();
    bind();
    state.current = firstOpen();
    renderList();
    renderTask();
    renderProgress();
    fillTable('norms-potato', DATA.norms.potatoCold.rows);
    fillTable('norms-heat', DATA.norms.potatoHeat.rows);
    fillTable('norms-other', DATA.norms.cold.rows);
    calc();
    calcOther();
  }
  init();
})();
