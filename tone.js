/* Online tone generator. Needs sinescope-core.js. */
(function () {
  'use strict';
  var S = window.Sine, $ = function (id) { return document.getElementById(id); };
  var ctx = null, osc = null, gain = null, freq = 440, wave = 'sine';
  try { var st = JSON.parse(localStorage.getItem('sinescope.tone') || '{}'); freq = S.clampHz(st.freq || 440); if (/^(sine|square|triangle|sawtooth)$/.test(st.wave)) wave = st.wave; } catch (e) {}
  function save() { try { localStorage.setItem('sinescope.tone', JSON.stringify({ freq: freq, wave: wave })); } catch (e) {} } // volume is never saved: it always starts low
  function volDb() { return Number($('vol').value); }
  function show() {
    var r = S.roundHz(freq), n = S.noteFromFreq(freq);
    $('fv').firstChild.nodeValue = r >= 1000 ? (r / 1000).toFixed(r >= 10000 ? 2 : 3).replace(/\.?0+$/, '') + ' k' : String(r) + ' ';
    $('fnote').textContent = n.name + ' ' + (n.cents > 0 ? '+' : '') + n.cents + ' cents';
    $('fpos').value = Math.round(S.hzToPos(freq)); $('fnum').value = r;
  }
  function setFreq(f) {
    freq = S.clampHz(f); show(); save();
    if (osc) osc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.01);
  }
  function setVol() {
    $('volv').textContent = volDb() + ' dB';
    if (gain) gain.gain.setTargetAtTime(S.dbToGain(volDb()), ctx.currentTime, 0.02);
  }
  function play() {
    if (osc) { stop(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { $('status').innerHTML = '<span class="err">This browser does not support Web Audio.</span>'; return; }
    ctx = ctx || new AC(); if (ctx.resume) ctx.resume();
    osc = ctx.createOscillator(); gain = ctx.createGain();
    osc.type = wave; osc.frequency.value = freq;
    var t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t); gain.gain.setTargetAtTime(S.dbToGain(volDb()), t, 0.02);
    osc.connect(gain); gain.connect(ctx.destination); osc.start(t);
    $('play').textContent = 'Stop'; $('play').setAttribute('aria-pressed', 'true');
    $('status').textContent = 'Playing. On iPhone, turn off silent mode if you hear nothing.';
  }
  function stop() {
    if (!osc) return;
    var t = ctx.currentTime, o = osc, g = gain;
    g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.02); o.stop(t + 0.2);
    setTimeout(function () { o.disconnect(); g.disconnect(); }, 400);
    osc = gain = null;
    $('play').textContent = 'Play'; $('play').setAttribute('aria-pressed', 'false'); $('status').textContent = 'Stopped.';
  }
  document.addEventListener('DOMContentLoaded', function () {
    $('w-' + wave).checked = true; show(); setVol();
    $('play').addEventListener('click', play);
    $('fpos').addEventListener('input', function (e) { setFreq(S.posToHz(Number(e.target.value))); });
    $('fnum').addEventListener('change', function (e) { setFreq(e.target.value); });
    $('vol').addEventListener('input', setVol);
    document.querySelectorAll('input[name=wave]').forEach(function (r) { r.addEventListener('change', function () { wave = r.value; if (osc) osc.type = wave; save(); }); });
    document.querySelectorAll('[data-step]').forEach(function (b) { b.addEventListener('click', function () { setFreq(S.stepSemitones(freq, Number(b.dataset.step))); }); });
    document.querySelectorAll('[data-hz]').forEach(function (b) { b.addEventListener('click', function () { setFreq(Number(b.dataset.hz)); }); });
    document.addEventListener('visibilitychange', function () { /* keep playing; browsers keep Web Audio running in background tabs */ });
  });
})();
