// Ring Fence online connection: room codes and messages between two phones (PeerJS, same as our other games).
// The puzzle and race rules are in game.js. This file only connects, passes messages on and reports problems.
const RFNet = on => {
  const PROTO = 'ringfence-0.3', ROOM = 'gamesnight-ringfence-', ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const OLD = 'The two phones have different versions of the game. Reload the page on both and try again.';
  let peer = null, conn = null, timer = null, linked = false;

  const send = m => { try { if (conn?.open) conn.send(m); } catch {} };
  function close() {
    clearTimeout(timer);
    const c = conn, p = peer;
    conn = peer = null; linked = false;
    try { c?.close(); } catch {}
    try { p?.destroy(); } catch {}
  }
  const fail = why => { close(); on.lost(why); };

  // role: 0 = the phone that made the room, 1 = the phone that joined
  function attach(c, role) {
    conn = c;
    let hello = false;
    const opened = () => { if (role === 1 && !hello) { hello = true; send({ t: 'hello', v: PROTO }); } };
    const joined = () => { clearTimeout(timer); linked = true; on.joined(role); };
    c.on('open', opened);
    if (c.open) opened();
    c.on('data', m => {
      if (conn !== c || !m || typeof m !== 'object') return;
      if (linked) return on.message(m);
      if (role === 0 && m.t === 'hello') {
        if (m.v !== PROTO) { send({ t: 'bad' }); setTimeout(() => conn === c && fail(OLD), 300); return; }
        send({ t: 'welcome' }); joined();
      } else if (role === 1 && m.t === 'welcome') joined();
      else if (role === 1 && m.t === 'bad') fail(OLD);
    });
    const ended = why => {
      if (conn !== c) return;
      if (role === 0 && !linked) conn = null;      // they gave up before joining, so keep waiting
      else fail(why);
    };
    c.on('close', () => ended('The other phone disconnected.'));
    c.on('error', () => ended('The connection failed. Try again.'));
  }

  let turn = 0;   // goes up with each try, so an old one can't interrupt a new one
  function withPeer(go) {
    const mine = ++turn, stop = () => mine === turn && fail('Could not load the connection tool. Check your internet and try again.');
    if (window.Peer) return go();
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
    sc.onload = () => { if (mine === turn) window.Peer ? go() : stop(); };
    sc.onerror = stop;
    document.head.append(sc);
  }

  function host(tries = 0) {
    close();
    const code = Array.from({ length: 5 }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');
    on.code(code, 'Setting up…');
    withPeer(() => {
      const p = peer = new Peer(ROOM + code), live = () => peer === p;
      let ready = false;
      // Phones often cut the connection while you switch apps to send the code, so pick it up again.
      const retry = () => {
        if (!live() || linked) return document.removeEventListener('visibilitychange', retry);
        if (ready && p.disconnected && !p.destroyed && !document.hidden) try { p.reconnect(); } catch {}
      };
      document.addEventListener('visibilitychange', retry);
      p.on('disconnected', () => { if (live() && !linked && ready) { on.code(code, 'Reconnecting…'); setTimeout(retry, 1500); } });
      p.on('open', () => { ready = true; if (live() && !linked) on.code(code, 'Waiting for the other phone…'); });
      p.on('connection', c => { if (!live() || conn && linked) { try { c.close(); } catch {} } else attach(c, 0); });
      p.on('error', e => {
        if (!live() || ready && !p.destroyed) return;   // 'disconnected' above handles a drop after it was ready
        if (e?.type === 'unavailable-id' && tries < 3) host(tries + 1);
        else fail('Could not start a race. Check your internet and try again.');
      });
    });
  }

  function join(code) {
    close();
    withPeer(() => {
      const p = peer = new Peer(), live = () => peer === p;
      timer = setTimeout(() => live() && fail('Could not reach that race. Check the code, and that the other phone is still waiting.'), 15000);
      p.on('open', () => { if (live() && !conn) attach(p.connect(ROOM + code, { reliable: true }), 1); });
      p.on('error', e => {
        if (!live() || linked) return;
        fail(e?.type === 'peer-unavailable' ? 'No race found with that code. Check it and try again.' : 'Could not connect. Check your internet and try again.');
      });
    });
  }
  return { host, join, send, close: () => { turn++; close(); } };
};
