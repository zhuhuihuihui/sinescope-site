/* Online spectrum analyzer: microphone -> AnalyserNode FFT -> log-frequency chart. Needs sinescope-core.js. */
(function () {
  'use strict';
  var S = window.Sine, $ = function (id) { return document.getElementById(id); };
  var ctx = null, stream = null, an = null, spec = null, hold = null, raf = 0, frozen = false, cursorX = -1;
  var LO = 20, HI = 20000, DBTOP = -10, DBBOT = -120;
  var cv, g, W = 0, H = 0, dpr = 1;
  function size() {
    dpr = window.devicePixelRatio || 1; var r = cv.getBoundingClientRect();
    W = Math.max(200, Math.round(r.width)); H = Math.round(r.height);
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!stream) drawGrid();
  }
  function yOf(db) { return (DBTOP - Math.max(DBBOT, Math.min(DBTOP, db))) / (DBTOP - DBBOT) * (H - 18); }
  function drawGrid() {
    g.clearRect(0, 0, W, H); g.font = '11px ui-monospace,Menlo,monospace'; g.lineWidth = 1;
    var lastRight = -1e9;
    [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].forEach(function (f) {
      if (f > HI) return; var x = Math.round(S.hzToX(f, W, LO, HI)) + 0.5;
      g.strokeStyle = '#1c2856'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H - 18); g.stroke();
      g.fillStyle = '#93a0c8'; var lab = f >= 1000 ? f / 1000 + 'k' : String(f), lw = g.measureText(lab).width;
      var lx = Math.min(W - lw - 2, Math.max(2, x - lw / 2));
      if (lx > lastRight + 4) { g.fillText(lab, lx, H - 4); lastRight = lx + lw; } // skip labels that would collide
    });
    for (var db = -20; db >= -110; db -= 20) {
      var y = Math.round(yOf(db)) + 0.5; g.strokeStyle = '#1c2856'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      g.fillStyle = '#93a0c8'; g.fillText(db + ' dB', 4, y - 3);
    }
  }
  function valueAt(arr, x, bw) { // max of bins under pixel x, or interpolated value at low frequencies
    var f0 = S.xToHz(x, W, LO, HI), f1 = S.xToHz(x + 1, W, LO, HI), k0 = f0 / bw, k1 = f1 / bw;
    if (Math.floor(k1) <= Math.floor(k0)) { var i = Math.floor(k0), t = k0 - i; return arr[i] * (1 - t) + arr[Math.min(arr.length - 1, i + 1)] * t; }
    var m = -Infinity; for (var k = Math.ceil(k0); k <= Math.floor(k1) && k < arr.length; k++) if (arr[k] > m) m = arr[k];
    return m;
  }
  function path(arr, bw, color, fill) {
    g.beginPath();
    for (var x = 0; x <= W; x++) { var y = yOf(valueAt(arr, x, bw)); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    if (fill) { g.lineTo(W, H - 18); g.lineTo(0, H - 18); g.closePath(); g.fillStyle = fill; g.fill(); }
    else { g.strokeStyle = color; g.lineWidth = 1.5; g.stroke(); }
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    var bw = ctx.sampleRate / an.fftSize;
    if (!frozen) {
      an.getFloatFrequencyData(spec);
      for (var i = 0; i < spec.length; i++) if (spec[i] > hold[i]) hold[i] = spec[i];
    }
    drawGrid();
    path(spec, bw, null, 'rgba(143,179,255,.55)');
    path(hold, bw, '#ffcc4d');
    var p = S.findPeak(spec, ctx.sampleRate, an.fftSize, LO, HI);
    if (p && p.db > -85) {
      var n = S.noteFromFreq(p.hz);
      $('pk').textContent = S.roundHz(p.hz) + ' Hz'; $('pkn').textContent = n.name + ' ' + (n.cents > 0 ? '+' : '') + n.cents + ' cents'; $('pkdb').textContent = Math.round(p.db) + ' dBFS';
      var px = S.hzToX(p.hz, W, LO, HI); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, yOf(p.db), 4, 0, 7); g.fill();
    } else { $('pk').textContent = '–'; $('pkn').textContent = 'too quiet'; $('pkdb').textContent = ''; }
    if (cursorX >= 0) {
      var cf = S.xToHz(cursorX, W, LO, HI), cdb = valueAt(spec, cursorX, bw);
      g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(cursorX + 0.5, 0); g.lineTo(cursorX + 0.5, H - 18); g.stroke();
      $('cur').textContent = 'Cursor ' + S.roundHz(cf) + ' Hz, ' + (isFinite(cdb) ? Math.round(cdb) : '–') + ' dB';
    }
  }
  function start() {
    if (stream) { stop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('status').innerHTML = '<span class="err">This browser has no microphone access. Try Safari or Chrome over https.</span>'; return; }
    var AC = window.AudioContext || window.webkitAudioContext; ctx = ctx || new AC(); if (ctx.resume) ctx.resume();
    $('status').textContent = 'Asking for the microphone…';
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) {
      stream = s; an = ctx.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0.6;
      ctx.createMediaStreamSource(s).connect(an);
      HI = Math.min(20000, ctx.sampleRate / 2);
      spec = new Float32Array(an.frequencyBinCount); hold = new Float32Array(an.frequencyBinCount).fill(-Infinity);
      $('start').textContent = 'Stop'; $('start').setAttribute('aria-pressed', 'true');
      $('status').textContent = 'Listening. Resolution ' + (ctx.sampleRate / an.fftSize).toFixed(1) + ' Hz per bin.';
      raf = requestAnimationFrame(frame);
    }).catch(function (err) {
      var msg = (err && err.name === 'NotAllowedError') ? 'Microphone access was blocked. Allow the microphone for this site in your browser settings, then tap Start again.' : 'Could not open the microphone (' + (err && err.name || 'error') + ').';
      $('status').innerHTML = '<span class="err">' + msg + '</span>';
    });
  }
  function stop() {
    cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; frozen = false;
    $('freeze').textContent = 'Freeze'; $('freeze').setAttribute('aria-pressed', 'false');
    $('start').textContent = 'Start analyzer'; $('start').setAttribute('aria-pressed', 'false'); $('status').textContent = 'Stopped. The microphone is off.';
  }
  function setCursor(clientX) { var r = cv.getBoundingClientRect(); cursorX = Math.max(0, Math.min(W - 1, Math.round(clientX - r.left))); }
  document.addEventListener('DOMContentLoaded', function () {
    cv = $('spec'); g = cv.getContext('2d'); size(); window.addEventListener('resize', size);
    $('start').addEventListener('click', start);
    $('freeze').addEventListener('click', function () { if (!stream) return; frozen = !frozen; this.textContent = frozen ? 'Unfreeze' : 'Freeze'; this.setAttribute('aria-pressed', String(frozen)); });
    $('reset').addEventListener('click', function () { if (hold) hold.fill(-Infinity); });
    cv.addEventListener('pointerdown', function (e) { setCursor(e.clientX); });
    cv.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' || e.buttons) setCursor(e.clientX); });
    cv.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); if (cursorX < 0) cursorX = Math.round(W / 2); cursorX = Math.max(0, Math.min(W - 1, cursorX + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 20 : 4))); }
    });
  });
})();
