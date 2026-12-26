// 四格心戰：規則核心與 AI。不碰畫面，瀏覽器和 Node 都能用。
(function (root) {
const COLORS = ['紅', '黃', '藍', '綠'];
const KIND = ['猜角色', '猜位置', '防角色', '防位置'];
// ask：none 不用選｜roles3／roles2／role 選角色｜color 選顏色｜slot 選對方一格｜own2 自己兩格｜own1 自己一格
const ROLES = [
  { n: '賭徒', c: 0, ask: 'roles3', d: '說三個角色，對方回答總共有幾個。' },
  { n: '偵探', c: 0, ask: 'roles2', d: '說兩個角色，對方自己選一個，老實回答有沒有。' },
  { n: '判官', c: 0, ask: 'color', d: '說一個顏色，對方回答有幾個。' },
  { n: '占卜師', c: 1, ask: 'role', d: '說一個角色，對方回答在前兩格、後兩格，或不在。' },
  { n: '研究者', c: 1, ask: 'color', d: '說一個顏色，對方選一格符合的告訴你。' },
  { n: '審查員', c: 1, ask: 'slot', d: '指定對方一格，對方回答那格的顏色。' },
  { n: '傻子', c: 2, ask: 'none', d: '對方下一次問顏色時，你可以說「不知道」。' },
  { n: '騙子', c: 2, ask: 'none', d: '對方下一次用賭徒或偵探時，你可以說謊。' },
  { n: '演員', c: 2, ask: 'none', d: '你下一次用能力時，對方不能質疑。' },
  { n: '工人', c: 3, ask: 'own2', d: '偷偷對調自己兩格蓋著的角色。' },
  { n: '警察', c: 3, ask: 'none', d: '對方下一次用黃色能力時，他自己也要回答同一題。' },
  { n: '獄卒', c: 3, ask: 'own1', d: '封住自己一格，到你下回合前不能被查，也不能被猜。只剩一個角色時不能用。' },
];
const [GAM, DET, JUD, SEER, RES, INS, FOOL, LIAR, ACT, WORK, COP, JAIL] = ROLES.map((_, i) => i);
const PASSIVE = { [FOOL]: 'fool', [LIAR]: 'liar', [ACT]: 'actor', [COP]: 'cop' };
const MAX_ROUND = 25;
const PERSONA = [
  { id: 'honest', n: '老實人', d: '很少假裝，也不太懷疑你。', bluff: .06, guess: .5, doubt: .4, dare: .5 },
  { id: 'bluffer', n: '愛唬人', d: '常常假裝有某個角色，敢賭。', bluff: .5, guess: .4, doubt: .5, dare: .5 },
  { id: 'doubter', n: '多疑鬼', d: '動不動就質疑你，自己出手很謹慎。', bluff: .18, guess: .55, doubt: .66, dare: .6 },
];
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const S4 = [0, 1, 2, 3];

function create(teams, first) {
  const S = { v: 1, turn: first ?? rnd(2), round: 1, moves: 0, over: null, log: [], ops: [], cont: null, use: null,
    stat: [0, 1].map(() => ({ guess: 0, hit: 0, bluff: 0, caught: 0, doubt: 0, doubtHit: 0 })),
    P: teams.map(t => ({ team: t.slice(), out: [0, 0, 0, 0], open: [0, 0, 0, 0], st: {}, seal: -1 })) };
  S.first = S.turn; S.pend = { type: 'turn', who: S.turn };
  say(S, -1, 'start', { first: S.turn });
  return S;
}
function say(S, who, t, x) { S.log.push({ who, t, round: S.round, ...x }); }
const op = (S, v, o) => S.ops.push({ v, a: S.P[1 - v].out.map(x => !x), ...o });
const hasRole = (p, r) => S4.some(i => p.team[i] === r && !p.out[i]);
const slotOf = (p, r) => S4.find(i => p.team[i] === r && !p.out[i]);
const down = p => S4.filter(i => !p.out[i] && !p.open[i]);
const alive = p => S4.filter(i => !p.out[i]);
const knownRole = (p, r) => S4.some(i => p.team[i] === r && p.open[i] && !p.out[i]);
const deadRole = (p, r) => S4.some(i => p.team[i] === r && p.out[i]);

// 這個角色現在能不能宣告使用（不管是不是真的有）
function canUse(S, who, r) {
  const me = S.P[who], foe = S.P[1 - who];
  if (deadRole(me, r)) return '已經出局';
  if (PASSIVE[r] && me.st[PASSIVE[r]]) return '效果還在';
  if (r === WORK && down(me).length < 2) return '蓋著的不到兩格';
  if (r === JAIL && !down(me).length) return '沒有蓋著的格子';
  if (r === JAIL && alive(me).length < 2) return '只剩一個角色';
  if (r === INS && !down(foe).some(i => i !== foe.seal)) return '沒有可以查的格子';
  return '';
}
function argOk(S, who, r, a) {
  const me = S.P[who], foe = S.P[1 - who], uniq = n => Array.isArray(a) && a.length === n && new Set(a).size === n;
  switch (ROLES[r].ask) {
    case 'none': return true;
    case 'roles3': return uniq(3); case 'roles2': return uniq(2);
    case 'role': return a >= 0 && a < 12; case 'color': return a >= 0 && a < 4;
    case 'slot': return down(foe).includes(a) && a !== foe.seal;
    case 'own2': return uniq(2) && a.every(i => down(me).includes(i));
    case 'own1': return down(me).includes(a);
  }
}

function act(S, m) {
  if (S.over) return S;
  const q = S.pend, w = q.who, me = S.P[w], foe = S.P[1 - w];
  if (q.type === 'turn') {
    if (m.k === 'guess') {
      if (foe.out[m.slot] || foe.seal === m.slot) throw Error('這格不能猜');
      S.stat[w].guess++;
      const hit = foe.team[m.slot] === m.r;
      if (hit) {
        foe.out[m.slot] = 1; foe.open[m.slot] = 1; S.stat[w].hit++;
        op(S, w, { t: 'is', s: m.slot, r: m.r });
        say(S, w, 'hit', { s: m.slot, r: m.r });
        return finish(S) || endTurn(S);
      }
      const yes = hasRole(foe, m.r);
      op(S, w, { t: 'has', r: m.r, yes }); op(S, w, { t: 'not', s: m.slot, r: m.r });
      say(S, w, 'miss', { s: m.slot, r: m.r, yes });
      const o = down(me);
      if (!o.length) return endTurn(S);
      S.pend = { type: 'peek', who: 1 - w, opts: o.map(s => ({ s })) };
      return S;
    }
    if (canUse(S, w, m.r) || !argOk(S, w, m.r, m.a)) throw Error('不能這樣用 ' + ROLES[m.r].n);
    const real = hasRole(me, m.r), sure = !!me.st.actor;
    if (!real) S.stat[w].bluff++;
    S.use = { who: w, r: m.r, a: m.a };
    say(S, w, 'use', { r: m.r, a: ROLES[m.r].ask.startsWith('own2') ? null : m.a, sure });
    me.st.actor = 0;
    if (sure || knownRole(me, m.r)) { if (sure) op(S, 1 - w, { t: 'claim', r: m.r, b: .7 }); return resolve(S); }
    S.pend = { type: 'doubt', who: 1 - w, r: m.r, opts: [{ yes: 0 }, { yes: 1 }] };
    return S;
  }
  const o = q.opts[m.i];
  if (!o) throw Error('沒有這個選項');
  if (q.type === 'doubt') {
    const u = S.use;
    if (!o.yes) { op(S, w, { t: 'claim', r: u.r, b: .4 }); return resolve(S); }
    S.stat[w].doubt++;
    const real = hasRole(foe, u.r);
    op(S, w, { t: 'has', r: u.r, yes: real });
    if (!real) { S.stat[w].doubtHit++; S.stat[u.who].caught++; }
    say(S, w, 'doubt', { r: u.r, real });
    return flip(S, real ? w : u.who, real ? 'resolve' : 'end');
  }
  if (q.type === 'flip') {
    if (o.kill) { me.out[o.s] = 1; say(S, w, 'lose', { s: o.s, r: me.team[o.s] }); if (finish(S)) return S; }
    else { me.open[o.s] = 1; op(S, 1 - w, { t: 'is', s: o.s, r: me.team[o.s] }); say(S, w, 'flip', { s: o.s, r: me.team[o.s] }); }
    return S.cont === 'resolve' ? resolve(S) : endTurn(S);
  }
  if (q.type === 'peek') {
    op(S, w, { t: 'is', s: o.s, r: foe.team[o.s] });
    say(S, w, 'peek', { s: o.s, r: foe.team[o.s] });
    return endTurn(S);
  }
  if (q.type === 'answer') return applyAnswer(S, w, q, o);
}
function flip(S, who, cont) {
  const p = S.P[who], d = down(p); S.cont = cont;
  // 沒有蓋著的格子可翻：改成自選一個角色出局
  S.pend = { type: 'flip', who, opts: d.length ? d.map(s => ({ s })) : alive(p).map(s => ({ s, kill: 1 })) };
  return S;
}
function resolve(S) {
  const { who: w, r, a } = S.use, me = S.P[w];
  if (PASSIVE[r]) { me.st[PASSIVE[r]] = 1; return endTurn(S); }
  if (r === WORK) { const d = down(me); if (a.every(i => d.includes(i))) { [me.team[a[0]], me.team[a[1]]] = [me.team[a[1]], me.team[a[0]]]; op(S, 1 - w, { t: 'swap', d }); } return endTurn(S); }
  if (r === JAIL) { me.seal = a; return endTurn(S); }
  return askAnswer(S, 1 - w, false);
}
// 列出回答者可以選的答案；只有一種時自動回答
function answers(S, who, mirror) {
  const p = S.P[who], { r, a } = S.use, L = [], lie = !mirror && p.st.liar, idk = !mirror && p.st.fool;
  const free = i => i !== p.seal;
  if (r === GAM) { const n = a.filter(x => hasRole(p, x)).length; (lie ? [0, 1, 2, 3] : [n]).forEach(v => L.push({ n: v, lie: v !== n })); }
  if (r === DET) a.forEach(x => { const y = hasRole(p, x); L.push({ r: x, yes: y }); if (lie) L.push({ r: x, yes: !y, lie: true }); });
  if (r === JUD) L.push({ n: alive(p).filter(i => ROLES[p.team[i]].c === a).length });
  if (r === SEER) { const s = slotOf(p, a); L.push({ h: s === undefined || !free(s) ? 'n' : s < 2 ? 'f' : 'b' }); }
  if (r === RES) { const f = down(p).filter(i => free(i) && ROLES[p.team[i]].c === a); f.length ? f.forEach(s => L.push({ s })) : L.push({ s: -1 }); }
  if (r === INS) { if (p.out[a]) L.push({ none: 1 }); else L.push({ c: ROLES[p.team[a]].c }); }
  if (idk && (r === JUD || r === RES || r === INS)) L.push({ idk: 1 });
  return L;
}
function askAnswer(S, who, mirror) {
  const opts = answers(S, who, mirror);
  const q = S.pend = { type: 'answer', who, mirror, r: S.use.r, a: S.use.a, opts };
  return opts.length === 1 ? applyAnswer(S, who, q, opts[0]) : S;
}
function answerOp(S, who, q, o) { // 這個回答會讓對方知道什麼
  const p = S.P[who], v = 1 - who, soft = !q.mirror && p.st.liar && (q.r === GAM || q.r === DET) ? .65 : 0;
  if (o.idk || o.none) return null;
  if (q.r === GAM) return { v, t: 'count', set: q.a, n: o.n, soft };
  if (q.r === DET) return { v, t: 'has', r: o.r, yes: o.yes, soft };
  if (q.r === JUD) return { v, t: 'ccount', c: q.a, n: o.n };
  if (q.r === SEER) return { v, t: 'half', r: q.a, h: o.h, seal: p.seal };
  if (q.r === RES) return { v, t: 'loc', c: q.a, s: o.s, f: down(p).filter(i => i !== p.seal) };
  if (q.r === INS) return { v, t: 'col', s: q.a, c: o.c };
}
function applyAnswer(S, who, q, o) {
  const p = S.P[who], x = answerOp(S, who, q, o);
  if (x) op(S, 1 - who, x);
  const maybeLie = !q.mirror && !!p.st.liar && (q.r === GAM || q.r === DET);
  say(S, who, 'ans', { r: q.r, a: q.a, o: { ...o, lie: undefined }, lied: !!o.lie, maybeLie, mirror: q.mirror });
  if (!q.mirror) {
    if (q.r === GAM || q.r === DET) p.st.liar = 0;
    if (q.r === JUD || q.r === RES || q.r === INS) p.st.fool = 0;
    if (ROLES[q.r].c === 1 && p.st.cop) { p.st.cop = 0; say(S, who, 'cop', {}); return askAnswer(S, 1 - who, true); }
  }
  return endTurn(S);
}
function finish(S) {
  for (const w of [0, 1]) if (!alive(S.P[w]).length) { S.over = { win: 1 - w, why: 'out' }; S.pend = null; say(S, -1, 'over', S.over); return S; }
  return null;
}
function endTurn(S) {
  S.use = null; S.cont = null; S.moves++;
  S.turn = 1 - S.turn; if (S.turn === S.first) S.round++;
  if (S.round > MAX_ROUND) {
    const [x, y] = S.P.map(p => alive(p).length);
    S.over = { win: x === y ? -1 : x > y ? 0 : 1, why: 'time' }; S.pend = null; say(S, -1, 'over', S.over); return S;
  }
  S.P[S.turn].seal = -1;
  S.pend = { type: 'turn', who: S.turn };
  return S;
}

// ---------- 推理：把所有 11,880 種排法各給一個可能性，依公開線索增減 ----------
const ALL = []; const IDX = new Int32Array(20736).fill(-1); const key = (a, b, c, d) => a + 12 * (b + 12 * (c + 12 * d));
for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) if (b !== a) for (let c = 0; c < 12; c++) if (c !== a && c !== b) for (let d = 0; d < 12; d++) if (d !== a && d !== b && d !== c) { IDX[key(a, b, c, d)] = ALL.length; ALL.push([a, b, c, d]); }
const fresh = () => new Float64Array(ALL.length).fill(1);
function has(t, a, r) { for (let i = 0; i < 4; i++) if (a[i] && t[i] === r) return true; return false; }
function fits(o, t) {
  const a = o.a;
  switch (o.t) {
    case 'is': return t[o.s] === o.r;
    case 'not': return t[o.s] !== o.r;
    case 'has': case 'claim': return has(t, a, o.r) === (o.t === 'claim' ? true : o.yes);
    case 'count': return o.set.filter(r => has(t, a, r)).length === o.n;
    case 'ccount': { let n = 0; for (let i = 0; i < 4; i++) if (a[i] && ROLES[t[i]].c === o.c) n++; return n === o.n; }
    case 'half': { let s = -1; for (let i = 0; i < 4; i++) if (a[i] && t[i] === o.r) s = i; const h = s < 0 || s === o.seal ? 'n' : s < 2 ? 'f' : 'b'; return h === o.h; }
    case 'loc': return o.s >= 0 ? ROLES[t[o.s]].c === o.c : o.f.every(i => ROLES[t[i]].c !== o.c);
    case 'col': return ROLES[t[o.s]].c === o.c;
  }
}
function applyOp(W, o) {
  if (o.t === 'swap') {
    const N = new Float64Array(W.length), pr = [];
    for (let i = 0; i < o.d.length; i++) for (let j = i + 1; j < o.d.length; j++) pr.push([o.d[i], o.d[j]]);
    for (let k = 0; k < W.length; k++) if (W[k]) for (const [i, j] of pr) { const t = ALL[k].slice(); [t[i], t[j]] = [t[j], t[i]]; N[IDX[key(...t)]] += W[k] / pr.length; }
    return N;
  }
  const f = o.t === 'claim' ? o.b : o.soft || 0;
  for (let k = 0; k < W.length; k++) if (W[k] && !fits(o, ALL[k])) W[k] *= f;
  return W;
}
const memo = new WeakMap();
function belief(S, v) {
  let m = memo.get(S); if (!m) memo.set(S, m = [{ i: 0, W: fresh() }, { i: 0, W: fresh() }]);
  const b = m[v];
  for (; b.i < S.ops.length; b.i++) if (S.ops[b.i].v === v) b.W = applyOp(b.W, S.ops[b.i]);
  return b.W;
}
function marg(W) { const M = S4.map(() => new Float64Array(12)); let z = 0; for (let k = 0; k < W.length; k++) if (W[k]) { z += W[k]; for (let i = 0; i < 4; i++) M[i][ALL[k][i]] += W[k]; } M.forEach(m => { for (let r = 0; r < 12; r++) m[r] /= z || 1; }); return M; }
const truthP = (W, team) => { let z = 0; for (const x of W) z += x; return W[IDX[key(...team)]] / (z || 1); };

// ---------- AI：只看自己合法知道的事 ----------
function gain(W, foe, r, a, al) { // 這個問題平均能得到多少資訊（bit）
  const mk = o => ({ a: al, ...o }), B = {}; let z = 0;
  const f = down(foe).filter(i => i !== foe.seal);
  const one = (t) => {
    if (r === GAM) return a.filter(x => has(t, al, x)).length;
    if (r === JUD) { let n = 0; for (let i = 0; i < 4; i++) if (al[i] && ROLES[t[i]].c === a) n++; return n; }
    if (r === SEER) return ['n', 'f', 'b'].find(h => fits(mk({ t: 'half', r: a, h, seal: foe.seal }), t));
    if (r === RES) return f.find(i => ROLES[t[i]].c === a) ?? -1;
    if (r === INS) return ROLES[t[a]].c;
    if (r === DET) return has(t, al, a[0]);
  };
  for (let k = 0; k < W.length; k += 3) if (W[k]) { const h = one(ALL[k]); B[h] = (B[h] || 0) + W[k]; z += W[k]; }
  let e = 0; for (const x of Object.values(B)) e -= x / z * Math.log2(x / z);
  return r === DET ? e * .8 : r === RES ? e * .9 : e;
}
function bestAsk(S, w, r, W, M) {
  const foe = S.P[1 - w], al = foe.out.map(x => !x), hp = ROLES.map((_, x) => S4.reduce((s, i) => s + (al[i] ? M[i][x] : 0), 0));
  const mid = ROLES.map((_, x) => x).filter(x => hp[x] > .02 && hp[x] < .98).sort((x, y) => Math.abs(hp[x] - .45) - Math.abs(hp[y] - .45));
  const pool = mid.concat(shuffle(ROLES.map((_, x) => x).filter(x => !mid.includes(x)))), c = [];
  const ask = ROLES[r].ask;
  if (ask === 'roles3') for (let i = 0; i < 5; i++) c.push(shuffle(pool.slice(0, 6)).slice(0, 3));
  if (ask === 'roles2') for (let i = 0; i < 4; i++) c.push(shuffle(pool.slice(0, 5)).slice(0, 2));
  if (ask === 'role') pool.slice(0, 5).forEach(x => c.push(x));
  if (ask === 'color') S4.forEach(x => c.push(x));
  if (ask === 'slot') down(foe).filter(i => i !== foe.seal).forEach(x => c.push(x));
  let b = null; for (const a of c) { const g = gain(W, foe, r, a, al); if (!b || g > b.g) b = { a, g }; }
  return b;
}
function think(S, persona) {
  const q = S.pend, w = q.who, me = S.P[w], foe = S.P[1 - w], T = PERSONA[persona];
  const X = () => belief(S, 1 - w); // 對方眼中的我
  if (q.type === 'turn') {
    const W = belief(S, w), M = marg(W), XM = marg(X());
    let g = { p: -1 };
    alive(foe).filter(i => i !== foe.seal).forEach(s => { for (let r = 0; r < 12; r++) if (M[s][r] > g.p) g = { p: M[s][r], slot: s, r }; });
    const dn = down(me), risk = dn.map(i => ({ i, p: XM[i][me.team[i]] })).sort((a, b) => b.p - a.p), hot = risk[0] ? risk[0].p : 1;
    let th = T.guess; if (hot > .6 || alive(me).length === 1) th -= .12; if (S.round > 14) th -= .15;
    if (g.p >= th) return { k: 'guess', slot: g.slot, r: g.r };
    const L = [], hx = r => S4.reduce((s, i) => s + (me.out[i] ? 0 : XM[i][r]), 0);
    ROLES.forEach((R, r) => {
      if (canUse(S, w, r)) return;
      const own = hasRole(me, r), free = me.st.actor;
      if (!own && (Math.random() > (free ? .8 : T.bluff) || (!free && hx(r) < .15))) return;
      let v = 0, a = null;
      if (R.c < 2) {
        const b = bestAsk(S, w, r, W, M); if (!b) return; v = b.g; a = b.a;
        if (foe.st.liar && (r === GAM || r === DET)) v *= .25;
        if (foe.st.fool && (r === JUD || r === RES || r === INS)) v *= .15;
        if (foe.st.cop && R.c === 1) v -= .7;
      } else if (r === WORK) { v = hot > .3 ? hot * 2.6 : .3; a = [risk[0].i, risk[1 + rnd(risk.length - 1)].i]; }
      else if (r === JAIL) { v = hot > .3 ? hot * 1.7 : .2; a = risk[0].i; }
      else if (r === ACT) v = T.bluff; else v = .55 + Math.random() * .6;
      if (!own && !free) v *= .75 + T.bluff * .8;
      L.push({ v: v + Math.random() * .35, m: { k: 'use', r, a } });
    });
    if (!L.length) return { k: 'guess', slot: g.slot, r: g.r };
    return L.sort((a, b) => b.v - a.v)[0].m;
  }
  if (q.type === 'doubt') {
    const M = marg(belief(S, w)), h = S4.reduce((s, i) => s + (foe.out[i] ? 0 : M[i][q.r]), 0), real = h / (h + (1 - h) * .45 || 1);
    return { i: real < .12 || (real < T.doubt && Math.random() < T.dare) ? 1 : 0 };
  }
  if (q.type === 'flip') { const XM = marg(X()); let b = 0, bp = -1; q.opts.forEach((o, i) => { const p = XM[o.s][me.team[o.s]]; if (p > bp) { bp = p; b = i; } }); return { i: b }; }
  if (q.type === 'peek') { const M = marg(belief(S, w)); let b = 0, be = -1; q.opts.forEach((o, i) => { let e = 0; M[o.s].forEach(p => { if (p) e -= p * Math.log2(p); }); if (e > be) { be = e; b = i; } }); return { i: b }; }
  if (q.type === 'answer') {
    const idk = q.opts.findIndex(o => o.idk); if (idk >= 0) return { i: idk };
    let b = 0, bp = 9; q.opts.forEach((o, i) => { const x = answerOp(S, w, q, o); const p = x ? truthP(applyOp(X().slice(), { a: me.out.map(y => !y), ...x }), me.team) : 0; const v = p * (.85 + Math.random() * .3); if (v < bp) { bp = v; b = i; } });
    return { i: b };
  }
}
function aiTeam() { // 至少帶兩個進攻角色
  for (;;) { const t = shuffle(ROLES.map((_, i) => i)).slice(0, 4), n = t.filter(r => ROLES[r].c < 2).length; if (n >= 2 && n <= 3) return t; }
}
root.Game = { COLORS, KIND, ROLES, PERSONA, MAX_ROUND, create, act, think, canUse, argOk, aiTeam, shuffle, hasRole, down, alive, belief, marg, ALL };
})(typeof module !== 'undefined' ? module.exports : window);
