// Reversi. Rules: see SPEC.md. Squares are numbered 0-63, row by row from the top.
{
  const D = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  function flips(b, i, who) {
    if (b[i]) return [];
    const me = who + 1, out = [];
    for (const [dr, dc] of D) {
      const run = [];
      let r = (i >> 3) + dr, c = (i & 7) + dc;
      while (r >= 0 && c >= 0 && r < 8 && c < 8 && b[r * 8 + c] === 3 - me) { run.push(r * 8 + c); r += dr; c += dc; }
      if (run.length && r >= 0 && c >= 0 && r < 8 && c < 8 && b[r * 8 + c] === me) out.push(...run);
    }
    return out;
  }
  const moves = (b, who) => b.flatMap((_, i) => flips(b, i, who).length ? [i] : []);
  const total = b => [1, 2].map(p => b.filter(x => x === p).length);
  GN.add({
    id: 'reversi', title: ['Rever', 'si'], undo: true,
    blurb: 'Trap lines of pieces to turn them your colour.',
    init(first) {
      const b = Array(64).fill(0);
      b[27] = b[36] = 2 - first; b[28] = b[35] = first + 1;
      return { turn: first, b, last: null, turned: [] };
    },
    legal: s => s.over ? [] : moves(s.b, s.turn).map(i => ({ i })),
    act(s, a, who) {
      if (!Number.isInteger(a.i) || a.i < 0 || a.i > 63) return false;
      const f = flips(s.b, a.i, who);
      if (!f.length) return false;
      for (const q of [a.i, ...f]) s.b[q] = who + 1;
      s.last = a.i; s.turned = f;
      const other = 1 - who;
      if (moves(s.b, other).length) s.turn = other;
      else if (moves(s.b, who).length) s.note = `${['Blue', 'Orange'][other]} has no legal move, so that turn is skipped. `;
      else {
        const [x, y] = total(s.b);
        s.over = { win: x === y ? 2 : x > y ? 0 : 1, why: `${Math.max(x, y)} pieces to ${Math.min(x, y)}.` };
      }
      return true;
    },
    status: () => ['place a piece', 'Tap a square with a green dot.'],
    tap: (s, ui, i) => ({ i }),
    counts: s => [['Pieces', total(s.b)]],
    board(s, ui, { mine }) {
      const can = mine ? moves(s.b, s.turn) : [];
      return `<style>.rv{gap:2px;background:var(--bg)}.rv .sq{background:var(--tile)}.rv .last{background:#5a4a1c}.rv .turned{background:var(--tile2)}</style>
      <div class="frame"><div class="grid rv" style="--n:8">${s.b.map((p, i) => `<button class="sq${i === s.last ? ' last' : s.turned.includes(i) ? ' turned' : ''}" data-i="${i}" aria-label="Row ${(i >> 3) + 1}, column ${(i & 7) + 1}${p ? ', ' + ['Blue', 'Orange'][p - 1] : can.includes(i) ? ', can play here' : ''}">${p ? GN.piece(p - 1) : can.includes(i) ? '<i class="dot"></i>' : ''}</button>`).join('')}</div></div>`;
    },
    rules: `<h2>Aim</h2><p>Have the most pieces in your colour when nobody can move.</p>
    <h2>Playing</h2><ul><li>The game starts with two pieces each in the middle, set crosswise.</li><li>A coin flip decides who goes first.</li><li>On your turn, place one piece so that it traps a straight line of your opponent's pieces between it and another of yours. Lines can go across, down or diagonally.</li><li>Every piece you trap turns to your colour. One placement can turn several lines at once.</li><li>You must turn at least one piece. Green dots show where you can play.</li></ul>
    <h2>Skipped turns</h2><p>If you have no legal move, your turn is skipped. You can't choose to skip.</p>
    <h2>Ending</h2><p>The game ends when neither player can move. Most pieces wins. Equal pieces is a draw.</p>`
  });
}
