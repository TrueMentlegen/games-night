// Ring Fence puzzle maker and checker. Rules: see SPEC.md. No screen code in here.
// It also runs as a background worker, so making a puzzle never freezes the page.
//
// Sides are numbered: first every horizontal side, row by row, then every vertical side, row by row.
// While solving, each side is 0 = not known yet, 1 = fence, 2 = no fence.
const RF = (() => {
  const UNKNOWN = 0, ON = 1, OFF = 2;

  // Which sides belong to which square and corner point on an n x n board.
  const boards = {};
  function board(n) {
    if (boards[n]) return boards[n];
    const H = (r, c) => r * n + c, V = (r, c) => (n + 1) * n + r * (n + 1) + c, P = (r, c) => r * (n + 1) + c;
    const sides = 2 * n * (n + 1), squares = [], points = [], ends = [], near = Array.from({ length: sides }, () => []);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) squares.push([H(r, c), H(r + 1, c), V(r, c), V(r, c + 1)]);
    for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
      const a = [];
      if (c) a.push(H(r, c - 1));
      if (c < n) { a.push(H(r, c)); ends[H(r, c)] = [P(r, c), P(r, c + 1)]; }
      if (r) a.push(V(r - 1, c));
      if (r < n) { a.push(V(r, c)); ends[V(r, c)] = [P(r, c), P(r + 1, c)]; }
      points.push(a);
    }
    squares.forEach((a, i) => a.forEach(e => near[e].push(i)));
    return boards[n] = { n, sides, squares, points, ends, near, H, V };
  }

  // Is this finished? fences[e] is truthy where a fence is placed. clues[i] is -1 for a blank square.
  function solved(n, clues, fences) {
    const b = board(n), on = [];
    for (let e = 0; e < b.sides; e++) if (fences[e]) on.push(e);
    if (!on.length) return false;
    if (clues.some((k, i) => k >= 0 && b.squares[i].filter(e => fences[e]).length !== k)) return false;
    if (b.points.some(a => { const k = a.filter(e => fences[e]).length; return k !== 0 && k !== 2; })) return false;
    // Walk round from the first fence. One single loop means the walk uses every fence.
    let e = on[0], p = b.ends[e][1], steps = 1;
    for (;;) {
      e = b.points[p].find(x => x !== e && fences[x]);
      if (e === on[0]) return steps === on.length;
      p = b.ends[e][0] === p ? b.ends[e][1] : b.ends[e][0];
      steps++;
    }
  }

  // Fill in everything that follows directly from the sides in the queue. Returns false if a rule breaks.
  // `limit` stops early after that many new sides.
  function follow(b, clues, s, queue, limit = Infinity) {
    const settle = (list, v) => { for (const x of list) if (!s[x]) { s[x] = v; queue.push(x); limit--; } };
    while (queue.length) {
      if (limit < 0) return true;
      const e = queue.pop();
      for (const i of b.near[e]) {
        const k = clues[i];
        if (k < 0) continue;
        let on = 0, open = 0;
        for (const x of b.squares[i]) if (s[x] === ON) on++; else if (!s[x]) open++;
        if (on > k || on + open < k) return false;
        if (open) if (on === k) settle(b.squares[i], OFF); else if (on + open === k) settle(b.squares[i], ON);
      }
      for (const p of b.ends[e]) {
        let on = 0, open = 0;
        for (const x of b.points[p]) if (s[x] === ON) on++; else if (!s[x]) open++;
        if (on > 2 || on === 1 && !open) return false;
        if (open) if (on === 2 || on === 0 && open === 1) settle(b.points[p], OFF); else if (on === 1 && open === 1) settle(b.points[p], ON);
      }
    }
    return true;
  }

  // Groups of joined fences. Returns -1 if a loop closed too early, 1 if it is the finished loop, 0 if none has closed.
  function loopState(b, clues, s, out) {
    const up = Int16Array.from(b.points, (_, i) => i), top = x => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
    let total = 0, shut = -1;
    for (let e = 0; e < b.sides; e++) if (s[e] === ON) {
      total++;
      const x = top(b.ends[e][0]), y = top(b.ends[e][1]);
      if (x === y) shut = x; else up[x] = y;
    }
    if (out) out.top = top;
    if (shut < 0) return 0;
    const root = top(shut);
    let k = 0;
    for (let e = 0; e < b.sides; e++) if (s[e] === ON && top(b.ends[e][0]) === root) k++;
    if (k < total) return -1;
    for (let i = 0; i < clues.length; i++) if (clues[i] >= 0) {
      let on = 0;
      for (const x of b.squares[i]) if (s[x] === ON) on++;
      if (on !== clues[i]) return -1;
    }
    return 1;
  }
  const push = (b, clues, s, queue, limit) => follow(b, clues, s, queue, limit) ? loopState(b, clues, s) : -1;
  const all = b => Array.from({ length: b.sides }, (_, i) => i);

  // Solve the way a person would. Level 1: only direct steps. Level 2: may also try one side and see if a rule breaks soon.
  // Returns true if that is enough to reach the end.
  const LOOK = 6;   // how many knock-on sides count as "straight away"
  function byLogic(b, clues, level) {
    const s = new Uint8Array(b.sides);
    let st = push(b, clues, s, all(b));
    for (;;) {
      if (st) return st === 1;
      let moved = false;
      // Don't close a loop too early.
      const info = {};
      loopState(b, clues, s, info);
      for (let e = 0; e < b.sides && !moved; e++) if (!s[e] && info.top(b.ends[e][0]) === info.top(b.ends[e][1])) {
        s[e] = ON;
        const r = loopState(b, clues, s);
        if (r === 1) return true;
        s[e] = OFF; st = push(b, clues, s, [e]); moved = true;
      }
      if (!moved && level > 1) for (let e = 0; e < b.sides && !moved; e++) if (!s[e]) for (const v of [ON, OFF]) {
        const t = s.slice(); t[e] = v;
        if (push(b, clues, t, [e], LOOK) < 0) { s[e] = 3 - v; st = push(b, clues, s, [e]); moved = true; break; }
      }
      if (!moved) return false;
    }
  }

  // Every step that follows directly from the marks so far, simplest first. Each has the sides it settles, the value
  // they take, the square or dot to look at, and a reason in plain words. The hint button shows the first one.
  function steps(n, clues, s, onlyFirst) {
    const b = board(n), found = [], open = a => a.filter(e => !s[e]), on = a => a.filter(e => s[e] === ON).length;
    const add = (sides, value, why, at) => { found.push({ sides, value, why, ...at }); return onlyFirst; };
    const many = (k, word) => k === 1 ? `1 ${word}` : `${k} ${word}s`;
    for (let i = 0; i < clues.length; i++) if (clues[i] > 0) {
      const o = open(b.squares[i]), need = clues[i] - on(b.squares[i]);
      if (o.length && need === o.length && add(o, ON, `This ${clues[i]} needs ${many(need, on(b.squares[i]) ? 'more fence' : 'fence')} and has only ${many(o.length, 'open side')}, so ${need === 1 ? 'the fence goes there' : 'they are all fences'}.`, { square: i })) return found;
    }
    for (let p = 0; p < b.points.length; p++) {
      const o = open(b.points[p]);
      if (o.length === 1 && on(b.points[p]) === 1 && add(o, ON, "A fence ends at this dot, but the loop can't stop there. Only one way is open, so it must carry on.", { dot: p })) return found;
    }
    for (let i = 0; i < clues.length; i++) if (clues[i] >= 0) {
      const o = open(b.squares[i]);
      if (o.length && on(b.squares[i]) === clues[i] && add(o, OFF, clues[i] ? `This ${clues[i]} already has ${many(clues[i], 'fence')}, so cross what's left.` : 'A 0 has no fences, so cross its open sides.', { square: i })) return found;
    }
    for (let p = 0; p < b.points.length; p++) {
      const o = open(b.points[p]), k = on(b.points[p]);
      if (o.length && k === 2 && add(o, OFF, 'This dot already has two fences, so cross everything else that touches it.', { dot: p })) return found;
      if (o.length === 1 && k === 0 && add(o, OFF, 'A fence here would be a dead end: there is no other way out of this dot. So cross it.', { dot: p })) return found;
    }
    if (found.length) return found;   // look for early loops only once the numbers and dots have nothing left to give
    const info = {};
    loopState(b, clues, s, info);
    for (let e = 0; e < b.sides; e++) if (!s[e] && info.top(b.ends[e][0]) === info.top(b.ends[e][1])) {
      const t = s.slice(); t[e] = ON;
      const last = loopState(b, clues, t) === 1;
      if (add([e], last ? ON : OFF, last ? 'This last fence closes the loop, and every number is right.' : 'A fence here would close the loop too early, before every number and fence is included. So cross it.', {})) return found;
    }
    return found;
  }

  // How many times you must look round the whole board to finish, using direct steps only. Fewer means easier.
  function passes(n, clues) {
    const b = board(n), s = new Uint8Array(b.sides);
    for (let k = 1; k < 999; k++) {
      const todo = steps(n, clues, s);
      if (!todo.length) return Infinity;
      for (const t of todo) for (const e of t.sides) s[e] = t.value;
      if (solved(n, clues, Array.from(s, x => x === ON))) return k;
    }
  }

  // One next step for the player. marks: 0 = empty, 1 = fence, 2 = cross. answer: the finished loop.
  function hint(n, clues, marks, answer) {
    const b = board(n), s = Uint8Array.from(marks);
    for (const v of [ON, OFF]) {
      const e = marks.findIndex((m, i) => m === v && (answer[i] ? ON : OFF) !== v);
      if (e >= 0) return { sides: [e], value: 0, why: v === ON ? "This fence isn't part of the loop. Take it away." : 'This cross is in the wrong place. A fence does go here, so take the cross away.' };
    }
    const [direct] = steps(n, clues, s, true);
    if (direct) return direct;
    for (const depth of [2, LOOK]) for (const v of [ON, OFF]) for (let e = 0; e < b.sides; e++) if (!s[e]) {
      const t = s.slice(); t[e] = v;
      if (push(b, clues, t, [e], depth) < 0) return { sides: [e], value: 3 - v, why: v === ON
        ? 'Imagine a fence here and follow what it forces. A rule breaks within a few moves, so cross it.'
        : 'Imagine no fence here and follow what that forces. A rule breaks within a few moves, so it must be a fence.' };
    }
    const e = answer.findIndex((x, i) => x && !s[i]);
    return { sides: [e], value: ON, why: "There's no short reason for the next step, so here is a fence for free." };
  }

  // Full search. Counts solutions up to `max`. With `skip`, only looks for solutions where that square's
  // count differs from `was`, which is a quick way to see if a number can be removed.
  const TRIES = 300;   // when making a puzzle, give up after this many guesses and keep the number
  function count(b, clues, max = 2, skip = -1, was = 0, limit = 1e7) {
    const found = new Set();
    let tries = 0;
    const same = s => {
      let on = 0;
      for (const x of b.squares[skip]) { if (!s[x]) return false; if (s[x] === ON) on++; }
      return on === was;
    };
    (function go(s, queue) {
      if (found.size >= max) return;
      if (++tries > limit) { found.add('a'); found.add('b'); return; }
      const st = push(b, clues, s, queue);
      if (st < 0) return;
      if (st === 1) {
        const f = Array.from(s, x => x === ON ? 1 : 0);
        if (skip < 0 || b.squares[skip].reduce((k, x) => k + f[x], 0) !== was) found.add(f.join(''));
        return;
      }
      if (skip >= 0 && same(s)) return;
      let best = -1, score = -1;
      for (let e = 0; e < b.sides; e++) if (!s[e]) {
        let k = skip >= 0 && b.squares[skip].includes(e) ? 50 : 0;
        for (const p of b.ends[e]) for (const x of b.points[p]) if (s[x] === ON) k += 3;
        for (const i of b.near[e]) if (clues[i] >= 0) k++;
        if (k > score) { score = k; best = e; }
      }
      if (best < 0) return;
      for (const v of [ON, OFF]) { const t = s.slice(); t[best] = v; go(t, [best]); }
    })(new Uint8Array(b.sides), all(b));
    return found.size;
  }

  // A random blob of squares with no holes and no corner-only touches. Its outline is the hidden loop.
  function blob(n) {
    const R = k => Math.floor(Math.random() * k);
    for (;;) {
      const a = new Uint8Array(n * n), at = (r, c) => r < 0 || c < 0 || r >= n || c >= n ? 0 : a[r * n + c];
      const goal = Math.floor(n * n * (.5 + Math.random() * .12));
      a[R(n * n)] = 1;
      let size = 1;
      for (let t = 0; size < goal && t < 5000; t++) {
        const i = R(n * n);
        if (a[i]) continue;
        const r = i / n | 0, c = i % n;
        const ring = [at(r - 1, c), at(r - 1, c + 1), at(r, c + 1), at(r + 1, c + 1), at(r + 1, c), at(r + 1, c - 1), at(r, c - 1), at(r - 1, c - 1)];
        const touching = ring[0] + ring[2] + ring[4] + ring[6];
        if (!touching || touching > 1 && Math.random() < .7) continue;
        if (ring.filter((x, k) => x !== ring[(k + 1) % 8]).length !== 2) continue;
        a[i] = 1; size++;
      }
      if (size >= goal * .85) return at;
    }
  }

  // Easy: direct steps only, and at least 70% of the squares keep a number. The most open of several tries is used.
  // Medium: direct steps only, with as few numbers as possible.
  // Hard: direct steps aren't enough. You sometimes have to imagine a fence and see if a rule breaks.
  const EASY = 1, MEDIUM = 2, HARD = 3, SHARE = .7;
  function make(n, level) {
    if (level !== EASY) return makeOne(n, level);
    let best = null, score = Infinity;
    for (let i = 0; i < (n > 7 ? 10 : 30); i++) {
      const p = makeOne(n, EASY), k = passes(n, p.clues);
      if (k < score) { best = p; score = k; }
    }
    return best;
  }
  function makeOne(n, level) {
    const b = board(n), logic = level === HARD ? 2 : 1;
    for (;;) {
      const at = blob(n), clues = [], answer = [];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
        clues.push([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([x, y]) => at(x, y) !== at(r, c)).length);
      for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) answer[b.H(r, c)] = at(r - 1, c) !== at(r, c) ? 1 : 0;
      for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) answer[b.V(r, c)] = at(r, c - 1) !== at(r, c) ? 1 : 0;
      if (count(b, clues, 2, -1, 0, TRIES) !== 1 || !byLogic(b, clues, logic)) continue;
      const order = clues.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const keep = level === EASY ? Math.ceil(n * n * SHARE) : 0;
      let left = n * n;
      for (const i of order) {
        if (left <= keep) break;
        const k = clues[i];
        clues[i] = -1;
        if (byLogic(b, clues, logic) && count(b, clues, 1, i, k, TRIES) === 0) left--; else clues[i] = k;
      }
      if (level === HARD && byLogic(b, clues, 1)) continue;   // too easy for this level
      return { n, level, clues, answer };
    }
  }
  return { board, solved, make, count, byLogic, passes, hint };
})();

if (typeof module !== 'undefined') module.exports = RF;
else if (typeof document === 'undefined') onmessage = e => postMessage({ id: e.data.id, puzzle: RF.make(e.data.n, e.data.level) });
