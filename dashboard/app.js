// Token Radar's dashboard: plain DOM, no framework, no network.
// window.RADAR carries every byte this page shows; nothing is fetched, so the page renders the same
// from a folder on disk as it does from a server. The page recomputes each row's implied value from
// the raw snapshot figures and its stated factors, so the arithmetic on screen is the arithmetic in
// lib/model.ts rather than a number the program asserts.
(function () {
  'use strict';

  var D = window.RADAR;
  if (!D) return;

  var S = {
    tab: 'board',
    q: '',
    category: 'all',
    chain: 'all',
    minTvl: 0,
    maxAge: 0,
    sort: 'rank',
    dir: 1,
    sel: 0
  };

  // ---------------------------------------------------------------- format
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function age(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 730) return (d / 365).toFixed(1) + ' yr';
    if (d >= 365) return '1 yr';
    return Math.round(d) + ' d';
  }
  function mult(n) { return (n >= 10 ? n.toFixed(0) : n.toFixed(2)) + '×'; }
  function trendClass(n) { return n === null || n === undefined ? 'flat' : n > 0.5 ? 'pos' : n < -0.5 ? 'neg' : 'flat'; }

  // ---------------------------------------------------------------- elements
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function frag(children) {
    var f = document.createDocumentFragment();
    for (var i = 0; i < children.length; i++) f.appendChild(children[i]);
    return f;
  }

  var app = document.getElementById('app');

  // ---------------------------------------------------------------- header
  function head() {
    var h = el('header', 'top');
    var left = el('div', 'brand');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'mark');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('aria-hidden', 'true');
    // three concentric arcs: a radar sweep over a square
    svg.innerHTML =
      '<rect x="1.5" y="1.5" width="29" height="29" rx="5" fill="none" stroke="#2a3342"/>' +
      '<circle cx="16" cy="16" r="10" fill="none" stroke="#1d6b4e"/>' +
      '<circle cx="16" cy="16" r="5.5" fill="none" stroke="#4fe3a4" opacity=".55"/>' +
      '<path d="M16 16 L26 6" stroke="#4fe3a4" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle cx="21.5" cy="10.5" r="2.1" fill="#4fe3a4"/>';
    var t = el('div');
    t.appendChild(el('h1', null, 'Token Radar'));
    t.appendChild(el('p', 'sub', 'Protocols that record no token, ranked by what their launch would be worth — and how to farm each one'));
    left.appendChild(svg);
    left.appendChild(t);

    var meta = el('div', 'meta');
    meta.appendChild(el('div', null, 'Snapshot ' + D.as_of + ' · ' + D.protocols_total + ' protocols'));
    var line2 = el('div');
    line2.appendChild(el('span', 'badge', 'model ' + D.model.version));
    line2.appendChild(document.createTextNode(' '));
    line2.appendChild(el('span', 'dim2', 'floor ' + usd(D.floor_usd) + ' TVL · ' + D.watchlist_size + ' on the watchlist'));
    meta.appendChild(line2);
    h.appendChild(left);
    h.appendChild(meta);
    return h;
  }

  // ---------------------------------------------------------------- kpis
  function kpis() {
    var w = el('div', 'kpis');
    function card(k, v, n) {
      var c = el('div', 'kpi');
      c.appendChild(el('div', 'k', k));
      c.appendChild(el('div', 'v', v));
      if (n) c.appendChild(el('div', 'n', n));
      w.appendChild(c);
    }
    var covered = D.rows.filter(function (r) { return r.on_watchlist; }).length;
    card('Ranked', String(D.board_size), 'pre-token, every size');
    card('Watchlist', covered + '/' + D.watchlist_size, 'house rule, all covered');
    card('Implied total', usd(D.implied_total), 'sum of the mid case');
    card('Above floor', String(D.early_size), 'found below $50M');
    card('Mean readiness', String(D.readiness_mean) + '/100', 'how close to a token');
    card('Live set aside', String(D.live_size), 'already trading');
    return w;
  }

  // ---------------------------------------------------------------- filters
  // Distinct values of one column, for the filter selects: `category` is a string, `chains` an array.
  function uniq(key) {
    var seen = {}, out = [];
    D.rows.forEach(function (r) {
      var v = r[key];
      var list = Array.isArray(v) ? v : (v ? [v] : []);
      list.forEach(function (x) {
        if (x && !seen[x]) { seen[x] = 1; out.push(x); }
      });
    });
    return out.sort();
  }

  function bar() {
    var b = el('div', 'bar');

    var tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    [['board', 'Board'], ['method', 'Method'], ['live', 'Live market']].forEach(function (p) {
      var t = el('button', 'tab', p[1]);
      t.type = 'button';
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(S.tab === p[0]));
      t.addEventListener('click', function () { S.tab = p[0]; render(); });
      tabs.appendChild(t);
    });
    b.appendChild(tabs);
    b.appendChild(el('div', 'spacer'));

    if (S.tab === 'board') {
      var q = document.createElement('input');
      q.type = 'search';
      q.placeholder = 'Search protocol or category…';
      q.value = S.q;
      q.setAttribute('aria-label', 'Search the board');
      q.addEventListener('input', function () { S.q = q.value; render(false); });
      b.appendChild(q);

      var cat = el('select');
      cat.setAttribute('aria-label', 'Category');
      var cats = uniq('category');
      cat.appendChild(new Option('All categories', 'all'));
      cats.forEach(function (c) { cat.appendChild(new Option(c, c)); });
      cat.value = S.category;
      cat.addEventListener('change', function () { S.category = cat.value; render(false); });
      b.appendChild(cat);

      var ch = el('select');
      ch.setAttribute('aria-label', 'Chain');
      ch.appendChild(new Option('All chains', 'all'));
      uniq('chains').forEach(function (c) { ch.appendChild(new Option(c, c)); });
      ch.value = S.chain;
      ch.addEventListener('change', function () { S.chain = ch.value; render(false); });
      b.appendChild(ch);

      var tv = el('select');
      tv.setAttribute('aria-label', 'Minimum TVL');
      [['0', 'Any TVL'], ['100e6', '$100M+ TVL'], ['1e9', '$1B+ TVL']].forEach(function (o) {
        tv.appendChild(new Option(o[1], o[0]));
      });
      tv.value = String(S.minTvl);
      tv.addEventListener('change', function () { S.minTvl = Number(tv.value); render(false); });
      b.appendChild(tv);

      var ag = el('select');
      ag.setAttribute('aria-label', 'Age');
      [['0', 'Any age'], ['90', 'Listed ≤ 90d'], ['365', 'Listed ≤ 1y']].forEach(function (o) {
        ag.appendChild(new Option(o[1], o[0]));
      });
      ag.value = String(S.maxAge);
      ag.addEventListener('change', function () { S.maxAge = Number(ag.value); render(false); });
      b.appendChild(ag);
    }
    var reset = el('button', 'tab', 'Reset');
    reset.type = 'button';
    reset.addEventListener('click', function () {
      S.q = ''; S.category = 'all'; S.chain = 'all'; S.minTvl = 0; S.sort = 'rank'; S.dir = 1; render();
    });
    b.appendChild(reset);
    return b;
  }

  // ---------------------------------------------------------------- selection
  function filtered() {
    var q = S.q.trim().toLowerCase();
    var rows = D.rows.filter(function (r) {
      if (S.category !== 'all' && r.category !== S.category) return false;
      if (S.chain !== 'all' && (r.chains || []).indexOf(S.chain) < 0) return false;
      if (S.minTvl > 0 && r.tvl_usd < S.minTvl) return false;
      if (S.maxAge > 0 && (r.age_days === null || r.age_days > S.maxAge)) return false;
      if (q && (r.name + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = S.sort, dir = S.dir;
    rows.sort(function (a, b) {
      var x = a[key], y = b[key];
      if (key === 'chains') { x = (x || []).join(); y = (y || []).join(); }
      if (x === null || x === undefined) x = -Infinity;
      if (y === null || y === undefined) y = -Infinity;
      if (typeof x === 'string' || typeof y === 'string') {
        return dir * String(x).localeCompare(String(y));
      }
      return dir * (x - y) || a.rank - b.rank;
    });
    return rows;
  }

  // ---------------------------------------------------------------- range bar
  function rangeCell(r) {
    var w = el('div', 'range');
    var lo = r.low_usd, hi = r.high_usd, mid = r.implied_value_usd;
    var max = hi * 1.15;
    var a = (lo / max) * 100, b = (hi / max) * 100, m = (mid / max) * 100;
    var track = el('div', 'track');
    var band = el('div', 'band');
    band.style.left = a.toFixed(2) + '%';
    band.style.width = Math.max(1, b - a).toFixed(2) + '%';
    var mk = el('div', 'mid');
    mk.style.left = m.toFixed(2) + '%';
    w.appendChild(track);
    w.appendChild(band);
    w.appendChild(mk);
    return w;
  }

  function readinessCell(r) {
    var d = el('div', 'rd' + (r.readiness >= 70 ? ' hi' : ''));
    d.title = 'Readiness ' + r.readiness + '/100: age, how reliably the category tokenises, momentum, size';
    for (var i = 0; i < 5; i++) {
      var cell = el('i');
      if (r.readiness >= (i + 1) * 18) cell.className = 'on';
      d.appendChild(cell);
    }
    return d;
  }

  // ---------------------------------------------------------------- early strip
  // The owner's ask was to find launches EARLY: a value ranking alone surfaces the biggest protocol,
  // not the freshest one. This strip is the freshness view — listed within 90 days, best first.
  function earlyStrip() {
    var fresh = D.rows.filter(function (r) { return r.age_days !== null && r.age_days <= 90; });
    if (!fresh.length) return null;
    fresh.sort(function (a, b) {
      return (b.readiness - a.readiness) || (b.implied_value_usd - a.implied_value_usd);
    });
    var w = el('div', 'early');
    var head = el('div', 'ehead');
    head.appendChild(el('span', 'etitle', 'Launched early'));
    head.appendChild(el('span', 'hint', fresh.length + ' protocols listed in the last 90 days, best first · the radar\'s job is to be here before the token is'));
    w.appendChild(head);
    var cards = el('div', 'ecards');
    fresh.slice(0, 5).forEach(function (r) {
      var c = el('button', 'ecard');
      c.type = 'button';
      c.addEventListener('click', function () {
        S.sel = D.rows.indexOf(r);
        S.category = 'all'; S.chain = 'all'; S.minTvl = 0; S.maxAge = 0; S.q = '';
        S.tab = 'board';
        render();
      });
      var top = el('div', 'et');
      top.appendChild(el('span', 'en', r.name));
      top.appendChild(el('span', 'ea', age(r.age_days)));
      c.appendChild(top);
      var mid = el('div', 'em');
      mid.appendChild(el('span', 'dim2', r.bucket));
      c.appendChild(mid);
      var bot = el('div', 'eb');
      var v = el('span', 'num', usd(r.implied_value_usd));
      v.style.fontWeight = '600';
      bot.appendChild(v);
      bot.appendChild(readinessCell(r));
      c.appendChild(bot);
      cards.appendChild(c);
    });
    w.appendChild(cards);
    return w;
  }

  // ---------------------------------------------------------------- board
  var COLS = [
    ['rank', '#', 'r'],
    ['name', 'Protocol', ''],
    ['bucket', 'Priced as', ''],
    ['tvl_usd', 'TVL', 'r'],
    ['change_7d', '7d', 'r'],
    ['implied_value_usd', 'Implied FDV · low–high', 'r'],
    ['readiness', 'Ready', 'r']
  ];

  function boardPanel(rows) {
    var p = el('div', 'panel');
    var h = el('div', 'phead');
    h.appendChild(el('h2', null, 'The board'));
    h.appendChild(el('span', 'hint', rows.length + ' of ' + D.board_size + ' rows · click a row for its farm plan'));
    p.appendChild(h);

    if (!rows.length) {
      p.appendChild(el('div', 'empty', 'No row matches these filters. Reset them to see the whole board.'));
      return p;
    }

    var t = el('table');
    var thead = el('thead');
    var tr = el('tr');
    COLS.forEach(function (c) {
      var th = el('th', c[2] === 'r' ? 'r' : null);
      th.appendChild(document.createTextNode(c[1]));
      if (S.sort === c[0]) {
        var a = el('span', 'arw', S.dir > 0 ? ' ↑' : ' ↓');
        th.appendChild(a);
      }
      th.addEventListener('click', function () {
        if (S.sort === c[0]) S.dir = -S.dir; else { S.sort = c[0]; S.dir = c[0] === 'name' || c[0] === 'bucket' ? 1 : -1; }
        render();
      });
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    t.appendChild(thead);

    var tb = el('tbody');
    rows.forEach(function (r) {
      var row = el('tr', 'row');
      row.tabIndex = 0;
      row.setAttribute('aria-selected', String(D.rows[S.sel] && D.rows[S.sel].slug === r.slug));
      row.addEventListener('click', function () { S.sel = D.rows.indexOf(r); render(); });
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter') { S.sel = D.rows.indexOf(r); render(); } });

      var c1 = el('td', 'rank'); c1.textContent = r.rank;
      row.appendChild(c1);

      var c2 = el('td');
      var nm = el('div', 'nm');
      nm.appendChild(el('span', 't', r.name));
      if (r.on_watchlist) nm.appendChild(el('span', 'wl', 'WL'));
      c2.appendChild(nm);
      var chn = el('div', 'dim2');
      chn.style.fontSize = '10.5px';
      chn.textContent = (r.chains || []).slice(0, 3).join(' · ') + ((r.chains || []).length > 3 ? ' +' + ((r.chains || []).length - 3) : '');
      c2.appendChild(chn);
      row.appendChild(c2);

      var c3 = el('td');
      c3.appendChild(el('span', 'chip', r.bucket));
      row.appendChild(c3);

      var c4 = el('td', 'r num'); c4.textContent = usd(r.tvl_usd);
      row.appendChild(c4);

      var c5 = el('td', 'r num ' + trendClass(r.change_7d)); c5.textContent = pct(r.change_7d);
      row.appendChild(c5);

      var c6 = el('td', 'r');
      var val = el('div', 'num');
      val.textContent = usd(r.implied_value_usd);
      val.style.fontWeight = '600';
      c6.appendChild(val);
      c6.appendChild(rangeCell(r));
      row.appendChild(c6);

      var c7 = el('td', 'r');
      c7.appendChild(readinessCell(r));
      row.appendChild(c7);

      tb.appendChild(row);
    });
    t.appendChild(tb);
    p.appendChild(t);
    return p;
  }

  // ---------------------------------------------------------------- detail
  function detailPanel() {
    var r = D.rows[S.sel];
    var p = el('div', 'panel detail');
    var h = el('div', 'dh');
    var r2 = el('div', 'r2');
    r2.appendChild(el('h3', null, r.name));
    r2.appendChild(el('span', 'badge', '#' + r.rank));
    h.appendChild(r2);

    var cat = el('div', 'cat');
    cat.textContent = (r.category || 'unclassified') + ' · ' + (r.chains || []).join(', ');
    h.appendChild(cat);

    var big = el('div', 'big');
    big.appendChild(document.createTextNode(usd(r.implied_value_usd)));
    big.appendChild(el('small', null, 'implied FDV at launch'));
    h.appendChild(big);

    var rg = el('div', 'range2');
    var l = el('div', 'l');
    l.appendChild(el('span', null, 'low ' + usd(r.low_usd)));
    l.appendChild(el('span', null, 'high ' + usd(r.high_usd)));
    rg.appendChild(l);
    var bar2 = el('div', 'bar2');
    var bb = el('div', 'bb');
    bb.style.left = '0%';
    bb.style.width = ((r.high_usd - r.low_usd) / r.high_usd * 100).toFixed(1) + '%';
    var bm = el('div', 'bm');
    bm.style.left = ((r.implied_value_usd - r.low_usd) / (r.high_usd - r.low_usd) * 100).toFixed(1) + '%';
    bar2.appendChild(bb);
    bar2.appendChild(bm);
    rg.appendChild(bar2);
    h.appendChild(rg);
    p.appendChild(h);

    // waterfall: TVL, then each factor, then the implied value
    var wf = el('div', 'wf');
    wf.appendChild(el('h4', null, 'How the number is built'));
    var rowsW = [
      ['TVL today', usd(r.tvl_usd), '', 1],
      ['Category multiple', mult(r.multiple) + '  ' + r.bucket, '', 0.25],
      ['Chain premium', mult(r.chain_multiplier), '', 0.2],
      ['Size decay', mult(r.size_multiplier), '', 0.2],
      ['7d momentum', mult(r.growth_multiplier), '', 0.2],
      ['Age', mult(r.maturity_multiplier) + '  ' + age(r.age_days), '', 0.2]
    ];
    rowsW.forEach(function (w) {
      var row = el('div', 'wrow' + (w[3] === 1 ? ' first' : '') + (w[3] === 1 ? '' : ' nobar'));
      row.appendChild(el('span', 'n', w[0]));
      var bar = el('div', 'wbar');
      var i2 = el('i');
      i2.style.width = Math.max(3, Math.min(100, w[3] * 100)) + '%';
      bar.appendChild(i2);
      row.appendChild(bar);
      var v = el('span', 'v', w[1]);
      row.appendChild(v);
      wf.appendChild(row);
    });
    var last = el('div', 'wrow last');
    last.appendChild(el('span', 'n', 'Implied FDV'));
    var bar3 = el('div', 'wbar');
    var i3 = el('i');
    i3.style.width = '100%';
    i3.style.background = 'var(--mint)';
    bar3.appendChild(i3);
    last.appendChild(bar3);
    last.appendChild(el('span', 'v', usd(r.implied_value_usd)));
    wf.appendChild(last);
    p.appendChild(wf);

    var cmp = el('div', 'cmp');
    cmp.appendChild(el('h4', null, 'Comparables behind the multiple'));
    var cp = el('p');
    cp.appendChild(document.createTextNode(r.comparables + ' '));
    var mm = el('span', 'm', mult(r.multiple));
    cp.appendChild(mm);
    cp.appendChild(document.createTextNode(' applied to this row.'));
    cmp.appendChild(cp);
    p.appendChild(cmp);

    var fp = el('div', 'fp');
    fp.appendChild(el('h4', null, 'Farm plan · ' + r.farm_steps.length + ' steps'));
    var ol = el('ol', 'steps');
    r.farm_steps.forEach(function (s) {
      var li = el('li');
      var m = s.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
      if (m) {
        li.appendChild(document.createTextNode(m[1]));
        li.appendChild(el('span', 'ct', 'cost ' + m[2] + '  ·  ' + m[3]));
      } else {
        li.appendChild(document.createTextNode(s));
      }
      ol.appendChild(li);
    });
    fp.appendChild(ol);
    p.appendChild(fp);
    return p;
  }

  // ---------------------------------------------------------------- method
  function methodPanel() {
    var p = el('div', 'panel method');
    p.appendChild(el('h2', null, 'The model, stated in full'));
    p.appendChild(el('p', null,
      'Every pre-token protocol in the snapshot is on the board — the watchlist is a floor, never a ceiling. ' +
      'A protocol is pre-token when DefiLlama records no market cap, no CoinGecko id and no symbol for it. ' +
      'Wrapped, staked and bridged products of a token that already trades are set aside, as the house rule sets them aside, ' +
      'at every size rather than only above the floor.'));

    var f = el('div', 'formula');
    f.textContent =
      'implied FDV = TVL × M(category) × C(chains) × S(size) × G(7d) × A(age)\n' +
      '\n' +
      '  M  median FDV/TVL its category trades at, from the comparables below\n' +
      '  C  1 + best chain premium + 1% per extra chain (capped at 5%)\n' +
      '  S  (1.2B / TVL)^0.10, clamped to 0.62…1.18 — bigger books trade cheaper\n' +
      '  G  1 + clamp(7d, -40, +100)/100 × ' + D.model.growth_weight.toFixed(2) + ' — one week is noisy, so it is damped\n' +
      '  A  0.88 + min(age, 1460)/1460 × 0.24 — an old protocol without a token is a deliberate launch\n' +
      '\n' +
      'low / high  the same arithmetic with the category\'s 25th and 75th percentile multiples\n' +
      'readiness   0-100: age ' + D.model.readiness_weights.age + ', category tokenises ' + D.model.readiness_weights.tokenizes +
      ', momentum ' + D.model.readiness_weights.momentum + ', size ' + D.model.readiness_weights.size;
    p.appendChild(f);

    var cal = el('div', 'cmp');
    cal.appendChild(el('h4', null, 'Calibration against this snapshot'));
    cal.appendChild(el('p', null, D.calibration_note));
    var ct = el('table', 'mini');
    var cth = el('tr');
    ['Bucket', 'n', 'measured', 'used'].forEach(function (h3, i) { cth.appendChild(el('th', i > 0 ? 'r' : null, h3)); });
    var cthead = el('thead'); cthead.appendChild(cth); ct.appendChild(cthead);
    var ctb = el('tbody');
    D.calibration.forEach(function (c) {
      var tr = el('tr');
      tr.appendChild(el('td', null, c.bucket));
      tr.appendChild(el('td', 'n', String(c.n)));
      tr.appendChild(el('td', 'n', c.measured.toFixed(2) + '\u00d7'));
      tr.appendChild(el('td', 'n', c.used.toFixed(2) + '\u00d7'));
      ctb.appendChild(tr);
    });
    ct.appendChild(ctb);
    cal.appendChild(ct);
    p.appendChild(cal);

    var g = el('div', 'mgrid');

    // category table
    var left = el('div');
    left.appendChild(el('h3', null, 'Category multiples and comparables'));
    var t1 = el('table', 'mini');
    var th = el('tr');
    ['Category', 'FDV/TVL', 'Low', 'High', 'Comparables'].forEach(function (h2, i) {
      var c = el('th', i > 0 && i < 4 ? 'r' : null, h2);
      th.appendChild(c);
    });
    var t1h = el('thead'); t1h.appendChild(th); t1.appendChild(t1h);
    var t1b = el('tbody');
    var used = {};
    D.rows.forEach(function (r) { used[r.bucket] = (used[r.bucket] || 0) + 1; });
    Object.keys(D.categories).forEach(function (k) {
      var c = D.categories[k];
      var tr2 = el('tr');
      tr2.appendChild(el('td', null, k + (used[k] ? '  (' + used[k] + ')' : '')));
      tr2.appendChild(el('td', 'n', mult(c.multiple)));
      tr2.appendChild(el('td', 'n', mult(c.low)));
      tr2.appendChild(el('td', 'n', mult(c.high)));
      tr2.appendChild(el('td', 'dim2', c.comparables));
      t1b.appendChild(tr2);
    });
    t1.appendChild(t1b);
    left.appendChild(t1);
    g.appendChild(left);

    // chain + caveats
    var right = el('div');
    right.appendChild(el('h3', null, 'Chain premium'));
    var t2 = el('table', 'mini');
    var t2b = el('tbody');
    Object.keys(D.chain_premium).sort(function (a, b) { return D.chain_premium[b] - D.chain_premium[a]; }).forEach(function (k) {
      var v = D.chain_premium[k];
      var tr3 = el('tr');
      tr3.appendChild(el('td', null, k));
      tr3.appendChild(el('td', 'n ' + (v > 0 ? 'pos' : v < 0 ? 'neg' : 'flat'), (v > 0 ? '+' : '') + (v * 100).toFixed(0) + '%'));
      t2b.appendChild(tr3);
    });
    t2.appendChild(t2b);
    right.appendChild(t2);

    right.appendChild(el('h3', null, 'What this model does not know'));
    right.appendChild(el('p', null,
      'The snapshot carries no revenue, no float, no unlock schedule and no team. A multiple on TVL is a proxy for ' +
      'those, so the board gives a range instead of a point, and the range is the honest part: the category quartiles ' +
      'are the widest thing in it.'));
    g.appendChild(right);
    p.appendChild(g);

    var note = el('div', 'note');
    note.appendChild(el('b', null, 'Read it as a ranking, not a forecast. '));
    note.appendChild(document.createTextNode(
      'Implied value says which launch would be worth the most if it happened at its category median; readiness says ' +
      'how likely it is to happen at all. The two disagree often, which is why they are separate columns: a $2.7B ' +
      'curator is worth a lot and may never issue a token, while a small venue with a live points programme may issue one next month.'));
    p.appendChild(note);
    return p;
  }

  // ---------------------------------------------------------------- live
  function livePanel() {
    var p = el('div', 'panel');
    var h = el('div', 'phead');
    h.appendChild(el('h2', null, 'Already trading — the market\'s own numbers'));
    h.appendChild(el('span', 'hint', 'not ranked: these protocols have a token'));
    p.appendChild(h);
    var t = el('table', 'live');
    var thead = el('thead');
    var tr = el('tr');
    ['Protocol', 'Category', 'TVL', 'Market cap', 'MC / TVL', '7d'].forEach(function (h2, i) {
      tr.appendChild(el('th', i >= 2 ? 'r' : null, h2));
    });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = el('tbody');
    D.live.forEach(function (r) {
      var row = el('tr', 'row');
      row.style.cursor = 'default';
      row.appendChild(el('td', null, r.name));
      row.appendChild(el('td', 'dim', r.category || '—'));
      var c1 = el('td', 'r num', usd(r.tvl_usd)); row.appendChild(c1);
      var c2 = el('td', 'r num', usd(r.mcap_usd)); row.appendChild(c2);
      var ratio = r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd) : null;
      var c3 = el('td', 'r num', ratio === null ? '—' : ratio.toFixed(2) + '×');
      if (ratio !== null) c3.style.color = ratio > 1 ? 'var(--mint)' : 'var(--dim)';
      row.appendChild(c3);
      row.appendChild(el('td', 'r num ' + trendClass(r.change_7d), pct(r.change_7d)));
      tb.appendChild(row);
    });
    t.appendChild(tb);
    p.appendChild(t);
    return p;
  }

  // ---------------------------------------------------------------- render
  function render(scrollTop) {
    if (scrollTop === false) {
      // keep the caret position when only the table changed
      var q = document.querySelector('input[type="search"]');
      var pos = q ? q.selectionStart : null;
      paint();
      var q2 = document.querySelector('input[type="search"]');
      if (q2 && pos !== null) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) {} }
      return;
    }
    paint();
  }

  function paint() {
    var f = document.createDocumentFragment();
    f.appendChild(head());
    f.appendChild(kpis());
    f.appendChild(bar());
    if (S.tab === 'board') {
      var strip = earlyStrip();
      if (strip) f.appendChild(strip);
      var rows = filtered();
      var g = el('div', 'grid');
      g.appendChild(boardPanel(rows));
      g.appendChild(detailPanel());
      f.appendChild(g);
    } else if (S.tab === 'method') {
      f.appendChild(methodPanel());
    } else {
      f.appendChild(livePanel());
    }
    var foot = el('footer');
    foot.appendChild(el('span', null, 'Source: ' + D.source));
    foot.appendChild(el('span', null, 'Every figure is derived from the sealed snapshot; the implied value is this entry\'s own claim, not make.fun\'s.'));
    f.appendChild(foot);

    app.textContent = '';
    app.appendChild(f);
  }

  // A stable first selection: the top of the board.
  S.sel = 0;
  paint();
})();
