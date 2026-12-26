/* Terraforming Mars Helper: the page. The rules live in tracker.js, the advice in advice.js. */
(function () {
  'use strict';
  var M = window.Mars, A = window.MarsAdvice;
  var KEY = 'terraforming-mars';
  var MAX_HISTORY = 200;

  var state = M.newGame();
  var card = M.blankCard();     // the one being checked
  var view = 'board';
  var history = Playset.store.history(MAX_HISTORY);
  var message = { lines: [], tone: '' };
  var lastKey = null, lastTime = 0;

  /* ---------- saving ---------- */
  function load() {
    var saved = Playset.store.read(KEY);
    if (!saved || !saved.state) return;
    try {
      state = M.normalize(saved.state);
      history = Playset.store.history(MAX_HISTORY, saved.history, M.normalize);
      card = M.normalizeCard(saved.card);
      view = saved.view === 'card' ? 'card' : 'board';
    } catch (e) { /* start fresh */ }
  }
  function save() {
    Playset.store.write(KEY, { state: state, history: history.list, card: card, view: view }); // private mode: carry on
  }

  // Every change goes through here so Undo can take it back. Quick repeats of
  // the same +/- button count as one change.
  function commit(next, lines, coalesceKey) {
    if (!next) return;
    var now = Date.now();
    var same = coalesceKey && coalesceKey === lastKey && now - lastTime < 1500;
    if (!same) {
      history.push(state);
    }
    lastKey = coalesceKey || null; lastTime = now;
    state = next;
    message = { lines: lines || [], tone: '' };
    save(); render();
  }

  /* ---------- building the page ---------- */
  var $ = function (sel) { return document.querySelector(sel); };

  function fill(select, values, label) {
    select.innerHTML = '';
    values.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = label ? label(v) : v;
      select.appendChild(o);
    });
  }
  function range(lo, hi, step) { var a = []; for (var v = lo; v <= hi; v += step || 1) a.push(v); return a; }

  // The − and + are drawn, so they sit dead center (typed ones sit on the baseline).
  var MINUS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';
  var PLUS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10M8 3v10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';
  function stepper(holder, key, label) {
    holder.classList.add('stepper');
    holder.innerHTML =
      '<button type="button" class="step" data-step="-1" aria-label="Less ' + label + '">' + MINUS + '</button>' +
      '<input type="number" inputmode="numeric" id="' + key.replace(/\./g, '-') + '" data-key="' + key + '" aria-label="' + label + '">' +
      '<button type="button" class="step" data-step="1" aria-label="More ' + label + '">' + PLUS + '</button>';
    holder.dataset.key = key;
  }

  function build() {
    fill($('#gen'), range(1, M.LAST_GEN));
    fill($('#temp'), range(M.TEMP.min, M.TEMP.max, M.TEMP.step), M.fmtTemp);
    fill($('#oxygen'), range(M.OXYGEN.min, M.OXYGEN.max), function (v) { return v + '%'; });
    fill($('#oceans'), range(M.OCEANS.min, M.OCEANS.max));
    fill($('#steelValue'), range(M.LIMITS.steelValue[0], M.LIMITS.steelValue[1]), function (v) { return v + ' MC'; });
    fill($('#titaniumValue'), range(M.LIMITS.titaniumValue[0], M.LIMITS.titaniumValue[1]), function (v) { return v + ' MC'; });
    fill($('#greeneryCost'), [8, 7], function (v) { return v + ' plants'; });
    stepper(document.querySelector('.stepper[data-key="tr"]'), 'tr', 'terraform rating');

    var res = $('#resources');
    M.RES.forEach(function (r) {
      var name = document.createElement('span');
      name.className = 'name ' + r; name.id = 'name-' + r;
      var stock = document.createElement('span'); stock.className = 'stepper';
      var prod = document.createElement('span'); prod.className = 'stepper prod';
      stepper(stock, 'res.' + r, M.NAMES[r]);
      stepper(prod, 'prod.' + r, M.NAMES[r] + ' production');
      res.appendChild(name); res.appendChild(stock); res.appendChild(prod);
    });

    var pj = $('#projects');
    M.PROJECTS.concat([{ id: 'card', name: 'Buy a card', cost: M.CARD_COST }]).forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'act';
      b.dataset.act = p.id === 'card' ? 'card' : 'project'; b.dataset.id = p.id;
      b.innerHTML = p.name + '<small>' + p.cost + ' MC</small>';
      pj.appendChild(b);
    });
  }

  // What a card gives has the same rows as the board, so the two are easy to compare.
  function buildCard() {
    stepper($('#card-cost'), 'card.cost', 'cost of the card');
    var gives = $('#gives');
    M.RES.forEach(function (r) {
      var name = document.createElement('span');
      name.className = 'name ' + r; name.textContent = M.NAMES[r];
      var now = document.createElement('span'), prod = document.createElement('span');
      stepper(now, 'card.res.' + r, M.NAMES[r] + ' from the card');
      stepper(prod, 'card.prod.' + r, M.NAMES[r] + ' production from the card');
      prod.classList.add('prod');
      gives.append(name, now, prod);
    });
    [['temp', 'Temperature steps'], ['oxygen', 'Oxygen steps'], ['oceans', 'Oceans'], ['tr', 'Terraform rating']].forEach(function (p) {
      var row = document.createElement('div'), name = document.createElement('span'), st = document.createElement('span');
      row.className = 'field'; name.textContent = p[1];
      stepper(st, 'card.' + p[0], p[1] + ' from the card');
      row.append(name, st);
      $('#raises').appendChild(row);
    });
  }

  /* ---------- showing the state ---------- */
  function get(key) {
    var p = key.split('.'), from = p[0] === 'card' ? card : state;
    if (from === card) p.shift();
    return p.length === 2 ? from[p[0]][p[1]] : from[p[0]];
  }
  function limits(key) {
    if (key === 'card.cost') return [0, 99];
    if (key.indexOf('card.res.') === 0) return [-99, 99];
    if (key.indexOf('card.prod.') === 0) return [-20, 20];
    if (key.indexOf('card.') === 0) return [0, 9];
    if (key === 'tr') return [Math.max(M.LIMITS.tr[0], M.trFloor(state)), M.LIMITS.tr[1]];
    if (key === 'prod.mc') return M.LIMITS.mcProd;
    if (key.indexOf('prod.') === 0) return M.LIMITS.prod;
    return M.LIMITS.stock;
  }

  var DO = { greeneryPlants: 'use your plants', heat: 'use your heat', powerPlant: 'build a power plant',
    asteroid: 'buy an asteroid', aquifer: 'buy an aquifer', greenery: 'buy a greenery', production: 'save your money' };

  function renderAdvice() {
    var f = A.forecast(state), focus = A.focus(state), done = M.terraformed(state), out = M.outcome(state);
    var bestId = null;
    if (state.ended || done) {
      $('#pace').textContent = out && !out.won ? 'Out of time' : 'Mars is done';
      $('#need').textContent = '';
      $('#focus').textContent = state.ended ? 'The game is over.' : 'You’ve won.';
      $('#why').textContent = state.ended ? 'Any last plants can still become greeneries, for points.' : 'Production phase ends the game. Greeneries and cities still score.';
      $('#next').textContent = '';
    } else {
      $('#pace').textContent = f.short ? f.short + ' step' + (f.short === 1 ? '' : 's') + ' short' : 'Done in generation ' + f.gen;
      $('#need').textContent = !f.short ? 'You’re on pace to win.'
        : state.gen === M.LAST_GEN ? 'Needs about ' + f.need + ' MC more.'
        : 'Needs about ' + f.need + ' MC more a generation.';
      $('#focus').textContent = focus.title + '.';
      $('#why').textContent = focus.why;
      $('#next').textContent = 'No better card? Then ' + DO[f.next] + '.';
      bestId = f.next;
    }
    document.querySelectorAll('.act, .production').forEach(function (b) {
      var id = b.dataset.act === 'project' ? b.dataset.id : b.dataset.act === 'greenery' ? 'greeneryPlants' : b.dataset.act;
      b.classList.toggle('best', id === bestId);
    });
  }

  // How the card changes the ending: "You'd finish in generation 12, not 14."
  function pace(short, gen) { return short ? short + ' step' + (short === 1 ? '' : 's') + ' short' : 'in generation ' + gen; }

  function renderCard() {
    $('#card-kind').value = card.kind;
    $('#card-buy').checked = card.buy;
    var blank = JSON.stringify(card) === JSON.stringify(M.blankCard());
    var j = A.judge(state, card), worth = Math.max(0, j.worth);
    $('#clear-card').disabled = blank;
    $('#play-card').disabled = blank || !!j.problem;
    $('#verdict').dataset.verdict = blank || state.ended ? '' : j.verdict;
    if (blank || state.ended) {
      $('#worth').textContent = state.ended ? 'The game is over' : 'Is it worth it?';
      $('#effect').textContent = state.ended ? '' : 'Put in what the card costs and what it gives you.';
      return;
    }
    $('#worth').textContent = (j.verdict === 'good' ? 'Worth it' : j.verdict === 'even' ? 'About even' : 'Not worth it') +
      ': about ' + worth + ' MC for ' + j.price + ' MC';
    var text = j.problem;
    if (!text) {
      var was = pace(j.short[0], j.gen[0]), now = pace(j.short[1], j.gen[1]);
      text = (j.pay.metal ? 'Pay ' + j.pay.count + ' ' + j.pay.metal + ' and ' + j.pay.mc + ' MC. ' : '') +
        'You’d ' + (j.short[1] ? 'end ' : 'finish ') + now + (was === now ? ', the same as without it.' : ', not ' + (j.short[0] && j.short[1] ? j.short[0] : !j.short[0] && !j.short[1] ? j.gen[0] : was) + '.');
    }
    $('#effect').textContent = text;
  }

  function renderView() {
    document.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === view)); });
    document.querySelectorAll('[data-for]').forEach(function (p) { p.hidden = p.dataset.for !== view; });
    document.querySelector('.ps-panes').dataset.showing = view;
  }

  function render() {
    renderView(); renderAdvice(); renderCard();
    document.querySelectorAll('select[data-key]').forEach(function (sel) { sel.value = String(get(sel.dataset.key)); });
    document.querySelectorAll('.stepper').forEach(function (st) {
      var key = st.dataset.key, v = get(key), lim = limits(key);
      var input = st.querySelector('input');
      if (document.activeElement !== input) input.value = v;
      input.min = lim[0]; input.max = lim[1];
      st.querySelector('[data-step="-1"]').disabled = v <= lim[0];
      st.querySelector('[data-step="1"]').disabled = v >= lim[1];
      st.classList.toggle('negative', v < 0);
    });

    $('#name-steel').innerHTML = 'Steel<small>' + state.steelValue + ' MC each</small>';
    $('#name-titanium').innerHTML = 'Titanium<small>' + state.titaniumValue + ' MC each</small>';
    ['mc', 'plants', 'energy', 'heat'].forEach(function (r) {
      $('#name-' + r).textContent = r === 'mc' ? 'MegaCredits' : M.NAMES[r];
    });

    var left = M.stepsLeft(state);
    $('#left').textContent = left ? left + ' step' + (left === 1 ? '' : 's') + ' to terraform' : 'Mars is terraformed';
    $('#left').classList.toggle('done', !left);

    document.querySelectorAll('[data-raise]').forEach(function (b) {
      b.disabled = state.ended || M.maxed(state, b.dataset.raise);
    });
    $('#greenery-cost').textContent = state.greeneryCost + ' plants' + (state.ended ? ', final' : '');
    document.querySelector('[data-act="greenery"]').disabled = state.res.plants < state.greeneryCost;
    document.querySelector('[data-act="heat"]').disabled = !M.heatToTemp(state);
    document.querySelectorAll('[data-act="project"]').forEach(function (b) { b.disabled = !M.canProject(state, b.dataset.id); });
    document.querySelector('[data-act="card"]').disabled = !M.buyCard(state);

    var prodBtn = document.querySelector('[data-act="production"]');
    prodBtn.disabled = state.ended;
    var last = state.gen >= M.LAST_GEN || M.terraformed(state);
    $('#income').textContent = state.ended ? 'The game is over'
      : '+' + M.income(state) + ' MC, then ' + (last ? 'the game ends' : 'generation ' + (state.gen + 1));
    $('#undo').disabled = !history.length;

    var box = $('#message'), out = M.outcome(state);
    box.innerHTML = '';
    box.className = 'message';
    var lines = message.lines.slice();
    if (out) { box.classList.add(out.won ? 'won' : 'lost'); lines.push(out.text); }
    lines.forEach(function (line, i) {
      var span = document.createElement('span');
      span.textContent = line;
      if (out && i === lines.length - 1) span.className = 'outcome';
      box.appendChild(span);
    });
  }

  /* ---------- input ---------- */
  // The card is only a draft, so changing it isn't something to undo.
  function setCard(key, value) {
    var p = key.split('.').slice(1), c = JSON.parse(JSON.stringify(card));
    if (p.length === 2) c[p[0]][p[1]] = value; else c[p[0]] = value;
    card = M.normalizeCard(c);
    save(); render();
  }
  function step(holder, dir) {
    var key = holder.dataset.key, input = holder.querySelector('input');
    if (document.activeElement === input) {           // a number still being typed counts first
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.blur();
    }
    if (key.indexOf('card.') === 0) return setCard(key, get(key) + dir);
    commit(M.set(state, key, get(key) + dir), [], 'step:' + key);
  }

  var repeat = null;
  function stopRepeat() { clearTimeout(repeat); clearInterval(repeat); repeat = null; }

  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.step');
    if (!b || b.disabled || e.button !== 0) return;
    e.preventDefault();
    var holder = b.closest('.stepper'), dir = Number(b.dataset.step);
    step(holder, dir);
    stopRepeat();
    repeat = setTimeout(function () {
      repeat = setInterval(function () {
        if (b.disabled) return stopRepeat();
        step(holder, dir);
      }, 70);
    }, 400);
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(function (t) {
    (t === 'blur' ? window : document).addEventListener(t, stopRepeat, true);
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.classList.contains('step')) {               // keyboard only; the pointer steps on pointerdown
      if (e.detail === 0) step(b.closest('.stepper'), Number(b.dataset.step));
      return;
    }
    var r;
    if (b.dataset.view) { view = b.dataset.view; save(); render(); return; }
    if (b.dataset.raise) {
      r = M.raise(state, b.dataset.raise);
      return r && commit(r.state, r.log);
    }
    switch (b.dataset.act) {
      case 'greenery': r = M.greenery(state); break;
      case 'heat': r = M.heatToTemp(state); break;
      case 'project': r = M.project(state, b.dataset.id); break;
      case 'card': r = M.buyCard(state); break;
      case 'production': r = M.production(state); break;
      case 'clearCard':
        card = M.blankCard(); save(); render();
        return;
      case 'playCard':
        r = M.playCard(state, card);
        if (!r.state) return;
        card = M.blankCard(); view = 'board';
        commit(r.state, r.log);
        document.querySelector('[data-view="board"]').focus({ preventScroll: true });   // Play it has gone
        return;
      case 'undo':
        if (!history.canUndo()) return;
        state = history.undo(); lastKey = null;
        message = { lines: ['Undone.'], tone: '' };
        save(); render();
        return;
      case 'reset':
        commit(M.newGame(), ['New game. Undo brings the old one back.']);
        return;
    }
    if (r) commit(r.state, r.log);
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'card-kind') return setCard('card.kind', el.value);
    if (el.id === 'card-buy') return setCard('card.buy', el.checked);
    if (!el.dataset || !el.dataset.key) return;
    if (el.value === '' || isNaN(Number(el.value))) { render(); return; }
    if (el.dataset.key.indexOf('card.') === 0) { setCard(el.dataset.key, Number(el.value)); el.value = get(el.dataset.key); return; }
    var next = M.set(state, el.dataset.key, Number(el.value));
    if (JSON.stringify(next) === JSON.stringify(state)) { render(); if (el.tagName === 'INPUT') el.value = get(el.dataset.key); return; }
    var lines = [];
    if (el.dataset.key !== 'tr' && next.tr > state.tr) lines.push('TR raised to ' + next.tr + ' to match the board');
    commit(next, lines);
    if (el.tagName === 'INPUT') el.value = get(el.dataset.key);
  });

  document.addEventListener('focusin', function (e) {
    if (e.target.tagName === 'INPUT') setTimeout(function () { e.target.select(); }, 0);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.target.dispatchEvent(new Event('change', { bubbles: true }));   // some phones skip it on blur
    e.target.blur();
  });

  load();
  build();
  buildCard();
  render();
  window.MarsApp = {
    get state() { return state; },
    get history() { return history; },
    get card() { return card; },
    render: render
  };
})();
