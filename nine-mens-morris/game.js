// Nine Men's Morris. Rules: see SPEC.md. The 24 points are numbered row by row from the top left.
{
  const XY = [[0,0],[3,0],[6,0],[1,1],[3,1],[5,1],[2,2],[3,2],[4,2],[0,3],[1,3],[2,3],[4,3],[5,3],[6,3],[2,4],[3,4],[4,4],[1,5],[3,5],[5,5],[0,6],[3,6],[6,6]];
  const MILLS = [[0,1,2],[3,4,5],[6,7,8],[9,10,11],[12,13,14],[15,16,17],[18,19,20],[21,22,23],[0,9,21],[3,10,18],[6,11,15],[1,4,7],[16,19,22],[8,12,17],[5,13,20],[2,14,23]];
  const NEXT = XY.map((_, i) => MILLS.flatMap(([a, b, c]) => i === a || i === c ? [b] : i === b ? [a, c] : []));
  const inMill = (b, i) => MILLS.some(m => m.includes(i) && m.every(q => b[q] === b[i]));
  const on = (b, o) => b.flatMap((p, i) => p === o + 1 ? [i] : []);
  const canTake = s => { const all = on(s.b, 1 - s.turn), free = all.filter(i => !inMill(s.b, i)); return free.length ? free : all; };
  const flying = (s, o) => !s.hand[o] && on(s.b, o).length === 3;
  const reach = (s, i) => (flying(s, s.turn) ? s.b.map((_, k) => k) : NEXT[i]).filter(k => !s.b[k]);
  function legal(s) {
    if (s.over) return [];
    if (s.take) return canTake(s).map(x => ({ x }));
    if (s.hand[s.turn]) return s.b.flatMap((p, t) => p ? [] : [{ t }]);
    return on(s.b, s.turn).flatMap(f => reach(s, f).map(t => ({ f, t })));
  }
  function endTurn(s, who) {
    s.take = false;
    s.turn = 1 - who;
    const left = on(s.b, s.turn).length + s.hand[s.turn], name = ['Blue', 'Orange'][s.turn];
    const key = s.b.join('') + s.turn;
    if (!s.hand[0] && !s.hand[1]) s.seen[key] = (s.seen[key] || 0) + 1;
    if (left < 3) s.over = { win: who, why: `${name} has only 2 pieces left.` };
    else if (!legal(s).length) s.over = { win: who, why: `${name} has no legal move.` };
    else if (s.seen[key] >= 3) s.over = { win: 2, why: 'The same position came up three times.' };
    else if (s.quiet >= 100) s.over = { win: 2, why: '50 turns each with no mill.' };
  }
  GN.add({
    id: 'nine-mens-morris', title: ["Nine Men's ", 'Morris'], undo: true, legal,
    blurb: 'Line up three to remove an enemy piece.',
    init: first => ({ turn: first, b: Array(24).fill(0), hand: [9, 9], take: false, last: [], quiet: 0, seen: {} }),
    act(s, a, who) {
      const m = legal(s).find(m => m.x === a.x && m.f === a.f && m.t === a.t);
      if (!m) return false;
      if (s.take) { s.b[m.x] = 0; s.seen = {}; endTurn(s, who); return true; }
      if (m.f === undefined) s.hand[who]--; else { s.b[m.f] = 0; s.quiet++; }
      s.b[m.t] = who + 1;
      s.last = m.f === undefined ? [m.t] : [m.f, m.t];
      if (inMill(s.b, m.t)) { s.take = true; s.quiet = 0; } else endTurn(s, who);
      return true;
    },
    status(s, ui) {
      if (s.take) return ['remove a piece', 'You made a mill. Tap an outlined enemy piece.'];
      if (s.hand[s.turn]) return ['place a piece', `Tap any empty point. ${s.hand[s.turn]} left to place.`];
      const fly = flying(s, s.turn) ? 'You have 3 pieces, so they can fly to any empty point. ' : '';
      return ['move a piece', fly + (ui.sel === undefined ? 'Tap one of your pieces.' : 'Tap a green dot.')];
    },
    tap(s, ui, i) {
      const L = legal(s);
      if (s.take) return L.some(m => m.x === i) ? { x: i } : null;
      if (s.hand[s.turn]) return L.some(m => m.t === i) ? { t: i } : null;
      if (L.some(m => m.f === ui.sel && m.t === i)) return { f: ui.sel, t: i };
      if (L.some(m => m.f === i)) ui.sel = i; else delete ui.sel;
    },
    counts: s => [['On board', [0, 1].map(o => on(s.b, o).length)], ['To place', s.hand]],
    board(s, ui, { mine }) {
      const L = mine ? legal(s) : [], placing = mine && !s.take && s.hand[s.turn];
      const pos = v => (v + .5) * 100 / 7 + '%';
      return `<style>.mm{position:relative;aspect-ratio:1;background:var(--tile);border-radius:7px}.mm svg.ln{position:absolute;inset:0;width:100%;height:100%}.pt{position:absolute;width:14.2%;height:14.2%;transform:translate(-50%,-50%);background:none;display:grid;place-items:center}.pt .pc{width:74%;height:74%}.pt.can .pc{box-shadow:0 0 0 2px var(--bg),0 0 0 4px #eef1ffaa}.pt.sel .pc{box-shadow:0 0 0 2px var(--bg),0 0 0 5px var(--gold)}.pt.take .pc{box-shadow:0 0 0 2px var(--bg),0 0 0 5px #ff6b81}.pt.mill:not(.can):not(.sel):not(.take) .pc{box-shadow:0 0 0 3px #f5c54299}.pt .dot{width:38%}.pt .nub{width:24%;aspect-ratio:1;border-radius:50%;background:var(--soft)}.pt.last .nub{background:var(--gold)}</style>
      <div class="frame"><div class="mm"><svg class="ln" viewBox="0 0 7 7" aria-hidden="true" fill="none" stroke="#a9b2e6" stroke-width=".07"><path d="M.5.5h6v6h-6zM1.500 1.500h4v4h-4zM2.500 2.500h2v2h-2zM3.500.5v2M3.500 4.500v2M.5 3.500h2M4.500 3.500h2"/></svg>
      ${XY.map(([x, y], i) => {
        const p = s.b[i], go = L.some(m => m.f === ui.sel && m.t === i && m.f !== undefined), take = s.take && L.some(m => m.x === i);
        const cls = [take && 'take', mine && i === ui.sel && 'sel', L.some(m => m.f === i && m.f !== undefined) && 'can', p && inMill(s.b, i) && 'mill', s.last.includes(i) && 'last'].filter(Boolean).join(' ');
        return `<button class="pt ${cls}" data-i="${i}" style="left:${pos(x)};top:${pos(y)}" aria-label="Point ${i + 1}${p ? ', ' + ['Blue', 'Orange'][p - 1] : ', empty'}${go ? ', can move here' : take ? ', can remove' : ''}">${p ? GN.piece(p - 1) : go || placing ? '<i class="dot"></i>' : '<i class="nub"></i>'}</button>`;
      }).join('')}</div></div>`.replace(/(\d)\.500/g, '$1.5');
    },
    rules: `<h2>Aim</h2><p>Get your opponent down to 2 pieces, or leave them with no legal move.</p>
    <h2>Mills</h2><ul><li>Three of your pieces in a row along a line is a <b>mill</b>.</li><li>Each time you make one, remove one enemy piece from the game.</li><li>You can't take a piece that's in a mill, unless all their pieces are in mills.</li><li>If one turn makes two mills, you still remove only one piece.</li></ul>
    <h2>Part 1: placing</h2><p>A coin flip decides who goes first. Take turns placing your 9 pieces on empty points.</p>
    <h2>Part 2: moving</h2><ul><li>Once your pieces are all placed, move one piece each turn along a line to the next empty point.</li><li>You can open a mill and close it again on a later turn to score it again.</li></ul>
    <h2>Part 3: flying</h2><p>When you're down to 3 pieces, they can move to any empty point on the board.</p>
    <h2>Draws</h2><p>It's a draw if the same position comes up three times with the same player to move, or if both players take 50 turns in a row with no mill.</p>`
  });
}
