// Checkers (standard UK/US rules). See SPEC.md. Squares 0-63, row by row from the top.
// Board values: 0 empty, 1 Blue piece, 2 Orange piece, 3 Blue king, 4 Orange king. Blue starts at the bottom.
{
  const owner = p => p ? (p - 1) % 2 : -1, king = p => p > 2;
  function from(b, i, jump) {
    const p = b[i], o = owner(p), r = i >> 3, c = i & 7, out = [];
    for (const dr of king(p) ? [-1, 1] : [o ? 1 : -1]) for (const dc of [-1, 1]) {
      const n = jump ? 2 : 1, y = r + dr * n, x = c + dc * n;
      if (y < 0 || x < 0 || y > 7 || x > 7 || b[y * 8 + x]) continue;
      const mid = (r + dr) * 8 + c + dc;
      if (!jump) out.push({ f: i, t: y * 8 + x });
      else if (b[mid] && owner(b[mid]) !== o) out.push({ f: i, t: y * 8 + x, x: mid });
    }
    return out;
  }
  function legal(s) {
    if (s.over) return [];
    if (s.chain !== null) return from(s.b, s.chain, true);
    const mine = s.b.flatMap((p, i) => p && owner(p) === s.turn ? [i] : []);
    const jumps = mine.flatMap(i => from(s.b, i, true));
    return jumps.length ? jumps : mine.flatMap(i => from(s.b, i, false));
  }
  const count = b => [0, 1].map(o => b.filter(p => p && owner(p) === o).length);
  GN.add({
    id: 'checkers', title: ['Check', 'ers'], undo: true, legal,
    blurb: 'Jump over every enemy piece, or leave them with no move.',
    init(first) {
      const b = Array.from({ length: 64 }, (_, i) => ((i >> 3) + i) % 2 ? (i < 24 ? 2 : i > 39 ? 1 : 0) : 0);
      return { turn: first, b, chain: null, last: [], quiet: 0, seen: { [b.join('') + first]: 1 } };
    },
    act(s, a, who) {
      const m = legal(s).find(m => m.f === a.f && m.t === a.t);
      if (!m) return false;
      const man = !king(s.b[m.f]);
      s.b[m.t] = s.b[m.f]; s.b[m.f] = 0;
      s.last = s.chain !== null ? [...s.last, m.t] : [m.f, m.t];
      if (m.x !== undefined) s.b[m.x] = 0;
      const crowned = man && (m.t >> 3) === (who ? 7 : 0);
      if (crowned) s.b[m.t] += 2;
      if (man || m.x !== undefined) { s.quiet = 0; s.seen = {}; } else s.quiet++;
      // A new king ends the turn, even if it could jump again.
      if (m.x !== undefined && !crowned && from(s.b, m.t, true).length) { s.chain = m.t; return true; }
      s.chain = null;
      s.turn = 1 - who;
      const key = s.b.join('') + s.turn;
      s.seen[key] = (s.seen[key] || 0) + 1;
      if (!legal(s).length) s.over = { win: who, why: count(s.b)[1 - who] ? `${['Blue', 'Orange'][1 - who]} has no legal move.` : 'Every enemy piece is captured.' };
      else if (s.seen[key] >= 3) s.over = { win: 2, why: 'The same position came up three times.' };
      else if (s.quiet >= 80) s.over = { win: 2, why: '40 turns each with no capture and no ordinary piece moved.' };
      return true;
    },
    status(s, ui) {
      const jump = legal(s).some(m => m.x !== undefined);
      return s.chain !== null ? ['keep jumping', 'The same piece can capture again, so it must.']
        : jump ? ['you must capture', ui.sel === undefined ? 'Tap an outlined piece.' : 'Tap a green dot.']
        : ['move a piece', ui.sel === undefined ? 'Tap one of your pieces.' : 'Tap a green dot.'];
    },
    tap(s, ui, i) {
      const L = legal(s), f = s.chain ?? ui.sel;
      if (L.some(m => m.f === f && m.t === i)) return { f, t: i };
      if (L.some(m => m.f === i)) ui.sel = i; else delete ui.sel;
    },
    counts: s => [['Pieces', count(s.b)]],
    board(s, ui, { mine, flip }) {
      const L = mine ? legal(s) : [], sel = s.chain ?? ui.sel, to = L.filter(m => m.f === sel).map(m => m.t);
      const cell = i => {
        const p = s.b[i], dark = ((i >> 3) + i) % 2;
        if (!dark) return '<span class="sq lt"></span>';
        const cls = [to.includes(i) && 'go', s.last.includes(i) && 'last', mine && i === sel && 'sel', L.some(m => m.f === i) && 'can'].filter(Boolean).join(' ');
        return `<button class="sq dk ${cls}" data-i="${i}" aria-label="Row ${(i >> 3) + 1}, column ${(i & 7) + 1}${p ? ', ' + ['Blue', 'Orange'][owner(p)] + (king(p) ? ' king' : ' piece') : ''}${to.includes(i) ? ', can move here' : ''}">${p ? GN.piece(owner(p), king(p) ? GN.crown : '') : to.includes(i) ? '<i class="dot"></i>' : ''}</button>`;
      };
      const order = [...Array(64).keys()];
      return `<style>.lt{background:var(--tile2)}.dk{background:#131a3e}.dk.last{background:#4a3f1f}.dk.go{background:var(--go)}</style>
      <div class="frame"><div class="grid" style="--n:8">${(flip ? order.reverse() : order).map(cell).join('')}</div></div>`;
    },
    rules: `<h2>Aim</h2><p>Capture all your opponent's pieces, or leave them with no legal move.</p>
    <h2>Moving</h2><ul><li>Each player starts with 12 pieces. Only the dark squares are used.</li><li>A coin flip decides who goes first.</li><li>Ordinary pieces move one square diagonally forwards.</li></ul>
    <h2>Capturing</h2><ul><li>Jump diagonally over an enemy piece into the empty square just past it. Ordinary pieces only jump forwards.</li><li><b>If you can capture, you must.</b> If there's a choice of captures, pick any. You don't have to take the biggest.</li><li>If the same piece can then jump again, it must keep going.</li></ul>
    <h2>Kings</h2><ul><li>A piece that reaches the far row becomes a king and gets a crown.</li><li>Kings move and capture one square diagonally, forwards or backwards.</li><li>Your turn ends as soon as a piece is crowned, even if it could jump again.</li></ul>
    <h2>Draws</h2><p>It's a draw if the same position comes up three times with the same player to move, or if both players take 40 turns in a row with no capture and no ordinary piece moved.</p>`
  });
}
