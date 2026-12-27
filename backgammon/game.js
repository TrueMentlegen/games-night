// Backgammon. Rules: see SPEC.md.
// n[0..23] holds the pieces on each point: positive = Blue, negative = Orange. Point 0 is Blue's 1-point.
// Blue travels 23 -> 0 and Orange 0 -> 23. "BAR" as a start means coming in from the bar. "OFF" as an end means taken off the board.
{
  const BAR = 24, OFF = 25, NAMES = ['Blue', 'Orange'];
  const sign = o => o ? -1 : 1;
  const dist = (o, i) => i === BAR ? 25 : o ? 24 - i : i + 1;   // pips left to travel to get off
  const at = (o, d) => o ? 24 - d : d - 1;                       // point that is d pips from off
  const has = (g, o, i) => i === BAR ? g.bar[o] : Math.max(0, g.n[i] * sign(o));

  // Every move one die allows, ignoring the "use both dice" rule.
  function single(g, o, die) {
    const spots = g.bar[o] ? [BAR] : [...Array(24).keys()].filter(i => has(g, o, i));
    const far = Math.max(0, ...spots.map(i => dist(o, i)));
    return spots.flatMap(f => {
      const d = dist(o, f) - die;
      if (d > 0) { const t = at(o, d); return g.n[t] * sign(o) >= -1 ? [{ f, t, die }] : []; }
      return far <= 6 && (d === 0 || dist(o, f) === far) ? [{ f, t: OFF, die }] : [];
    });
  }
  function go(g, o, m) {
    const k = sign(o), h = { n: [...g.n], bar: [...g.bar], off: [...g.off], hit: false };
    if (m.f === BAR) h.bar[o]--; else h.n[m.f] -= k;
    if (m.t === OFF) h.off[o]++;
    else {
      if (h.n[m.t] === -k) { h.n[m.t] = 0; h.bar[1 - o]++; h.hit = true; }
      h.n[m.t] += k;
    }
    return h;
  }
  const less = (rest, die) => { const r = [...rest]; r.splice(r.indexOf(die), 1); return r; };
  // Most dice that can still be used from here.
  function depth(g, o, rest) {
    let best = 0;
    for (const die of new Set(rest)) for (const m of single(g, o, die)) {
      best = Math.max(best, 1 + depth(go(g, o, m), o, less(rest, die)));
      if (best === rest.length) return best;
    }
    return best;
  }
  // Moves allowed now: must use as many dice as possible, and the higher one if only one can be used.
  function moves(s) {
    if (s.over || s.phase !== 'move') return [];
    const o = s.turn, max = depth(s, o, s.rest);
    if (!max) return [];
    let L = [...new Set(s.rest)].flatMap(die => single(s, o, die).filter(m => 1 + depth(go(s, o, m), o, less(s.rest, die)) === max));
    if (max === 1 && s.rest.length === 2 && s.rest[0] !== s.rest[1]) {
      const top = Math.max(...L.map(m => m.die));
      L = L.filter(m => m.die === top);
    }
    return L;
  }
  const spread = (a, b) => a === b ? [a, a, a, a] : [a, b];
  const pips = (s, o) => s.n.reduce((t, _, i) => t + has(s, o, i) * dist(o, i), s.bar[o] * 25);
  const snap = s => ({ n: s.n, bar: s.bar, off: s.off, rest: s.rest, last: s.last });
  const source = (s, ui, L) => s.bar[s.turn] ? BAR : L.some(m => m.f === ui.sel) ? ui.sel : undefined;
  const pick = (L, f, t) => L.filter(m => m.f === f && m.t === t).sort((a, b) => a.die - b.die)[0];

  GN.add({
    id: 'backgammon', title: ['Back', 'gammon'], moves, depth, single,
    blurb: 'Race all 15 pieces home and off the board.',
    lobby: 'Each player rolls one die. The higher roll goes first.',
    init(_, rng) {
      const d = () => 1 + Math.floor(rng() * 6);
      let a = d(), b = d();
      while (a === b) { a = d(); b = d(); }
      const n = Array(24).fill(0);
      for (const [d, k] of [[24, 2], [13, 5], [8, 3], [6, 5]]) { n[d - 1] += k; n[24 - d] -= k; }
      const turn = a > b ? 0 : 1;
      return { turn, phase: 'move', n, bar: [0, 0], off: [0, 0], dice: [a, b], rest: [a, b], back: [], last: [],
        note: `Blue rolled ${a} and Orange rolled ${b}. ${NAMES[turn]} goes first and uses both dice. ` };
    },
    legal: s => s.over ? [] : s.phase === 'roll' ? [{ k: 'roll' }] : s.phase === 'end' ? [{ k: 'end' }] : moves(s).map(m => ({ k: 'go', f: m.f, t: m.t })),
    act(s, a, who, rng) {
      if (a.k === 'roll' && s.phase === 'roll') {
        const x = 1 + Math.floor(rng() * 6), y = 1 + Math.floor(rng() * 6);
        s.dice = [x, y]; s.rest = spread(x, y); s.back = []; s.last = []; s.phase = 'move';
        if (!moves(s).length) { s.phase = 'end'; s.note = `${NAMES[who]} rolled ${x} and ${y} but has no legal move. `; }
        return true;
      }
      if (a.k === 'back' && s.back.length && s.phase !== 'roll') {
        Object.assign(s, s.back.pop()); s.phase = 'move';
        return true;
      }
      if (a.k === 'end' && s.phase === 'end') {
        s.turn = 1 - who; s.phase = 'roll'; s.back = []; s.rest = [];
        return true;
      }
      if (a.k === 'go') {
        const m = pick(moves(s), a.f, a.t);
        if (!m) return false;
        s.back.push(snap(s));
        const { hit, ...g } = go(s, who, m);
        Object.assign(s, g);
        s.rest = less(s.rest, m.die); s.last = [m.f, m.t];
        if (hit) s.note = `Hit! ${NAMES[1 - who]} has a piece on the bar. `;
        if (s.off[who] === 15) { s.back = []; s.over = { win: who, why: `All 15 pieces are off. ${NAMES[1 - who]} still had ${15 - s.off[1 - who]} to go.` }; }
        else if (!s.rest.length || !moves(s).length) s.phase = 'end';
        return true;
      }
      return false;
    },
    status(s, ui) {
      if (s.phase === 'roll') return ['roll the dice', 'Tap Roll dice to start your turn.'];
      if (s.phase === 'end') return ['end your turn', s.rest.length ? (s.back.length ? 'No more legal moves with the dice left.' : 'There is nothing you can move.') : 'Both dice are used.'];
      if (s.bar[s.turn]) return ['come in from the bar', 'Tap a green point to bring your piece back in.'];
      return ['move a piece', source(s, ui, moves(s)) === undefined ? 'Tap an outlined piece.' : 'Tap a green point.'];
    },
    tap(s, ui, i) {
      const L = moves(s), f = source(s, ui, L);
      if (f !== undefined && pick(L, f, i)) return { k: 'go', f, t: i };
      if (f !== BAR && f !== i && L.some(m => m.f === i)) ui.sel = i; else delete ui.sel;
    },
    press(s, ui, id) { return id === 'off' ? { k: 'go', f: source(s, ui, moves(s)), t: OFF } : { k: id }; },
    buttons(s, ui) {
      const L = moves(s), f = source(s, ui, L), out = [];
      if (f !== undefined && pick(L, f, OFF)) out.push({ id: 'off', label: 'Take it off the board', cls: 'green wide' });
      if (s.phase !== 'roll') out.push({ id: 'back', label: 'Take back move', cls: 'wide', off: !s.back.length });
      return out;
    },
    counts: s => [['Off', s.off], ['Pips', [pips(s, 0), pips(s, 1)]]],
    board(s, ui, { mine, flip }) {
      const L = mine ? moves(s) : [], f = mine ? source(s, ui, L) : undefined;
      const stack = (o, k) => Array.from({ length: Math.min(k, 5) }, (_, j) => GN.piece(o, j === Math.min(k, 5) - 1 && k > 5 ? k : '')).join('');
      const point = (v, top) => {
        const i = flip ? 23 - v : v, k = s.n[i], o = k < 0 ? 1 : 0, goHere = f !== undefined && pick(L, f, i);
        const cls = [top ? 'top' : 'bot', v % 2 ? 'odd' : '', goHere && 'go', i === f && 'sel', L.some(m => m.f === i) && 'can', s.last.includes(i) && 'last'].filter(Boolean).join(' ');
        return `<button class="bp ${cls}" data-i="${i}" aria-label="Point ${v + 1}, ${k ? Math.abs(k) + ' ' + NAMES[o] : 'empty'}${goHere ? ', can move here' : ''}">${stack(o, Math.abs(k))}${goHere ? '<i class="dot"></i>' : ''}</button>`;
      };
      const bar = o => `<div class="bar ${f === BAR && o === s.turn ? 'sel' : ''}" aria-label="Bar: ${s.bar[o]} ${NAMES[o]}">${stack(o, s.bar[o])}</div>`;
      const far = flip ? 0 : 1, row = a => a.map(v => point(v, v > 11)).join('');
      const PIP = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
      const left = [...s.rest], shown = s.dice[0] === s.dice[1] ? Array(4).fill(s.dice[0]) : s.dice;
      const dice = s.phase === 'roll' ? '' : shown.map(d => {
        const k = left.indexOf(d); if (k >= 0) left.splice(k, 1);
        return `<svg class="die o${s.turn}${k < 0 ? ' used' : ''}" viewBox="0 0 30 30" role="img" aria-label="${d}${k < 0 ? ', used' : ''}"><rect width="30" height="30" rx="6"/>${PIP[d].map(p => `<circle cx="${7 + p % 3 * 8}" cy="${7 + (p / 3 | 0) * 8}" r="2.7"/>`).join('')}</svg>`;
      }).join('');
      // One arrow per colour along its whole route. "outer" starts top right and ends bottom right; "inner" is the reverse.
      const route = o => `<div class="route ${(o === 0) !== flip ? 'outer' : 'inner'} r${o}${o === s.turn && !s.over ? ' now' : ''}" aria-hidden="true"><b>${NAMES[o]} home</b></div>`;
      // Roll and End turn sit on the board itself, so there's no scrolling each turn.
      const button = !mine || s.phase === 'move' ? '' : s.phase === 'roll' ? '<button class="btn gold" data-b="roll">Roll dice</button>' : '<button class="btn gold" data-b="end">End turn</button>';
      return `<style>.mid .btn{min-height:44px;padding:4px 22px}.bg{display:grid;grid-template-columns:repeat(6,minmax(0,1fr)) minmax(0,1.05fr) repeat(6,minmax(0,1fr));background:var(--tile);border-radius:7px;overflow:hidden}
      .bp,.bar{height:clamp(150px,44vw,214px);display:flex;flex-direction:column;align-items:center;position:relative;background:none}
      .bp.bot,.bar.low{flex-direction:column-reverse}
      .bp::before{content:"";position:absolute;inset:0 1px;background:var(--tile2);clip-path:polygon(0 0,100% 0,50% 88%)}.bp.bot::before{clip-path:polygon(0 100%,100% 100%,50% 12%)}
      .bp.odd::before{background:#46549f}.bp.last::before{background:#7a6728}.bp.go::before{background:var(--go);clip-path:none}
      .bp .pc,.bar .pc{position:relative;width:92%;aspect-ratio:1;flex:none;font-size:13px;font-weight:800;box-shadow:inset 0 0 0 1.5px #0b102088}
      .bp.can .pc:last-of-type{box-shadow:0 0 0 2px var(--ink)}.bp.sel .pc:last-of-type{box-shadow:0 0 0 3px var(--gold)}
      .bp .dot{position:absolute;width:12px;bottom:8px}.bp.bot .dot{bottom:auto;top:8px}
      .bg{position:relative}.route{position:absolute;pointer-events:none;top:50%;transform:translateY(-50%);border:3px solid var(--c);border-right:0;border-radius:14px 0 0 14px;opacity:.6;z-index:1}
      .r0{--c:var(--a)}.r1{--c:var(--b)}.route.now{opacity:.95}
      .route.outer{left:5px;right:16px;height:124px}.route.inner{left:16px;right:16px;height:84px}
      .route::after{content:"";position:absolute;right:-11px;border:8px solid transparent;border-right:0;border-left:12px solid var(--c)}.outer::after{bottom:-9.5px}.inner::after{top:-9.5px}
      .route b{position:absolute;right:12px;font-size:12px;line-height:17px;padding:0 7px;border-radius:9px;background:var(--c);color:#0b1020}.outer b{bottom:-10px}.inner b{top:-10px}
      .bp .dot{z-index:2}.mid>*{position:relative;z-index:2}
      .bar{background:var(--bg);justify-content:flex-end}.bar.sel .pc{box-shadow:0 0 0 3px var(--gold)}
      .mid{grid-column:1/-1;min-height:54px;display:flex;gap:8px;align-items:center;justify-content:center;background:var(--bg)}
      .die{width:34px;height:34px;fill:var(--a)}.die.o1{fill:var(--b)}.die circle{fill:#0b1020}.die.used{opacity:.3}</style>
      <div class="frame"><div class="bg">${row([12, 13, 14, 15, 16, 17])}${bar(1 - far)}${row([18, 19, 20, 21, 22, 23])}<div class="mid">${dice}${button}</div>${row([11, 10, 9, 8, 7, 6])}${bar(far).replace('class="bar', 'class="bar low')}${row([5, 4, 3, 2, 1, 0])}${route(0)}${route(1)}</div></div>`;
    },
    rules: `<h2>Aim</h2><p>Be first to bring all 15 of your pieces home and take them off the board.</p>
    <h2>Direction</h2><ul><li>The arrows on the board show each colour's route and where its home is. The brighter arrow is for whoever's turn it is.</li><li>Blue starts in the top right, goes round anticlockwise and finishes in the bottom right.</li><li>Orange goes the opposite way and finishes in the top right.</li><li>Online, the board is turned so your own home is always bottom right.</li></ul>
    <h2>Starting</h2><p>Each player rolls one die. The higher roll goes first and uses both of those dice. Ties are rolled again.</p>
    <h2>Moving</h2><ul><li>Roll two dice. Each die moves one piece that many points. One piece can use both.</li><li>A double gives you four moves of that number.</li><li>You can't land on a point held by two or more enemy pieces.</li><li>You must use both dice if you can (all four for a double). If you can only use one of them, you must use the higher one if possible.</li><li>If you can't move at all, your turn ends.</li></ul>
    <h2>Hitting</h2><ul><li>Land on a single enemy piece and it goes to the bar in the middle.</li><li>A player with a piece on the bar must bring it back in before moving anything else. It comes in at the far end from their home, on the point matching a die.</li></ul>
    <h2>Taking pieces off</h2><ul><li>Once all your pieces are in your home (the last six points), you can take them off.</li><li>A die takes a piece off the point with that number. A higher die can take one off your furthest point, if nothing is further back.</li><li>If a piece is hit, it must get home again before you take off any more.</li></ul>
    <h2>Pips</h2><p>The Pips number is how many points your pieces still have to travel in total. Lower means you're ahead.</p><h2>Winning</h2><p>First to take off all 15 wins the game. There is no doubling cube and no extra points.</p>`
  });
}
