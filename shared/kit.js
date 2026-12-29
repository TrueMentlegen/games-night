// Games Night kit: menus, one-phone play, online play and drawing shared by the board games.
// Each game registers itself with GN.add({...}); see any game.js for the shape.
const GN = {
  games: {},
  add(g) { GN.games[g.id] = g; },
  piece: (o, inner = '') => `<span class="pc o${o}">${inner}</span>`,
  crown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16l1.5-11-5 4L12 5l-4.5 7-5-4z" fill="currentColor"/></svg>'
};

GN.start = function (id, root, opts = {}) {
  const G = GN.games[id], NAMES = ['Blue', 'Orange'], VERSION = G.version || '0.1';
  const PROTO = `${id}-${VERSION}`, ROOM = `gamesnight-${id}-`, ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  root.innerHTML = `
    <a class="home" href="../">&larr; Games Night</a>
    <header><h1>${G.title[0]}<span>${G.title[1]}</span></h1><small>Test build V${VERSION}</small></header>
    <nav class="tabs" aria-label="Views"><button data-tab="play">Play</button><button data-tab="rules">Rules</button></nav>
    <section class="rules" hidden>${G.rules}</section>
    <div class="play">
      <div class="matchbar" hidden></div>
      <div class="status" role="status" aria-live="polite"><b></b><p></p></div>
      <section class="lobby" hidden></section>
      <div class="board"></div><div class="counts"></div><div class="act"></div>
    </div>`;
  const $ = q => root.querySelector(q);

  // screen: menu, game, host (showing a code), join (typing a code), joining, lobby (connected), lost
  let s = null, past = [], ui = {}, sure = false, cover = false, screen = 'menu', tab = 'play';
  let me = null;              // online: 0 = host (Blue), 1 = joiner (Orange). null = one phone.
  let code = '', msg = '';
  let busy = false;           // joiner: waiting for the host to answer the last tap
  let gone = false;           // the other player left after the game finished
  // Only for games with G.match: best of 1, 3 or 5, and an online timer. The host's phone keeps the time.
  const conf = { len: 1, timer: false };
  let due = null, step = null;                 // when the current step runs out, and which step that is
  const need = m => (m.len + 1) / 2, done = m => Math.max(...m.wins) >= need(m);
  const midMatch = () => !!s?.match && !done(s.match) && !gone;
  const net = { peer: null, conn: null, timer: null };
  const copy = x => JSON.parse(JSON.stringify(x));

  const may = (st, who) => !st.over && (G.may ? G.may(st, who) : st.turn === who);
  // Whose eyes the screen is drawn for. On one phone it's whoever has to act next.
  const viewer = () => me !== null ? me : s.over ? (s.over.win === 1 ? 1 : 0) : may(s, 0) ? 0 : 1;

  function newGame() {
    const first = Math.random() < .5 ? 0 : 1, old = s?.match && !done(s.match) ? s.match : null;
    s = G.init(first, Math.random, me !== null);   // the last one says if it's an online game
    if (s.note === undefined) s.note = `${NAMES[first]} won the coin flip. `;
    if (G.match) { s.match = old ? { ...old, n: old.n + 1 } : { len: conf.len, timer: conf.timer && me !== null, wins: [0, 0], n: 1 }; step = null; arm(); }
    past = []; ui = {}; sure = false; screen = 'game';
    cover = !!G.secret && me === null;   // hide Blue's ships from whoever is holding the phone
  }

  function settle() {
    if (s.match && s.over && s.over.win < 2) s.match.wins[s.over.win]++;
    arm();
  }
  function arm() {
    const now = s?.match?.timer && !s.over ? G.step(s) : null;
    if (now !== step) { step = now; due = now ? Date.now() + G.limit(s) * 1000 : null; }
  }
  function tick() {
    const el = $('.clock');
    if (due === null || screen !== 'game') return;
    const left = Math.max(0, Math.ceil((due - Date.now()) / 1000));
    if (el) { el.textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`; el.classList.toggle('low', left <= 10); }
    // One spare second, so a tap made just in time on the other phone still counts.
    if (me === 0 && !s.over && Date.now() > due + 1000) {
      const next = copy(s);
      next.note = '';
      G.timeout(next, Math.random);
      s = next; settle(); keepUi(); sendState(); draw();
    }
  }
  if (G.match) setInterval(tick, 250);

  // Every action goes through here. The host's phone is the referee and checks each one.
  function apply(a, who) {
    if (screen !== 'game' || !a || typeof a !== 'object' || !may(s, who)) return false;
    const next = copy(s);
    next.note = '';
    if (!G.act(next, a, who, Math.random)) return false;
    if (me === null && G.undo) past.push(s);
    s = next;
    settle();
    return true;
  }
  function act(a) {
    if (me === 1) { if (!busy) { busy = true; send({ t: 'act', a, step: G.match ? G.step(s) : null }); } return; }
    const who = viewer();
    if (!apply(a, who)) return;
    ui = {};
    if (me === 0) sendState();
    else if (G.secret && !s.over && viewer() !== who) cover = true;
  }

  // ----- Network (PeerJS, same as our other games) -----
  const send = m => { try { if (net.conn?.open) net.conn.send(m); } catch {} };
  const sendState = () => send({ t: 'state', s: G.hide ? G.hide(copy(s), 1) : copy(s), left: due === null ? null : due - Date.now() });
  // Messages from the other phone may only hold plain values, so nothing in them can act as page code.
  const plain = (x, depth = 0) => x === null || typeof x === 'boolean' || typeof x === 'number'
    || typeof x === 'string' && x.length < 400 && !/[<>&"`]/.test(x)
    || typeof x === 'object' && depth < 8 && Object.entries(x).every(([k, v]) => plain(k) && plain(v, depth + 1));
  function closeNet() {
    clearTimeout(net.timer);
    const { conn, peer } = net;
    net.conn = net.peer = null;
    try { conn?.close(); } catch {}
    try { peer?.destroy(); } catch {}
  }
  function reset(to, why = '') { closeNet(); me = null; s = null; due = step = null; past = []; ui = {}; sure = cover = busy = gone = false; screen = to; msg = why; draw(); }
  const lost = why => reset('lost', why);

  const OLD = 'The two phones have different versions of the game. Reload the page on both and try again.';
  const keepUi = () => { if (!(G.keepUi && s && G.keepUi(s, me))) ui = {}; };
  function attach(conn, role) {
    net.conn = conn;
    let hello = false;
    const opened = () => { if (role === 1 && !hello) { hello = true; send({ t: 'hello', v: PROTO }); } };
    const joined = () => { clearTimeout(net.timer); me = role; screen = 'lobby'; draw(); };
    conn.on('open', opened);
    if (conn.open) opened();
    conn.on('data', m => {
      if (net.conn !== conn || !m || typeof m !== 'object') return;
      if (role === 0) {
        if (m.t === 'hello' && screen === 'host') {
          if (m.v !== PROTO) { send({ t: 'bad' }); setTimeout(() => net.conn === conn && lost(OLD), 300); return; }
          send({ t: 'welcome' }); joined();
        } else if (m.t === 'act' && screen === 'game' && plain(m.a)) { if ((!G.match || m.step === G.step(s)) && apply(m.a, 1)) { keepUi(); draw(); } sendState(); }
      } else if (m.t === 'welcome' && screen === 'joining') joined();
      else if (m.t === 'bad') lost(OLD);
      else if (m.t === 'lobby' && me === 1 && G.match) { s = null; due = null; ui = {}; sure = busy = false; screen = 'lobby'; draw(); }
      else if (m.t === 'state' && me === 1 && m.s && typeof m.s === 'object' && plain(m.s)) {
        const old = s, oldUi = ui, oldScreen = screen, fresh = !s || s.over && !m.s.over;
        s = m.s; screen = 'game'; busy = false; due = Number.isFinite(m.left) ? Date.now() + m.left : null;
        if (fresh) ui = {}; else keepUi();
        try { draw(); } catch { s = old; ui = oldUi; screen = oldScreen; draw(); }
      }
    });
    const ended = why => {
      if (net.conn !== conn) return;
      if (screen === 'host') net.conn = null;                              // they gave up before joining, so keep waiting
      else if (screen === 'game' && s?.over) { closeNet(); gone = true; draw(); } // keep the result on screen
      else lost(why);
    };
    conn.on('close', () => ended('The other phone disconnected.'));
    conn.on('error', () => ended('The connection failed. Try again.'));
  }
  function withPeer(go) {
    const want = screen, fail = () => screen === want && lost('Could not load the connection tool. Check your internet and try again.');
    if (window.Peer) return go();
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
    sc.onload = () => { if (screen !== want) return; window.Peer ? go() : fail(); };
    sc.onerror = fail;
    document.head.append(sc);
  }
  function hostGame(tries = 0) {
    closeNet(); screen = 'host'; msg = 'Setting up…';
    code = Array.from({ length: 5 }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');
    draw();
    withPeer(() => {
      const peer = net.peer = new Peer(ROOM + code), live = () => net.peer === peer;
      let ready = false;
      // Phones often cut the connection while you switch apps to send the code, so pick it up again.
      const retry = () => {
        if (!live() || screen !== 'host') return document.removeEventListener('visibilitychange', retry);
        if (ready && peer.disconnected && !peer.destroyed && !document.hidden) try { peer.reconnect(); } catch {}
      };
      document.addEventListener('visibilitychange', retry);
      peer.on('disconnected', () => { if (live() && screen === 'host' && ready) { msg = 'Reconnecting…'; draw(); setTimeout(retry, 1500); } });
      peer.on('open', () => { ready = true; if (live()) { msg = 'Waiting for the other phone…'; draw(); } });
      peer.on('connection', c => { if (!live() || net.conn && screen !== 'host') { try { c.close(); } catch {} } else attach(c, 0); });
      peer.on('error', e => {
        if (!live()) return;
        if (ready && !peer.destroyed) return;   // 'disconnected' above handles this
        if (e?.type === 'unavailable-id' && tries < 3) hostGame(tries + 1);
        else if (screen === 'host') lost('Could not start a game. Check your internet and try again.');
      });
    });
  }
  function joinGame() {
    code = $('#code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) { msg = 'The code has 5 characters.'; draw(); return; }
    closeNet(); screen = 'joining'; draw();
    withPeer(() => {
      const peer = net.peer = new Peer(), live = () => net.peer === peer;
      net.timer = setTimeout(() => live() && lost('Could not reach that game. Check the code, and that the other phone is still waiting.'), 15000);
      peer.on('open', () => { if (live()) attach(peer.connect(ROOM + code, { reliable: true }), 1); });
      peer.on('error', e => {
        if (!live() || screen !== 'joining') return;
        lost(e?.type === 'peer-unavailable' ? 'No game found with that code. Check it and try again.' : 'Could not connect. Check your internet and try again.');
      });
    });
  }

  // ----- Drawing -----
  const btn = (k, label, cls = '') => `<button class="btn ${cls}" data-k="${k}">${label}</button>`;
  const say = (title, hint) => { $('.status b').innerHTML = title; $('.status p').textContent = hint; };

  function draw() {
    const f = document.activeElement, focus = root.contains(f) && f.dataset?.i !== undefined ? f.dataset.i : null;
    root.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
    $('.rules').hidden = tab !== 'rules';
    $('.play').hidden = tab !== 'play';
    $('.home').hidden = me !== null && !gone || screen === 'game' && (!s.over || midMatch());   // no accidental exit mid-game
    const lobby = $('.lobby'), board = $('.board'), counts = $('.counts'), acts = $('.act');
    lobby.hidden = true;
    board.innerHTML = counts.innerHTML = acts.innerHTML = '';
    counts.hidden = true;

    const m = screen === 'game' && s.match, bar = $(".matchbar");
    bar.hidden = !m || m.len === 1 && due === null;
    bar.innerHTML = !m ? '' : `<span>Best of ${m.len}</span>${m.len > 1 ? `<b>${NAMES[0]} ${m.wins[0]}, ${NAMES[1]} ${m.wins[1]}</b>` : ''}${due === null ? '' : '<span class="clock" role="timer" aria-label="Time left"></span>'}`;
    tick();

    if (screen === 'menu') {
      say('Ready to play?', G.blurb);
      acts.innerHTML = btn('local', 'Play on this phone', 'gold wide')
        + (opts.preview ? '<p class="note wide" style="grid-column:1/-1">Two-phone play is built in, but only works on the Games Night web address.</p>'
          : btn('host', 'Make an online game', 'wide') + btn('join', 'Join a game with a code', 'wide'));
      return;
    }
    if (screen !== 'game') {
      const pick = (f, label, list) => `<p class="lab">${label}</p><div class="seg">${list.map(([v, w]) => `<button data-k="set" data-f="${f}" data-v="${v}" aria-pressed="${+conf[f] === v}">${w}</button>`).join('')}</div>`;
      const setup = !G.match ? '' : pick('len', 'Match length', [[1, 'Best of 1'], [3, 'Best of 3'], [5, 'Best of 5']])
        + (me === null ? '<p>One-phone games have no timer.</p>' : pick('timer', 'Timer', [[0, 'Off'], [1, 'On']]) + `<p>${G.match}</p>`);
      const L = {
        host: ['Your game code', `<p class="code">${code}</p><p>On the other phone, open ${G.title.join('')} and tap Join a game with a code.</p>`, msg],
        join: ['Join a game', `<label for="code">Type the code from the other phone</label><input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${code}">${btn('go', 'Join', 'gold')}`, msg || '5 letters and numbers.'],
        joining: ['Joining', `<p class="code">${code}</p>`, 'Connecting…'],
        lobby: ['Connected', `<p>You are ${NAMES[me]}. ${G.lobby || 'A coin flip decides who goes first.'}</p>` + (me === 0 ? setup + btn('begin', 'Start the game', 'gold') : ''), me === 0 ? 'The other phone has joined.' : 'Waiting for the other player to start.'],
        setup: ['Set up the match', setup + btn('begin', 'Start the game', 'gold'), 'Two players, sharing this phone.'],
        lost: ['Not connected', '', msg]
      }[screen];
      say(L[0], L[2]);
      lobby.innerHTML = L[1];
      lobby.hidden = !L[1];
      acts.innerHTML = btn('quit', screen === 'lobby' ? 'Leave' : 'Back', 'wide');
      return;
    }

    const who = viewer(), mine = may(s, who), over = s.over;
    if (cover) {
      say(GN.piece(who) + `Pass the phone to ${NAMES[who]}`, s.note);
      acts.innerHTML = btn('uncover', `I'm ${NAMES[who]}, show my screen`, 'gold wide') + btn('quit', sure ? 'Tap again to quit' : 'Quit game', 'wide');
      return;
    }
    if (over) {
      const w = over.win;
      const what = !m || m.len === 1 ? '' : done(m) ? ' the match' : ' this game';
      say(w > 1 ? over.title || "It's a draw" : GN.piece(w) + (me === null ? `${NAMES[w]} wins` : w === me ? 'You win' : 'You lose') + what,
        over.why + (gone ? ' The other player has left.' : me === 1 ? (midMatch() ? ' The other player starts the next game.' : ' The other player can start a new game.') : ''));
    } else if (mine) {
      const [t, h] = G.status(s, ui, who);
      say(GN.piece(who) + `${me === null ? NAMES[who] : 'Your turn'}: ${t}`, s.note + h);
    } else say(GN.piece(1 - who) + `${NAMES[1 - who]}'s turn`, s.note + 'Waiting for the other player.');

    board.innerHTML = G.board(s, ui, { who, mine, flip: me === 1 });
    const c = G.counts?.(s);
    counts.hidden = !c;
    if (c) counts.innerHTML = [0, 1].map(o => `<div class="${!over && may(s, o) ? 'on' : ''}">${GN.piece(o)}<b>${NAMES[o]}${o === me ? ' (you)' : ''}</b>${c.map(([l, v]) => `<em>${l}</em><strong>${v[o]}</strong>`).join('')}</div>`).join('');

    let h = '';
    if (over && me !== 1 && !gone) h += btn('again', !m ? 'Play again' : done(m) ? 'Rematch' : over.win > 1 ? 'Replay this game' : 'Start next game', 'gold wide');
    if (mine) for (const b of G.buttons?.(s, ui, who) || []) h += `<button class="btn ${b.cls || ''}" data-b="${b.id}"${b.off ? ' disabled' : ''}>${b.label}</button>`;
    const undo = me === null && G.undo;
    if (undo) h += `<button class="btn" data-k="undo"${past.length ? '' : ' disabled'}>Undo</button>`;
    h += btn('quit', sure ? (me === null ? 'Tap again to quit' : 'Tap again to leave') : me === null ? 'Quit game' : 'Leave game', undo ? '' : 'wide');
    acts.innerHTML = h;
    if (focus !== null) board.querySelector(`[data-i="${focus}"]`)?.focus({ preventScroll: true });
  }

  // ----- Taps -----
  root.onclick = e => {
    const el = e.target.closest('button,.home');
    if (!el || !root.contains(el)) return;
    if (el.classList.contains('home')) { if (opts.home) { e.preventDefault(); reset('menu'); opts.home(); } return; }
    const d = el.dataset;
    if (d.tab) { tab = d.tab; draw(); return; }
    const wasSure = sure; sure = false;
    if (d.k) ({
      local() { me = null; if (G.match) screen = 'setup'; else newGame(); },
      set() { conf[d.f] = d.f === 'len' ? +d.v : d.v === '1'; },
      host: () => hostGame(),
      join() { screen = 'join'; code = msg = ''; draw(); $('#code').focus(); },
      go: joinGame,
      begin() { newGame(); sendState(); },
      again() { if (s.match && done(s.match)) { s = null; due = step = null; screen = me === null ? 'setup' : 'lobby'; send({ t: 'lobby' }); return; } newGame(); if (me === 0) sendState(); },
      uncover() { cover = false; },
      undo() { if (past.length) { s = past.pop(); ui = {}; } },
      quit() { if (screen !== 'game' || s.over && !midMatch() || wasSure) reset('menu'); else sure = true; }
    })[d.k]();
    else if (screen === 'game' && !cover && !busy) {
      const who = viewer();
      if (!may(s, who)) return;
      const a = d.b !== undefined ? G.press(s, ui, d.b, who) : d.i !== undefined ? G.tap(s, ui, +d.i, who) : null;
      if (a) act(a);
    }
    if (!(d.k === 'join')) draw();
  };
  root.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'code') { joinGame(); } };
  draw();
};
if (typeof module !== 'undefined') module.exports = GN;
