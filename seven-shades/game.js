// Seven Shades. Rules: see SPEC.md. Cups are 0-6, left to right.
{
  const SHADE = [0, 1, 2, 3, 2, 1, 0], NAMES = ['Blue', 'Orange'];
  const WORD = ['black', 'dark grey', 'light grey', 'white'];
  const INK = [['#15161c', '#7d86b8'], ['#555a68', '#8c92a6'], ['#a7acba', '#d4d8e4'], ['#fafaf7', '#ffffff']];   // [cup, rim]
  const whole = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  const sum = c => c.reduce((t, n) => t + (n ?? 0), 0);

  // Why a set-up isn't allowed yet, or '' if it's fine.
  function problem(c) {
    if (!Array.isArray(c) || c.length !== 7 || c.some(n => n !== null && !whole(n, 9))) return 'Each cup needs a number from 0 to 9.';
    if (c.some(n => n !== null && c.filter(m => m === n).length > 2)) return 'You only have two of each number.';
    const set = c.filter(n => n !== null);
    if (set.some((n, i) => i && n < set[i - 1])) return 'Numbers must go from lowest to highest, left to right.';
    if (sum(c) > 30) return `The total is ${sum(c)}. It must be 30 or less.`;
    const left = c.filter(n => n === null).length;
    return left ? `${left} ${left === 1 ? 'cup' : 'cups'} still to fill.` : '';
  }
  const draft = ui => ui.draft ||= { cups: Array(7).fill(null), sel: 0 };
  const unused = (s, o) => [...Array(7).keys()].filter(i => !s.used[o].includes(i));

  const cup = (shade, cls = '') => `<svg class="cup ${cls}" viewBox="0 0 48 54" aria-hidden="true"><path d="M12 5h24l7 41H5z" fill="${INK[shade][0]}" stroke="${INK[shade][1]}" stroke-width="1.5" stroke-linejoin="round"/><path d="M15 9h5l-4 33H9z" fill="#fff" opacity=".13"/><rect x="2" y="45" width="44" height="7" rx="3.5" fill="${INK[shade][0]}" stroke="${INK[shade][1]}" stroke-width="1.5"/></svg>`;
  const cube = (n, cls = '') => `<span class="cube ${cls}">${n ?? ''}</span>`;
  // One line per finished round. Never says which cup of a pair it was.
  const rounds = s => !s.log.length ? '' : `<h2 class="t">Rounds so far</h2><div class="log"><i></i><i>Blue</i><i>Orange</i>${s.log.map((r, k) => `<i>${k + 1}</i>${[0, 1].map(o => `<span class="${r.n[o] > r.n[1 - o] ? 'won' : ''}" aria-label="${WORD[r.sh[o]]} cup, ${r.n[o]}${r.n[o] > r.n[1 - o] ? ', scored' : ''}">${cup(r.sh[o])}${cube(r.n[o])}</span>`).join('')}`).join('')}</div>`;
  const duel = (sh, n) => `<div class="duel">${[0, 1].map(o => `<div class="${n?.[o] > n?.[1 - o] ? 'won' : ''}"><b>${GN.piece(o)}${NAMES[o]}</b>${sh[o] === null ? '<div class="gap"></div>' : cup(sh[o])}${sh[o] === null ? cube('', 'none') : cube(n?.[o] ?? '?')}<em>${sh[o] === null ? 'Not picked yet' : WORD[sh[o]]}</em></div>`).join('')}</div>`;
  const row = (nums, cell) => `<div class="row">${nums.map(cell).join('')}</div>`;

  const css = `<style>
  .row{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:0 0 12px}
  .c{display:grid;justify-items:center;gap:5px;padding:7px 2px;border-radius:12px;background:var(--panel);border:2px solid transparent}
  .c .cup{width:88%}.cup{display:block}.c:disabled,.c.gone{opacity:.32}
  .c.sel{border-color:var(--gold);background:var(--tile2)}.c.bad .cube{background:#ff8a9b}
  .cube{display:grid;place-items:center;width:32px;height:32px;border-radius:8px;background:var(--ink);color:#0b1020;font-weight:800;font-size:19px;font-variant-numeric:tabular-nums}
  .cube.empty,.cube.none{background:none;border:2px dashed #6671ad}
  .tot{display:flex;align-items:baseline;gap:8px;margin:0 0 12px;color:var(--soft)}.tot strong{flex:none;font-size:26px;color:var(--ink);font-variant-numeric:tabular-nums}.tot.over strong{color:#ff8a9b}
  .pad{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:12px}
  .pad button{min-height:56px;border-radius:12px;background:var(--ink);color:#0b1020;font-weight:800;font-size:22px;line-height:1.1}
  .pad small{display:block;font-size:13px;font-weight:600;color:#4a5280}
  .duel{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
  .duel>div{display:grid;justify-items:center;gap:8px;background:var(--panel);border-radius:16px;padding:12px;border:2px solid transparent}
  .duel>.won{border-color:var(--gold)}.duel b{display:flex;align-items:center;gap:7px}.duel .pc{width:16px;height:16px}
  .duel .cup,.duel .gap{width:72px;aspect-ratio:48/54}.duel .cube{width:52px;height:52px;border-radius:12px;font-size:32px}.duel em{font-style:normal;color:var(--soft);font-size:15px}
  h2.t{font-size:16px;margin:16px 0 6px;font-weight:600}
  .left{display:flex;gap:6px;flex-wrap:wrap}.left .cup{width:32px}
  .log{display:grid;grid-template-columns:28px 1fr 1fr;gap:4px 8px;align-items:center;margin-bottom:12px}.log i{font-style:normal;color:var(--soft);font-size:14px}
  .log span:not(.cube){display:flex;align-items:center;gap:8px;background:var(--panel);border-radius:10px;padding:4px 10px;border:2px solid transparent}.log .won{border-color:var(--gold)!important}.log .cup{width:24px}.log .cube{width:28px;height:28px;font-size:17px}
  </style>`;

  GN.add({
    id: 'seven-shades', version: '0.3', title: ['Seven ', 'Shades'], secret: true, problem,
    blurb: 'Hide seven numbers in seven cups, then outguess the other player, one cup at a time.',
    lobby: 'You both fill your cups at the same time. A coin flip decides who leads.',
    // turn = the round's leader. pick = the cup the leader has chosen this round.
    init: (first, rng, online) => ({ phase: 'fill', online: !!online, turn: first, cups: [null, null], used: [[], []], pick: null, score: [0, 0], log: [], note: `${NAMES[first]} won the coin flip and will lead round 1. ` }),
    may: (s, who) => s.phase === 'fill' ? !s.cups[who] : s.phase === 'show' ? who === s.last : who === (s.pick === null ? s.turn : 1 - s.turn),
    match: '3 minutes to fill your cups, then 45 seconds for each pick.',
    // Names the current step, so the clock restarts when it changes and late taps can be ignored.
    step: s => s.over ? null : [s.match.n, s.phase, s.log.length, s.pick === null ? 0 : 1].join('-'),
    limit: s => s.phase === 'fill' ? 180 : 45,
    timeout(s, rng) {
      if (s.phase === 'fill') {
        const w = s.cups.findIndex(Boolean);
        s.over = w < 0 ? { win: 2, title: 'Time ran out', why: "Neither player locked in their cups, so this game doesn't count. It gets replayed." }
          : { win: w, why: `${NAMES[1 - w]} ran out of time to fill their cups.` };
        return;
      }
      const who = s.pick === null ? s.turn : 1 - s.turn, free = unused(s, who);
      this.act(s, { k: 'pick', i: free[Math.floor(rng() * free.length)] }, who);
      const why = `${NAMES[who]} ran out of time, so the app picked for them. `;
      if (s.over) s.over.why = why + s.over.why; else s.note = why + s.note;
    },
    // Keep half-filled cups when the other phone locks in first.
    keepUi: (s, who) => s.phase === 'fill' && !s.cups[who],
    // What one player's phone may know: not the other's numbers, nor which cup of a pair they used.
    hide(s, who) {
      if (s.over) return s;
      const o = 1 - who, seen = [];
      if (s.cups[o]) s.cups[o] = Array(7).fill(null);
      for (const i of s.used[o]) { const a = Math.min(i, 6 - i); seen.push(seen.includes(a) ? 6 - a : a); }
      s.used[o] = seen;
      if (s.pick !== null && s.turn === o) s.pick = Math.min(s.pick, 6 - s.pick);
      return s;
    },
    act(s, a, who) {
      if (s.phase === 'fill') {
        if (a.k !== 'fill' || problem(a.cups)) return false;
        s.cups[who] = a.cups.slice();
        if (s.cups[1 - who]) { s.phase = 'pick'; s.note = `All cups are filled. ${NAMES[s.turn]} won the coin flip and leads. `; }
        return true;
      }
      if (s.phase === 'show') {
        if (a.k !== 'next') return false;
        s.phase = 'pick'; s.note = `${NAMES[s.turn]} leads. `;
        return true;
      }
      if (a.k !== 'pick' || !whole(a.i, 6) || s.used[who].includes(a.i)) return false;
      if (s.pick === null) { s.pick = a.i; s.note = `${NAMES[who]} picked a ${WORD[SHADE[a.i]]} cup. `; return true; }
      const at = []; at[s.turn] = s.pick; at[who] = a.i;
      const n = [0, 1].map(o => s.cups[o][at[o]]);
      s.log.push({ sh: at.map(i => SHADE[i]), n });
      [0, 1].forEach(o => s.used[o].push(at[o]));
      s.pick = null; s.last = who;
      if (n[0] !== n[1]) { s.turn = n[0] > n[1] ? 0 : 1; s.score[s.turn]++; }   // a tie keeps the same leader
      const left = 7 - s.log.length, [x, y] = s.score, top = x > y ? 0 : 1;
      if (Math.abs(x - y) > left) s.over = { win: top, why: `${s.score[top]} points to ${s.score[1 - top]}${left ? `, and can't be caught with ${left} ${left === 1 ? 'round' : 'rounds'} left` : ''}.` };
      else if (!left) s.over = { win: 2, why: `Level at ${x} each, so this game doesn't count. It gets replayed with new numbers and a new coin flip.` };
      else if (s.online) s.note = (n[0] === n[1] ? `Both cups held ${n[0]}, so nobody scored. ` : `${NAMES[s.turn]} won round ${s.log.length}, ${n[s.turn]} to ${n[1 - s.turn]}. `);
      else s.phase = 'show';   // one phone: a result screen that both players can look at
      return true;
    },
    status(s, ui, who) {
      if (s.phase === 'fill') return ['fill your cups', 'Tap a cup, then a number. Lowest on the left, highest on the right.'];
      if (s.phase === 'show') {
        const { n } = s.log[s.log.length - 1];
        return [`show ${NAMES[1 - who]} the result`, n[0] === n[1] ? `Both cups held ${n[0]}, so nobody scores. ${NAMES[s.turn]} leads again.` : `${NAMES[s.turn]} scores and leads the next round.`];
      }
      return [`pick a cup`, `Round ${s.log.length + 1} of 7. ` + (ui.aim === undefined ? 'Tap one of your cups.' : 'Tap the button to confirm, or choose another cup.')];
    },
    tap(s, ui, i, who) {
      if (s.phase === 'pick') { if (whole(i, 6) && !s.used[who].includes(i)) ui.aim = i; return; }
      if (s.phase !== 'fill') return;
      const d = draft(ui);
      if (i < 7) { d.sel = i; return; }
      d.cups[d.sel] = i - 10;
      const next = [1, 2, 3, 4, 5, 6].map(k => (d.sel + k) % 7).find(k => d.cups[k] === null);
      if (next !== undefined) d.sel = next;
    },
    press(s, ui, id) {
      if (id === 'next') return { k: 'next' };
      if (id === 'pick') return ui.aim === undefined ? null : { k: 'pick', i: ui.aim };
      const d = draft(ui);
      if (id === 'fill') return problem(d.cups) ? null : { k: 'fill', cups: d.cups };
      if (id === 'empty') d.cups[d.sel] = null;
      if (id === 'clear') { d.cups.fill(null); d.sel = 0; }
    },
    buttons(s, ui) {
      if (s.phase === 'show') return [{ id: 'next', label: 'Next round', cls: 'gold wide' }];
      if (s.phase === 'pick') return [];   // the confirm button sits under the cups, see board()
      const c = draft(ui).cups;
      return [{ id: 'fill', label: 'Lock in my numbers', cls: 'gold wide', off: !!problem(c) }, { id: 'empty', label: 'Empty this cup', off: c[draft(ui).sel] === null }, { id: 'clear', label: 'Clear all', off: c.every(n => n === null) }];
    },
    counts: s => !s.log.length && (s.over || s.phase === 'fill') ? null : [['Points', s.score]],
    board(s, ui, { who, mine }) {
      if (s.over) {
        const r = s.log[s.log.length - 1];
        return css + (r ? duel(r.sh, r.n) : '') + [0, 1].filter(o => s.cups[o]).map(o => `<h2 class="t">${NAMES[o]}'s cups</h2>` + row(s.cups[o], (n, i) => `<div class="c${!r || s.used[o].includes(i) ? '' : ' gone'}">${cup(SHADE[i])}${cube(n)}</div>`)).join('') + (r && s.log.length < 7 ? '<p class="note" style="margin:0">Faded cups were never picked.</p>' : '') + rounds(s);
      }
      if (s.phase === 'show') { const r = s.log[s.log.length - 1]; return css + duel(r.sh, r.n) + rounds(s); }
      const still = (n, i) => `<div class="c${s.used[who].includes(i) ? ' gone' : ''}">${cup(SHADE[i])}${cube(n)}</div>`;
      if (s.phase === 'fill' && !mine) return css + '<h2 class="t">Your cups are locked in</h2>' + row(s.cups[who], still);
      if (s.phase === 'fill') {
        const { cups, sel } = draft(ui), total = sum(cups), why = problem(cups);
        const set = cups.map((n, i) => [n, i]).filter(x => x[0] !== null);
        const bad = new Set(set.filter(([n], k) => k && n < set[k - 1][0]).map(x => x[1]));
        return css + row(cups, (n, i) => `<button class="c${i === sel ? ' sel' : ''}${bad.has(i) ? ' bad' : ''}" data-i="${i}" aria-pressed="${i === sel}" aria-label="Cup ${i + 1}, ${WORD[SHADE[i]]}, ${n === null ? 'empty' : n}">${cup(SHADE[i])}${n === null ? cube('', 'empty') : cube(n)}</button>`)
          + `<div class="tot${total > 30 ? ' over' : ''}"><strong>${total}</strong><span>of 30. ${why || 'Ready to lock in.'}</span></div>`
          + `<div class="pad">${Array.from({ length: 10 }, (_, n) => { const left = 2 - cups.filter((m, i) => m === n && i !== sel).length; return `<button data-i="${10 + n}"${left > 0 ? '' : ' disabled'} aria-label="${n}, ${left} left">${n}<small>${left} left</small></button>`; }).join('')}</div>`;
      }
      const o = 1 - who, aim = ui.aim;
      const theirs = unused(s, o).map(i => SHADE[i]).sort();
      const mid = s.pick !== null, last = s.log[s.log.length - 1], sh = [null, null], n = [null, null];
      if (mid) { sh[s.turn] = SHADE[s.pick]; if (s.turn === who) n[who] = s.cups[who][s.pick]; }
      const top = mid ? duel(sh, n) : s.online && last ? `<h2 class="t">Round ${s.log.length} result</h2>` + duel(last.sh, last.n) : '';
      const own = mine ? row(s.cups[who], (n, i) => `<button class="c${i === aim ? ' sel' : ''}" data-i="${i}" aria-pressed="${i === aim}"${s.used[who].includes(i) ? ' disabled' : ''} aria-label="Cup ${i + 1}, ${WORD[SHADE[i]]}, ${n}">${cup(SHADE[i])}${cube(n)}</button>`)
        + `<button class="btn gold" style="width:100%" data-b="pick"${aim === undefined ? ' disabled' : ''}>${aim === undefined ? 'Pick a cup' : `Play ${WORD[SHADE[aim]]}, number ${s.cups[who][aim]}`}</button>` : row(s.cups[who], still);
      return css + top + '<h2 class="t">Your cups</h2>' + own
        + `<h2 class="t">${NAMES[o]}'s unused cups</h2><div class="left" role="img" aria-label="${theirs.map(x => WORD[x]).join(', ')}">${theirs.map(x => cup(x)).join('')}</div>` + rounds(s);
    },
    rules: `<h2>Aim</h2><p>Score more points than the other player over seven rounds.</p>
    <h2>Filling your cups</h2><ul><li>You have seven cups: black, dark grey, light grey, white, light grey, dark grey, black.</li><li>You have two of each number from 0 to 9. Put one number in every cup.</li><li>Numbers go from lowest to highest, left to right. You can use the same number twice, side by side.</li><li>The total must be 30 or less.</li></ul>
    <h2>Playing a round</h2><ul><li>A coin flip decides who leads round 1.</li><li>The leader picks one of their cups. The other player sees only its shade, not which cup of that shade it is.</li><li>The other player then picks any of their own unused cups.</li><li>Both numbers are shown. The higher one scores a point, and that player leads next.</li><li>If the numbers match, nobody scores and the same player leads again.</li></ul>
    <h2>Winning</h2><p>The game ends after seven rounds, or once a player can't be caught. If the points are level, the game is replayed with new numbers and a new coin flip.</p>
    <h2>Matches</h2><p>Play best of 1, 3 or 5 games. Every game starts with new numbers and a new coin flip. Games that end level don't count.</p>
    <h2>Timer</h2><ul><li>You can turn the timer on for online games. One-phone games have no timer.</li><li>You get 3 minutes to fill your cups. If you run out, you lose that game. If you both run out, it's replayed.</li><li>You get 45 seconds to pick a cup. If you run out, the app picks one of your unused cups at random.</li></ul>`
  });
}
