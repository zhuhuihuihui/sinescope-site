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

  // UI strings for the translated pages, keyed by <html lang>; English is the fallback.
  var STR = {
    en: { cents: 'cents', noAudio: 'This browser does not support Web Audio.', play: 'Play', stop: 'Stop', stopped: 'Stopped.', playing: 'Playing.', sp: ' ', dot: '. ', silent: 'On iPhone, turn off silent mode if you hear nothing.', pink: 'pink noise', white: 'white noise', nPlay: 'Playing {kind}', nLeft: ', stops in {n} min', timerDone: 'Timer finished.', tooQuiet: 'too quiet', cursor: 'Cursor {hz} Hz, {db} dB', noMic: 'This browser has no microphone access. Try Safari or Chrome over https.', asking: 'Asking for the microphone…', listening: 'Listening. Resolution {r} Hz per bin.', blocked: 'Microphone access was blocked. Allow the microphone for this site in your browser settings, then tap Start again.', openErr: 'Could not open the microphone ({e}).', freeze: 'Freeze', unfreeze: 'Unfreeze', start: 'Start analyzer', micOff: 'Stopped. The microphone is off.' },
    de: { cents: 'Cent', noAudio: 'Dieser Browser unterstützt kein Web Audio.', play: 'Abspielen', stop: 'Stopp', stopped: 'Gestoppt.', playing: 'Läuft.', silent: 'Ist nichts zu hören, schalte am iPhone den Stummmodus aus.', pink: 'Rosa Rauschen', white: 'Weißes Rauschen', nPlay: '{kind} läuft', nLeft: ', stoppt in {n} Min.', timerDone: 'Timer abgelaufen.', tooQuiet: 'zu leise', cursor: 'Cursor {hz} Hz, {db} dB', noMic: 'Dieser Browser hat keinen Mikrofonzugriff. Probiere Safari oder Chrome über https.', asking: 'Mikrofonzugriff wird angefragt …', listening: 'Analyse läuft. Auflösung {r} Hz pro Bin.', blocked: 'Der Mikrofonzugriff wurde blockiert. Erlaube das Mikrofon für diese Seite in den Browsereinstellungen und tippe dann erneut auf Start.', openErr: 'Das Mikrofon konnte nicht geöffnet werden ({e}).', freeze: 'Einfrieren', unfreeze: 'Fortsetzen', start: 'Analyse starten', micOff: 'Gestoppt. Das Mikrofon ist aus.' },
    es: { cents: 'cents', noAudio: 'Este navegador no es compatible con Web Audio.', play: 'Reproducir', stop: 'Detener', stopped: 'Detenido.', playing: 'Sonando.', silent: 'En iPhone, desactiva el modo silencio si no oyes nada.', pink: 'ruido rosa', white: 'ruido blanco', nPlay: 'Sonando {kind}', nLeft: ', se detiene en {n} min', timerDone: 'Temporizador terminado.', tooQuiet: 'demasiado bajo', cursor: 'Cursor {hz} Hz, {db} dB', noMic: 'Este navegador no tiene acceso al micrófono. Prueba Safari o Chrome con https.', asking: 'Pidiendo acceso al micrófono…', listening: 'Escuchando. Resolución de {r} Hz por bin.', blocked: 'Se bloqueó el acceso al micrófono. Permite el micrófono para este sitio en los ajustes del navegador y vuelve a tocar Iniciar.', openErr: 'No se pudo abrir el micrófono ({e}).', freeze: 'Congelar', unfreeze: 'Descongelar', start: 'Iniciar analizador', micOff: 'Detenido. El micrófono está apagado.' },
    fr: { cents: 'cents', noAudio: 'Ce navigateur ne prend pas en charge Web Audio.', play: 'Lecture', stop: 'Arrêter', stopped: 'Arrêté.', playing: 'Lecture en cours.', silent: 'Sur iPhone, désactivez le mode silencieux si vous n’entendez rien.', pink: 'bruit rose', white: 'bruit blanc', nPlay: 'Lecture : {kind}', nLeft: ', arrêt dans {n} min', timerDone: 'Minuteur terminé.', tooQuiet: 'trop faible', cursor: 'Curseur {hz} Hz, {db} dB', noMic: 'Ce navigateur n’a pas accès au micro. Essayez Safari ou Chrome en https.', asking: 'Demande d’accès au micro…', listening: 'Écoute en cours. Résolution {r} Hz par bin.', blocked: 'L’accès au micro a été bloqué. Autorisez le micro pour ce site dans les réglages du navigateur, puis touchez à nouveau Démarrer.', openErr: 'Impossible d’ouvrir le micro ({e}).', freeze: 'Figer', unfreeze: 'Reprendre', start: 'Démarrer l’analyseur', micOff: 'Arrêté. Le micro est coupé.' },
    ja: { cents: 'セント', sp: '', dot: '。', noAudio: 'このブラウザはWeb Audioに対応していません。', play: '再生', stop: '停止', stopped: '停止しました。', playing: '再生中。', silent: 'iPhoneで音が出ない場合は消音モードをオフにしてください。', pink: 'ピンクノイズ', white: 'ホワイトノイズ', nPlay: '{kind}を再生中', nLeft: '（あと{n}分で停止）', timerDone: 'タイマーが終了しました。', tooQuiet: '音が小さすぎます', cursor: 'カーソル {hz} Hz、{db} dB', noMic: 'このブラウザはマイクを使えません。https経由のSafariかChromeでお試しください。', asking: 'マイクの使用を確認しています…', listening: '測定中。分解能は1ビンあたり{r} Hzです。', blocked: 'マイクへのアクセスがブロックされました。ブラウザの設定でこのサイトのマイクを許可してから、もう一度「開始」をタップしてください。', openErr: 'マイクを開けませんでした（{e}）。', freeze: '一時停止', unfreeze: '再開', start: 'アナライザーを開始', micOff: '停止しました。マイクはオフです。' },
    ko: { cents: '센트', noAudio: '이 브라우저는 Web Audio를 지원하지 않습니다.', play: '재생', stop: '정지', stopped: '정지됨.', playing: '재생 중.', silent: 'iPhone에서 소리가 안 들리면 무음 모드를 끄세요.', pink: '핑크 노이즈', white: '화이트 노이즈', nPlay: '{kind} 재생 중', nLeft: ', {n}분 후 정지', timerDone: '타이머가 끝났습니다.', tooQuiet: '너무 작음', cursor: '커서 {hz} Hz, {db} dB', noMic: '이 브라우저는 마이크에 접근할 수 없습니다. https로 Safari나 Chrome을 사용해 보세요.', asking: '마이크 권한을 요청하는 중…', listening: '측정 중. 분해능은 빈당 {r} Hz입니다.', blocked: '마이크 접근이 차단되었습니다. 브라우저 설정에서 이 사이트의 마이크를 허용한 뒤 다시 시작을 탭하세요.', openErr: '마이크를 열 수 없습니다({e}).', freeze: '멈춤', unfreeze: '계속', start: '분석기 시작', micOff: '정지됨. 마이크가 꺼졌습니다.' },
    'zh-Hans': { cents: '音分', sp: '', dot: '。', noAudio: '此浏览器不支持 Web Audio。', play: '播放', stop: '停止', stopped: '已停止。', playing: '正在播放。', silent: '在 iPhone 上若听不到声音，请关闭静音模式。', pink: '粉红噪声', white: '白噪声', nPlay: '正在播放{kind}', nLeft: '，{n} 分钟后停止', timerDone: '定时结束。', tooQuiet: '声音太小', cursor: '光标 {hz} Hz，{db} dB', noMic: '此浏览器无法使用麦克风。请通过 https 使用 Safari 或 Chrome。', asking: '正在请求麦克风权限…', listening: '正在分析。分辨率为每个频点 {r} Hz。', blocked: '麦克风访问被阻止。请在浏览器设置中允许本网站使用麦克风，然后再点一次“开始”。', openErr: '无法打开麦克风（{e}）。', freeze: '冻结', unfreeze: '取消冻结', start: '开始分析', micOff: '已停止，麦克风已关闭。' },
    'zh-Hant': { cents: '音分', sp: '', dot: '。', noAudio: '此瀏覽器不支援 Web Audio。', play: '播放', stop: '停止', stopped: '已停止。', playing: '正在播放。', silent: '在 iPhone 上若聽不到聲音，請關閉靜音模式。', pink: '粉紅噪音', white: '白噪音', nPlay: '正在播放{kind}', nLeft: '，{n} 分鐘後停止', timerDone: '定時結束。', tooQuiet: '聲音太小', cursor: '游標 {hz} Hz，{db} dB', noMic: '此瀏覽器無法使用麥克風。請透過 https 使用 Safari 或 Chrome。', asking: '正在要求麥克風權限…', listening: '正在分析。解析度為每個頻點 {r} Hz。', blocked: '麥克風存取被封鎖。請在瀏覽器設定中允許本網站使用麥克風，然後再點一次「開始」。', openErr: '無法開啟麥克風（{e}）。', freeze: '凍結', unfreeze: '取消凍結', start: '開始分析', micOff: '已停止，麥克風已關閉。' }
  };
  function t(key, vars) {
    var lang = (typeof document !== 'undefined' && document.documentElement.lang) || 'en';
    var tab = STR[lang] || STR[lang.split('-')[0]] || STR.en, s = tab[key] != null ? tab[key] : STR.en[key];
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }

  var api = { t: t, STR: STR, FMIN: FMIN, FMAX: FMAX, clampHz: clampHz, posToHz: posToHz, hzToPos: hzToPos, stepSemitones: stepSemitones, dbToGain: dbToGain, roundHz: roundHz, noteFromFreq: noteFromFreq, noise: noise, hzToX: hzToX, xToHz: xToHz, findPeak: findPeak };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sine = api;
})(this);
