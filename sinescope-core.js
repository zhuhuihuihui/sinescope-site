/* Shared math for the Sinescope web tools. Everything runs in the browser. */
(function (root) {
  'use strict';
  var NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  var FMIN = 20, FMAX = 20000;

  function clampHz(f) { f = Number(f); if (!isFinite(f)) return 440; return Math.min(FMAX, Math.max(FMIN, f)); }
  // Log slider: position 0..1000 maps to 20 Hz..20 kHz.
  function posToHz(p) { return FMIN * Math.pow(FMAX / FMIN, p / 1000); }
  function hzToPos(f) { return 1000 * Math.log(clampHz(f) / FMIN) / Math.log(FMAX / FMIN); }
  function stepSemitones(f, n) { return clampHz(f * Math.pow(2, n / 12)); }
  function dbToGain(db) { return Math.pow(10, db / 20); }
  function roundHz(f) { return f < 100 ? Math.round(f * 10) / 10 : Math.round(f); }

  function noteFromFreq(hz, a4) {
    a4 = a4 || 440;
    var mf = 69 + 12 * Math.log2(hz / a4), m = Math.round(mf);
    return { midi: m, name: NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1), cents: Math.round((mf - m) * 100) || 0 };
  }

  // Fill a Float32Array with white or pink noise. Pink uses Paul Kellet's refined filter (-3 dB/octave).
  function noise(kind, n, rand) {
    rand = rand || Math.random;
    var out = new Float32Array(n), b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, i, w;
    for (i = 0; i < n; i++) {
      w = rand() * 2 - 1;
      if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
      } else out[i] = w;
    }
    // normalise to the same RMS (-12 dBFS) so switching type doesn't jump in level
    var s = 0; for (i = 0; i < n; i++) s += out[i] * out[i];
    var g = 0.25 / Math.sqrt(s / n);
    for (i = 0; i < n; i++) out[i] = Math.max(-1, Math.min(1, out[i] * g));
    return out;
  }

  // Log frequency axis for the analyzer chart.
  function hzToX(f, w, lo, hi) { return w * Math.log(f / lo) / Math.log(hi / lo); }
  function xToHz(x, w, lo, hi) { return lo * Math.pow(hi / lo, x / w); }

  // Strongest bin between minHz and maxHz in a dB spectrum (AnalyserNode.getFloatFrequencyData layout),
  // refined with parabolic interpolation. Returns {hz, db} or null.
  function findPeak(db, sampleRate, fftSize, minHz, maxHz) {
    var bw = sampleRate / fftSize, lo = Math.max(1, Math.ceil(minHz / bw)), hi = Math.min(db.length - 2, Math.floor(maxHz / bw));
    var best = -1, bv = -Infinity;
    for (var i = lo; i <= hi; i++) if (db[i] > bv) { bv = db[i]; best = i; }
    if (best < 0 || !isFinite(bv)) return null;
    var a = db[best - 1], b = db[best], c = db[best + 1], d = a - 2 * b + c, off = 0;
    if (isFinite(a) && isFinite(c) && d < 0) off = 0.5 * (a - c) / d;
    return { hz: (best + off) * bw, db: b - 0.25 * (a - c) * off };
  }

  var api = { FMIN: FMIN, FMAX: FMAX, clampHz: clampHz, posToHz: posToHz, hzToPos: hzToPos, stepSemitones: stepSemitones, dbToGain: dbToGain, roundHz: roundHz, noteFromFreq: noteFromFreq, noise: noise, hzToX: hzToX, xToHz: xToHz, findPeak: findPeak };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sine = api;
})(this);
