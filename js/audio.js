// 背景音樂與音效：全部由程式即時合成，沒有外部音檔。音樂是這個遊戲的原創配樂（深夜公寓、慢爵士）。
const Sound = (() => {
  let C, mus, sfx, noise, timer, next = 0, step = 0, tense = false;
  const f = m => 440 * 2 ** ((m - 69) / 12), BPM = 84, S8 = 60 / BPM / 2;
  // 八小節和弦：根音與和聲音高（MIDI）
  const CH = [[45, [55, 59, 60, 64]], [50, [54, 57, 60, 64]], [41, [57, 60, 64, 67]], [40, [56, 59, 62, 65]], [45, [55, 60, 64, 71]], [47, [57, 62, 65, 69]], [40, [56, 62, 65, 67]], [45, [57, 60, 64, 66]]];
  const TUNE = [[0, 76], [3, 74], [5, 72], null, [8, 71], [11, 69], null, null, [16, 72], [18, 76], [21, 79], null, [24, 77], [27, 74], [30, 71], null, [32, 76], [35, 79], [37, 78], null, [40, 77], [43, 74], null, null, [48, 71], [50, 74], [53, 68], null, [56, 69]];
  function init() {
    if (C) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    C = new A(); mus = C.createGain(); sfx = C.createGain(); const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    const d = C.createDelay(1), g = C.createGain(); d.delayTime.value = S8 * 3; g.gain.value = .22; mus.connect(lp); lp.connect(C.destination); lp.connect(d); d.connect(g); g.connect(d); g.connect(C.destination); sfx.connect(C.destination);
    const b = C.createBuffer(1, C.sampleRate, C.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; noise = b; volumes();
  }
  function volumes() { if (!C) return; mus.gain.value = (Cfg.music / 100) ** 1.6 * .8; sfx.gain.value = (Cfg.sfx / 100) ** 1.6 * .9; }
  function tone(out, m, t, len, vol, type = 'sine', at = .008) { const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.value = f(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .05); return o; }
  function hiss(out, t, len, vol, hz, q = 1) { const s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + len + .02); }
  function tick() {
    if (!C || C.state !== 'running' || !Cfg.music) { if (C) next = 0; return; }
    if (next < C.currentTime) next = C.currentTime + .08;
    while (next < C.currentTime + .3) {
      const s = step % 64, bar = s >> 3, e = s & 7, [root, ch] = CH[bar], t = next + (e & 1 ? S8 * .28 : 0), pass = (step >> 6) % 3;
      if (!(e & 1)) { const nr = CH[(bar + 1) % 8][0], b = [root, root + 7, root + (bar & 1 ? 10 : 12), nr + (nr > root ? -1 : 1)][e >> 1]; tone(mus, b - 0, t, S8 * 1.9, .34, 'triangle', .012); }
      if (e === 1 || e === 4) ch.forEach((n, i) => tone(mus, n, t + i * .012, S8 * (e === 4 ? 4.5 : 2), .055, 'triangle', .02));
      hiss(mus, t, e & 1 ? .05 : .09, e & 1 ? .02 : .035, 7000); if (e === 2 || e === 6) hiss(mus, t, .16, .06, 2600, .7);
      const n = TUNE.find(x => x && x[0] === s); if (n && pass !== 2 && !(tense && s & 1)) { tone(mus, n[1], t, 1.5, .12); tone(mus, n[1] + 12, t, .5, .03); }
      if (tense && e % 2 === 0) tone(mus, 33, t, .14, .25);
      next += S8; step++;
    }
  }
  const FX = {
    click: t => tone(sfx, 76, t, .06, .12, 'triangle'), turn: t => { tone(sfx, 72, t, .3, .16); tone(sfx, 79, t + .1, .4, .16); },
    curtain: t => { hiss(sfx, t, .28, .25, 1600, .6); hiss(sfx, t + .1, .2, .18, 2600, .8); }, use: t => { tone(sfx, 62, t, .22, .2, 'triangle'); tone(sfx, 69, t + .07, .3, .16, 'triangle'); },
    hit: t => { [64, 68, 71, 76].forEach((m, i) => tone(sfx, m, t + i * .07, .5, .2, 'triangle')); hiss(sfx, t, .2, .35, 500, .6); }, hurt: t => { hiss(sfx, t, .3, .5, 240, .6);[57, 53, 50].forEach((m, i) => tone(sfx, m, t + i * .1, .4, .22, 'triangle')); },
    miss: t => { tone(sfx, 58, t, .2, .2, 'square').frequency.linearRampToValueAtTime(f(51), t + .2); }, doubt: t => { [48, 54, 60, 63].forEach(m => tone(sfx, m, t, .6, .16, 'sawtooth')); hiss(sfx, t, .12, .4, 900); },
    win: t => [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone(sfx, m, t + i * .1, .9, .2, 'triangle')), lose: t => [64, 63, 60, 57, 52].forEach((m, i) => tone(sfx, m, t + i * .2, .9, .2, 'triangle')),
  };
  return {
    unlock() { init(); if (C && C.state !== 'running') C.resume(); if (!timer) timer = setInterval(tick, 60); }, volumes, tense(v) { tense = v; },
    play(n) { if (C && C.state === 'running' && Cfg.sfx) FX[n](C.currentTime + .01); }, hide(h) { if (C) h ? C.suspend() : C.resume(); }, get state() { return C ? C.state : 'none'; }, get step() { return step; },
  };
})();
