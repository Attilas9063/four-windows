// 雙人連線。房主的瀏覽器負責跑規則；客人只收到「自己該看到的」內容，看不到房主蓋著的角色。
// 連線用 PeerJS（WebRTC）讓兩邊直接互連。網址加 ?local=1 會改用同一台電腦的分頁互連，只供測試。
const SAYS = ['你確定？', '我真的有啦', '你在騙我吧', '我看穿你了', '隨便你猜', '快一點嘛', '好險', '厲害喔'];
const On = (() => {
  const qs = new URLSearchParams(location.search), LOCAL = qs.has('local'), PRE = 'four-windows-room-', BEAT = 2500, DEAD = 15000;
  const X = { role: null, code: '', S: null, foe: null, up: false, wait: false, ready: [false, false], say: '', msg: '', opts: {} };
  let peer = null, bc = null, conn = null, beat = 0, retry = 0, teams = [null, null], guestTok = '', solo = null, tok = '';
  try { tok = sessionStorage.getItem('fw-tok') || ''; } catch (e) {} if (!tok) { tok = Math.random().toString(36).slice(2) + Date.now().toString(36); try { sessionStorage.setItem('fw-tok', tok); } catch (e) {} }
  const clean = s => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, 10), int = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  const me = () => ({ name: clean(Cfg.name) || (X.role === 'host' ? '房主' : '客人'), av: Cfg.av || 0, ver: VERSION });
  const okTeam = t => Array.isArray(t) && t.length === 4 && new Set(t).size === 4 && t.every(r => int(r, 12));
  const lib = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/lib/peerjs.min.js'; s.onload = ok; s.onerror = () => no(Error('lib')); document.head.append(s); });

  // ---------- 傳輸 ----------
  function wrap(sendRaw, closeRaw) { return { open: true, last: Date.now(), send(o) { if (this.open) try { sendRaw(o); } catch (e) {} }, close() { if (!this.open) return; this.open = false; try { closeRaw(); } catch (e) {} } }; }
  function heart() { clearInterval(beat); beat = setInterval(() => { if (!conn) return; conn.send({ t: 'ping' }); if (Date.now() - conn.last > DEAD) lost(conn); }, BEAT); }
  function got(c, o) { if (!o || typeof o !== 'object') return; c.last = Date.now(); if (o.t !== 'ping') (X.role === 'host' ? hostMsg : guestMsg)(c, o); }
  function lost(c) { if (c !== conn) return; c.close(); conn = null; X.up = false; X.wait = false; if (X.role === 'guest') { X.msg = '和房主斷線了，正在重新連線……'; again(); } else if (X.role === 'host') { X.ready[1] = X.S && !X.S.over ? X.ready[1] : false; X.msg = '對方斷線了。他重新打開連結就能接回來。'; } draw(); }
  function err(m) { X.msg = m; draw(); }

  function reset() { clearInterval(beat); clearTimeout(retry); if (conn) conn.close(); conn = null; if (peer) peer.destroy(); peer = null; if (bc) bc.close(); bc = null; Object.assign(X, { S: null, foe: null, up: false, wait: false, ready: [false, false], say: '', msg: '' }); teams = [null, null]; guestTok = ''; }
  function enter(role, code) { if (!X.role) solo = { S: D.S, notes: D.notes }; reset(); X.role = role; X.code = code; D.S = null; D.notes = {}; heart(); setup(); }

  function host() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; enter('host', Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join('')); X.msg = '正在開房間……'; draw();
    if (LOCAL) { bc = new BroadcastChannel('fw-' + X.code); const M = {}; bc.onmessage = ({ data: d }) => { if (d.to !== 'host') return; if (d.hi) M[d.from] = wrap(o => bc.postMessage({ to: d.from, o }), () => bc.postMessage({ to: d.from, bye: 1 })), bc.postMessage({ to: d.from, hi: 1 }); else if (M[d.from]) d.bye ? lost(M[d.from]) : got(M[d.from], d.o); }; X.msg = ''; return draw(); }
    lib().then(() => {
      if (X.role !== 'host') return; const p = peer = new Peer(PRE + X.code, X.opts);
      p.on('open', () => { X.msg = ''; draw(); }); p.on('disconnected', () => { if (peer === p && !p.destroyed) setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      p.on('connection', c => { const w = wrap(o => c.send(o), () => c.close()); c.on('data', o => got(w, o)); c.on('close', () => lost(w)); c.on('error', () => lost(w)); });
      p.on('error', e => { if (peer !== p) return; if (e.type === 'unavailable-id') host(); else if (!X.up && e.type !== 'peer-unavailable') err('連不上連線伺服器，請檢查網路後重新開房間。'); });
    }).catch(() => err('連線元件載入失敗，請重新整理。'));
  }
  function join(code) { code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); if (code.length !== 5) return toast('房號是 5 個英文或數字'); enter('guest', code); X.msg = '正在加入房間……'; draw(); dial(); }
  function again() { clearTimeout(retry); if (X.role === 'guest') retry = setTimeout(() => { if (!X.up && X.role === 'guest') dial(); }, 3000); }
  function dial() {
    const hello = c => { if (conn && conn !== c) conn.close(); conn = c; c.send({ t: 'hello', tok, ...me() }); };
    if (LOCAL) { if (bc) bc.close(); const id = Math.random().toString(36).slice(2); bc = new BroadcastChannel('fw-' + X.code); let w; bc.onmessage = ({ data: d }) => { if (d.to !== id) return; if (d.hi) { w = wrap(o => bc.postMessage({ to: 'host', from: id, o }), () => bc.postMessage({ to: 'host', from: id, bye: 1 })); hello(w); } else if (w) d.bye ? lost(w) : got(w, d.o); }; bc.postMessage({ to: 'host', from: id, hi: 1 }); return again(); }
    lib().then(() => {
      if (X.role !== 'guest' || X.up) return; if (peer) peer.destroy(); const p = peer = new Peer(X.opts);
      p.on('open', () => { const c = p.connect(PRE + X.code, { reliable: true }), w = wrap(o => c.send(o), () => c.close()); c.on('open', () => hello(w)); c.on('data', o => got(w, o)); c.on('close', () => lost(w)); });
      p.on('error', e => { if (peer !== p || X.up) return; X.msg = e.type === 'peer-unavailable' ? '找不到這個房間。可能房號錯了，或房主還沒打開頁面。正在重試……' : '連線失敗，正在重試……'; draw(); again(); });
      retry = setTimeout(() => { if (!X.up && peer === p) { X.msg = '還連不上，正在重試。有些公司或學校網路會擋這種連線，可以改用手機網路。'; draw(); dial(); } }, 15000);
    }).catch(() => err('連線元件載入失敗，請重新整理。'));
  }

  // ---------- 把房主的狀態轉成客人的視角，拿掉不該知道的 ----------
  function viewFor1(S) {
    const f = w => w === 0 ? 1 : w === 1 ? 0 : w, h = S.P[0], q = S.pend;
    return { v: S.v, moves: S.moves, round: S.round, turn: f(S.turn), first: f(S.first), cont: null, over: S.over && { ...S.over, win: f(S.over.win) },
      P: [S.P[1], { ...h, team: h.team.map((r, i) => h.open[i] || h.out[i] || S.over ? r : null) }],
      stat: S.over ? [S.stat[1], S.stat[0]] : [S.stat[1], { bluff: 0 }],
      use: S.use && { who: f(S.use.who), r: S.use.r, a: S.use.who === 0 && ROLE_SECRET(S.use.r) ? null : S.use.a },
      pend: q && (q.who === 1 ? { ...q, who: 0 } : { type: q.type, who: 1 }),
      ops: S.ops.filter(o => o.v === 1).map(o => ({ ...o, v: 0 })),
      log: S.log.map(e => { const x = { ...e, who: f(e.who) }; if (e.t === 'start') x.first = f(e.first); if (e.t === 'over') x.win = f(e.win); if (e.who === 0 && !S.over && e.lied) x.lied = false; return x; }) };
  }
  const ROLE_SECRET = r => Game.ROLES[r].ask === 'own2';

  // ---------- 房主 ----------
  function hostMsg(c, o) {
    if (o.t === 'hello') {
      if (o.ver !== VERSION) { c.send({ t: 'no', m: '兩邊的遊戲版本不同，請都重新整理頁面。' }); return; }
      const playing = X.S && !X.S.over; if (o.tok !== guestTok && (X.up || (guestTok && playing))) { c.send({ t: 'no', m: '這個房間已經有兩個人了。' }); return; }
      if (conn && conn !== c) { const old = conn; conn = null; old.close(); } if (o.tok !== guestTok) { X.ready[1] = false; teams[1] = null; }
      conn = c; guestTok = o.tok; X.up = true; X.msg = ''; X.foe = { name: clean(o.name) || '客人', av: int(o.av, 3) ? o.av : 0 }; Sound.play('turn'); c.send({ t: 'welcome', ...me() }); lobby(); if (X.S) c.send({ t: 'state', S: viewFor1(X.S) }); return draw();
    }
    if (c !== conn) return;
    if (o.t === 'ready') { if (X.S && !X.S.over) return; if (o.team && okTeam(o.team)) { teams[1] = o.team.slice(); X.ready[1] = true; } else X.ready[1] = false; lobby(); begin(); return draw(); }
    if (o.t === 'move') { const S = X.S, m = o.m; if (!S || S.over || !m || o.n !== S.log.length || S.pend.who !== 1) return sync(); if (S.pend.type === 'turn' ? !(m.k === 'guess' ? int(m.slot, 4) && int(m.r, 12) : m.k === 'use' && int(m.r, 12)) : !int(m.i, 99)) return sync(); try { Game.act(S, m); ui = {}; } catch (e) {} return sync(); }
    if (o.t === 'say') return heard(o.i); if (o.t === 'bye') { X.foe = null; guestTok = ''; X.ready[1] = false; lost(c); X.msg = '對方離開房間了。'; draw(); }
  }
  const lobby = () => conn && conn.send({ t: 'lobby', ready: [X.ready[1], X.ready[0]] });
  function begin() { if (!X.ready[0] || !X.ready[1] || !X.up) return; X.S = Game.create([teams[0], teams[1]]); X.ready = [false, false]; X.say = ''; fresh(); sync(); }
  function sync() { if (conn) conn.send({ t: 'state', S: viewFor1(X.S) }); draw(); }
  // ---------- 客人 ----------
  function guestMsg(c, o) {
    if (c !== conn) return;
    if (o.t === 'no') { const m = String(o.m || '').replace(/[<>&]/g, '').slice(0, 40); reset(); X.role = 'guest'; return err(m || '無法加入'); }
    if (o.t === 'welcome') { clearTimeout(retry); X.up = true; X.msg = ''; X.foe = { name: clean(o.name) || '房主', av: int(o.av, 3) ? o.av : 0 }; Sound.play('turn'); return draw(); }
    if (o.t === 'lobby') { X.ready = o.ready.map(Boolean); return draw(); }
    if (o.t === 'state') { const nu = !X.S || (X.S.over && !o.S.over) || o.S.log.length < X.S.log.length; X.S = o.S; X.wait = false; if (nu) { X.say = ''; X.ready = [false, false]; fresh(); } else ui = {}; return draw(); }
    if (o.t === 'say') return heard(o.i); if (o.t === 'bye') { const n = X.foe && X.foe.name; reset(); X.role = 'guest'; err(`${n || '房主'}關閉房間了。`); }
  }
  function heard(i) { if (!int(i, SAYS.length)) return; X.say = SAYS[i]; Sound.play('click'); draw(); }

  function fresh() { D.S = X.S; D.notes = {}; ui = {}; seen = 0; view = 'play'; scrollTo(0, 0); if ($('dlg').open) $('dlg').close(); }
  function draw() { if (!X.role) return; if (X.S && view === 'play') { D.S = X.S; render(); } else if (view === 'setup') setup(); }
  return Object.assign(X, {
    host, join, draw,
    act(m) { if (X.role === 'host') { Game.act(X.S, m); ui = {}; sync(); } else if (X.up) { X.wait = true; conn.send({ t: 'move', m, n: X.S.log.length }); draw(); } else toast('還沒連上，等一下再試'); },
    toggle() { if (!X.up) return; const on = !X.ready[0]; if (on && D.team.length < 4) return; X.ready[0] = on; if (X.role === 'host') { teams[0] = on ? D.team.slice() : null; lobby(); begin(); } else conn.send({ t: 'ready', team: on ? D.team.slice() : null }); draw(); },
    speak(i) { if (conn) { conn.send({ t: 'say', i }); toast(`你說：「${SAYS[i]}」`); } },
    leave() { if (!X.role) return; if (conn) conn.send({ t: 'bye' }); const c = conn; conn = null; const p = peer, b = bc; peer = null; bc = null; setTimeout(() => { c && c.close(); p && p.destroy(); b && b.close(); }, 300); reset(); X.role = null; D.S = solo.S; D.notes = solo.notes; solo = null; if (qs.has('room')) history.replaceState(null, '', location.pathname + (LOCAL ? '?local=1' : '')); },
    link: () => location.origin + location.pathname + '?room=' + X.code + (LOCAL ? '&local=1' : ''), solo: () => solo, room: () => qs.get('room'),
  });
})();
