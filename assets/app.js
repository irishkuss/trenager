/* Логика тренажёра. Без сборки и зависимостей: всё работает из файла и на GitHub Pages. */
(function () {
  'use strict';
  var DATA = window.KARTOSHKA;
  var TASKS = DATA.tasks;
  var NUMERIC = TASKS.filter(function (t) { return t.kind !== 'эссе'; });
  var STORE = 'kartoshka-v1';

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
  };
  var views = { task: $('view-task'), exam: $('view-exam'), result: $('view-result') };

  function show(view) {
    views.task.hidden = view !== 'task';
    views.exam.hidden = view !== 'exam';
    views.result.hidden = view !== 'result';
  }

  function renderList() {
    var ol = $('tasks');
    ol.innerHTML = '';
    TASKS.forEach(function (t, i) {
      var topic = topicOf(t);
      if (state.filter !== 'all' && topic !== state.filter) return;
      var li = document.createElement('li');
      var done = progress.solved[t.id];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tl';
      btn.dataset.idx = i;
      btn.dataset.done = done ? 'true' : 'false';
      btn.setAttribute('aria-current', i === state.current && state.mode === 'single' ? 'true' : 'false');
      btn.innerHTML =
        '<span class="tl__num">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="tl__title">' + esc(t.title) + '</span>' +
        '<span class="tl__state">' + (done ? 'решено' : '') + '</span>';
      li.appendChild(btn);
      ol.appendChild(li);
    });
    var solved = Object.keys(progress.solved).length;
    $('list-progress').textContent = 'Решено ' + solved + ' из ' + TASKS.length;
  }

  function renderFilters() {
    var topics = [];
    TASKS.forEach(function (t) { var k = topicOf(t); if (topics.indexOf(k) < 0) topics.push(k); });
    var box = $('filters');
    box.innerHTML = '';
    [['all', 'Все']].concat(topics.map(function (k) { return [k, k]; })).forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (state.filter === pair[0] ? ' is-on' : '');
      b.textContent = pair[1];
      b.dataset.filter = pair[0];
      b.addEventListener('click', function () {
        state.filter = pair[0];
        renderFilters();
        renderList();
      });
      box.appendChild(b);
    });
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
      $('prac-intro').textContent = 'Тренировка подряд: задачи идут в случайном порядке, каждая — один балл за правильный ответ.';
    } else {
      $('prac-intro').textContent = 'Выберите задачу слева, введите число и нажмите «Проверить».';
    }
    renderTask();
    renderList();
  }

  function nextInTrain() {
    if (state.mode !== 'train') { state.current = (state.current + 1) % TASKS.length; renderTask(); renderList(); return; }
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
    $('task-pos').textContent = 'Задача ' + (state.current + 1) + ' из ' + TASKS.length;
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
    $('hint-text').hidden = true;
    $('hint').hidden = !t.hint;
    $('hint').textContent = 'Подсказка';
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
    if (!currentIsEssay) $('answer').focus({ preventScroll: true });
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
      return;
    }
    // близко: ошибка в последних знаках или перепутаны килограммы и проценты
    var near = diff <= Math.max(0.06, t.answer * 0.01);
    if (near) {
      showVerdict('near', 'Почти. Ваш ответ ' + fmt(val, 2) + ', эталон — ' + fmt(t.answer, 2) + unitSuffix(t) + '. Проверьте округление и порядок действий.');
    } else if (t.kind === 'проценты' && Math.abs(val - t.answer * 10) < 0.11) {
      showVerdict('no', 'Похоже, проценты записаны долей: 0,3 — это 30 %. Ответ ждёт число процентов.');
    } else {
      showVerdict('no', 'Не сходится. Ваш ответ ' + fmt(val, 2) + unitSuffix(t) + ', а нужно ' + fmt(t.answer, 2) + unitSuffix(t) + '. Откройте решение и найдите, где процентность взята от другого числа.');
    }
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
      $('solution').open = true;
    } else {
      showVerdict('near', 'В ответе ' + got.length + ' из ' + t.essayKeywords.length + ' ключевых моментов. Добавьте, что именно происходит с массой и с технологией, и сравните с эталоном.');
      $('solution').open = true;
    }
  }

  /* ---------- экзамен ---------- */
  var EXAM_MINUTES = 15;
  function startExam() {
    var pool = NUMERIC.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 10);
    state.exam = { pool: pool, answers: new Array(pool.length).fill(''), idx: 0, started: Date.now(), left: EXAM_MINUTES * 60 };
    show('exam');
    $('prac-intro').textContent = 'Экзамен: 10 задач за 15 минут без решений по шагам.';
    renderExam();
    startTimer();
  }
  function startTimer() {
    stopTimer();
    tick();
    state.timer = setInterval(tick, 1000);
  }
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
  function tick() {
    if (!state.exam) return;
    var left = state.exam.left - Math.floor((Date.now() - state.exam.started) / 1000);
    state.exam.left = Math.max(0, left);
    var m = Math.floor(state.exam.left / 60), s = state.exam.left % 60;
    $('exam-clock').textContent = 'Осталось ' + m + ':' + String(s).padStart(2, '0');
    if (state.exam.left === 0) { stopTimer(); finishExam(); }
  }
  function renderExam() {
    var ex = state.exam, t = ex.pool[ex.idx];
    $('exam-pos').textContent = 'Вопрос ' + (ex.idx + 1) + ' из ' + ex.pool.length;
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
    $('exam-next').textContent = ex.idx === ex.pool.length - 1 ? 'К последнему ответу' : 'Следующая';
    $('exam-bar').style.transform = 'scaleX(' + (ex.idx / ex.pool.length) + ')';
    $('exam-answer').focus({ preventScroll: true });
  }
  function saveExamAnswer() { state.exam.answers[state.exam.idx] = $('exam-answer').value; }
  function moveExam(d) {
    saveExamAnswer();
    var ex = state.exam;
    ex.idx = Math.min(ex.pool.length - 1, Math.max(0, ex.idx + d));
    renderExam();
  }
  function finishExam() {
    if (!state.exam) return;
    saveExamAnswer();
    stopTimer();
    var ex = state.exam, rows = [], right = 0;
    ex.pool.forEach(function (t, i) {
      var v = parseNum(ex.answers[i]);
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
    show('result');
    var pct = Math.round((right / ex.pool.length) * 100);
    $('result-title').textContent = pct >= 70 ? 'Экзамен сдан' : 'Экзамен не сдан';
    $('result-score').textContent = right + ' из ' + ex.pool.length + ' · ' + pct + ' %';
    $('result-list').innerHTML = rows.map(function (r) {
      return '<li class="' + (r.ok ? 'ok' : 'no') + '"><span>' + esc(r.t.title) + '</span><span>' + (r.ok ? 'верно' : 'нужно ' + fmt(r.t.answer, 2) + unitSuffix(r.t)) + '</span></li>';
    }).join('');
  }

  /* ---------- прогресс ---------- */
  function renderProgress() {
    var solved = Object.keys(progress.solved).length;
    $('stat-solved').textContent = solved;
    $('stat-total').textContent = TASKS.length;
    $('stat-tries').textContent = progress.tries;
    $('stat-clean').textContent = progress.clean;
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

  /* ---------- калькулятор в hero ---------- */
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
        setMode('single');
        $('work').scrollIntoView({ block: 'start', behavior: 'smooth' });
        $('answer').focus({ preventScroll: true });
      });
    });
    $('tasks').addEventListener('click', function (e) {
      var b = e.target.closest('.tl');
      if (!b) return;
      state.mode = 'single';
      document.querySelectorAll('.mode').forEach(function (m) { m.classList.toggle('is-on', m.dataset.mode === 'single'); });
      state.current = Number(b.dataset.idx);
      renderTask();
      renderList();
      if (window.matchMedia('(max-width: 60rem)').matches) $('work').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $('answer-form').addEventListener('submit', function (e) { return currentIsEssay ? checkEssay(e) : checkNumeric(e); });
    $('next').addEventListener('click', nextInTrain);
    $('next-essay').addEventListener('click', nextInTrain);
    $('hint').addEventListener('click', function () {
      var t = TASKS[state.current];
      $('hint-text').textContent = t.hint || '';
      $('hint-text').hidden = false;
      $('hint').textContent = 'Подсказка показана';
    });
    $('exam-prev').addEventListener('click', function () { moveExam(-1); });
    $('exam-next').addEventListener('click', function () { moveExam(1); });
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
      renderList();
      renderProgress();
    });
    $('calc-form').addEventListener('input', calc);
    $('calc-form').addEventListener('change', calc);
  }

  /* ---------- запуск ---------- */
  function init() {
    $('calc-month').innerHTML = MONTHS.map(function (m) {
      return '<option value="' + m[1] + '"' + (m[0] === 'Ноябрь' ? ' selected' : '') + '>' + m[0] + '</option>';
    }).join('');
    $('stat-total').textContent = TASKS.length;
    $('list-progress').textContent = 'Решено 0 из ' + TASKS.length;
    bind();
    renderFilters();
    renderList();
    renderTask();
    renderProgress();
    fillTable('norms-potato', DATA.norms.potatoCold.rows);
    fillTable('norms-heat', DATA.norms.potatoHeat.rows);
    fillTable('norms-other', DATA.norms.cold.rows);
    calc();
  }
  init();
})();
