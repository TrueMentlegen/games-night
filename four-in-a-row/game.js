// Four in a Row. Rules: see SPEC.md. Cells are numbered 0-41, row by row from the top.
{
  const W = 7, H = 6;
  const drop = (b, c) => { for (let r = H - 1; r >= 0; r--) if (!b[r * W + c]) return r * W + c; return -1; };
  function line(b, i) {
    const p = b[i], r = i / W | 0, c = i % W, out = new Set();
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const run = [i];
      for (const k of [1, -1]) for (let n = 1; ; n++) {
        const y = r + dr * n * k, x = c + dc * n * k;
        if (y < 0 || x < 0 || y >= H || x >= W || b[y * W + x] !== p) break;
        run.push(y * W + x);
      }
      if (run.length >= 4) run.forEach(q => out.add(q));
    }
    return [...out];
  }
  GN.add({
    id: 'four-in-a-row', title: ['Four in ', 'a Row'], undo: true,
    blurb: 'Drop pieces and be first to line up four.',
    init: first => ({ turn: first, b: Array(W * H).fill(0), last: null, win: [] }),
    legal: s => s.over ? [] : [...Array(W).keys()].filter(c => !s.b[c]).map(c => ({ c })),
    act(s, a, who) {
      if (!Number.isInteger(a.c) || a.c < 0 || a.c >= W) return false;
      const i = drop(s.b, a.c);
      if (i < 0) return false;
      s.b[i] = who + 1; s.last = i;
      s.win = line(s.b, i);
      if (s.win.length) s.over = { win: who, why: 'Four in a row.' };
      else if (s.b.every(Boolean)) s.over = { win: 2, why: 'The board is full.' };
      else s.turn = 1 - who;
      return true;
    },
    status: () => ['drop a piece', 'Tap a column.'],
    tap: (s, ui, c) => ({ c }),
    board(s, ui, { mine }) {
      return `<style>.col{background:none;display:grid}.col:not(:disabled):active{background:var(--tile2)}.col:disabled{opacity:1}.hole{margin:9%;aspect-ratio:1;border-radius:50%;background:var(--bg);display:grid;place-items:center}.hole .pc{width:86%;height:86%}.hole.last{box-shadow:0 0 0 2px var(--soft)}.hole.win{box-shadow:0 0 0 4px var(--gold)}</style>
      <div class="frame"><div class="grid" style="--n:7;background:var(--tile)">${[...Array(W).keys()].map(c => {
        const cells = [...Array(H).keys()].map(r => r * W + c), n = cells.filter(i => s.b[i]).length;
        return `<button class="col" data-i="${c}"${mine && n < H ? '' : ' disabled'} aria-label="Column ${c + 1}, ${n} of 6 filled">${cells.map(i => `<span class="hole${s.win.includes(i) ? ' win' : i === s.last ? ' last' : ''}">${s.b[i] ? GN.piece(s.b[i] - 1) : ''}</span>`).join('')}</button>`;
      }).join('')}</div></div>`;
    },
    rules: `<h2>Aim</h2><p>Be first to get four of your pieces in a line: across, down or diagonal.</p>
    <h2>Playing</h2><ul><li>The board is 7 columns wide and 6 rows high.</li><li>A coin flip decides who goes first.</li><li>Take turns choosing a column. Your piece falls to the lowest empty space in it.</li><li>You can't choose a full column.</li></ul>
    <h2>Ending</h2><ul><li>Four or more in a line wins.</li><li>If the board fills up with no line of four, it's a draw.</li></ul>`
  });
}
