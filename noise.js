/* Pink and white noise generator. Needs sinescope-core.js. */
(function () {
  'use strict';
  var S = window.Sine, $ = function (id) { return document.getElementById(id); };
  var ctx = null, src = null, gain = null, merger = null, buffers = {}, kind = 'pink', timer = 0, endAt = 0, tickT = 0;
  try { var st = JSON.parse(localStorage.getItem('sinescope.noise') || '{}'); if (st.kind === 'white' || st.kind === 'pink') kind = st.kind; } catch (e) {}
  function save() { try { localStorage.setItem('sinescope.noise', JSON.stringify({ kind: kind })); } catch (e) {} }
  function volDb() { return Number($('vol').value); }
  function buffer(k) {
    if (!buffers[k]) {
      var n = Math.round(ctx.sampleRate * 10), fade = Math.round(ctx.sampleRate * 0.05), d = S.noise(k, n);
      var b = ctx.createBuffer(1, n - fade, ctx.sampleRate), ch = b.getChannelData(0);
      ch.set(d.subarray(0, n - fade));
      // cross-fade the head with the tail that was cut off, so the loop point is seamless
      for (var i = 0; i < fade; i++) { var a = i / fade; ch[i] = d[i] * a + d[n - fade + i] * (1 - a); }
      buffers[k] = b;
    }
    return buffers[k];
  }
  function route() {
    gain.disconnect();
    var c = $('chan').value;
    if (c !== 'right') gain.connect(merger, 0, 0);
    if (c !== 'left') gain.connect(merger, 0, 1);
  }
  function startSource() {
    var s = ctx.createBufferSource(); s.buffer = buffer(kind); s.loop = true;
    s.connect(gain); s.start(); return s;
  }
  function play() {
    if (src) { stop('Stopped.'); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { $('status').innerHTML = '<span class="err">This browser does not support Web Audio.</span>'; return; }
    ctx = ctx || new AC(); if (ctx.resume) ctx.resume();
    gain = ctx.createGain(); merger = ctx.createChannelMerger(2); merger.connect(ctx.destination);
    var t = ctx.currentTime; gain.gain.setValueAtTime(0, t); gain.gain.setTargetAtTime(S.dbToGain(volDb()), t, 0.05);
    route(); src = startSource();
    var mins = Number($('timer').value); endAt = mins ? Date.now() + mins * 60000 : 0;
    clearInterval(timer); timer = setInterval(tick, 1000); tick();
    $('play').textContent = 'Stop'; $('play').setAttribute('aria-pressed', 'true');
  }
  function tick() {
    if (!src) return;
    if (endAt && Date.now() >= endAt) { stop('Timer finished.'); return; }
    var left = endAt ? Math.ceil((endAt - Date.now()) / 60000) : 0;
    $('status').textContent = 'Playing ' + kind + ' noise' + (endAt ? ', stops in ' + left + ' min' : '') + '. On iPhone, turn off silent mode if you hear nothing.';
  }
  function stop(msg) {
    if (!src) return;
    var t = ctx.currentTime, s = src, g = gain, m = merger;
    g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05); s.stop(t + 0.4);
    setTimeout(function () { s.disconnect(); g.disconnect(); m.disconnect(); }, 600);
    src = gain = merger = null; clearInterval(timer);
    $('play').textContent = 'Play'; $('play').setAttribute('aria-pressed', 'false'); $('status').textContent = msg || 'Stopped.';
  }
  document.addEventListener('DOMContentLoaded', function () {
    $('k-' + kind).checked = true;
    $('volv').textContent = volDb() + ' dB';
    $('play').addEventListener('click', function () { play(); });
    $('vol').addEventListener('input', function () { $('volv').textContent = volDb() + ' dB'; if (gain) gain.gain.setTargetAtTime(S.dbToGain(volDb()), ctx.currentTime, 0.03); });
    $('chan').addEventListener('change', function () { if (gain) route(); });
    $('timer').addEventListener('change', function () { var m = Number($('timer').value); endAt = (src && m) ? Date.now() + m * 60000 : 0; tick(); });
    document.querySelectorAll('input[name=kind]').forEach(function (r) {
      r.addEventListener('change', function () {
        kind = r.value; save();
        if (src) { var old = src; src = startSource(); old.stop(ctx.currentTime + 0.01); tick(); }
      });
    });
  });
})();
