// Ring Fence screen and taps. The puzzle rules live in puzzle.js. Rules: see SPEC.md.
{
  const SIZES = [5, 7, 10], LEVELS = ['Easy', 'Medium', 'Hard'], KEY = 'ring-fence-v2';
  const FENCE = 1, CROSS = 2;
  const $ = id => document.getElementById(id);

  let size = 5, level = 1, mode = 'fence';
  let screen = 'menu';     // menu, making, game
  let g = null;            // { n, level, clues, answer, marks, past, done, time, hints }. time is in seconds. marks has one entry per side: 0, FENCE or CROSS
  let tab = 'play';
  let tip = null;          // the hint on show: { sides, value, why, square or dot }
  let asking = null;       // what to do if the player taps yes

  // ----- Remember the puzzle if the page reloads -----
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ size, level, g })); } catch {} };
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && SIZES.includes(d.size) && [1, 2, 3].includes(d.level)) {
      size = d.size; level = d.level;
      const p = d.g;
      if (p && SIZES.includes(p.n) && p.clues.length === p.n * p.n && p.marks.length === RF.board(p.n).sides && p.answer.length === p.marks.length && Array.isArray(p.past) && !p.done) { g = p; screen = 'game'; }
    }
  } catch {}

  // ----- Making puzzles in the background -----
  let worker = null, jobs = 0, waiting = {}, ready = {};   // ready['7-2'] is a promise of the next 7x7 Medium
  try {
    worker = new Worker('puzzle.js');
    worker.onmessage = e => { waiting[e.data.id]?.done(e.data.puzzle); delete waiting[e.data.id]; };
    // No background worker here, so make the puzzles on the page instead.
    worker.onerror = () => { worker = null; const w = waiting; waiting = {}; for (const j of Object.values(w)) j.done(RF.make(j.n, j.level)); };
  } catch { worker = null; }
  const order = (n, level) => new Promise(done => {
    if (!worker) return setTimeout(() => done(RF.make(n, level)), 50);
    waiting[++jobs] = { n, level, done };
    worker.postMessage({ id: jobs, n, level });
  });
  const prepare = (n, level) => ready[n + '-' + level] ??= order(n, level);

  async function start() {
    const n = size, l = level, key = n + '-' + l;
    screen = 'making'; asking = tip = null; draw();
    const p = await prepare(n, l);
    delete ready[key];
    g = { n, level: l, clues: p.clues, answer: p.answer, marks: Array(RF.board(n).sides).fill(0), past: [], done: false, time: 0, hints: 0 };
    screen = 'game'; mode = 'fence';
    save(); draw();
    if (worker) prepare(n, l);   // have the next one waiting
  }

  // ----- Playing -----
  function change(marks) {
    g.past.push(g.marks.join(''));
    if (g.past.length > 500) g.past.shift();
    g.marks = marks;
    if (RF.solved(g.n, g.clues, marks.map(m => m === FENCE))) g.done = true;
    save();
  }
  // The side nearest to a point, measured in squares from the top left corner of the grid.
  function nearest(x, y) {
    const { n, H, V } = RF.board(g.n), cap = (v, top) => Math.max(0, Math.min(top, v));
    if (x < -.5 || y < -.5 || x > n + .5 || y > n + .5) return -1;
    const hr = cap(Math.round(y), n), hc = cap(Math.floor(x), n - 1), vr = cap(Math.floor(y), n - 1), vc = cap(Math.round(x), n);
    const dh = Math.abs(y - hr) , dv = Math.abs(x - vc);
    if (dh > .38 && dv > .38 && x > 0 && y > 0 && x < n && y < n) return -1;   // dead centre of a square: too unclear, so ignore it
    // Near a corner, pick the line that the finger is more along than beside.
    return dh <= dv ? H(hr, hc) : V(vr, vc);
  }
  $('board').onclick = e => {
    if (!g || g.done || asking) return;
    const box = $('board').getBoundingClientRect(), k = (g.n + 2 * PAD) / box.width;
    const i = nearest((e.clientX - box.left) * k - PAD, (e.clientY - box.top) * k - PAD);
    if (i < 0) return;
    tip = null;
    const want = mode === 'fence' ? FENCE : CROSS, marks = [...g.marks];
    marks[i] = marks[i] === want ? 0 : want;
    change(marks); draw();
  };

  // ----- Clock: runs only while an unfinished puzzle is on screen -----
  const clock = t => `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`;
  setInterval(() => {
    if (screen !== 'game' || tab !== 'play' || g.done || document.hidden) return;
    g.time++;
    $('clock').textContent = clock(g.time);
    if (g.time % 5 === 0) save();
  }, 1000);

  // ----- Drawing -----
  const PAD = .4;
  function drawBoard() {
    const { n, clues, marks, done } = g, b = RF.board(n), line = [];
    for (let e = 0; e < b.sides; e++) {
      const [p, q] = b.ends[e], at = i => [i % (n + 1), i / (n + 1) | 0], [x1, y1] = at(p), [x2, y2] = at(q);
      const l = `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`, x = (x1 + x2) / 2, y = (y1 + y2) / 2, d = .11;
      if (marks[e] === FENCE) line.push(`<line class="fence" ${l}/>`);
      else {
        line.unshift(`<line class="guide" ${l}/>`);
        if (marks[e] === CROSS && !done) line.push(`<path class="cross" d="M${x - d} ${y - d}L${x + d} ${y + d}M${x + d} ${y - d}L${x - d} ${y + d}"/>`);
      }
    }
    if (tip) for (const e of tip.sides) {
      const [p, q] = b.ends[e], x1 = p % (n + 1), y1 = p / (n + 1) | 0, x2 = q % (n + 1), y2 = q / (n + 1) | 0, x = (x1 + x2) / 2, y = (y1 + y2) / 2, d = .14;
      line.push(tip.value === CROSS ? `<path class="cross next" style="stroke-width:.08" d="M${x - d} ${y - d}L${x + d} ${y + d}M${x + d} ${y - d}L${x - d} ${y + d}"/>`
        : `<line class="fence next${tip.value ? '' : ' drop'}" ${tip.value ? '' : 'stroke-dasharray=".12 .2"'} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    }
    let fill = '', nums = '', posts = '';
    for (let r = 0; r < n; r++) for (let c = 0, inside = false; c < n; c++) {
      if (marks[b.V(r, c)] === FENCE) inside = !inside;
      if (done && inside) fill += `<rect class="inside" x="${c}" y="${r}" width="1.01" height="1.01"/>`;
      const i = r * n + c, k = clues[i];
      if (k < 0) continue;
      const has = b.squares[i].filter(e => marks[e] === FENCE).length;
      nums += `<text class="${has > k ? 'over' : has === k ? 'met' : ''}" x="${c + .5}" y="${r + .52}">${k}</text>`;
    }
    for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) posts += `<circle class="post" cx="${c}" cy="${r}" r=".055"/>`;
    if (tip?.square !== undefined) fill += `<rect class="look" x="${tip.square % n}" y="${tip.square / n | 0}" width="1" height="1"/>`;
    if (tip?.dot !== undefined) posts += `<circle class="ring" cx="${tip.dot % (n + 1)}" cy="${tip.dot / (n + 1) | 0}" r=".2"/>`;
    const el = $('board');
    el.setAttribute('viewBox', `${-PAD} ${-PAD} ${n + 2 * PAD} ${n + 2 * PAD}`);
    el.setAttribute('aria-label', `${n} by ${n} puzzle board, ${marks.filter(m => m === FENCE).length} fences placed`);
    el.classList.toggle('done', done);
    el.innerHTML = fill + line.join('') + posts + nums;
  }
  function draw() {
    const say = (t, h) => { $('title').textContent = t; $('hint').textContent = h; };
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
    $('play').hidden = tab !== 'play';
    $('rules').hidden = tab !== 'rules';
    $('clock').hidden = screen !== 'game';
    $('menu').hidden = screen !== 'menu';
    $('game').hidden = screen !== 'game';
    $('sizes').innerHTML = SIZES.map(n => `<button data-size="${n}" aria-pressed="${n === size}">${n}x${n}</button>`).join('');
    $('levels').innerHTML = LEVELS.map((l, i) => `<button data-level="${i + 1}" aria-pressed="${i + 1 === level}">${l}</button>`).join('');
    $('resume').hidden = !g || g.done;
    if (screen === 'menu') say('Pick a puzzle', 'Build one closed loop of fences that fits every number.');
    if (screen === 'making') say('Making your puzzle', 'Bigger boards can take a few seconds.');
    if (screen !== 'game') return;
    drawBoard();
    $('clock').textContent = clock(g.time);
    const name = `${g.n}x${g.n} ${LEVELS[g.level - 1]}`;
    if (g.done) say('Solved!', `${name} in ${clock(g.time)}${g.hints ? `, with ${g.hints} hint${g.hints > 1 ? 's' : ''}` : ', with no hints'}.`);
    else say(name, mode === 'fence' ? 'Tap a side to add a fence. Tap a fence to remove it.' : 'Tap a side to add a cross. Tap a cross to remove it.');
    $('tools').hidden = g.done || !!asking || !!tip;
    $('tip').hidden = !tip;
    if (tip) $('why').textContent = tip.why;
    $('after').hidden = !g.done;
    $('ask').hidden = !asking;
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('undo').disabled = !g.past.length;
    $('clear').disabled = !g.marks.some(Boolean);
  }
  function ask(question, yes, then) {
    asking = then; $('question').textContent = question; $('yes').textContent = yes; draw(); $('no').focus();
  }
  // Small still pictures for the Rules tab. Lines are [x1, y1, x2, y2].
  function picture(id, w, h, { nums = [], fences = [], next = [], crosses = [] }) {
    let o = '';
    for (let y = 0; y <= h; y++) o += `<line class="guide" x1="0" y1="${y}" x2="${w}" y2="${y}"/>`;
    for (let x = 0; x <= w; x++) o += `<line class="guide" x1="${x}" y1="0" x2="${x}" y2="${h}"/>`;
    const line = (c, [a, b, c2, d]) => `<line class="${c}" x1="${a}" y1="${b}" x2="${c2}" y2="${d}"/>`;
    o += fences.map(f => line('fence', f)).join('') + next.map(f => line('fence next', f)).join('');
    o += crosses.map(([x, y]) => `<path class="cross" style="stroke-width:.07" d="M${x - .12} ${y - .12}l.24 .24M${x + .12} ${y - .12}l-.24 .24"/>`).join('');
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) o += `<circle class="post" cx="${x}" cy="${y}" r=".06"/>`;
    o += nums.map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('');
    $(id).insertAdjacentHTML('afterbegin', `<svg viewBox="-.4 -.4 ${w + .8} ${h + .8}" aria-hidden="true">${o}</svg>`);
  }
  picture('pic-loop', 3, 3, {
    nums: [[.5, .5, 3], [1.5, .5, 2], [2.5, .5, 1], [1.5, 1.5, 2], [.5, 2.5, 1], [2.5, 2.5, 3]],
    fences: [[0, 0, 2, 0], [2, 0, 2, 2], [2, 2, 3, 2], [3, 2, 3, 3], [3, 3, 1, 3], [1, 3, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]
  });
  picture('pic-dead', 2, 2, { nums: [[1.5, 1.5, 0], [.5, 1.72, '?']], next: [[0, 2, 1, 2]], crosses: [[1.5, 1], [1.5, 2], [1, 1.5], [2, 1.5]] });
  picture('pic-on', 2, 2, { fences: [[0, 1, 1, 1]], next: [[1, 1, 1, 2]], crosses: [[1, .5], [1.5, 1]] });

  // ----- Buttons -----
  const on = (id, f) => { $(id).onclick = e => { f(e); draw(); }; };
  document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; draw(); }; });
  on('help', () => { tip = RF.hint(g.n, g.clues, g.marks, g.answer); g.hints++; save(); });
  on('tipno', () => { tip = null; });
  on('tipyes', () => { const t = tip; tip = null; change(g.marks.map((m, i) => t.sides.includes(i) ? t.value : m)); });
  const toMenu = () => { size = g.n; level = g.level; screen = 'menu'; };
  on('sizes', e => { size = +(e.target.dataset.size || size); });
  on('levels', e => { level = +(e.target.dataset.level || level); });
  $('start').onclick = start;
  on('resume', () => { screen = 'game'; });
  document.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { mode = b.dataset.mode; draw(); }; });
  on('undo', () => { if (g.past.length) { g.marks = [...g.past.pop()].map(Number); save(); } });
  $('clear').onclick = () => ask('Are you sure? This removes every fence and cross. The puzzle stays the same.', 'Clear all', () => change(g.marks.map(() => 0)));
  addEventListener('pagehide', save);
  on('leave', toMenu);
  on('change', toMenu);
  $('another').onclick = () => { size = g.n; level = g.level; start(); };
  on('no', () => { asking = null; });
  on('yes', () => { const f = asking; asking = null; f?.(); });
  draw();
}
