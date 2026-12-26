// 畫面：主選單、教學、圖鑑、設定、公告、準備、對局
const $ = i => document.getElementById(i), G = Game, R = G.ROLES, N = [1, 2, 3, 4];
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch (e) { return { ...d }; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const VERSION = 'v0.3.0';
const NEWS = [
  { d: '2026-12-26', t: 'v0.3.0 雙人連線', b: '可以跟朋友對戰了：創建房間，把連結傳給他就能一起玩。對局中可以用喊話按鈕互相放話。斷線後重新打開連結可以接回來。' },
  { d: '2026-12-26', t: 'v0.2.0 搬進公寓', b: '全新畫面：四格變成公寓的四扇窗，12 個角色和 3 個對手都有自己的樣子。新增背景音樂、音效、新手教學、圖鑑、設定。對局中會列出對手用過哪些能力。規則沒有改變。' },
  { d: '2026-12-26', t: 'v0.1.0 第一個測試版', b: '12 個角色、3 種個性的電腦對手、推理筆記。' },
];
var Cfg = load('fw-cfg', { music: 45, sfx: 70, fs: 1, speed: 2, auto: true, anim: true, name: '', av: 0 });
let D = load('fw-save', { S: null, persona: 0, team: [0, 3, 5, 9], notes: {}, rec: { n: 0, w: 0 } }), ui = {}, view = 'menu', timer = 0, seen = 0, tutAt = 0;
const saveCfg = () => { store('fw-cfg', Cfg); document.documentElement.style.setProperty('--fs', Cfg.fs); document.body.classList.toggle('calm', !Cfg.anim); Sound.volumes(); };
const save = () => store('fw-save', On.role ? { ...D, S: On.solo().S, notes: On.solo().notes } : D); // 連線時不蓋掉單機的存檔
const toast = t => { const x = $('toast'); x.textContent = t; x.classList.add('on'); clearTimeout(x._t); x._t = setTimeout(() => x.classList.remove('on'), 2200); };

// ---------- 文字 ----------
const chip = r => R[r].n, col = c => G.COLORS[c] + '色', foe = () => On.role ? (On.foe ? On.foe.name : '對手') : G.PERSONA[D.persona].n, who = w => w === 0 ? '你' : foe();
const argT = (r, a) => { switch (R[r].ask) { case 'roles3': case 'roles2': return a.map(chip).join('、'); case 'role': return chip(a); case 'color': return col(a); case 'slot': case 'own1': return a + 1 + ' 號窗'; } return ''; };
const HALF = { f: '在前兩格', b: '在後兩格', n: '不在' };
function ansT(r, a, o) { if (o.idk) return '不知道'; if (o.none) return '那格已經出局'; switch (r) { case 0: return `有 ${o.n} 個`; case 1: return `${o.yes ? '有' : '沒有'}${chip(o.r)}`; case 2: return `${col(a)}有 ${o.n} 個`; case 3: return `${chip(a)}${HALF[o.h]}`; case 4: return o.s < 0 ? `沒有可以回答的${col(a)}` : `${o.s + 1} 號窗是${col(a)}`; case 5: return `${a + 1} 號窗是${col(o.c)}`; } }
function line(e, all) {
  const w = who(e.who), x = who(1 - e.who), me = e.who === 0;
  switch (e.t) {
    case 'start': return `${who(e.first)}先手。`;
    case 'use': { const t = e.a == null ? '' : argT(e.r, e.a); return `${w}用了${chip(e.r)}${t ? `：${t}` : ''}${e.r === 9 && !me ? '，對調了自己兩格' : ''}${e.sure ? '（演員生效，不能質疑）' : ''}。`; }
    case 'hit': return `${w}猜 ${e.s + 1} 號是${chip(e.r)}，猜中了！${chip(e.r)}出局。`;
    case 'miss': return `${w}猜 ${e.s + 1} 號是${chip(e.r)}，猜錯。${x}說：「${e.yes ? '有，但位置錯' : '沒有'}」。`;
    case 'doubt': return e.real ? `${w}質疑${chip(e.r)}，但${x}真的有。${w}要翻開一格。` : `${w}質疑${chip(e.r)}，抓到了！${x}根本沒有，要翻開一格。`;
    case 'flip': return `${w}翻開 ${e.s + 1} 號：${chip(e.r)}。`;
    case 'lose': return `${w}沒有蓋著的格子，${chip(e.r)}直接出局。`;
    case 'peek': return me || all ? `${w}偷看了 ${e.s + 1} 號：${chip(e.r)}。` : `${w}偷看了你的 ${e.s + 1} 號（${chip(e.r)}）。`;
    case 'ans': return `${w}回答：「${ansT(e.r, e.a, e.o)}」${e.maybeLie && (!me || all) ? '（騙子生效，可能是假的）' : ''}${e.lied && (me || all) ? '（說謊）' : ''}。`;
    case 'cop': return `${w}的警察生效，${x}也要回答同一題。`;
    case 'over': return e.win < 0 ? '平手。' : `${who(e.win)}獲勝${e.why === 'time' ? '（打滿輪數，剩下的角色比較多）' : ''}！`;
  }
}
const IDLE = ['「晚安啊，請多指教。」', '「我的窗戶？隨便你猜。」', '「你在看哪裡？」'];
const SAY = [r => `「我用${r}。」`, r => `「我有${r}，不信你質疑啊。」`, r => `「${r}。你最好老實回答。」`];

// ---------- 共用 ----------
// r 為 null 時拉上窗簾
function wn(r, i, o = {}) {
  const t = o.btn ? 'button' : 'div';
  return `<${t} class="wn ${o.sel ? 'sel' : ''} ${o.cls || ''}" ${o.btn ? `data-s="${i}" aria-label="${o.btn}${i + 1} 號窗${r == null ? '' : ' ' + chip(r)}"` : ''}><i>${i + 1}</i>${o.em ? `<em>${o.em}</em>` : ''}${o.empty && r == null ? Art.empty : Art.win(r, o)}<span>${r == null ? (o.empty ? '空房' : '？') : chip(r)}</span></${t}>`;
}
const roleCard = (r, x = '') => `<${x ? 'button ' + x : 'div'} class="rc k${R[r].c}"><div>${Art.portrait(r)}</div><div><b>${chip(r)}</b>${R[r].d}</div></${x ? 'button' : 'div'}>`;
function open(t, html, cls) { $('dlgT').textContent = t; $('dlgB').innerHTML = html; $('dlgB').className = cls || ''; const d = $('dlg'); if (!d.open) { d.showModal(); clearTimeout(timer); } d.scrollTop = 0; }
const close = () => $('dlg').close();
$('dlg').addEventListener('close', () => { if (view === 'play') render(); }); $('dlgX').onclick = close;

// ---------- 主選單 ----------
function menu() {
  view = 'menu'; clearTimeout(timer); Sound.tense(false);
  $('app').innerHTML = `<main id="menu"><div class="side"><h1>四格心戰</h1><p>四扇窗，四個人。打聽、假裝、質疑，猜出對手每扇窗後面是誰。</p>
<div class="big">${D.S && !D.S.over ? `<button class="go" data-go="resume">繼續對局<small>對${foe()}，第 ${D.S.round} 輪</small></button>` : ''}<button class="${D.S && !D.S.over ? '' : 'go'}" data-go="setup">單機遊玩<small>對電腦</small></button><button data-go="tut">新手教學<small>約 2 分鐘</small></button><button data-go="online">雙人連線<small>跟朋友對戰</small></button></div>
<div class="row" style="margin-top:6px"><button class="ghost" data-go="codex">圖鑑</button><button class="ghost" data-go="settings">設定</button><button class="ghost" data-go="news">公告</button></div><p class="mut">${VERSION} 測試版${D.rec.n ? `，已玩 ${D.rec.n} 局，贏 ${D.rec.w} 局` : ''}</p></div><div class="art">${Art.title()}</div></main>`;
}
const leaveAsk = () => open('離開房間？', `<p>${On.S && !On.S.over ? '這局會直接結束，不會保存。' : '房間會關閉，要再玩得重新開房間。'}</p><div class="row"><button class="go" data-go="close">留下來</button><button data-go="leaveYes">離開</button></div>`);
const top_ = x => `<header class="top"><b>四格心戰</b>${x}</header>`;
const GO = {
  menu: () => On.role ? leaveAsk() : menu(), setup, resume: () => { view = 'play'; ui = {}; seen = D.S.log.length; render(); },
  codex: () => open('圖鑑', G.COLORS.map((c, i) => `<h3>${c}色：${G.KIND[i]}</h3><div class="codex">${R.map((k, r) => k.c === i ? roleCard(r) : '').join('')}</div>`).join('')),
  news: () => open('公告', NEWS.map(n => `<div><h3>${n.t}</h3><p class="mut">${n.d}</p><p>${n.b}</p></div>`).join('')),
  settings, pause: () => open('選單', On.role ? `<button class="go" data-go="close">繼續遊戲</button><button data-go="codex">圖鑑</button><button data-go="rules">規則</button><button data-go="settings">設定</button><button data-go="leave">離開房間</button><p class="mut">連線對局不會暫停，對手還在等你。</p>` : `<button class="go" data-go="close">繼續遊戲</button><button data-go="codex">圖鑑</button><button data-go="rules">規則</button><button data-go="settings">設定</button><button data-go="restart">換隊伍重新開局</button><button data-go="menu2">回到主畫面</button><p class="mut">回到主畫面時，這局會保留，可以再繼續。</p>`, 'menuL'),
  close, menu2: () => { view = 'menu'; close(); menu(); }, restart: () => { view = 'setup'; D.S = null; close(); setup(); }, again: () => On.role ? GO.restart() : start(),
  online: () => open('雙人連線', `<div class="set"><label for="nick">你的名字</label><input type="text" id="nick" maxlength="10" value="${Cfg.name}" placeholder="最多 10 個字" autocomplete="off"></div><div class="set"><span>你的樣子</span><div class="row">${[0, 1, 2].map(i => `<button class="av" data-av="${i}" aria-label="樣子 ${i + 1}" aria-pressed="${(Cfg.av || 0) === i}">${Art.foe(i)}</button>`).join('')}</div></div><div class="set"><span>開新房間</span><div class="row"><button class="go" data-go="mkroom">創建房間</button></div></div><div class="set"><label for="code">加入朋友的房間</label><div class="row"><input type="text" id="code" maxlength="5" value="${On.room() || ''}" placeholder="5 碼房號" autocomplete="off" autocapitalize="characters" style="width:8.5em"><button class="${On.room() ? 'go' : ''}" data-go="join">加入房間</button></div></div>`),
  mkroom: () => { view = 'setup'; close(); On.host(); }, join: () => { const c = $('code').value.trim(); if (c.length !== 5) return toast('房號是 5 個英文或數字'); view = 'setup'; close(); On.join(c); },
  leave: () => leaveAsk(), leaveYes: () => { On.leave(); view = 'menu'; if ($('dlg').open) close(); menu(); }, ready: () => On.toggle(),
  link: () => (navigator.clipboard ? navigator.clipboard.writeText(On.link()) : Promise.reject()).then(() => toast('已複製連結，傳給朋友吧'), () => toast('無法自動複製，請長按連結複製')),
  rules: () => open('規則', `<ul class="tut" style="gap:6px"><li>先讓對手 4 個角色全部出局就贏。</li><li>輪到你時，用一個能力，或猜一扇窗是誰。</li><li>角色和位置都對才算猜中。猜錯時，對方會說「有，但位置錯」或「沒有」，然後偷看你一格。</li><li>沒有的角色也能假裝來用。被抓到，要翻開自己一格。</li><li>質疑錯了，換質疑的人翻開一格。</li><li>翻開的角色還能用能力，但對手已經知道他是誰。</li><li>打滿 ${G.MAX_ROUND} 輪，剩下角色多的人贏。</li></ul>`),
  tut: () => { tutAt = 0; tut(); }, tutN: () => { tutAt++; tut(); }, tutP: () => { tutAt--; tut(); }, tutGo: () => { D.persona = 0; D.team = [0, 3, 5, 9]; view = 'x'; close(); start(); },
};
const TUT = [
  ['四扇窗', () => `<div class="facade">${[null, null, null, null].map((r, i) => wn(r, i)).join('')}</div><p>對手的公寓有四扇窗，每扇窗簾後面各藏著一個角色。<b>先猜出全部四個人，你就贏。</b>對手也在猜你的。</p>`],
  ['四種顏色', () => `<div class="facade">${[0, 3, 7, 9].map((r, i) => wn(r, i)).join('')}</div><p>角色有 12 個。<b>紅色</b>問有誰，<b>黃色</b>問在哪，<b>藍色</b>保護身分，<b>綠色</b>保護位置。你從裡面挑 4 個住進自己的公寓。</p>`],
  ['先打聽', () => `<div class="facade">${[null, null, null, null].map((r, i) => wn(r, i, { em: i === 1 ? '黃色' : '' })).join('')}</div><p>輪到你時，可以用一個能力。例如用<b>審查員</b>問 2 號窗，對手會說：「黃色」。這樣 2 號就只剩占卜師、研究者、審查員三種可能。</p>`],
  ['再猜', () => `<div class="facade">${[null, 3, null, null].map((r, i) => wn(r, i, { out: i === 1 })).join('')}</div><p>也可以直接猜：「2 號是占卜師」。<b>角色和位置都對，他就出局。</b>猜錯的話，對手會偷看你一格，所以別太早亂猜。</p>`],
  ['假裝', () => `<div class="facade">${[0, 3, 5, 9].map((r, i) => wn(r, i)).join('')}</div><p>你沒有偵探，也可以說「我用偵探」。對手相信，能力就照常生效。<b>但如果他質疑，你就要翻開自己一格。</b></p>`],
  ['質疑', () => `<div style="width:130px;margin:auto">${Art.foe(1, 'bad')}</div><p>對手也會騙你。覺得他在說謊，就按質疑。<b>抓到了，他翻開一格；冤枉他，換你翻開一格。</b>沒把握就先相信。</p>`],
  ['第一局這樣玩', () => `<div class="facade">${[0, 3, 5, 9].map((r, i) => wn(r, i)).join('')}</div><p>先跟<b>老實人</b>玩，帶賭徒、占卜師、審查員、工人。只用自己有的能力，對手說什麼都先相信。旁邊的筆記會幫你記下確定的線索。</p>`],
];
function tut() { const [t, f] = TUT[tutAt], last = tutAt === TUT.length - 1; open(`新手教學：${t}`, `${f()}<div class="row"><button class="ghost" data-go="tutP" ${tutAt ? '' : 'disabled'}>上一步</button><button class="go" data-go="${last ? 'tutGo' : 'tutN'}">${last ? '開始第一局' : '下一步'}</button><span class="mut">第 ${tutAt + 1} 頁，共 ${TUT.length} 頁</span></div>`, 'tut'); }
function settings() {
  const seg = (k, L) => `<div class="row">${L.map(([v, t]) => `<button class="ghost" data-cfg="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${Cfg[k] === v}">${t}</button>`).join('')}</div>`, vol = (k, t) => `<label for="v-${k}">${t}</label><div class="row" style="flex-wrap:nowrap"><input type="range" id="v-${k}" min="0" max="100" value="${Cfg[k]}"><b id="n-${k}" style="width:2.4em">${Cfg[k]}</b></div>`;
  open('設定', `<div class="set">${vol('music', '音樂音量')}</div><div class="set">${vol('sfx', '音效音量')}</div><div class="set"><span>視窗模式</span><div class="row"><button class="ghost" data-full="1">全螢幕</button><button class="ghost" data-full="0">視窗</button></div></div><div class="set"><span>字體大小</span>${seg('fs', [[.9, '小'], [1, '中'], [1.15, '大']])}</div><div class="set"><span>對手速度</span>${seg('speed', [[1, '慢'], [2, '普通'], [3, '快']])}</div><div class="set"><span>自動筆記</span>${seg('auto', [[true, '開'], [false, '關']])}</div><div class="set"><span>動畫</span>${seg('anim', [[true, '開'], [false, '關']])}</div><div class="set"><span>語言</span><div class="row"><button class="ghost" aria-pressed="true">繁體中文</button></div></div>`);
}

// ---------- 準備 ----------
function setup() {
  view = 'setup'; clearTimeout(timer); const left = 4 - D.team.length;
  $('app').innerHTML = top_(`<button class="ghost" data-go="menu">${On.role ? '離開房間' : '回主畫面'}</button>`) + `<main class="wrap">${On.role ? roomHtml() : `<section><h2>今晚的對手</h2><div class="foes">${G.PERSONA.map((p, i) => `<button data-p="${i}" aria-pressed="${D.persona === i}"><div>${Art.foe(i)}</div><div><b>${p.n}</b>${p.d}</div></button>`).join('')}</div></section>`}
<section><div class="row" style="margin-bottom:12px"><h2>誰住進你的公寓</h2><button class="ghost" data-x="rand">隨機</button><button class="ghost" data-x="clear">清空</button><button class="go" ${On.role ? 'data-go="ready"' : 'data-x="start"'} ${left || (On.role && !On.up) ? 'disabled' : ''} style="margin-left:auto;font-size:1.15rem;padding-inline:32px">${left ? `還要選 ${left} 個` : !On.role ? '開始對局' : !On.up ? '等對手加入' : On.ready[0] ? '取消準備' : '準備好了'}</button></div><div class="facade" style="max-width:640px">${N.map((_, i) => wn(D.team[i] ?? null, i, { empty: 1 })).join('')}</div><p class="mut" style="margin-top:14px">點角色依序住進 1～4 號，再點一次搬走。帶一兩個紅色或黃色，才有辦法打聽對手。</p></section>
<section class="pick">${G.COLORS.map((c, i) => `<div><h3>${c}色：${G.KIND[i]}</h3>${R.map((k, r) => k.c === i ? roleCard(r, `data-t="${r}" aria-pressed="${D.team.includes(r)}"`) : '').join('')}</div>`).join('')}</section></main>`;
}
function roomHtml() {
  const p = (av, n, ok, t) => `<div class="pl">${av == null ? '<div class="q">？</div>' : `<div>${Art.foe(av)}</div>`}<div><b>${n}</b><span>${ok ? '準備好了' : t}</span></div></div>`;
  return `<section><div class="row"><h2>房間 ${On.code}</h2>${On.role === 'host' ? '<button class="go" data-go="link">複製邀請連結</button>' : ''}</div>${On.role === 'host' && !On.up ? `<p class="mut" style="margin-top:8px;overflow-wrap:anywhere;user-select:all">${On.link()}</p>` : ''}${On.msg ? `<p class="msg" role="status">${On.msg}</p>` : ''}
<div class="pls">${p(Cfg.av || 0, `${Cfg.name || '你'}（你）`, On.ready[0], '還在選角色')}${p(On.foe ? On.foe.av : null, On.foe ? On.foe.name : '等朋友加入', On.ready[1], On.up ? '還在選角色' : '還沒連上')}</div></section>`;
}
function start() { ui = {}; D.notes = {}; D.S = G.create([D.team, G.aiTeam()]); view = 'play'; seen = 0; scrollTo(0, 0); render(); }

// ---------- 推理筆記 ----------
function autoNote() {
  const X = R.map(() => ['', '', '', '']), none = new Set(); if (!Cfg.auto) return X;
  for (const o of D.S.ops) {
    if (o.v !== 0 || o.soft || o.t === 'claim') continue;
    const x = (r, s) => { if (X[r][s] !== '○') X[r][s] = '✕'; }, only = (s, f) => R.forEach((_, r) => f(r) || x(r, s));
    if (o.t === 'is') { only(o.s, r => r === o.r); N.forEach((_, s) => s !== o.s && x(o.r, s)); X[o.r][o.s] = '○'; }
    if (o.t === 'not') x(o.r, o.s); if (o.t === 'has' && !o.yes) none.add(o.r); if (o.t === 'count' && !o.n) o.set.forEach(r => none.add(r));
    if (o.t === 'ccount' && !o.n) R.forEach((k, r) => k.c === o.c && none.add(r)); if (o.t === 'col') only(o.s, r => R[r].c === o.c);
    if (o.t === 'loc') o.s >= 0 ? only(o.s, r => R[r].c === o.c) : o.f.forEach(s => R.forEach((k, r) => k.c === o.c && x(r, s)));
    if (o.t === 'half') { if (o.h === 'n') N.forEach((_, s) => s !== o.seal && x(o.r, s)); else (o.h === 'f' ? [2, 3] : [0, 1]).forEach(s => x(o.r, s)); }
    if (o.t === 'swap') X.forEach(m => { if (!N.every((_, s) => m[s] === '✕') && !N.some((_, k) => m[k] === '○' && !o.d.includes(k))) o.d.forEach(s => m[s] = ''); });
  }
  none.forEach(r => N.forEach((_, s) => { if (X[r][s] !== '○') X[r][s] = '✕'; })); return X;
}
function noteHtml() {
  const X = autoNote();
  return '<tr><th></th>' + N.map(n => `<th>${n} 號</th>`).join('') + '</tr>' + R.map((k, r) => `<tr><th><span class="k${k.c}">${k.n}</span></th>${N.map((n, s) => { const m = D.notes[r + '-' + s] || '', v = m || X[r][s]; return `<td><button data-n="${r}-${s}" class="${m ? '' : 'auto'} ${v === '○' ? 'yes' : ''}" aria-label="${k.n} ${n} 號 ${v || '空白'}">${v}</button></td>`; }).join('')}</tr>`).join('');
}
// 對手宣稱用過的能力，以及已經證實的真假
function usedHtml(S) {
  const m = new Map(); S.log.forEach(e => { if (e.t === 'use' && e.who === 1 && !m.has(e.r)) m.set(e.r, ''); if (e.t === 'doubt' && e.who === 0) m.set(e.r, e.real ? 'real' : 'fake'); });
  S.P[1].team.forEach((r, i) => { if ((S.P[1].open[i] || S.P[1].out[i]) && m.has(r)) m.set(r, 'real'); });
  if (!m.size) return ''; const n = [...m.values()].filter(v => v !== 'fake').length;
  return `<div class="used">他用過：${[...m].map(([r, v]) => `<span class="k${R[r].c} ${v}">${chip(r)}${{ real: '（真的）', fake: '（假的）', '': '' }[v]}</span>`).join('')}${n > 4 ? '<b style="color:var(--gold)">超過 4 種，一定有假的</b>' : ''}</div>`;
}
const tags = p => [['fool', '傻子待命'], ['liar', '騙子待命'], ['actor', '演員待命'], ['cop', '警察待命']].filter(x => p.st[x[0]]).map(x => `<span class="tag">${x[1]}</span>`).join('') + (p.seal >= 0 ? `<span class="tag">${p.seal + 1} 號被封住</span>` : '');

// ---------- 對局 ----------
function sfx(S) { // 播放新事件的音效，並決定要動哪扇窗
  const F = {}; let mood = 'calm', snd = '';
  S.log.slice(seen).forEach(e => {
    if (e.t === 'use') snd = 'use'; if (e.t === 'hit') { snd = e.who === 0 ? 'hit' : 'hurt'; F[(1 - e.who) + '-' + e.s] = 'shake'; } if (e.t === 'miss') snd = 'miss'; if (e.t === 'doubt') snd = 'doubt';
    if (e.t === 'flip' || e.t === 'lose') { snd = snd === 'doubt' ? snd : 'curtain'; F[e.who + '-' + e.s] = 'pop'; } if (e.t === 'peek' && e.who === 0) snd = 'curtain'; if (e.t === 'over') snd = e.win === 0 ? 'win' : 'lose';
  });
  const fresh = S.log.length > seen; seen = S.log.length; const l = S.log.filter(e => ['hit', 'miss', 'doubt', 'over'].includes(e.t)).pop();
  if (l) mood = l.t === 'over' ? (l.win === 1 ? 'happy' : 'bad') : l.t === 'hit' ? (l.who === 1 ? 'happy' : 'bad') : l.t === 'miss' ? (l.who === 0 ? 'happy' : 'bad') : l.real === (l.who === 0) ? 'happy' : 'bad';
  if (snd) Sound.play(snd); else if (fresh && S.pend && S.pend.type === 'turn' && S.pend.who === 0) Sound.play('turn'); return { F, mood };
}
function render() {
  if (view !== 'play') return; const S = D.S, [me, op] = S.P, q = S.pend, my = q && q.who === 0 && !On.wait, { F, mood } = sfx(S); Sound.tense(!S.over && (G.alive(me).length < 2 || G.alive(op).length < 2));
  const T = my && q.type === 'turn', ask = ui.r != null ? R[ui.r].ask : '', pf = i => my && (q.type === 'peek' ? q.opts.some(o => o.s === i) : T && (ui.m === 'guess' ? !op.out[i] && op.seal !== i : ask === 'slot' && G.argOk(S, 0, ui.r, i))), pm = i => my && (q.type === 'flip' ? q.opts.some(o => o.s === i) : T && /^own/.test(ask) && !me.open[i] && !me.out[i]);
  const lu = S.log.filter(e => e.who === 1 && e.t === 'use').pop(), sy = document.scrollingElement.scrollTop, lt = $('log') ? 1 : 0;
  $('app').innerHTML = top_(`<span>第 ${Math.min(S.round, G.MAX_ROUND)} 輪</span><button class="ghost" data-go="pause">選單</button>`) + `<main id="play"><div class="tb"><div class="fh"><div>${Art.foe(On.role ? (On.foe ? On.foe.av : 0) : D.persona, !my && !S.over ? 'think' : mood)}</div><div><div class="row"><h2>${foe()}</h2>${tags(op)}</div><p class="say" style="margin-top:6px">${On.role ? (On.say ? `「${On.say}」` : '……') : S.over ? (S.over.win === 1 ? '「承讓了。」' : '「算你厲害。」') : lu ? SAY[D.persona](chip(lu.r)) : IDLE[D.persona]}</p>${usedHtml(S)}</div></div>
<div class="facade fx" id="foeC">${N.map((_, i) => wn(op.open[i] || op.out[i] || S.over ? op.team[i] : null, i, { btn: pf(i) && '選對手 ', out: op.out[i], seal: op.seal === i, sel: ui.m === 'guess' && ui.slot === i || ask === 'slot' && ui.a === i, em: op.out[i] ? '出局' : op.open[i] ? '翻開' : '', cls: F['1-' + i] })).join('')}</div>
<section id="act"><div id="news" aria-live="polite">${S.log.slice(-3).map(e => `<p>${line(e, S.over)}</p>`).join('')}</div>${S.over ? overHtml(S) : my ? prompt_(S, q) : `<p class="mut">${On.wait ? '送出中……' : `${foe()}正在想……`}</p>`}${On.role ? `${On.msg ? `<p class="msg" role="status">${On.msg}</p>` : ''}<div class="says"><span class="mut">喊話</span>${SAYS.map((t, i) => `<button class="ghost" data-say="${i}">${t}</button>`).join('')}</div>` : ''}</section>
<div class="fx row"><h2>你的公寓</h2>${tags(me)}</div><div class="facade fx" id="meC">${N.map((_, i) => wn(me.team[i], i, { btn: pm(i) && '選自己 ', half: !me.open[i] && !me.out[i], out: me.out[i], seal: me.seal === i, sel: ask === 'own1' && ui.a === i || ask === 'own2' && (ui.a || []).includes(i), em: me.out[i] ? '出局' : me.open[i] ? '翻開' : '', cls: F['0-' + i] })).join('')}</div></div>
<aside id="side"><section><h2>推理筆記</h2><p class="mut">點格子切換 ✕、？、○。${Cfg.auto ? '淡色是系統幫你記的確定線索。' : ''}</p><table id="note">${noteHtml()}</table>${S.log.some(e => e.who === 1 && e.t === 'use' && e.r === 9) ? '<p class="mut" style="margin-top:6px">對手用過工人，你自己標的位置可能已經不準。</p>' : ''}</section><section><h2>對局紀錄</h2><div id="log" tabindex="0">${S.log.map(e => `<div>${e.round}. ${line(e, S.over)}</div>`).join('')}</div></section></aside></main>`;
  $('log').scrollTop = 1e6; if (lt) document.scrollingElement.scrollTop = sy; save(); clearTimeout(timer);
  if (!On.role && !S.over && !my && !$('dlg').open) timer = setTimeout(() => step(G.think(S, D.persona)), [0, 2400, 1500, 700][Cfg.speed]);
}
function step(m) { if (On.role) return On.act(m); const S = D.S; G.act(S, m); ui = {}; if (S.over) { D.rec.n++; if (S.over.win === 0) D.rec.w++; } render(); }
function prompt_(S, q) {
  const bs = f => `<div class="row">${q.opts.map((o, i) => `<button data-i="${i}">${f(o)}</button>`).join('')}</div>`;
  if (q.type === 'doubt') { const t = argT(q.r, S.use.a ?? 0); return `<h3>${foe()}說他有${chip(q.r)}${R[q.r].c < 2 || q.r === 11 ? `，要用在：${t}` : ''}。你信嗎？</h3><p class="mut">${chip(q.r)}：${R[q.r].d}</p><div class="row"><button class="go" data-i="0">相信，讓他用</button><button class="k0" data-i="1">質疑，他在騙人</button></div>`; }
  if (q.type === 'peek') return `<h3>${foe()}猜錯了，選他一扇窗偷看</h3>` + bs(o => `看 ${o.s + 1} 號`);
  if (q.type === 'flip') return `<h3>${q.opts[0].kill ? '你沒有蓋著的格子了，選一個角色出局' : '選你自己的一扇窗翻開'}</h3>` + bs(o => `${o.s + 1} 號 ${chip(S.P[0].team[o.s])}`);
  if (q.type === 'answer') return `<h3>${q.mirror ? '警察生效，你也要回答' : foe() + '問你'}：${chip(q.r)}（${argT(q.r, q.a)}）</h3>` + bs(o => ansT(q.r, q.a, o) + (o.lie ? '（說謊）' : ''));
  let h = `<div class="row"><h3>輪到你了</h3><button class="${ui.m === 'use' ? 'go' : ''}" data-m="use" aria-pressed="${ui.m === 'use'}">用能力</button><button class="${ui.m === 'guess' ? 'go' : ''}" data-m="guess" aria-pressed="${ui.m === 'guess'}">猜一扇窗</button></div>`;
  const grid = f => `<div class="ab">${[0, 1, 2].map(j => [0, 1, 2, 3].map(c => f(c * 3 + j)).join('')).join('')}</div>`, ck = (k, r, on) => `<button class="k${R[r].c}" data-${k}="${r}" aria-pressed="${on}">${on ? '✓ ' : ''}${chip(r)}</button>`;
  if (ui.m === 'use') {
    const p = S.P[0]; h += grid(r => { const no = G.canUse(S, 0, r); return `<button class="k${R[r].c}" data-r="${r}" ${no ? 'disabled' : ''} aria-pressed="${ui.r === r}">${chip(r)}<small>${no || (G.hasRole(p, r) ? '你有' : '假裝')}</small></button>`; });
    if (ui.r != null) {
      const k = R[ui.r].ask, own = G.hasRole(p, ui.r); h += `<p><b>${chip(ui.r)}</b>：${R[ui.r].d}${own ? '' : p.st.actor ? '（演員生效，這次假裝不會被質疑。）' : '你沒有這個角色，被質疑就要翻開一格。'}</p>`;
      if (/^role/.test(k)) { const a = [].concat(ui.a ?? []); h += `<p class="mut">選 ${{ roles3: 3, roles2: 2, role: 1 }[k]} 個要問的角色：</p>` + grid(r => ck('q', r, a.includes(r))); }
      if (k === 'color') h += `<div class="row">${G.COLORS.map((c, i) => `<button class="k${i}" data-c="${i}" aria-pressed="${ui.a === i}">${ui.a === i ? '✓ ' : ''}${c}色</button>`).join('')}</div>`;
      if (k === 'slot') h += '<p class="mut">點上面對手的一扇窗。</p>'; if (k === 'own2') h += '<p class="mut">點下面自己的兩扇窗來對調。</p>'; if (k === 'own1') h += '<p class="mut">點下面自己的一扇窗來封住。</p>';
      h += `<div><button class="go" data-ok="use" ${G.argOk(S, 0, ui.r, ui.a) ? '' : 'disabled'}>使用${chip(ui.r)}</button></div>`;
    }
  }
  if (ui.m === 'guess') { h += `<p class="mut">${ui.slot == null ? '先點上面對手的一扇窗，再選角色。' : `對手的 ${ui.slot + 1} 號窗是誰？`}</p>`; if (ui.slot != null) h += grid(r => ck('g', r, ui.g === r)) + `<div><button class="go" data-ok="guess" ${ui.g == null ? 'disabled' : ''}>${ui.g == null ? '選一個角色' : `猜 ${ui.slot + 1} 號是${chip(ui.g)}`}</button></div>`; }
  return h;
}
function overHtml(S) { const s = S.stat[0], w = S.over.win; return `<p class="win">${w < 0 ? '平手' : w === 0 ? '你贏了' : '你輸了'}</p><p>這局 ${Math.min(S.round, G.MAX_ROUND)} 輪。你猜了 ${s.guess} 次，中 ${s.hit} 次；假裝 ${s.bluff} 次，被抓 ${s.caught} 次；質疑 ${s.doubt} 次，抓到 ${s.doubtHit} 次。對手假裝了 ${S.stat[1].bluff} 次。</p>${On.role && On.ready[1] ? `<p class="msg">${foe()}已經準備好再來一局了。</p>` : ''}<div class="row"><button class="go" data-go="again">再來一局</button>${On.role ? '' : '<button data-go="restart">換隊伍或對手</button>'}<button data-go="menu">${On.role ? '離開房間' : '回主畫面'}</button><button class="ghost" data-x="copy">複製這局紀錄</button></div>`; }

// ---------- 操作 ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset; Sound.unlock();
  if (b.closest('#menu,#dlg,.top,.wrap') || d.m || d.r || d.q || d.c || d.g || d.n) Sound.play('click');
  if (d.go) return GO[d.go]();
  if (d.say) return On.speak(+d.say);
  if (d.av) { Cfg.av = +d.av; saveCfg(); document.querySelectorAll('.av').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
  if (On.role && On.ready[0] && (d.t || d.x === 'rand' || d.x === 'clear')) return toast('先按「取消準備」才能換角色');
  if (d.cfg) { Cfg[d.cfg] = JSON.parse(d.v); saveCfg(); return settings(); }
  if (d.full) { const p = d.full === '1' ? document.documentElement.requestFullscreen?.() : document.fullscreenElement && document.exitFullscreen(); if (d.full === '1' && !p) toast('這個瀏覽器不支援全螢幕'); else p?.catch?.(() => toast('這裡不能切換全螢幕')); return; }
  if (d.p) { D.persona = +d.p; save(); return setup(); }
  if (d.t) { const r = +d.t, i = D.team.indexOf(r); if (i >= 0) D.team.splice(i, 1); else if (D.team.length < 4) D.team.push(r); else return toast('四扇窗都住滿了，先點一個搬走'); save(); const y = scrollY; setup(); scrollTo(0, y); return document.querySelector(`[data-t="${r}"]`).focus(); }
  if (d.x === 'rand') { D.team = G.aiTeam(); save(); return setup(); } if (d.x === 'clear') { D.team = []; save(); return setup(); } if (d.x === 'start') return start();
  if (d.x === 'copy') { const S = D.S, t = `四格心戰 ${VERSION} 對手：${foe()}\n你的四格：${S.P[0].team.map(chip).join('、')}\n對手的四格：${S.P[1].team.map(chip).join('、')}\n` + S.log.map(x => `${x.round}. ${line(x, 1)}`).join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('已複製這局紀錄'), () => toast('無法複製，請直接選取對局紀錄')); return; }
  if (d.n) { const s = ['', '✕', '？', '○']; D.notes[d.n] = s[(s.indexOf(D.notes[d.n] || '') + 1) % 4]; save(); $('note').innerHTML = noteHtml(); return document.querySelector(`[data-n="${d.n}"]`).focus(); }
  if (view !== 'play' || !D.S.pend || D.S.pend.who !== 0 || On.wait) return; const q = D.S.pend;
  if (d.i) return step({ i: +d.i });
  if (d.s) { const s = +d.s; if (q.type !== 'turn') return step({ i: q.opts.findIndex(o => o.s === s) }); if (ui.m === 'guess') ui.slot = s; else if (R[ui.r].ask === 'own2') { const a = ui.a || []; ui.a = a.includes(s) ? a.filter(x => x !== s) : a.length < 2 ? a.concat(s) : a; } else ui.a = s; return render(); }
  if (d.m) { ui = { m: d.m }; return render(); } if (d.r) { ui = { m: 'use', r: +d.r }; return render(); } if (d.c) { ui.a = +d.c; return render(); } if (d.g) { ui.g = +d.g; return render(); }
  if (d.q) { const r = +d.q, n = { roles3: 3, roles2: 2, role: 1 }[R[ui.r].ask]; if (n === 1) ui.a = r; else { const a = ui.a || []; ui.a = a.includes(r) ? a.filter(x => x !== r) : a.length < n ? a.concat(r) : a; } return render(); }
  if (d.ok === 'use') return step({ k: 'use', r: ui.r, a: ui.a }); if (d.ok === 'guess') return step({ k: 'guess', slot: ui.slot, r: ui.g });
});
document.addEventListener('input', e => { if (e.target.id === 'nick') { Cfg.name = e.target.value.replace(/[<>&"'`]/g, '').slice(0, 10); return saveCfg(); } const m = /^v-(\w+)$/.exec(e.target.id); if (m) { Cfg[m[1]] = +e.target.value; $('n-' + m[1]).textContent = e.target.value; saveCfg(); } });
document.addEventListener('visibilitychange', () => Sound.hide(document.hidden));
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'code') GO.join(); });
addEventListener('beforeunload', e => { if (On.role === 'host' && On.S && !On.S.over) e.preventDefault(); });
saveCfg(); menu(); if (On.room()) GO.online(); // 打開邀請連結
