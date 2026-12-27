// Sea Battle. Rules: see SPEC.md. Squares 0-99, row by row: A1 is 0, B1 is 1, A2 is 10.
{
  const SIZES = [5, 4, 3, 3, 2], NAMES = ['Blue', 'Orange'];
  const label = i => 'ABCDEFGHIJ'[i % 10] + ((i / 10 | 0) + 1);
  // A ship is { i: top-left square, v: true if it points down }.
  function cells(ship, size) {
    if (!ship || !Number.isInteger(ship.i) || ship.i < 0 || ship.i > 99) return null;
    if (ship.v ? (ship.i / 10 | 0) + size > 10 : ship.i % 10 + size > 10) return null;
    return Array.from({ length: size }, (_, k) => ship.i + k * (ship.v ? 10 : 1));
  }
  function fleet(ships) {
    if (!Array.isArray(ships) || ships.length !== 5) return null;
    const c = ships.map((x, k) => cells(x, SIZES[k]));
    return c.every(Boolean) && new Set(c.flat()).size === 17 ? c : null;
  }
  function shuffle(rng) {
    for (;;) {
      const f = SIZES.map(() => ({ i: Math.floor(rng() * 100), v: rng() < .5 }));
      if (fleet(f)) return f;
    }
  }
  const draft = ui => ui.draft ||= { ships: shuffle(Math.random), sel: null };
  const sunk = (s, o) => (s.ships[o] || []).map(c => !!c && c.every(q => s.shots[1 - o].includes(q)));
  const afloat = (s, o) => 5 - sunk(s, o).filter(Boolean).length;
  // Where the ship lands if its first square is i, nudged to stay on the board.
  const fit = (i, v, size) => { const r = i / 10 | 0, c = i % 10; return v ? Math.min(r, 10 - size) * 10 + c : r * 10 + Math.min(c, 10 - size); };

  GN.add({
    id: 'sea-battle', title: ['Sea ', 'Battle'], secret: true, shuffle, fleet,
    blurb: 'Hide your fleet, then hunt down theirs.',
    lobby: 'You both hide your ships at the same time. A coin flip decides who fires first.',
    init: first => ({ phase: 'place', turn: first, ships: [null, null], ready: [false, false], shots: [[], []], hits: [[], []], note: '' }),
    may: (s, who) => s.phase === 'place' ? !s.ready[who] : s.turn === who,
    keepUi: (s, who) => s.phase === 'place' && !s.ready[who] || s.phase === 'fire' && s.turn === who,
    // What one player's phone is allowed to know: enemy ships stay hidden until sunk or the game ends.
    hide(s, who) {
      if (s.over) return s;
      const o = 1 - who, gone = sunk(s, o);
      if (s.ships[o]) s.ships[o] = s.ships[o].map((c, k) => gone[k] ? c : null);
      return s;
    },
    legal: s => s.over || s.phase !== 'fire' ? [] : [...Array(100).keys()].filter(i => !s.shots[s.turn].includes(i)).map(i => ({ k: 'fire', i })),
    act(s, a, who) {
      if (s.phase === 'place') {
        const f = a.k === 'ready' && fleet(a.ships);
        if (!f) return false;
        s.ships[who] = f; s.ready[who] = true;
        if (s.ready[1 - who]) { s.phase = 'fire'; s.note = `Both fleets are ready. ${NAMES[s.turn]} won the coin flip and fires first. `; }
        return true;
      }
      if (a.k !== 'fire' || !Number.isInteger(a.i) || a.i < 0 || a.i > 99 || s.shots[who].includes(a.i)) return false;
      const o = 1 - who, before = afloat(s, o), k = s.ships[o].findIndex(c => c.includes(a.i));
      s.shots[who].push(a.i);
      if (k >= 0) s.hits[who].push(a.i);
      const after = afloat(s, o);
      s.note = `${NAMES[who]} fired at ${label(a.i)}: ${k < 0 ? 'miss' : after < before ? `hit, and sank the ${SIZES[k]}-square ship` : 'hit'}. `;
      if (!after) s.over = { win: who, why: 'The whole enemy fleet is sunk.' };
      else s.turn = o;
      return true;
    },
    status(s, ui) {
      if (s.phase === 'place') return ['hide your ships', draft(ui).sel === null ? 'Tap a ship to move or turn it, then tap Ready.' : (draft(ui).bad ? "It doesn't fit there. " : '') + 'Tap where its first square should go, or tap Turn ship.'];
      return ['take a shot', ui.aim === undefined ? 'Tap a square in enemy waters.' : `Aiming at ${label(ui.aim)}. Tap Fire, or pick another square.`];
    },
    tap(s, ui, i, who) {
      if (s.phase === 'place') {
        const d = draft(ui), hit = d.ships.findIndex((x, k) => cells(x, SIZES[k]).includes(i));
        if (hit >= 0 && hit !== d.sel) { d.sel = hit; d.bad = false; }
        else if (d.sel !== null) {
          const v = d.ships[d.sel].v, next = d.ships.map((x, k) => k === d.sel ? { i: fit(i, v, SIZES[k]), v } : x);
          if (i === d.ships[d.sel].i) { d.sel = null; d.bad = false; }
          else if (fleet(next)) { d.ships = next; d.bad = false; } else d.bad = true;
        }
        return;
      }
      if (i < 100 && !s.shots[who].includes(i)) ui.aim = i;
    },
    press(s, ui, id) {
      if (id === 'fire') return ui.aim === undefined ? null : { k: 'fire', i: ui.aim };
      const d = draft(ui);
      if (id === 'ready') return { k: 'ready', ships: d.ships };
      if (id === 'shuffle') { d.ships = shuffle(Math.random); d.sel = null; }
      if (id === 'turn' && d.sel !== null) {
        // Turn on the spot. If something is in the way, use the nearest square where it fits.
        const x = d.ships[d.sel], size = SIZES[d.sel], v = !x.v, r = x.i / 10 | 0, c = x.i % 10;
        const near = [...Array(100).keys()].filter(i => cells({ i, v }, size)).sort((a, b) => Math.hypot((a / 10 | 0) - r, a % 10 - c) - Math.hypot((b / 10 | 0) - r, b % 10 - c));
        for (const i of near) { const next = d.ships.map((y, k) => k === d.sel ? { i, v } : y); if (fleet(next)) { d.ships = next; break; } }
      }
    },
    buttons(s, ui) {
      if (s.phase === 'place') return [{ id: 'ready', label: 'Ready', cls: 'gold wide' }, { id: 'turn', label: 'Turn ship', off: draft(ui).sel === null }, { id: 'shuffle', label: 'Shuffle' }];
      return [];   // Fire sits right under the enemy grid, see board()
    },
    counts: s => s.phase === 'place' ? null : [['Ships afloat', [afloat(s, 0), afloat(s, 1)]]],
    board(s, ui, { who, mine }) {
      const o = 1 - who;
      const grid = (kind, cell) => `<div class="frame"><div class="sea ${kind}"><i></i>${[...'ABCDEFGHIJ'].map(x => `<i>${x}</i>`).join('')}${Array.from({ length: 10 }, (_, r) => `<i>${r + 1}</i>${Array.from({ length: 10 }, (_, c) => cell(r * 10 + c)).join('')}`).join('')}</div></div>`;
      const css = `<style>.sea{display:grid;grid-template-columns:minmax(0,.7fr) repeat(10,minmax(0,1fr));gap:2px;background:var(--bg);border-radius:7px;padding:2px 4px 4px 0}.sea i{font-style:normal;font-size:12px;color:var(--soft);display:grid;place-items:center;min-height:18px}
      .w{aspect-ratio:1;border-radius:3px;background:var(--tile);display:grid;place-items:center;position:relative}.w.ship{background:#8f9bd8}.w.pick{background:var(--gold)}.w.aim{box-shadow:inset 0 0 0 3px var(--gold)}
      .w.miss::after{content:"";width:30%;aspect-ratio:1;border-radius:50%;background:var(--soft)}.w.hit::after{content:"";width:64%;aspect-ratio:1;background:#ff6b81;clip-path:polygon(20% 0,50% 30%,80% 0,100% 20%,70% 50%,100% 80%,80% 100%,50% 70%,20% 100%,0 80%,30% 50%,0 20%)}.w.sunk{background:#6d2338}.w.new{outline:2px solid var(--gold);outline-offset:-1px}
      .sea.small{width:min(290px,calc(100vw - 60px))}.frame:has(.small){width:fit-content;margin-inline:auto}.fire{width:100%}h2.t{font-size:16px;margin:14px 0 6px;font-weight:600}</style>`;
      if (s.phase === 'place' && mine) {
        const d = draft(ui), c = d.ships.map((x, k) => cells(x, SIZES[k]));
        return css + grid('', i => { const k = c.findIndex(q => q.includes(i)); return `<button class="w${k < 0 ? '' : k === d.sel ? ' pick' : ' ship'}" data-i="${i}" aria-label="${label(i)}${k < 0 ? '' : `, ${SIZES[k]}-square ship`}"></button>`; });
      }
      const water = (owner, tag) => {
        const shots = s.shots[1 - owner], hits = s.hits[1 - owner], gone = sunk(s, owner), ships = s.ships[owner] || [];
        const seen = owner === who || s.over, last = shots[shots.length - 1];
        return i => {
          const k = ships.findIndex(c => c?.includes(i)), hit = hits.includes(i), shot = shots.includes(i);
          const cls = ['w', k >= 0 && gone[k] ? 'sunk' : k >= 0 && seen && 'ship', hit ? 'hit' : shot && 'miss', i === last && 'new', tag === 'button' && i === ui.aim && 'aim'].filter(Boolean).join(' ');
          return `<${tag} class="${cls}"${tag === 'button' ? ` data-i="${i}" aria-label="${label(i)}${hit ? ', hit' : shot ? ', miss' : ''}"` : ''}></${tag}>`;
        };
      };
      if (s.phase === 'place') return css + '<h2 class="t">Your fleet</h2>' + grid('small', water(who, 'span'));
      return css + '<h2 class="t">Enemy waters</h2>' + grid('', water(o, 'button')) + (mine ? `<button class="btn gold fire" data-b="fire"${ui.aim === undefined ? ' disabled' : ''}>${ui.aim === undefined ? 'Fire' : `Fire at ${label(ui.aim)}`}</button>` : '') + '<h2 class="t">Your fleet</h2>' + grid('small', water(who, 'span'));
    },
    rules: `<h2>Aim</h2><p>Sink all five enemy ships before they sink yours.</p>
    <h2>Hiding your ships</h2><ul><li>Each player has a 10 by 10 grid and ships of 5, 4, 3, 3 and 2 squares.</li><li>Ships go across or down, never diagonally. They can touch but not overlap.</li><li>Tap a ship to pick it up, tap where its top or left end should go, or tap Turn ship. Tap that end again to put it down. Shuffle gives you a random layout.</li></ul>
    <h2>Firing</h2><ul><li>A coin flip decides who fires first.</li><li>You get one shot each turn, hit or miss. Then it's the other player's turn.</li><li>A cross is a hit and a dot is a miss.</li><li>The game tells both players when a ship has sunk, and its size.</li></ul>
    <h2>Winning</h2><p>First to sink the whole enemy fleet wins.</p>`
  });
}
