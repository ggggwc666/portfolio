/* ==========================================================================
   DOODLE MAYHEM — game logic, raycasting renderer and juice
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- helpers */
  const $ = function (id) { return document.getElementById(id); };
  const TAU = Math.PI * 2;
  const clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  const lerp = function (a, b, t) { return a + (b - a) * t; };
  const rand = function (a, b) { return a + Math.random() * (b - a); };
  const pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  const fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  const pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };
  const dist2D = function (ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); };
  const wrapAngle = function (a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  };
  const backOut = function (t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const p = t - 1;
    return 1 + c3 * p * p * p + c1 * p * p;
  };
  const smoothstep = function (t) { return t * t * (3 - 2 * t); };
  const formatTime = function (s) {
    const total = Math.max(0, Math.floor(s));
    return Math.floor(total / 60) + ':' + pad2(total % 60);
  };
  const setText = function (el, value) {
    if (el && el.__doodleText !== value) {
      el.__doodleText = value;
      el.textContent = value;
    }
  };
  const popClass = function (el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  };

  /* --------------------------------------------------------------- constants */
  const FIRE_INTERVAL = 0.155;
  const RELOAD_TIME = 1.05;
  const MAG_SIZE = 12;
  const BASE_PLANE = 0.78;
  const AIM_PLANE = 0.52;
  const EYE_Z = 0.6;
  const WALL_HEIGHT = 1.25;
  const PLAYER_RADIUS = 0.27;
  const MAX_HP = 100;
  const COMBO_WINDOW = 3.2;
  const CRIT_ZONE = 0.68;
  const MUZZLE_TIME = 0.075;
  const HIT_MARK_TIME = 0.22;
  const MAX_PIXELS = 1600;
  const MAX_PARTICLES = 300;
  const SAVE_KEY = 'doodleMayhemSaveV1';
  const SOUND_KEY = 'doodleMayhemSoundV1';

  const MAP_ROWS = [
    '11111111111111111111111111',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '10022200000000000003330001',
    '10022200000000000003330001',
    '10022200000000000003330001',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '10005500000444400006600001',
    '10005500000400400006600001',
    '10005500000400400006600001',
    '10005500000000000006600001',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '10006600000000000002200001',
    '10006600000000000002200001',
    '10006600000000000002200001',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '10330000000000000000004401',
    '10330000000000000000004401',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '10000000000000000000000001',
    '11111111111111111111111111'
  ];
  const MAP = MAP_ROWS.map(function (row) { return Array.from(row, function (ch) { return ch.charCodeAt(0) - 48; }); });
  const MW = MAP[0].length;
  const MH = MAP.length;

  const WAVE_DEFS = [
    {
      name: '热身派对', sub: '先活动活动枪管，瞄准脑袋上方更容易打出暴击！', startCount: 3, maxAlive: 4,
      enemies: ['puff', 'puff', 'puff', 'puff', 'puff']
    },
    {
      name: '酸酸甜甜', sub: '柠檬仔跑得飞快，别让它贴到脸前！', startCount: 4, maxAlive: 5,
      enemies: ['puff', 'puff', 'puff', 'zippy', 'zippy', 'zippy', 'zippy']
    },
    {
      name: '胖胖登场', sub: '蓝墩墩皮糙肉厚，照着脑门打暴击最省子弹！', startCount: 4, maxAlive: 6,
      enemies: ['puff', 'puff', 'puff', 'puff', 'zippy', 'zippy', 'zippy', 'chonk', 'chonk']
    },
    {
      name: '泡泡横飞', sub: '小心青柠炮手吐出的粘液弹，优先解决后排！', startCount: 4, maxAlive: 6,
      enemies: ['puff', 'puff', 'puff', 'puff', 'zippy', 'zippy', 'zippy', 'chonk', 'lobber', 'lobber', 'lobber']
    },
    {
      name: '全面暴走', sub: '所有捣蛋怪一拥而上——稳住，我们能赢！', startCount: 5, maxAlive: 8,
      enemies: ['puff', 'puff', 'puff', 'puff', 'puff', 'zippy', 'zippy', 'zippy', 'zippy', 'zippy', 'chonk', 'chonk', 'lobber', 'lobber', 'lobber']
    },
    {
      name: '紫皮大王', sub: '最终决战！把紫皮大王打回原形！', startCount: 2, maxAlive: 6,
      enemies: ['boss', 'puff', 'puff', 'puff', 'puff', 'zippy', 'zippy', 'lobber', 'chonk']
    }
  ];
  const WAVE_COUNT = WAVE_DEFS.length;

  const ENEMY_DEFS = {
    puff: {
      name: '粉团子', en: 'PUFF', hp: 2, speed: 1.58, radius: 0.30, hitRadius: 0.38,
      height: 1.0, spriteH: 1.14, damage: 8, attackReach: 0.08, attackInterval: 0.95,
      score: 100, colors: ['#ff9bd0', '#ff62a5', '#e83b8c', '#ffd1ea', '#ffffff'],
      guide: '软乎乎但很粘人，会蹦跶着贴脸撞击。', level: '新手礼包'
    },
    zippy: {
      name: '柠檬仔', en: 'ZIPPY', hp: 1, speed: 2.58, radius: 0.26, hitRadius: 0.32,
      height: 0.98, spriteH: 1.12, damage: 6, attackReach: 0.08, attackInterval: 0.8,
      score: 150, colors: ['#fff28c', '#ffd84a', '#f3a924', '#9aec63', '#ffffff'],
      guide: '蛇形走位速度极快，一枪就能把它打回原形。', level: '一枪一个'
    },
    chonk: {
      name: '蓝墩墩', en: 'CHONK', hp: 5, speed: 1.06, radius: 0.40, hitRadius: 0.47,
      height: 1.25, spriteH: 1.52, damage: 16, attackReach: 0.1, attackInterval: 1.2,
      score: 250, colors: ['#b6ddff', '#6096f5', '#3e60d4', '#ffd84a', '#ffffff'],
      guide: '皮糙肉厚的大块头，瞄准头顶打暴击更省子弹。', level: '厚实沙包'
    },
    lobber: {
      name: '青柠炮手', en: 'LOBBER', hp: 3, speed: 1.28, radius: 0.32, hitRadius: 0.38,
      height: 1.06, spriteH: 1.26, damage: 8, attackReach: 0.06, attackInterval: 0.95,
      score: 200, ranged: true, minRange: 2.6, maxRange: 8.5, fireInterval: 2.15,
      projectileSpeed: 3.7, projectileDamage: 10,
      colors: ['#d1fa9d', '#8ee35c', '#3eb34b', '#f5d15e', '#b48cff', '#ffffff'],
      guide: '躲在后排吐粘液弹，优先解决它准没错。', level: '远程炮台'
    },
    boss: {
      name: '紫皮大王', en: 'JELLY KING', hp: 42, speed: 0.97, radius: 0.42, hitRadius: 0.68,
      height: 2.36, spriteH: 2.72, damage: 20, attackReach: 0.14, attackInterval: 1.15,
      score: 2000, ranged: true, minRange: 1.0, maxRange: 12, fireInterval: 3.1,
      projectileSpeed: 3.35, projectileDamage: 12, boss: true,
      colors: ['#dcb8ff', '#a36cf8', '#6a38cf', '#ffd84f', '#ff6dae', '#5fe5ff', '#ffffff'],
      guide: '会扇形喷射紫紫粘液弹，血量见底还会召唤帮手！', level: '压轴大魔王'
    }
  };
  const GUIDE_ORDER = ['puff', 'zippy', 'chonk', 'lobber', 'boss'];

  /* ---------------------------------------------------------------- app state */
  let app = null;
  let canvas = null;
  let ctx = null;
  let ui = {};
  let audio = null;
  let ART = null;
  let assets = null;
  let state = 'menu';
  let lastFrame = 0;
  let realTime = 0;
  let isCoarse = false;
  let debugMode = false;
  let debugNoSpread = false;
  let debugGod = false;
  let soundOn = true;
  let best = { score: 0, wave: 0 };
  let confettiTimer = 0;
  let clouds = [];
  let hills = [];
  const framePerf = { update: 0, sky: 0, floor: 0, walls: 0, world: 0, weapon: 0, fx: 0, renderTotal: 0, frames: 0 };

  // render target
  let W = 0;
  let H = 0;
  let scaleUI = 1;
  let floorImageData = null;
  let floorPixels = null;
  let zBuffer = new Float32Array(1);
  let renderQuality = 1;
  let qualityTimer = 1.8;
  let qualityCount = 0;
  let qualityTime = 0;

  // camera
  const cam = {
    x: 0, y: 0, yaw: 0, pitch: 0, dirX: 1, dirY: 0, planeX: 0, planeY: 0,
    planeLen: BASE_PLANE, focal: 900, invDet: -1, eyeZ: EYE_Z, horizonY: 0
  };

  // input
  const keys = new Set();
  let mouseDown = false;
  let aiming = false;
  let pointerLocked = false;
  let hadPointerLock = false;
  let everLocked = false;
  let pauseStartedAt = 0;
  let lockHintTimer = 0;

  // player & weapon
  const player = { x: 12.5, y: 22.3, yaw: -Math.PI / 2, pitch: -0.025, velX: 0, velY: 0 };
  let health = MAX_HP;
  let ammo = MAG_SIZE;
  let reloading = false;
  let reloadTimer = 0;
  let fireCooldown = 0;
  let aimingT = 0;
  let bobPhase = 0;
  let bobAmt = 0;
  let stepAccum = 0;
  let stepParity = false;
  let sprinting = false;
  let movingNow = false;
  let invuln = 0;
  let damageFlash = 0;
  let screenFlash = 0;
  let shake = 0;
  let hurtShow = 0;
  let hurtAngle = 0;
  let hitMarker = 0;
  let hitMarkerCrit = false;
  let muzzleFlash = 0;
  let muzzleSeed = 0;
  let gunKick = 0;
  let spreadBloom = 0;

  // scoring
  let score = 0;
  let shownScore = 0;
  let kills = 0;
  let shotsFired = 0;
  let shotsHit = 0;
  let comboCount = 0;
  let comboMultiplier = 1;
  let comboTimer = 0;
  let comboMax = 0;
  let elapsedRun = 0;
  let lastKillPos = null;

  // waves
  let waveIndex = 0;
  let waveQueue = [];
  let waveState = 'idle';
  let waveSpawnTimer = 0;
  let waveInterTimer = 0;
  let victoryDelay = 0;
  let bannerTimer = 0;
  let toastTimer = 0;
  let pickupToastTimer = 0;
  let bossEnemy = null;

  // world contents
  let enemies = [];
  let projectiles = [];
  let pickups = [];
  let particles = [];
  let comicTexts = [];
  let tracers = [];
  let screenParticles = [];
  let nextEnemyId = 1;
  let flowDist = new Int16Array(MW * MH);
  let flowQueue = new Int16Array(MW * MH);
  let flowTimer = 0;

  // hud caches
  let lastPips = -1;
  let lastReloadTip = '';
  let lastWaveDotKey = '';
  let lastBossVisible = false;

  /* ==========================================================================
     BOOT
     ========================================================================== */
  function collectUI() {
    app = $('app');
    canvas = $('scene');
    ui = {
      hud: $('hud'),
      damage: $('damage-vignette'),
      lowHealth: $('low-health'),
      comicFlash: $('comic-flash'),
      waveNumber: $('wave-number'),
      waveName: $('wave-name'),
      waveDots: $('wave-dots'),
      enemyCount: $('enemy-count'),
      score: $('score'),
      scoreBlock: $('score').closest('.score-block'),
      kills: $('kills'),
      comboBadge: $('combo-badge'),
      comboX: $('combo-x'),
      comboFill: $('combo-fill'),
      bossBar: $('boss-bar'),
      bossFill: $('boss-fill'),
      bossPhase: $('boss-phase'),
      waveBanner: $('wave-banner'),
      bannerKicker: $('banner-kicker'),
      bannerTitle: $('banner-title'),
      bannerSub: $('banner-sub'),
      miniToast: $('mini-toast'),
      pickupToast: $('pickup-toast'),
      healthCard: $('health-num').closest('.health-card'),
      healthNum: $('health-num'),
      healthFill: $('health-fill'),
      ammoCard: $('ammo-num').closest('.ammo-card'),
      ammoNum: $('ammo-num'),
      ammoPips: $('ammo-pips'),
      reloadFill: $('reload-fill'),
      reloadTip: $('reload-tip'),
      btnSoundHud: $('btn-sound-hud'),
      btnPauseHud: $('btn-pause-hud'),
      menu: $('menu'),
      howto: $('howto'),
      pause: $('pause'),
      result: $('result'),
      resultCard: $('result-card'),
      resultKicker: $('result-kicker'),
      resultTitle: $('result-title'),
      resultSub: $('result-sub'),
      resultScore: $('result-score'),
      newRecord: $('new-record'),
      resultKills: $('result-kills'),
      resultCombo: $('result-combo'),
      resultAcc: $('result-acc'),
      resultTime: $('result-time'),
      resultBest: $('result-best'),
      pauseScore: $('pause-score'),
      pauseWave: $('pause-wave'),
      pauseKills: $('pause-kills'),
      bestScore: $('best-score'),
      bestWave: $('best-wave'),
      wantedCanvas: $('wanted-canvas'),
      enemyGuide: $('enemy-guide'),
      confetti: $('confetti'),
      fatalError: $('fatal-error'),
      btnStart: $('btn-start'),
      btnHowto: $('btn-howto'),
      btnHowtoX: $('btn-howto-x'),
      btnHowtoClose: $('btn-howto-close'),
      btnSoundMenu: $('btn-sound-menu'),
      btnSoundPause: $('btn-sound-pause'),
      btnResume: $('btn-resume'),
      btnRestartPause: $('btn-restart-pause'),
      btnMenuPause: $('btn-menu-pause'),
      btnAgain: $('btn-again'),
      btnMenuResult: $('btn-menu-result'),
      soundIcons: [$('sound-icon-menu'), $('sound-icon-hud'), $('sound-icon-pause')],
      soundBtns: [$('btn-sound-menu'), $('btn-sound-hud'), $('btn-sound-pause')]
    };
  }

  function showFatal(message) {
    if (!ui.fatalError) return;
    ui.fatalError.textContent = message;
    ui.fatalError.classList.remove('hidden');
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        best.score = Math.max(0, Number(parsed.score) || 0);
        best.wave = clamp(Number(parsed.wave) || 0, 0, WAVE_COUNT);
      }
    } catch (err) { /* storage can be disabled on file:// */ }
    try {
      const s = localStorage.getItem(SOUND_KEY);
      if (s === '0') soundOn = false;
    } catch (err) { /* ignore */ }
  }

  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(best)); } catch (err) { /* ignore */ }
  }

  function writeSoundPref() {
    try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (err) { /* ignore */ }
  }

  function updateBestDom() {
    setText(ui.bestScore, fmt(best.score));
    setText(ui.bestWave, best.wave > 0 ? best.wave + ' / ' + WAVE_COUNT : '—');
  }

  function updateSoundUI() {
    const href = soundOn ? '#ico-sound' : '#ico-mute';
    for (const el of ui.soundIcons) {
      if (el) el.setAttribute('href', href);
    }
    for (const btn of ui.soundBtns) {
      if (!btn) continue;
      btn.classList.toggle('muted', !soundOn);
      btn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      btn.title = soundOn ? '音效：开' : '音效：关';
    }
  }

  function toggleSound() {
    soundOn = !soundOn;
    if (soundOn) audio.init();
    audio.setEnabled(soundOn);
    writeSoundPref();
    updateSoundUI();
    if (soundOn) audio.uiClick();
  }

  function blurActive() {
    const el = document.activeElement;
    if (el && el !== document.body && typeof el.blur === 'function') el.blur();
  }

  /* ==========================================================================
     CANVAS RESIZE + ASSET BOOTSTRAP
     ========================================================================== */
  function resize() {
    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 720);
    const dpr = window.devicePixelRatio || 1;
    let scale = Math.min(dpr, 1.5) * renderQuality;
    if (vw * scale > MAX_PIXELS) scale = MAX_PIXELS / vw;
    W = Math.max(320, Math.round(vw * scale));
    H = Math.max(240, Math.round(vh * scale));
    canvas.width = W;
    canvas.height = H;
    scaleUI = Math.max(0.55, H / 900);
    zBuffer = new Float32Array(Math.ceil(W / 2) + 1);
    floorImageData = ctx.createImageData(W, H);
    floorPixels = new Uint32Array(floorImageData.data.buffer);
    ctx.imageSmoothingEnabled = true;
  }

  function seededRandom(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCloudSprite(seed) {
    const c = ART.makeCanvas(320, 160);
    const x = c.getContext('2d');
    x.lineJoin = 'round';
    const blobs = [
      [112, 92, 48, 30], [180, 80, 60, 38], [236, 98, 42, 27],
      [72, 110, 38, 22], [150, 110, 86, 27], [268, 112, 26, 17], [40, 118, 22, 13]
    ];
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      x.beginPath();
      x.ellipse(b[0], b[1] - 3, b[2], b[3], 0, 0, TAU);
      x.fillStyle = 'rgba(255,255,255,.72)';
      x.fill();
      x.strokeStyle = 'rgba(91,143,194,.34)';
      x.lineWidth = 5;
      x.stroke();
    }
    // Re-fill the puffs so outlines read as one bouncy cloud.
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const g = x.createLinearGradient(0, b[1] - b[3], 0, b[1] + b[3]);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.7, '#f7fcff');
      g.addColorStop(1, '#d8efff');
      x.beginPath();
      x.ellipse(b[0], b[1], b[2] - 2.5, b[3] - 2.5, 0, 0, TAU);
      x.fillStyle = g;
      x.fill();
    }
    // A couple of soft blue cheeks on the underside.
    x.fillStyle = 'rgba(164,213,244,.34)';
    x.beginPath();
    x.ellipse(150, 126, 70, 9, 0, 0, TAU);
    x.fill();
    if (seed % 2 === 0) {
      x.strokeStyle = 'rgba(120,173,217,.38)';
      x.lineWidth = 4;
      x.lineCap = 'round';
      x.beginPath();
      x.arc(164, 92, 22, Math.PI * 0.18, Math.PI * 0.82);
      x.stroke();
    }
    return c;
  }

  function buildAtmosphere() {
    const imgs = [makeCloudSprite(1), makeCloudSprite(2), makeCloudSprite(3)];
    clouds = [
      { az: -Math.PI / 2 - 1.32, el: 0.45, s: 0.88, img: imgs[0] },
      { az: -Math.PI / 2 - 0.52, el: 0.32, s: 0.66, img: imgs[1] },
      { az: -Math.PI / 2 - 0.04, el: 0.47, s: 0.82, img: imgs[2] },
      { az: -Math.PI / 2 + 0.62, el: 0.36, s: 1.05, img: imgs[0] },
      { az: -Math.PI / 2 + 1.38, el: 0.48, s: 0.78, img: imgs[1] },
      { az: -Math.PI / 2 + 2.05, el: 0.3, s: 0.92, img: imgs[2] },
      { az: 0.05, el: 0.43, s: 1.08, img: imgs[1] },
      { az: 1.08, el: 0.31, s: 0.8, img: imgs[0] },
      { az: 2.16, el: 0.48, s: 1.0, img: imgs[2] },
      { az: 3.0, el: 0.36, s: 0.86, img: imgs[1] },
      { az: -2.9, el: 0.41, s: 0.92, img: imgs[0] },
      { az: -2.0, el: 0.3, s: 0.78, img: imgs[2] }
    ];
    hills = [
      { az: -Math.PI / 2 - 1.35, r: 1.2, h: 0.105, top: '#c2f3dc', bot: '#89dcb9' },
      { az: -Math.PI / 2 - 0.62, r: 0.85, h: 0.085, top: '#a7ebce', bot: '#72d4b0' },
      { az: -Math.PI / 2 + 0.2, r: 1.25, h: 0.12, top: '#c6f5df', bot: '#8adfbb' },
      { az: -Math.PI / 2 + 1.0, r: 0.95, h: 0.09, top: '#b0eed3', bot: '#78d8b4' },
      { az: -Math.PI / 2 + 1.85, r: 1.15, h: 0.105, top: '#c2f3dc', bot: '#89dcb9' },
      { az: 0.25, r: 1.05, h: 0.1, top: '#b9f0d7', bot: '#80dcb8' },
      { az: 1.6, r: 1.2, h: 0.115, top: '#c6f5df', bot: '#8adfbb' },
      { az: 2.75, r: 0.9, h: 0.09, top: '#a7ebce', bot: '#72d4b0' },
      { az: -2.85, r: 1.1, h: 0.1, top: '#c0f2db', bot: '#84ddb8' },
      { az: -1.95, r: 0.95, h: 0.085, top: '#b0eed3', bot: '#78d8b4' }
    ];
  }

  function buildHudFurniture() {
    for (let i = 0; i < MAG_SIZE; i++) {
      const pip = document.createElement('i');
      pip.className = 'ammo-pip';
      ui.ammoPips.appendChild(pip);
    }
    for (let i = 0; i < WAVE_COUNT; i++) {
      const dot = document.createElement('span');
      dot.className = 'wave-dot';
      ui.waveDots.appendChild(dot);
    }
  }

  function buildEnemyGuide() {
    ui.enemyGuide.innerHTML = '';
    for (const type of GUIDE_ORDER) {
      const def = ENEMY_DEFS[type];
      const card = document.createElement('div');
      card.className = 'enemy-tile' + (def.boss ? ' boss-tile' : '');
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = true;
      const frame = assets.enemies[type].frames[0];
      x.drawImage(frame, 8, 8, 144, 144);
      card.appendChild(c);
      const en = document.createElement('span');
      en.className = 'enemy-en';
      en.textContent = def.en;
      const name = document.createElement('b');
      name.textContent = def.name;
      const desc = document.createElement('p');
      desc.textContent = def.guide;
      const lvl = document.createElement('span');
      lvl.className = 'enemy-level';
      lvl.textContent = def.level;
      card.append(en, name, desc, lvl);
      ui.enemyGuide.appendChild(card);
    }
  }

  /* ==========================================================================
     WORLD QUERIES
     ========================================================================== */
  function circleHitsWall(x, y, r) {
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minY = Math.floor(y - r);
    const maxY = Math.floor(y + r);
    for (let cy = minY; cy <= maxY; cy++) {
      if (cy < 0 || cy >= MH) return true;
      for (let cx = minX; cx <= maxX; cx++) {
        if (cx < 0 || cx >= MW) return true;
        if (MAP[cy][cx] !== 0) {
          const nx = clamp(x, cx, cx + 1);
          const ny = clamp(y, cy, cy + 1);
          const dx = x - nx;
          const dy = y - ny;
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
    }
    return false;
  }

  function moveCircle(ent, radius, dx, dy) {
    let movedX = false;
    let movedY = false;
    if (dx !== 0 && !circleHitsWall(ent.x + dx, ent.y, radius)) {
      ent.x += dx;
      movedX = true;
    }
    if (dy !== 0 && !circleHitsWall(ent.x, ent.y + dy, radius)) {
      ent.y += dy;
      movedY = true;
    }
    return { movedX: movedX, movedY: movedY };
  }

  function castWallDistance(x, y, dx, dy, maxDist) {
    const limit = maxDist == null ? 48 : maxDist;
    let mapX = Math.floor(x);
    let mapY = Math.floor(y);
    if (mapX < 0 || mapY < 0 || mapX >= MW || mapY >= MH) return 0;
    const deltaX = dx === 0 ? 1e30 : Math.abs(1 / dx);
    const deltaY = dy === 0 ? 1e30 : Math.abs(1 / dy);
    let stepX;
    let stepY;
    let sideDistX;
    let sideDistY;
    if (dx < 0) {
      stepX = -1;
      sideDistX = (x - mapX) * deltaX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1 - x) * deltaX;
    }
    if (dy < 0) {
      stepY = -1;
      sideDistY = (y - mapY) * deltaY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1 - y) * deltaY;
    }
    for (let i = 0; i < 160; i++) {
      let dist;
      if (sideDistX < sideDistY) {
        dist = sideDistX;
        sideDistX += deltaX;
        mapX += stepX;
      } else {
        dist = sideDistY;
        sideDistY += deltaY;
        mapY += stepY;
      }
      if (dist > limit) return limit;
      if (mapX < 0 || mapY < 0 || mapX >= MW || mapY >= MH) return dist;
      if (MAP[mapY][mapX] !== 0) return dist;
    }
    return limit;
  }

  function lineOfSight(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy);
    if (d < 0.05) return true;
    const wallD = castWallDistance(x0, y0, dx / d, dy / d, d + 0.2);
    return wallD >= d - 0.02;
  }

  function computeFlowField() {
    flowDist.fill(9999);
    let startX = Math.floor(player.x);
    let startY = Math.floor(player.y);
    if (startX < 0 || startY < 0 || startX >= MW || startY >= MH || MAP[startY][startX] !== 0) {
      // Fallback: closest floor cell (should rarely be needed).
      let found = null;
      for (let r = 1; r <= 3 && !found; r++) {
        for (let oy = -r; oy <= r && !found; oy++) {
          for (let ox = -r; ox <= r && !found; ox++) {
            const nx = startX + ox;
            const ny = startY + oy;
            if (nx >= 0 && ny >= 0 && nx < MW && ny < MH && MAP[ny][nx] === 0) found = [nx, ny];
          }
        }
      }
      if (!found) return;
      startX = found[0];
      startY = found[1];
    }
    let head = 0;
    let tail = 0;
    const startIdx = startY * MW + startX;
    flowDist[startIdx] = 0;
    flowQueue[tail++] = startIdx;
    while (head < tail) {
      const cur = flowQueue[head++];
      const cx = cur % MW;
      const cy = (cur / MW) | 0;
      const nextD = flowDist[cur] + 1;
      if (cx + 1 < MW && MAP[cy][cx + 1] === 0 && flowDist[cur + 1] > nextD) {
        flowDist[cur + 1] = nextD;
        flowQueue[tail++] = cur + 1;
      }
      if (cx - 1 >= 0 && MAP[cy][cx - 1] === 0 && flowDist[cur - 1] > nextD) {
        flowDist[cur - 1] = nextD;
        flowQueue[tail++] = cur - 1;
      }
      if (cy + 1 < MH && MAP[cy + 1][cx] === 0 && flowDist[cur + MW] > nextD) {
        flowDist[cur + MW] = nextD;
        flowQueue[tail++] = cur + MW;
      }
      if (cy - 1 >= 0 && MAP[cy - 1][cx] === 0 && flowDist[cur - MW] > nextD) {
        flowDist[cur - MW] = nextD;
        flowQueue[tail++] = cur - MW;
      }
    }
  }

  function flowDir(e) {
    const cx = Math.floor(e.x);
    const cy = Math.floor(e.y);
    if (cx < 0 || cy < 0 || cx >= MW || cy >= MH) {
      return [player.x - e.x, player.y - e.y];
    }
    const curD = flowDist[cy * MW + cx];
    if (curD >= 9000 || curD === 0) {
      return [player.x - e.x, player.y - e.y];
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let bestD = curD;
    let bx = -1;
    let by = -1;
    for (const d of dirs) {
      const nx = cx + d[0];
      const ny = cy + d[1];
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      if (MAP[ny][nx] !== 0) continue;
      if (d[0] !== 0 && d[1] !== 0) {
        if (MAP[cy][nx] !== 0 || MAP[ny][cx] !== 0) continue;
      }
      const nd = flowDist[ny * MW + nx];
      if (nd < bestD) {
        bestD = nd;
        bx = nx;
        by = ny;
      }
    }
    if (bx < 0) return [player.x - e.x, player.y - e.y];
    const tx = bx + 0.5;
    const ty = by + 0.5;
    const dx = tx - e.x;
    const dy = ty - e.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.035) return [player.x - e.x, player.y - e.y];
    return [dx / len, dy / len];
  }

  /* ==========================================================================
     CAMERA & PROJECTION
     ========================================================================== */
  function setCamera(x, y, yaw, pitch, planeLen, eyeZ, bobShift) {
    cam.x = x;
    cam.y = y;
    cam.yaw = yaw;
    cam.pitch = pitch;
    cam.planeLen = planeLen;
    cam.eyeZ = eyeZ;
    cam.dirX = Math.cos(yaw);
    cam.dirY = Math.sin(yaw);
    cam.planeX = -cam.dirY * planeLen;
    cam.planeY = cam.dirX * planeLen;
    cam.focal = W / (2 * planeLen);
    cam.invDet = 1 / (cam.planeX * cam.dirY - cam.dirX * cam.planeY);
    cam.horizonY = H * 0.5 + Math.tan(pitch) * cam.focal + (bobShift || 0);
    return cam;
  }

  function projectPoint(x, y, z) {
    const relX = x - cam.x;
    const relY = y - cam.y;
    const tx = cam.invDet * (cam.dirY * relX - cam.dirX * relY);
    const ty = cam.invDet * (-cam.planeY * relX + cam.planeX * relY);
    if (ty <= 0.08) return null;
    return {
      x: W * 0.5 * (1 + tx / ty),
      y: cam.horizonY + (cam.eyeZ - z) * cam.focal / ty,
      ty: ty,
      tx: tx,
      scale: cam.focal / ty
    };
  }

  /* ==========================================================================
     3D SCENE RENDERING
     ========================================================================== */
  function ellPath(x, cx, cy, rx, ry, rot) {
    x.beginPath();
    x.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
  }

  function rr(ctx2, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx2.beginPath();
    ctx2.moveTo(x + rad, y);
    ctx2.arcTo(x + w, y, x + w, y + h, rad);
    ctx2.arcTo(x + w, y + h, x, y + h, rad);
    ctx2.arcTo(x, y + h, x, y, rad);
    ctx2.arcTo(x, y, x + w, y, rad);
    ctx2.closePath();
  }

  function drawSun(sx, sy, r, time) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.055);
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 6);
      const longRay = i % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(r * 1.28, 0);
      ctx.lineTo(r * (longRay ? 1.88 : 1.68), 0);
      ctx.strokeStyle = 'rgba(43,33,72,.32)';
      ctx.lineWidth = r * 0.34;
      ctx.stroke();
      ctx.strokeStyle = longRay ? '#ffd648' : '#ffe784';
      ctx.lineWidth = r * 0.22;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    const g = ctx.createRadialGradient(sx - r * 0.32, sy - r * 0.34, r * 0.08, sx, sy, r * 1.05);
    g.addColorStop(0, '#fffab5');
    g.addColorStop(0.55, '#ffe25e');
    g.addColorStop(1, '#ffc13e');
    ellPath(ctx, sx, sy, r, r, 0);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,33,72,.5)';
    ctx.lineWidth = Math.max(3, r * 0.085);
    ctx.stroke();
    // Gloss and a sleepy, happy face.
    ellPath(ctx, sx - r * 0.32, sy - r * 0.36, r * 0.25, r * 0.15, -0.6);
    ctx.fillStyle = 'rgba(255,255,255,.58)';
    ctx.fill();
    ellPath(ctx, sx - r * 0.47, sy + r * 0.2, r * 0.15, r * 0.09, 0);
    ctx.fillStyle = 'rgba(255,109,128,.34)';
    ctx.fill();
    ellPath(ctx, sx + r * 0.47, sy + r * 0.2, r * 0.15, r * 0.09, 0);
    ctx.fill();
    ctx.strokeStyle = '#8c5725';
    ctx.lineWidth = Math.max(2.2, r * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(sx - r * 0.28, sy + r * 0.02, r * 0.16, Math.PI * 0.14, Math.PI * 0.86);
    ctx.arc(sx + r * 0.28, sy + r * 0.02, r * 0.16, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy + r * 0.22, r * 0.22, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }

  function drawSky(time) {
    const hy = cam.horizonY;
    const focal = cam.focal;
    const grad = ctx.createLinearGradient(0, hy - H * 0.96, 0, hy + H * 0.04);
    grad.addColorStop(0, '#3fb4f4');
    grad.addColorStop(0.48, '#7ed9ff');
    grad.addColorStop(0.86, '#c6f2ff');
    grad.addColorStop(1, '#e8fbff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Sun.
    const sunRel = wrapAngle(-Math.PI / 2 + 0.44 - cam.yaw);
    if (Math.abs(sunRel) < 1.15) {
      const sx = W * 0.5 + Math.tan(sunRel) * focal;
      const sy = hy - Math.tan(0.31) * focal;
      if (sx > -200 && sx < W + 200 && sy > -240 && sy < H + 240) {
        drawSun(sx, sy, focal * 0.085, time);
      }
    }

    // Clouds.
    for (const cloud of clouds) {
      const rel = wrapAngle(cloud.az + time * 0.003 - cam.yaw);
      if (Math.abs(rel) > 1.12) continue;
      const sx = W * 0.5 + Math.tan(rel) * focal;
      const sy = hy - cloud.el * focal;
      const cw = 320 * cloud.s * (focal / 960) * 0.9;
      const ch = cw * 0.5;
      if (sx + cw * 0.5 < -40 || sx - cw * 0.5 > W + 40) continue;
      ctx.drawImage(cloud.img, sx - cw * 0.5, sy - ch * 0.56, cw, ch);
    }

    // Rolling pastel hills, mostly tucked behind the horizon and the arena.
    for (const hill of hills) {
      const rel = wrapAngle(hill.az - cam.yaw);
      if (Math.abs(rel) > 1.15) continue;
      const hx = W * 0.5 + Math.tan(rel) * focal;
      const rx = hill.r * 0.25 * focal;
      const ry = hill.h * focal * 1.35 * hill.r;
      const hyCenter = hy + ry * 0.4;
      if (hx + rx < -20 || hx - rx > W + 20) continue;
      const hg = ctx.createLinearGradient(0, hyCenter - ry, 0, hyCenter + ry);
      hg.addColorStop(0, hill.top);
      hg.addColorStop(1, hill.bot);
      ellPath(ctx, hx, hyCenter, rx, ry, 0);
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,102,118,.25)';
      ctx.lineWidth = Math.max(3, 4.2 * scaleUI);
      ctx.stroke();
      // A sunlit shoulder for volume.
      ctx.save();
      ellPath(ctx, hx, hyCenter, rx, ry, 0);
      ctx.clip();
      ellPath(ctx, hx - rx * 0.26, hyCenter - ry * 0.4, rx * 0.56, ry * 0.48, -0.15);
      ctx.fillStyle = 'rgba(255,255,255,.2)';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFloor() {
    const hy = cam.horizonY;
    const focal = cam.focal;
    const startY = Math.max(0, Math.floor(hy + 1));
    if (startY >= H) return;
    const tileA = assets.floors[0];
    const tileB = assets.floors[1];
    const tSize = tileA.size;
    const dataA = tileA.data;
    const dataB = tileB.data;
    const out = floorPixels;
    const invW = 1 / W;
    for (let y = startY; y < H; y += 2) {
      const denom = y + 0.5 - hy;
      if (denom <= 0.02) continue;
      const rowDist = cam.eyeZ * focal / denom;
      const rowBase = y * W;
      const rowDistX = rowDist * cam.planeX;
      const rowDistY = rowDist * cam.planeY;
      let wx = cam.x + rowDist * cam.dirX - rowDistX;
      let wy = cam.y + rowDist * cam.dirY - rowDistY;
      const stepX = 2 * rowDistX * invW;
      const stepY = 2 * rowDistY * invW;
      wx += stepX * 0.5;
      wy += stepY * 0.5;
      for (let x = 0; x < W; x += 2) {
        const tx = Math.floor(wx);
        const ty = Math.floor(wy);
        const fx = wx - tx;
        const fy = wy - ty;
        const src = (((tx + ty) & 1) === 0) ? dataA : dataB;
        const sx = (fx * tSize) | 0;
        const sy = (fy * tSize) | 0;
        const col = src[sy * tSize + sx];
        out[rowBase + x] = col;
        if (x + 1 < W) out[rowBase + x + 1] = col;
        wx += stepX;
        wy += stepY;
      }
      if (y + 1 < H) out.copyWithin(rowBase + W, rowBase, rowBase + W);
    }
    ctx.putImageData(floorImageData, 0, 0, 0, startY, W, H - startY);

    // A gentle aerial haze near the horizon.
    const hazeH = Math.min(H - startY, Math.max(40, H * 0.15));
    if (hazeH > 0) {
      const hz = ctx.createLinearGradient(0, hy, 0, hy + hazeH);
      hz.addColorStop(0, 'rgba(216,245,255,.8)');
      hz.addColorStop(0.3, 'rgba(216,245,255,.36)');
      hz.addColorStop(1, 'rgba(216,245,255,0)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, startY, W, hazeH);
    }
  }

  function drawWalls() {
    const dirX = cam.dirX;
    const dirY = cam.dirY;
    const planeX = cam.planeX;
    const planeY = cam.planeY;
    const focal = cam.focal;
    const hy = cam.horizonY;
    const textures = assets.walls;
    for (let x = 0; x < W; x += 2) {
      const cameraX = (2 * (x + 1)) / W - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;
      let mapX = Math.floor(cam.x);
      let mapY = Math.floor(cam.y);
      const deltaX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
      let stepX;
      let stepY;
      let sideDistX;
      let sideDistY;
      if (rayDirX < 0) {
        stepX = -1;
        sideDistX = (cam.x - mapX) * deltaX;
      } else {
        stepX = 1;
        sideDistX = (mapX + 1 - cam.x) * deltaX;
      }
      if (rayDirY < 0) {
        stepY = -1;
        sideDistY = (cam.y - mapY) * deltaY;
      } else {
        stepY = 1;
        sideDistY = (mapY + 1 - cam.y) * deltaY;
      }
      let hit = 0;
      let side = 0;
      let perp = 0.001;
      for (let step = 0; step < 80; step++) {
        if (sideDistX < sideDistY) {
          perp = sideDistX;
          sideDistX += deltaX;
          mapX += stepX;
          side = 0;
        } else {
          perp = sideDistY;
          sideDistY += deltaY;
          mapY += stepY;
          side = 1;
        }
        if (mapX < 0 || mapY < 0 || mapX >= MW || mapY >= MH) { hit = 1; perp = Math.max(perp, 0.5); break; }
        const cell = MAP[mapY][mapX];
        if (cell !== 0) { hit = cell; break; }
      }
      if (perp < 0.001) perp = 0.001;
      zBuffer[x >> 1] = perp;
      const lineH = focal / perp;
      const top = hy - (WALL_HEIGHT - cam.eyeZ) * lineH;
      const bottom = hy + cam.eyeZ * lineH;
      const tex = textures[hit] || textures[1];
      const texW = tex.width;
      const texH = tex.height;
      let wallX;
      if (side === 0) wallX = cam.y + perp * rayDirY;
      else wallX = cam.x + perp * rayDirX;
      wallX -= Math.floor(wallX);
      if (side === 0 && rayDirX > 0) wallX = 1 - wallX;
      if (side === 1 && rayDirY < 0) wallX = 1 - wallX;
      const texX = clamp(Math.floor(wallX * texW), 0, texW - 1);
      const destH = bottom - top + 1;
      ctx.drawImage(tex, texX, 0, 1, texH, x, top, 2, destH);
      const shade = (side === 1 ? 0.16 : 0) + Math.min(0.24, perp * 0.012);
      if (shade > 0.015) {
        ctx.fillStyle = 'rgba(34,21,68,' + shade.toFixed(3) + ')';
        ctx.fillRect(x, top, 2, destH);
      }
    }
  }

  function blitWithDepth(img, left, top, destW, destH, ty) {
    if (!(destW > 0) || !(destH > 0) || !isFinite(destW) || !isFinite(destH)) return;
    if (left + destW < 0 || left > W || top > H || top + destH < 0) return;
    const x0 = Math.max(0, Math.floor(left / 2) * 2);
    const x1 = Math.min(W, Math.ceil((left + destW) / 2) * 2);
    if (x1 <= x0) return;
    const imgW = img.width;
    const imgH = img.height;
    const inv = imgW / destW;
    for (let x = x0; x < x1; x += 2) {
      const z = zBuffer[x >> 1];
      if (z !== undefined && z < ty - 0.03) continue;
      let srcX = (x - left) * inv;
      let srcW = 2 * inv;
      if (srcX < 0) {
        srcW += srcX;
        srcX = 0;
      }
      if (srcX + srcW > imgW) srcW = imgW - srcX;
      if (srcW <= 0) continue;
      ctx.drawImage(img, srcX, 0, srcW, imgH, x, top, 2, destH);
    }
  }

  function drawBillboardAt(img, wx, wy, baseZ, worldH, extraScale) {
    const p = projectPoint(wx, wy, baseZ);
    if (!p) return null;
    const sc = extraScale == null ? 1 : extraScale;
    const destH = worldH * p.scale * sc;
    const destW = destH * (img.width / img.height);
    blitWithDepth(img, p.x - destW / 2, p.y - destH, destW, destH, p.ty);
    return { p: p, w: destW, h: destH, top: p.y - destH };
  }

  function drawWorld(now) {
    const items = [];
    for (const e of enemies) {
      const dx = e.x - cam.x;
      const dy = e.y - cam.y;
      const forward = dx * cam.dirX + dy * cam.dirY;
      if (forward > 0.12) items.push({ kind: 'enemy', o: e, d: dx * dx + dy * dy });
    }
    for (const pk of pickups) {
      const dx = pk.x - cam.x;
      const dy = pk.y - cam.y;
      const forward = dx * cam.dirX + dy * cam.dirY;
      if (forward > 0.12) items.push({ kind: 'pickup', o: pk, d: dx * dx + dy * dy });
    }
    for (const pr of projectiles) {
      const dx = pr.x - cam.x;
      const dy = pr.y - cam.y;
      const forward = dx * cam.dirX + dy * cam.dirY;
      if (forward > 0.12) items.push({ kind: 'projectile', o: pr, d: dx * dx + dy * dy });
    }
    items.sort(function (a, b) { return b.d - a.d; });

    for (const item of items) {
      if (item.kind === 'enemy') drawEnemySprite(item.o, now);
      else if (item.kind === 'pickup') drawPickupSprite(item.o, now);
      else drawProjectileSprite(item.o, now);
    }

    drawParticles();
    drawHealthBars();
    drawComicTexts();
  }

  function drawEnemySprite(e, now) {
    const def = ENEMY_DEFS[e.type];
    const sp = assets.enemies[e.type];
    const p = projectPoint(e.x, e.y, 0);
    if (!p) return;
    let frame = 0;
    if (e.spawnT <= 0) {
      const rate = e.type === 'zippy' ? 2.9 : e.type === 'boss' ? 1.45 : e.type === 'chonk' ? 1.3 : e.type === 'lobber' ? 1.6 : 1.85;
      frame = Math.floor(e.anim * rate + e.seed * 2) % 2;
      if (frame < 0) frame = 0;
    }
    const img = e.flash > 0 ? sp.flashFrames[frame] : sp.frames[frame];
    let sc = 1;
    let sx = 1;
    let sy = 1;
    if (e.spawnT > 0) {
      const prog = clamp(1 - e.spawnT / e.spawnDur, 0, 1);
      sc = 0.12 + 0.88 * backOut(prog);
      sy *= 1 + 0.14 * (1 - prog);
      sx *= 1 - 0.08 * (1 - prog);
    }
    if (e.attackAnim > 0) {
      sx *= 1 + 0.09 * e.attackAnim;
      sy *= 1 - 0.08 * e.attackAnim;
    }
    if (e.flash > 0) {
      sx *= 1.06;
      sy *= 0.94;
    }
    if (e.type === 'puff' && e.spawnT <= 0) {
      sy *= 1 + Math.sin(e.anim * 5.2 + e.seed * 3) * 0.018;
    }
    if (e.enraged && e.type === 'boss') {
      sx *= 1 + Math.sin(e.anim * 9) * 0.012;
      sy *= 1 + Math.sin(e.anim * 9 + 1) * 0.012;
    }
    const destH = def.spriteH * p.scale * sc * sy;
    const destW = destH * (img.width / img.height) * sx;
    // When a critter gets right in the player's face, let it turn a little
    // translucent so the player can still read the arena and fight back.
    const faceFade = p.ty < 1.55 ? clamp(0.34 + (p.ty - 0.5) * 0.64, 0.3, 1) : 1;
    if (faceFade < 0.995) {
      ctx.save();
      ctx.globalAlpha = faceFade;
      blitWithDepth(img, p.x - destW / 2, p.y - destH, destW, destH, p.ty);
      ctx.restore();
    } else {
      blitWithDepth(img, p.x - destW / 2, p.y - destH, destW, destH, p.ty);
    }
  }

  function drawPickupSprite(pk, now) {
    const lift = 0.13 + Math.sin(pk.t * 3.1 + pk.seed) * 0.07;
    const blink = pk.life < 4.5 ? 0.4 + 0.6 * Math.abs(Math.sin(pk.t * 10)) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    drawBillboardAt(assets.heart, pk.x, pk.y, lift, 0.62, 1);
    ctx.restore();
  }

  function drawProjectileSprite(pr, now) {
    const img = assets.globs[pr.type] || assets.globs.lime;
    const p = projectPoint(pr.x, pr.y, pr.z);
    if (!p) return;
    const destH = pr.size * p.scale;
    const destW = destH * (img.width / img.height);
    blitWithDepth(img, p.x - destW / 2, p.y - destH / 2, destW, destH, p.ty);
  }

  function drawParticles() {
    for (const p of particles) {
      const proj = projectPoint(p.x, p.y, p.z);
      if (!proj || proj.x < -60 || proj.x > W + 60 || proj.y < -60 || proj.y > H + 60) continue;
      const zIdx = clamp(proj.x >> 1, 0, zBuffer.length - 1);
      if (zBuffer[zIdx] < proj.ty - 0.04) continue;
      const sizePx = Math.max(1.4, p.size * proj.scale);
      if (sizePx > 150) continue;
      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = clamp(p.life / Math.min(0.28, p.maxLife * 0.5), 0, 1);
      if (p.shape === 0) {
        // Paint drop.
        ctx.beginPath();
        ctx.ellipse(0, 0, sizePx, sizePx * 0.86, 0, 0, TAU);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (sizePx > 3.2) {
          ctx.strokeStyle = 'rgba(43,33,72,.48)';
          ctx.lineWidth = Math.max(1, sizePx * 0.16);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.ellipse(-sizePx * 0.28, -sizePx * 0.3, sizePx * 0.26, sizePx * 0.18, -0.5, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,.42)';
        ctx.fill();
      } else if (p.shape === 1) {
        // Confetti rectangle.
        rr(ctx, -sizePx, -sizePx * 0.55, sizePx * 2, sizePx * 1.1, sizePx * 0.25);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,72,.5)';
        ctx.lineWidth = Math.max(1, sizePx * 0.17);
        ctx.stroke();
      } else {
        // Tiny cartoon star.
        ctx.beginPath();
        const outer = sizePx * 1.22;
        const inner = sizePx * 0.46;
        const points = p.spike || 5;
        for (let i = 0; i < points * 2; i++) {
          const rad = i % 2 === 0 ? outer : inner;
          const ang = (i * Math.PI) / points - Math.PI / 2;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,72,.56)';
        ctx.lineWidth = Math.max(1, sizePx * 0.16);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawHealthBars() {
    for (const e of enemies) {
      if (e.type === 'boss' || e.spawnT > 0) continue;
      if (e.barShow <= 0 || e.hp >= e.maxHp) continue;
      const p = projectPoint(e.x, e.y, e.height + 0.12);
      if (!p) continue;
      if (p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > H) continue;
      const zIdx = clamp(p.x >> 1, 0, zBuffer.length - 1);
      if (zBuffer[zIdx] < p.ty - 0.06) continue;
      const bw = clamp(62 * Math.sqrt(scaleUI), 42, 74);
      const bh = 8 * Math.sqrt(scaleUI);
      const bx = p.x - bw / 2;
      const by = p.y - bh - 4 * scaleUI;
      const alpha = clamp(e.barShow / 0.4, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      rr(ctx, bx - 2.5, by - 2.5, bw + 5, bh + 5, 6);
      ctx.fillStyle = 'rgba(43,33,72,.86)';
      ctx.fill();
      rr(ctx, bx, by, bw, bh, 4);
      ctx.fillStyle = '#fff7e7';
      ctx.fill();
      const pct = clamp(e.hp / e.maxHp, 0, 1);
      rr(ctx, bx + 1.5, by + 1.5, Math.max(1, (bw - 3) * pct), bh - 3, 2.5);
      ctx.fillStyle = pct > 0.5 ? '#ff6d9f' : '#ffce4b';
      if (pct <= 0.34) ctx.fillStyle = '#ff9b55';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawComicTexts() {
    for (const c of comicTexts) {
      const p = projectPoint(c.x, c.y, c.z);
      if (!p) continue;
      if (p.x < -180 || p.x > W + 180 || p.y < -100 || p.y > H + 80) continue;
      const zIdx = clamp(p.x >> 1, 0, zBuffer.length - 1);
      if (zBuffer[zIdx] < p.ty - 0.1) continue;
      const age = c.maxLife - c.life;
      const pop = backOut(clamp(age / 0.17, 0, 1));
      const fontPx = clamp(c.size * p.scale * pop, 10, 170);
      const alpha = clamp(c.life / (c.maxLife * 0.3), 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(c.rot || 0);
      ctx.font = '900 ' + fontPx.toFixed(1) + 'px Impact, "Arial Black", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2b2148';
      ctx.lineWidth = Math.max(4, fontPx * 0.22);
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = '#1a1135';
      ctx.fillText(c.text, fontPx * 0.055, fontPx * 0.075);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      ctx.restore();
    }
  }

  /* ==========================================================================
     MENU SCENE + WANTED POSTER
     ========================================================================== */
  const MENU_DEMO = [
    { type: 'chonk', x: 11.27, y: 15.1, phase: 0.7, rate: 1.3 },
    { type: 'puff', x: 12.41, y: 18.0, phase: 0.15, rate: 1.9 },
    { type: 'zippy', x: 13.43, y: 15.7, phase: 1.5, rate: 2.8 }
  ];

  function renderMenu(now) {
    const yaw = -Math.PI / 2 - 0.16 + Math.sin(now * 0.19) * 0.05;
    const pitch = -0.012 + Math.sin(now * 0.16 + 0.7) * 0.012;
    setCamera(12.5, 22.72, yaw, pitch, BASE_PLANE, EYE_Z, Math.sin(now * 0.9) * 1.5 * scaleUI);
    drawSky(now * 0.55);
    drawFloor();
    drawWalls();
    // Friendly critters hanging out in the sunlit lane.
    const order = MENU_DEMO.slice().sort(function (a, b) {
      return dist2D(b.x, b.y, 12.5, 22.72) - dist2D(a.x, a.y, 12.5, 22.72);
    });
    for (const d of order) {
      const sp = assets.enemies[d.type];
      const frame = Math.floor(now * d.rate + d.phase) % 2;
      drawBillboardAt(sp.frames[frame], d.x, d.y, 0, ENEMY_DEFS[d.type].spriteH * 0.97, 1);
    }
    // A couple of drifting sparkle bubbles in the menu clear-space.
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const t = now * 0.25 + i * 1.7;
      const bx = W * 0.58 + Math.sin(t * 0.8 + i) * W * 0.11 + i * W * 0.028;
      const by = H * 0.26 + Math.cos(t * 1.1 + i * 2) * H * 0.11;
      const r = (3.5 + i * 1.3) * scaleUI;
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 2 + i);
      ellPath(ctx, bx, by, r, r, 0);
      ctx.fillStyle = i % 2 === 0 ? '#fff6c9' : '#8cf1ff';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWanted(now) {
    if (!ui.wantedCanvas) return;
    const c = ui.wantedCanvas;
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    const sp = assets.enemies.puff;
    const frame = Math.floor(now * 2.1) % 2;
    x.save();
    x.translate(120, 122);
    x.rotate(Math.sin(now * 1.3) * 0.022 - 0.02);
    const size = 232;
    x.drawImage(sp.frames[frame], -size / 2, -size / 2, size, size);
    x.restore();
    // Little orbiting doodles.
    const starX = 34 + Math.sin(now * 1.1) * 5;
    const starY = 56 + Math.cos(now * 1.4) * 4;
    starPathOn(x, starX, starY, 9 + Math.sin(now * 2.2) * 1.5, 3.6, 4, now * 0.3);
    x.fillStyle = '#ffe36a';
    x.strokeStyle = '#2b2148';
    x.lineWidth = 3;
    x.fill();
    x.stroke();
    starPathOn(x, 206, 170 + Math.sin(now * 1.8 + 1) * 4, 6.5, 2.5, 4, -now * 0.25);
    x.fillStyle = '#7cecff';
    x.fill();
    x.stroke();
  }

  function starPathOn(x, cx, cy, outer, inner, points, rot) {
    x.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = rot + (i * Math.PI) / points - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    x.closePath();
  }

  /* ==========================================================================
     FIRST-PERSON WEAPON, TRACERS, CROSSHAIR
     ========================================================================== */
  function gunTransform(now) {
    const aim = aimingT;
    const s = (H / 900) * 0.92 * (1 + aim * 0.065);
    const rp = reloading ? clamp(1 - reloadTimer / RELOAD_TIME, 0, 1) : 0;
    const rcv = Math.sin(clamp(rp, 0, 1) * Math.PI);
    const tx = W - 606 * s - aim * 112 * s +
      Math.sin(bobPhase) * 10 * s * bobAmt * (1 - aim * 0.45) +
      Math.sin(now * 0.85) * 2.5 * s;
    const ty = H - 452 * s + aim * 26 * s +
      Math.abs(Math.cos(bobPhase)) * 7 * s * bobAmt * (1 - aim * 0.5) +
      Math.sin(now * 1.15) * 3 * s +
      gunKick * 24 * s + rcv * 50 * s;
    const rot = Math.sin(bobPhase) * 0.012 * bobAmt - gunKick * 0.03 + rcv * 0.16 - aim * 0.028;
    return {
      s: s, tx: tx, ty: ty, rot: rot,
      pivotX: tx + 430 * s, pivotY: ty + 306 * s
    };
  }

  function gunToScreen(g, lx, ly) {
    const dx = g.tx + lx * g.s - g.pivotX;
    const dy = g.ty + ly * g.s - g.pivotY;
    const c = Math.cos(g.rot);
    const sn = Math.sin(g.rot);
    return { x: g.pivotX + dx * c - dy * sn, y: g.pivotY + dx * sn + dy * c };
  }

  function muzzleScreen(now) {
    const g = gunTransform(now);
    return gunToScreen(g, ART.BLASTER_MUZZLE.x - 4, ART.BLASTER_MUZZLE.y);
  }

  function drawWeapon(now) {
    const g = gunTransform(now);
    ctx.save();
    ctx.translate(g.tx, g.ty);
    ctx.scale(g.s, g.s);
    ctx.translate(430, 306);
    ctx.rotate(g.rot);
    ctx.translate(-430, -306);
    ART.drawBlaster(ctx, now, {
      flash: muzzleFlash / MUZZLE_TIME,
      flashSeed: muzzleSeed,
      reloadP: reloading ? clamp(1 - reloadTimer / RELOAD_TIME, 0, 1) : 0
    });
    ctx.restore();
  }

  function drawTracers() {
    for (const t of tracers) {
      const a = clamp(t.life / t.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(43,33,72,.52)';
      ctx.lineWidth = Math.max(5, 7 * scaleUI);
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
      const lg = ctx.createLinearGradient(t.x1, t.y1, t.x2, t.y2);
      lg.addColorStop(0, '#fff7bd');
      lg.addColorStop(0.45, '#7debff');
      lg.addColorStop(1, 'rgba(255,255,255,.92)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = Math.max(2, 3.4 * scaleUI);
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
      if (t.hit) {
        ctx.beginPath();
        ctx.arc(t.x2, t.y2, Math.max(3, 5.5 * scaleUI) * a, 0, TAU);
        ctx.fillStyle = t.crit ? '#ffe56a' : '#c8f8ff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,72,.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawScreenParticles() {
    for (const p of screenParticles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      if (p.shape === 'star') {
        starPathOn(ctx, 0, 0, p.size * 1.35, p.size * 0.5, 4, 0);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,72,.55)';
        ctx.lineWidth = Math.max(1.5, p.size * 0.2);
        ctx.stroke();
      } else if (p.shape === 'drop') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.55);
        ctx.bezierCurveTo(p.size * 1.2, -p.size * 0.1, p.size, p.size * 0.9, 0, p.size);
        ctx.bezierCurveTo(-p.size, p.size * 0.9, -p.size * 1.2, -p.size * 0.1, 0, -p.size * 1.55);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,72,.55)';
        ctx.lineWidth = Math.max(1.6, p.size * 0.22);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,72,.5)';
        ctx.lineWidth = Math.max(1.5, p.size * 0.24);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawCrosshair(now) {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const s = Math.max(0.68, scaleUI);
    const hot = raycastShot(player.x, player.y, player.yaw, Math.tan(player.pitch), 44).kind === 'enemy';
    const focus = smoothstep(clamp(aimingT, 0, 1));
    const gap = (lerp(11, 6.5, focus) + spreadBloom * 8 + gunKick * 2.5) * s;
    const len = lerp(9.5, 7.5, focus) * s;
    const col = hot ? '#ffe05c' : '#ffffff';
    ctx.save();
    ctx.lineCap = 'round';
    // Four chunky crosshair ticks with an ink outline.
    ctx.strokeStyle = 'rgba(43,33,72,.82)';
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.moveTo(cx - gap - len, cy); ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + len, cy);
    ctx.moveTo(cx, cy - gap - len); ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + len);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.2 * s;
    ctx.beginPath();
    ctx.moveTo(cx - gap - len, cy); ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + len, cy);
    ctx.moveTo(cx, cy - gap - len); ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + len);
    ctx.stroke();
    // Center dot.
    ctx.beginPath();
    ctx.arc(cx, cy, 3.7 * s, 0, TAU);
    ctx.fillStyle = 'rgba(43,33,72,.85)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 2.1 * s, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
    if (hot) {
      // Tiny hot-target diamond accents.
      ctx.strokeStyle = 'rgba(43,33,72,.6)';
      ctx.lineWidth = 4.6 * s;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2 * s;
      const d = (gap + len + 5 * s);
      ctx.beginPath();
      ctx.arc(cx, cy, d + 4 * s, Math.PI * 1.78, Math.PI * 2.22);
      ctx.stroke();
    }
    ctx.restore();

    // Hit marker.
    if (hitMarker > 0) {
      const t = clamp(hitMarker / HIT_MARK_TIME, 0, 1);
      const grow = 1 + (1 - t) * 0.35;
      const inner = (10 + (1 - t) * 5) * s * grow;
      const outer = inner + (8.5 + (hitMarkerCrit ? 2 : 0)) * s;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.lineCap = 'round';
      ctx.globalAlpha = clamp(t * 2.3, 0, 1);
      ctx.strokeStyle = 'rgba(43,33,72,.8)';
      ctx.lineWidth = (hitMarkerCrit ? 7.5 : 6) * s;
      drawHitLines(inner, outer);
      ctx.stroke();
      ctx.strokeStyle = hitMarkerCrit ? '#ffe15c' : '#ffffff';
      ctx.lineWidth = (hitMarkerCrit ? 4.3 : 3.3) * s;
      drawHitLines(inner, outer);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHitLines(inner, outer) {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      ctx.moveTo(cx * inner, cy * inner);
      ctx.lineTo(cx * outer, cy * outer);
    }
  }

  function drawHurtArc() {
    if (hurtShow <= 0) return;
    const rel = wrapAngle(hurtAngle - player.yaw);
    const cx = W * 0.5;
    const cy = H * 0.5;
    const radius = Math.min(W, H) * 0.215;
    const alpha = clamp(hurtShow / 0.85, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    const s = Math.max(0.7, scaleUI);
    ctx.strokeStyle = 'rgba(43,33,72,.78)';
    ctx.lineWidth = 15 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2 + rel - 0.27, -Math.PI / 2 + rel + 0.27);
    ctx.stroke();
    ctx.strokeStyle = '#ff5778';
    ctx.lineWidth = 8.5 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2 + rel - 0.25, -Math.PI / 2 + rel + 0.25);
    ctx.stroke();
    // Little inner arrow pointing toward the source.
    ctx.save();
    ctx.translate(cx + Math.sin(rel) * (radius - 20 * s), cy - Math.cos(rel) * (radius - 20 * s));
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(-8 * s, -9 * s);
    ctx.lineTo(3 * s, 0);
    ctx.lineTo(-8 * s, 9 * s);
    ctx.strokeStyle = '#fff4e6';
    ctx.lineWidth = 4.5 * s;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function renderGame(now) {
    const planeLen = lerp(BASE_PLANE, AIM_PLANE, smoothstep(clamp(aimingT, 0, 1)));
    const bobShift = Math.sin(bobPhase * 2) * 3.4 * scaleUI * lerp(1, 0.3, aimingT) +
      Math.cos(now * 2.1) * 0.65 * scaleUI;
    const shakeY = Math.sin(now * 74) * shake * 10 * scaleUI + Math.sin(now * 43 + 1.7) * shake * 3.5 * scaleUI;
    setCamera(player.x, player.y, player.yaw, player.pitch, planeLen, EYE_Z, bobShift + shakeY);
    let perfT = debugMode ? performance.now() : 0;
    drawSky(now);
    if (debugMode) { const t = performance.now(); framePerf.sky = t - perfT; perfT = t; }
    drawFloor();
    if (debugMode) { const t = performance.now(); framePerf.floor = t - perfT; perfT = t; }
    drawWalls();
    if (debugMode) { const t = performance.now(); framePerf.walls = t - perfT; perfT = t; }
    drawWorld(now);
    if (debugMode) { const t = performance.now(); framePerf.world = t - perfT; perfT = t; }
    drawTracers();
    drawWeapon(now);
    if (debugMode) { const t = performance.now(); framePerf.weapon = t - perfT; perfT = t; }
    drawScreenParticles();
    drawCrosshair(now);
    drawHurtArc();
    if (debugMode) { const t = performance.now(); framePerf.fx = t - perfT; framePerf.renderTotal = framePerf.sky + framePerf.floor + framePerf.walls + framePerf.world + framePerf.weapon + framePerf.fx; framePerf.frames++; }
  }

  /* ==========================================================================
     RUN RESET + WAVE MANAGEMENT
     ========================================================================== */
  function resetRun() {
    player.x = 12.5;
    player.y = 22.3;
    player.yaw = -Math.PI / 2;
    player.pitch = -0.025;
    player.velX = 0;
    player.velY = 0;
    keys.clear();
    mouseDown = false;
    aiming = false;
    aimingT = 0;
    health = MAX_HP;
    ammo = MAG_SIZE;
    reloading = false;
    reloadTimer = 0;
    fireCooldown = 0;
    bobPhase = 0;
    bobAmt = 0;
    stepAccum = 0;
    stepParity = false;
    sprinting = false;
    movingNow = false;
    invuln = 0;
    damageFlash = 0;
    screenFlash = 0;
    shake = 0;
    hurtShow = 0;
    hurtAngle = 0;
    hitMarker = 0;
    hitMarkerCrit = false;
    muzzleFlash = 0;
    muzzleSeed = 0;
    gunKick = 0;
    spreadBloom = 0;
    score = 0;
    shownScore = 0;
    kills = 0;
    shotsFired = 0;
    shotsHit = 0;
    comboCount = 0;
    comboMultiplier = 1;
    comboTimer = 0;
    comboMax = 0;
    elapsedRun = 0;
    lastKillPos = null;
    enemies.length = 0;
    projectiles.length = 0;
    pickups.length = 0;
    particles.length = 0;
    comicTexts.length = 0;
    tracers.length = 0;
    screenParticles.length = 0;
    waveIndex = 0;
    waveQueue = [];
    waveState = 'idle';
    waveSpawnTimer = 0;
    waveInterTimer = 0;
    victoryDelay = 0;
    bannerTimer = 0;
    toastTimer = 0;
    pickupToastTimer = 0;
    bossEnemy = null;
    nextEnemyId = 1;
    flowTimer = 0;
    lastPips = -1;
    lastReloadTip = '';
    lastWaveDotKey = '';
    lastBossVisible = false;
    computeFlowField();
    hideBossBar();
    ui.waveBanner.classList.remove('show', 'clear');
    ui.miniToast.classList.remove('show');
    ui.pickupToast.classList.remove('show');
    ui.damage.style.opacity = '0';
    ui.comicFlash.style.opacity = '0';
    app.classList.remove('low-health');
    updateWaveDots();
    updateHud();
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function updateWaveDots() {
    const dots = ui.waveDots.children;
    for (let i = 0; i < dots.length; i++) {
      const done = i < waveIndex || (i === waveIndex && waveState !== 'active' && waveState !== 'idle');
      const current = i === waveIndex && waveState === 'active';
      dots[i].classList.toggle('done', done);
      dots[i].classList.toggle('current', current);
    }
    lastWaveDotKey = waveIndex + '|' + waveState;
  }

  function showBanner(kicker, title, sub, mode) {
    setText(ui.bannerKicker, kicker);
    setText(ui.bannerTitle, title);
    setText(ui.bannerSub, sub);
    ui.waveBanner.classList.toggle('clear', mode === 'clear');
    ui.waveBanner.classList.add('show');
    bannerTimer = mode === 'clear' ? 2.35 : 2.65;
  }

  function showMiniToast(text, seconds) {
    setText(ui.miniToast, text);
    ui.miniToast.classList.add('show');
    toastTimer = seconds == null ? 2.2 : seconds;
  }

  function showPickupToast(text, seconds) {
    setText(ui.pickupToast, text);
    ui.pickupToast.classList.add('show');
    pickupToastTimer = seconds == null ? 1.7 : seconds;
  }

  function startWave(idx) {
    waveIndex = idx;
    const def = WAVE_DEFS[idx];
    if (!def) return;
    const list = def.enemies.slice();
    if (idx === WAVE_COUNT - 1) {
      // The king always leads the final charge.
      const bossPos = list.indexOf('boss');
      if (bossPos >= 0) list.splice(bossPos, 1);
      shuffle(list);
      waveQueue = ['boss'].concat(list);
    } else {
      waveQueue = shuffle(list);
    }
    waveState = 'active';
    waveSpawnTimer = 0.25;
    let spawned = 0;
    while (spawned < def.startCount && waveQueue.length > 0 && enemies.length < def.maxAlive) {
      if (!spawnNextEnemy(true)) break;
      spawned++;
    }
    if (spawned > 0) waveSpawnTimer = rand(0.45, 0.8);
    showBanner('WAVE ' + pad2(idx + 1) + ' / ' + pad2(WAVE_COUNT), def.name, def.sub, 'wave');
    audio.waveStart();
    updateWaveDots();
    updateHud();
  }

  function chooseSpawnPos(def, minDist, preferFront) {
    computeFlowField();
    const facingX = Math.cos(player.yaw);
    const facingY = Math.sin(player.yaw);
    for (let pass = 0; pass < 3; pass++) {
      const req = pass === 0 ? minDist : pass === 1 ? Math.max(4, minDist - 2) : 3;
      const candidates = [];
      const frontCandidates = [];
      for (let cy = 1; cy < MH - 1; cy++) {
        for (let cx = 1; cx < MW - 1; cx++) {
          if (MAP[cy][cx] !== 0) continue;
          const d = flowDist[cy * MW + cx];
          if (d < req || d >= 9000) continue;
          const px = cx + 0.5;
          const py = cy + 0.5;
          if (Math.hypot(px - player.x, py - player.y) < 3.3) continue;
          if (circleHitsWall(px, py, def.radius + 0.015)) continue;
          let blocked = false;
          for (const e of enemies) {
            if (Math.hypot(e.x - px, e.y - py) < 1.15) { blocked = true; break; }
          }
          if (blocked) continue;
          const spot = { x: px, y: py };
          candidates.push(spot);
          if (preferFront) {
            const vx = px - player.x;
            const vy = py - player.y;
            const len = Math.hypot(vx, vy) || 1;
            const dot = (vx * facingX + vy * facingY) / len;
            if (dot > 0.52 && d <= 12) frontCandidates.push(spot);
          }
        }
      }
      if (preferFront && frontCandidates.length > 0) return pick(frontCandidates);
      if (candidates.length > 0) return pick(candidates);
    }
    return null;
  }

  function spawnNextEnemy(preferFront) {
    if (waveQueue.length === 0) return false;
    const def = WAVE_DEFS[waveIndex];
    if (!def || enemies.length >= def.maxAlive) return false;
    const type = waveQueue[0];
    const edef = ENEMY_DEFS[type];
    let pos = null;
    if (type === 'boss') {
      const bx = 12.5;
      const by = 9.5;
      if (Math.hypot(bx - player.x, by - player.y) > 6.5 &&
          !circleHitsWall(bx, by, edef.radius) &&
          !enemies.some(function (e) { return Math.hypot(e.x - bx, e.y - by) < 1.2; })) {
        pos = { x: bx, y: by };
      }
    }
    if (!pos) pos = chooseSpawnPos(edef, type === 'boss' ? 6.5 : 7, !!preferFront);
    if (!pos) return false;
    waveQueue.shift();
    spawnEnemy(type, pos.x, pos.y);
    waveSpawnTimer = rand(0.55, 1.0);
    return true;
  }

  function spawnEnemy(type, x, y, opts) {
    const def = ENEMY_DEFS[type];
    const boss = !!def.boss;
    const e = {
      id: nextEnemyId++, type: type, x: x, y: y, hp: def.hp, maxHp: def.hp,
      radius: def.radius, hitRadius: def.hitRadius, height: def.height,
      anim: Math.random() * TAU, flash: 0, barShow: 0, attackAnim: 0,
      cooldown: 0.25 + Math.random() * 0.35,
      specialCooldown: boss ? 2.0 : (def.ranged ? rand(0.7, 1.3) : 0),
      spawnDur: boss ? 1.15 : 0.55, spawnT: (opts && opts.instant) ? 0 : (boss ? 1.15 : 0.55),
      seed: Math.random(), strafeSign: Math.random() < 0.5 ? -1 : 1,
      enraged: false, speedMul: 1, fireInterval: def.fireInterval || 0, stuckTime: 0
    };
    enemies.push(e);
    if (boss) {
      bossEnemy = e;
      showBossBar();
      audio.bossRoar();
    }
    if (!(opts && opts.silent)) {
      spawnPoof(e);
    }
    return e;
  }

  function spawnPoof(e) {
    const def = ENEMY_DEFS[e.type];
    const count = e.type === 'boss' ? 22 : 9;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const r = e.radius + rand(0.05, 0.3);
      addParticle({
        x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r, z: rand(0.06, 0.25),
        vx: Math.cos(a) * rand(0.25, 0.9), vy: Math.sin(a) * rand(0.25, 0.9), vz: rand(0.6, 1.9),
        size: rand(0.028, 0.065), color: pick(def.colors), shape: Math.random() < 0.4 ? 2 : 0,
        life: rand(0.35, 0.55), rot: Math.random() * TAU, spin: rand(-5, 5), gravity: 5.5, spike: 4
      });
    }
    addComic(e.x, e.y, Math.min(e.height * 0.7, 0.8), 'POP!', '#fff0a8', 0.5, 0.17, { vy: 0.24 });
  }

  function showBossBar() {
    ui.bossBar.classList.remove('hidden', 'enraged');
    ui.bossPhase.textContent = 'JELLY KING';
    ui.bossFill.style.width = '100%';
    ui.hud.classList.add('boss-active');
    lastBossVisible = true;
  }

  function hideBossBar() {
    ui.bossBar.classList.add('hidden');
    ui.bossBar.classList.remove('enraged');
    ui.hud.classList.remove('boss-active');
    ui.bossPhase.textContent = 'JELLY KING';
    lastBossVisible = false;
  }

  function handleWaveCleared() {
    const isFinal = waveIndex === WAVE_COUNT - 1;
    const bonus = isFinal ? 1000 : 150 * (waveIndex + 1);
    score += bonus;
    if (isFinal) {
      waveState = 'victoryPending';
      victoryDelay = 1.15;
      waveQueue = [];
      showBanner('VICTORY!', '全部清场！', '清场奖励 +' + fmt(bonus) + ' 分', 'clear');
      audio.waveClear();
      startReload(true);
      screenFlash = 0.32;
      updateWaveDots();
      updateHud();
      return;
    }
    waveState = 'intermission';
    waveInterTimer = 3.0;
    showBanner('CLEAR!', '清场成功！', '波次奖励 +' + fmt(bonus) + ' 分', 'clear');
    audio.waveClear();
    startReload(true);
    const heal = Math.min(8, MAX_HP - health);
    if (heal > 0) {
      health += heal;
      showPickupToast('清场补给 +' + heal + ' 护甲');
    }
    if (lastKillPos && health < 94 && !pickups.some(function (p) { return p.life > 1; })) {
      spawnPickup(lastKillPos.x, lastKillPos.y);
    }
    updateWaveDots();
    updateHud();
  }

  function updateWaves(dt) {
    if (waveState === 'active') {
      const def = WAVE_DEFS[waveIndex];
      if (!def) return;
      waveSpawnTimer -= dt;
      if (waveQueue.length > 0 && waveSpawnTimer <= 0 && enemies.length < def.maxAlive) {
        if (!spawnNextEnemy(Math.random() < 0.55)) waveSpawnTimer = 0.25;
      }
      if (waveQueue.length === 0 && enemies.length === 0) {
        handleWaveCleared();
      }
    } else if (waveState === 'intermission') {
      waveInterTimer -= dt;
      if (waveInterTimer <= 0) {
        startWave(waveIndex + 1);
      }
    } else if (waveState === 'victoryPending') {
      victoryDelay -= dt;
      if (victoryDelay <= 0) endGame(true);
    }
  }

  /* ==========================================================================
     ENEMIES & PROJECTILES
     ========================================================================== */
  function spawnEnemyBurst(x, y, z, colors, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = rand(0.4, 2.2);
      addParticle({
        x: x, y: y, z: z + rand(-0.2, 0.25),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.5, 2.4),
        size: rand(0.035, 0.08), color: pick(colors), shape: Math.random() < 0.35 ? 2 : 0,
        life: rand(0.4, 0.75), rot: Math.random() * TAU, spin: rand(-7, 7), gravity: 6.5, spike: 4
      });
    }
  }

  function fireLobber(e) {
    const def = ENEMY_DEFS.lobber;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx) + rand(-0.045, 0.045);
    projectiles.push({
      x: e.x + (dx / d) * 0.42, y: e.y + (dy / d) * 0.42, z: 0.56,
      vx: Math.cos(ang) * def.projectileSpeed, vy: Math.sin(ang) * def.projectileSpeed,
      size: 0.35, damage: def.projectileDamage, type: 'lime', life: 5.2, trail: 0, rot: Math.random() * TAU
    });
    e.attackAnim = 1;
    addComic(e.x, e.y, e.height + 0.08, '呸!', '#d7ff8c', 0.4, 0.16, { vy: 0.25 });
  }

  function fireBossFan(e) {
    const def = ENEMY_DEFS.boss;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const base = Math.atan2(dy, dx);
    const count = e.enraged ? 7 : 5;
    const arc = e.enraged ? 0.9 : 0.68;
    const speed = def.projectileSpeed * (e.enraged ? 1.16 : 1);
    for (let i = 0; i < count; i++) {
      const ang = base + lerp(-arc / 2, arc / 2, count === 1 ? 0.5 : i / (count - 1));
      projectiles.push({
        x: e.x + Math.cos(ang) * 0.58, y: e.y + Math.sin(ang) * 0.58, z: 0.82,
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        size: 0.41, damage: def.projectileDamage, type: 'purple', life: 5.8, trail: 0, rot: Math.random() * TAU
      });
    }
    e.attackAnim = 1;
    audio.bossShoot();
    spawnEnemyBurst(e.x + Math.cos(base) * 0.6, e.y + Math.sin(base) * 0.6, 0.75, ['#dcb8ff', '#a36cf8', '#ff7bb8'], 8);
  }

  function triggerBossEnrage(e) {
    e.enraged = true;
    e.speedMul = 1.16;
    e.fireInterval = ENEMY_DEFS.boss.fireInterval * 0.68;
    e.specialCooldown = Math.min(e.specialCooldown, 0.9);
    waveQueue.unshift('puff', 'puff', 'puff');
    addComic(e.x, e.y, e.height + 0.25, '本王生气了!', '#ff9dca', 1.15, 0.28, { vy: 0.22 });
    addComic(e.x, e.y, e.height + 0.04, '召唤帮手!', '#ffe36d', 0.95, 0.19, { vy: 0.3 });
    spawnEnemyBurst(e.x, e.y, e.height * 0.6, ENEMY_DEFS.boss.colors, 26);
    showMiniToast('紫皮大王进入狂暴状态，还召唤了帮手！', 2.6);
    audio.bossRoar();
    shake = Math.min(1.1, shake + 0.5);
    screenFlash = Math.max(screenFlash, 0.24);
    ui.bossBar.classList.add('enraged');
    ui.bossPhase.textContent = 'ENRAGED!';
    waveSpawnTimer = Math.min(waveSpawnTimer, 0.4);
  }

  function updateEnemy(e, dt) {
    const def = ENEMY_DEFS[e.type];
    if (e.flash > 0) e.flash -= dt;
    if (e.barShow > 0) e.barShow -= dt;
    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt * 4.5);
    e.anim += dt;
    if (e.spawnT > 0) {
      e.spawnT -= dt;
      if (e.spawnT <= 0) {
        e.spawnT = 0;
        spawnEnemyBurst(e.x, e.y, 0.12, def.colors, def.boss ? 30 : 12);
      }
      return;
    }
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const ux = dx / dist;
    const uy = dy / dist;
    const los = lineOfSight(e.x, e.y, player.x, player.y);

    if (def.ranged) {
      e.specialCooldown -= dt;
      if (e.specialCooldown <= 0 && dist <= def.maxRange && los) {
        if (def.boss) fireBossFan(e);
        else fireLobber(e);
        const baseInterval = e.type === 'boss' ? e.fireInterval : def.fireInterval;
        e.specialCooldown = baseInterval * rand(0.9, 1.14);
        const lock = clamp(dist / e.fireInterval * 0.35, 0.5, 1.0);
        e.attackAnim = Math.max(e.attackAnim, lock);
      }
      if (e.specialCooldown < -0.35) e.specialCooldown = -0.35;
    }

    const reach = e.radius + PLAYER_RADIUS + def.attackReach;
    if (dist < reach) {
      if (e.cooldown <= 0) {
        e.cooldown = def.attackInterval;
        e.attackAnim = 1;
        damagePlayer(def.damage, e.x, e.y);
      }
      return;
    }

    let vx = 0;
    let vy = 0;
    let direct = false;
    if (def.boss) {
      vx = ux;
      vy = uy;
    } else if (def.ranged) {
      if (los && dist < def.maxRange + 1.0) {
        const px = -uy * e.strafeSign;
        const py = ux * e.strafeSign;
        if (dist < def.minRange * 0.8) {
          vx = -ux * 0.9 + px * 0.4;
          vy = -uy * 0.9 + py * 0.4;
        } else if (dist < def.minRange) {
          vx = -ux * 0.36 + px * 0.8;
          vy = -uy * 0.36 + py * 0.8;
        } else if (dist > def.maxRange - 0.5) {
          vx = ux;
          vy = uy;
        } else {
          vx = ux * 0.3 + px * 0.78;
          vy = uy * 0.3 + py * 0.78;
        }
      } else {
        const f = flowDir(e);
        vx = f[0];
        vy = f[1];
      }
    } else if (los && dist < 8.5) {
      direct = true;
      vx = ux;
      vy = uy;
    } else {
      const f = flowDir(e);
      vx = f[0];
      vy = f[1];
    }
    if (e.type === 'zippy') {
      const weave = Math.sin(e.anim * 6.6 + e.seed * 6.0) * 0.42;
      vx += -uy * weave;
      vy += ux * weave;
    }
    const len = Math.hypot(vx, vy);
    if (len < 0.001) return;
    vx /= len;
    vy /= len;
    const speed = def.speed * (e.enraged ? 1.16 : 1) * e.speedMul;
    const res = moveCircle(e, e.radius, vx * speed * dt, vy * speed * dt);
    if (!res.movedX && !res.movedY) {
      e.stuckTime += dt;
      if (e.stuckTime > 0.35) {
        e.strafeSign *= -1;
        e.stuckTime = 0;
      }
    } else {
      e.stuckTime = 0;
    }
    if (def.ranged && res.movedX !== res.movedY) {
      // Glance off a wall/block and pick the other circling direction.
      if (Math.random() < dt * 2.5) e.strafeSign *= -1;
    }
  }

  function separateEnemies() {
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (a.spawnT > 0) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j];
        if (b.spawnT > 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius - 0.04;
        const d = Math.hypot(dx, dy);
        if (d <= 0.0001 || d >= minDist) continue;
        const nx = dx / d;
        const ny = dy / d;
        const overlap = minDist - d;
        if (a.type === 'boss') {
          moveCircle(b, b.radius, nx * overlap, ny * overlap);
        } else if (b.type === 'boss') {
          moveCircle(a, a.radius, -nx * overlap, -ny * overlap);
        } else {
          const h = overlap * 0.5;
          moveCircle(a, a.radius, -nx * h, -ny * h);
          moveCircle(b, b.radius, nx * h, ny * h);
        }
      }
    }
  }

  function updateEnemies(dt) {
    flowTimer -= dt;
    if (flowTimer <= 0) {
      computeFlowField();
      flowTimer = 0.22;
    }
    for (const e of enemies) {
      updateEnemy(e, dt);
      if (state !== 'playing') return;
    }
    separateEnemies();
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      p.rot += dt * 4;
      p.trail -= dt;
      if (p.trail <= 0 && p.life > 0) {
        p.trail = 0.055;
        const cols = p.type === 'purple' ? ['#c79bff', '#ff8fca', '#ffffff'] : ['#c5fa83', '#8fe35a', '#ffe372'];
        addParticle({
          x: p.x + rand(-0.05, 0.05), y: p.y + rand(-0.05, 0.05), z: p.z + rand(-0.07, 0.07),
          vx: -p.vx * 0.05 + rand(-0.12, 0.12), vy: -p.vy * 0.05 + rand(-0.12, 0.12), vz: rand(-0.1, 0.15),
          size: rand(0.028, 0.05), color: pick(cols), shape: 0, life: rand(0.18, 0.3),
          rot: Math.random() * TAU, spin: 0, gravity: 0
        });
      }
      let remove = false;
      if (circleHitsWall(p.x, p.y, 0.06)) {
        burstProjectile(p);
        remove = true;
      } else if (dist2D(p.x, p.y, player.x, player.y) < 0.39) {
        burstProjectile(p);
        damagePlayer(p.damage, p.x, p.y);
        remove = true;
      } else if (p.life <= 0) {
        remove = true;
      }
      if (remove) projectiles.splice(i, 1);
      if (state !== 'playing') return;
    }
  }

  function burstProjectile(p) {
    const cols = p.type === 'purple' ? ['#d6b4ff', '#a36cf8', '#ff7bb8', '#ffffff'] : ['#d8ffa0', '#8fe35a', '#ffe36d', '#ffffff'];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU;
      const sp = rand(0.35, 1.5);
      addParticle({
        x: p.x, y: p.y, z: p.z + rand(-0.08, 0.08),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.2, 1.5),
        size: rand(0.03, 0.065), color: pick(cols), shape: Math.random() < 0.3 ? 2 : 0,
        life: rand(0.28, 0.5), rot: Math.random() * TAU, spin: rand(-6, 6), gravity: 6, spike: 4
      });
    }
  }

  function updatePickups(dt) {
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.life -= dt;
      pk.t += dt;
      if (pk.life <= 0) {
        pickups.splice(i, 1);
        continue;
      }
      if (health < MAX_HP && dist2D(pk.x, pk.y, player.x, player.y) < 0.62) {
        const heal = Math.min(18, MAX_HP - health);
        health += heal;
        score += 20;
        showPickupToast('+' + heal + ' 护甲');
        addComic(player.x, player.y, 0.95, '+' + heal, '#9dff88', 0.65, 0.17, { vy: 0.4 });
        audio.pickup();
        pickups.splice(i, 1);
        popClass(ui.healthCard, 'hit');
        updateHud();
      }
    }
  }

  function spawnPickup(x, y) {
    if (circleHitsWall(x, y, 0.2)) return;
    pickups.push({ x: x, y: y, life: 20, t: Math.random() * 6, seed: Math.random() * TAU });
  }

  /* ==========================================================================
     SHOOTING & DAMAGE
     ========================================================================== */
  function raycastShot(ox, oy, angle, slope, range) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const wallD = castWallDistance(ox, oy, dx, dy, range);
    let best = null;
    let bestD = Math.min(wallD, range);
    for (const e of enemies) {
      if (e.spawnT > 0 || e.hp <= 0) continue;
      const ex = e.x - ox;
      const ey = e.y - oy;
      const proj = ex * dx + ey * dy;
      if (proj <= 0.12) continue;
      const perp = Math.abs(ex * dy - ey * dx);
      const hr = e.hitRadius;
      if (perp >= hr) continue;
      const d = proj - Math.sqrt(hr * hr - perp * perp);
      if (d <= 0.04 || d >= bestD) continue;
      const z = EYE_Z + slope * d;
      if (z < 0.035 || z > e.height) continue;
      best = e;
      bestD = d;
    }
    if (best) {
      return {
        kind: 'enemy', enemy: best, dist: bestD, z: EYE_Z + slope * bestD,
        dx: dx, dy: dy, slope: slope, hitX: ox + dx * bestD, hitY: oy + dy * bestD, angle: angle, wallD: wallD
      };
    }
    if (slope < -0.0001) {
      const tf = EYE_Z / (-slope);
      if (tf < wallD && tf < range) {
        return { kind: 'floor', dist: tf, z: 0.015, dx: dx, dy: dy, slope: slope, hitX: ox + dx * tf, hitY: oy + dy * tf, angle: angle, wallD: wallD };
      }
    }
    if (wallD < range) {
      const zWall = EYE_Z + slope * wallD;
      if (zWall >= 0 && zWall <= WALL_HEIGHT) {
        return { kind: 'wall', dist: wallD, z: zWall, dx: dx, dy: dy, slope: slope, hitX: ox + dx * wallD, hitY: oy + dy * wallD, angle: angle, wallD: wallD };
      }
    }
    const skyDist = Math.min(range, 14);
    return {
      kind: 'sky', dist: skyDist, z: EYE_Z + slope * skyDist, dx: dx, dy: dy, slope: slope,
      hitX: ox + dx * skyDist, hitY: oy + dy * skyDist, angle: angle, wallD: wallD
    };
  }

  function startReload(silent) {
    if (state !== 'playing' || reloading || ammo >= MAG_SIZE) return;
    reloading = true;
    reloadTimer = RELOAD_TIME;
    if (!silent) audio.reloadStart();
    updateHud();
  }

  function fireShot() {
    if (state !== 'playing' || reloading || fireCooldown > 0) return false;
    if (ammo <= 0) {
      audio.empty();
      startReload(false);
      return false;
    }
    ammo--;
    shotsFired++;
    fireCooldown = FIRE_INTERVAL;
    muzzleFlash = MUZZLE_TIME;
    muzzleSeed = Math.random();
    gunKick = Math.min(1.45, gunKick + 0.9);
    spreadBloom = Math.min(1.1, spreadBloom + 0.28);
    aimingT = clamp(aimingT, 0, 1);
    const focus = aimingT > 0.5;
    movingNow = Math.hypot(player.velX, player.velY) > 0.65;
    let spread = 0;
    if (!debugNoSpread) {
      spread = ((focus ? 0.003 : 0.0068) + spreadBloom * 0.0042) * (movingNow ? 1.35 : 1);
    }
    const angle = player.yaw + rand(-spread, spread);
    const slope = Math.tan(player.pitch) + rand(-spread, spread) * 0.8;
    player.pitch = clamp(player.pitch + 0.0022, -0.52, 0.5);
    shake = Math.min(1, shake + 0.035);
    audio.shoot();
    spawnMuzzleEffects();

    const res = raycastShot(player.x, player.y, angle, slope, 44);
    let tracertHit = false;
    let tracerCrit = false;
    if (res.kind === 'enemy') {
      const crit = res.z > res.enemy.height * CRIT_ZONE;
      tracertHit = true;
      tracerCrit = crit;
      hitEnemy(res, crit);
    } else if (res.kind === 'wall') {
      spawnWallSplatter(res);
    } else if (res.kind === 'floor') {
      spawnFloorSplatter(res);
    }

    // Tracer line from the muzzle to the actual impact point.
    const p = projectPoint(res.hitX, res.hitY, res.z);
    const start = muzzleScreen(realTime);
    const ex = p ? p.x : W * 0.5;
    const ey = p ? p.y : H * 0.5;
    tracers.push({
      x1: start.x, y1: start.y,
      x2: lerp(start.x, ex, 0.72), y2: lerp(start.y, ey, 0.72),
      life: 0.065, maxLife: 0.065, hit: tracertHit, crit: tracerCrit
    });
    if (tracers.length > 12) tracers.splice(0, tracers.length - 12);
    updateHud();
    return true;
  }

  function spawnMuzzleEffects() {
    const m = muzzleScreen(realTime);
    const s = Math.max(0.65, scaleUI);
    for (let i = 0; i < 4; i++) {
      const ang = rand(-Math.PI * 0.95, -Math.PI * 0.55);
      const sp = rand(80, 220) * s;
      screenParticles.push({
        x: m.x, y: m.y, vx: Math.cos(ang) * sp - 40 * s, vy: Math.sin(ang) * sp + rand(-20, 10) * s,
        gravity: 460 * s, rot: Math.random() * TAU, spin: rand(-9, 9),
        size: rand(2.6, 5.2) * s, color: pick(['#63e7ff', '#ff7bb8', '#ffe66d', '#ffffff']),
        shape: Math.random() < 0.3 ? 'star' : 'drop', life: rand(0.22, 0.4), maxLife: 0.4
      });
    }
    if (screenParticles.length > 70) screenParticles.splice(0, screenParticles.length - 70);
  }

  function hitEnemy(res, crit) {
    const e = res.enemy;
    if (!e || e.hp <= 0) return;
    const def = ENEMY_DEFS[e.type];
    shotsHit++;
    const dmg = crit ? 2 : 1;
    e.hp -= dmg;
    e.flash = 0.085;
    e.barShow = 1.9;
    if (!def.boss) {
      const knock = e.type === 'chonk' ? 0.025 : 0.085;
      moveCircle(e, e.radius, res.dx * knock, res.dy * knock);
    }
    hitMarker = HIT_MARK_TIME;
    hitMarkerCrit = crit;
    audio.hit(crit);
    spawnHitSplatter(e, res, crit);
    if (crit && e.hp > 0) {
      addComic(e.x, e.y, Math.min(e.height + 0.02, res.z + 0.26), '暴击!', '#ffe35e', 0.5, 0.16, { vy: 0.32, rot: rand(-0.08, 0.08) });
    }
    if (def.boss && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.42) {
      triggerBossEnrage(e);
    }
    if (e.hp <= 0) killEnemy(e, crit, res);
  }

  function spawnHitSplatter(e, res, crit) {
    const def = ENEMY_DEFS[e.type];
    const count = crit ? 11 : 6;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = rand(0.3, crit ? 2.5 : 1.6);
      addParticle({
        x: res.hitX, y: res.hitY, z: res.z + rand(-0.05, 0.05),
        vx: res.dx * rand(0.2, 1.1) + Math.cos(a) * sp,
        vy: res.dy * rand(0.2, 1.1) + Math.sin(a) * sp,
        vz: rand(0.3, crit ? 2.4 : 1.5),
        size: rand(0.028, crit ? 0.075 : 0.058), color: pick(def.colors),
        shape: Math.random() < 0.3 ? 2 : 0, life: rand(0.32, 0.58),
        rot: Math.random() * TAU, spin: rand(-8, 8), gravity: 6.8, spike: 4
      });
    }
  }

  function spawnWallSplatter(res) {
    const cols = ['#c2f5ff', '#fff4d7', '#ffb1d9', '#ffe37b'];
    const count = 6;
    for (let i = 0; i < count; i++) {
      addParticle({
        x: res.hitX - res.dx * 0.03, y: res.hitY - res.dy * 0.03, z: clamp(res.z, 0.08, WALL_HEIGHT - 0.08),
        vx: -res.dx * rand(0.4, 1.4) + rand(-0.7, 0.7), vy: -res.dy * rand(0.4, 1.4) + rand(-0.7, 0.7),
        vz: rand(-0.4, 1.2), size: rand(0.025, 0.055), color: pick(cols),
        shape: Math.random() < 0.35 ? 2 : 0, life: rand(0.25, 0.45),
        rot: Math.random() * TAU, spin: rand(-7, 7), gravity: 4.2, spike: 4
      });
    }
  }

  function spawnFloorSplatter(res) {
    const cols = ['#fff2c2', '#ffc2df', '#b6f3ff'];
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * TAU;
      addParticle({
        x: res.hitX, y: res.hitY, z: 0.035,
        vx: Math.cos(a) * rand(0.3, 1.2), vy: Math.sin(a) * rand(0.3, 1.2), vz: rand(0.5, 1.5),
        size: rand(0.028, 0.06), color: pick(cols), shape: 0, life: rand(0.28, 0.46),
        rot: Math.random() * TAU, spin: rand(-5, 5), gravity: 6, spike: 4
      });
    }
  }

  function killEnemy(e, crit, res) {
    const idx = enemies.indexOf(e);
    if (idx < 0) return;
    enemies.splice(idx, 1);
    const def = ENEMY_DEFS[e.type];
    kills++;
    if (comboTimer > 0 && comboCount > 0) comboCount++;
    else comboCount = 1;
    comboTimer = COMBO_WINDOW;
    comboMultiplier = Math.min(6, comboCount);
    if (comboMultiplier > comboMax) comboMax = comboMultiplier;
    const gained = def.score * comboMultiplier + (crit ? 25 : 0);
    score += gained;
    lastKillPos = { x: e.x, y: e.y };
    if (comboMultiplier >= 2) {
      audio.comboUp(comboMultiplier);
      popClass(ui.comboBadge, 'pop');
    }
    audio.kill();
    shake = Math.min(1.1, shake + (def.boss ? 0.85 : 0.15));
    spawnDeathSplatter(e, crit, gained);
    popClass(ui.scoreBlock, 'pop');
    if (def.boss) {
      bossEnemy = null;
      hideBossBar();
      audio.bossRoar();
      screenFlash = Math.max(screenFlash, 0.85);
      shake = Math.min(1.2, shake + 0.4);
      spawnPickup(e.x, e.y);
      showPickupToast('大王被打回原形啦！', 2.0);
    } else {
      const chance = (e.type === 'chonk' || e.type === 'lobber') ? 0.34 : 0.15;
      if (health < 96 && Math.random() < chance && pickups.length < 3) {
        spawnPickup(e.x, e.y);
      }
    }
    updateHud();
  }

  function spawnDeathSplatter(e, crit, gained) {
    const def = ENEMY_DEFS[e.type];
    const boss = !!def.boss;
    const count = boss ? 78 : e.type === 'chonk' ? 30 : e.type === 'lobber' ? 24 : 20;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = rand(0.5, 3.2) * (boss ? 1.55 : 1);
      const shapeRoll = Math.random();
      addParticle({
        x: e.x + rand(-0.12, 0.12), y: e.y + rand(-0.12, 0.12),
        z: rand(0.15, def.height * 0.9),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.8, boss ? 4.8 : 3.4),
        size: rand(0.04, boss ? 0.13 : 0.105), color: pick(def.colors),
        shape: shapeRoll < 0.46 ? 0 : shapeRoll < 0.72 ? 1 : 2,
        life: rand(0.55, boss ? 1.25 : 1.0), rot: Math.random() * TAU, spin: rand(-10, 10),
        gravity: 7.6, spike: 4
      });
    }
    const words = boss ? ['轰隆!!', '大王倒啦!'] : ['SPLAT!', 'POP!', 'BOOM!', 'BONK!', 'SPLOOSH!'];
    const word = pick(words);
    const wordColor = boss ? '#ffe36a' : pick(['#fff1a8', '#ff9ac5', '#92ebff', '#ffe36d']);
    addComic(e.x, e.y, def.height * 0.78, word, wordColor, boss ? 1.15 : 0.82, boss ? 0.38 : 0.235, { vy: 0.42, rot: rand(-0.1, 0.1) });
    addComic(e.x, e.y, def.height * 0.78 + 0.34, '+' + fmt(gained), '#fff7df', 1.0, boss ? 0.24 : 0.165, { vy: 0.36, rot: rand(-0.05, 0.05) });
  }

  function damagePlayer(amount, srcX, srcY) {
    if (state !== 'playing' || invuln > 0 || debugGod) return;
    health = Math.max(0, health - amount);
    invuln = 0.42;
    damageFlash = Math.min(1, damageFlash + 0.85);
    shake = Math.min(1.2, shake + 0.5);
    hurtShow = 0.9;
    hurtAngle = Math.atan2(srcY - player.y, srcX - player.x);
    popClass(ui.healthCard, 'hit');
    audio.hurt();
    updateHud();
    if (health <= 0) endGame(false);
  }

  /* ==========================================================================
     EFFECTS
     ========================================================================== */
  function addParticle(p) {
    p.maxLife = p.life;
    p.gravity = p.gravity == null ? 7.5 : p.gravity;
    if (!p.rot) p.rot = 0;
    if (!p.spin) p.spin = 0;
    if (p.floorZ == null) p.floorZ = 0.026;
    if (particles.length >= MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES + 1);
    particles.push(p);
  }

  function addComic(x, y, z, text, color, life, size, opts) {
    const o = opts || {};
    comicTexts.push({
      x: x, y: y, z: z, text: text, color: color, life: life, maxLife: life,
      size: size, vy: o.vy == null ? 0.42 : o.vy, rot: o.rot || 0
    });
    if (comicTexts.length > 36) comicTexts.splice(0, comicTexts.length - 36);
  }

  function updateEffects(dt) {
    // World particles.
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.gravity * dt;
      p.rot += p.spin * dt;
      if (p.z < p.floorZ) {
        p.z = p.floorZ;
        if (p.gravity > 0) {
          p.vz = Math.abs(p.vz) > 0.55 ? -p.vz * 0.36 : 0;
          p.vx *= 0.62;
          p.vy *= 0.62;
          p.spin *= 0.6;
          if (Math.abs(p.vy) < 0.07 && Math.abs(p.vx) < 0.07) {
            p.vx = 0;
            p.vy = 0;
            p.gravity = 0;
            p.vz = 0;
          }
        }
      }
    }
    // Comic lettering floats up and fades.
    for (let i = comicTexts.length - 1; i >= 0; i--) {
      const c = comicTexts[i];
      c.z += c.vy * dt;
      c.life -= dt;
      if (c.life <= 0) comicTexts.splice(i, 1);
    }
    // Tracers.
    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) tracers.splice(i, 1);
    }
    // Screen-space paint beads.
    for (let i = screenParticles.length - 1; i >= 0; i--) {
      const p = screenParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        screenParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.rot += p.spin * dt;
      p.vx *= (1 - 1.0 * dt);
    }
    // HUD timers.
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) ui.waveBanner.classList.remove('show');
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) ui.miniToast.classList.remove('show');
    }
    if (pickupToastTimer > 0) {
      pickupToastTimer -= dt;
      if (pickupToastTimer <= 0) ui.pickupToast.classList.remove('show');
    }
  }

  /* ==========================================================================
     MAIN UPDATE
     ========================================================================== */
  function updateGame(dt) {
    if (state !== 'playing') return;
    elapsedRun += dt;

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        comboTimer = 0;
        comboCount = 0;
        comboMultiplier = 1;
      }
    }
    if (invuln > 0) invuln -= dt;
    if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - dt * 2.2);
    if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 3.0);
    if (shake > 0) shake = Math.max(0, shake - dt * (2.8 + shake * 4.5));
    if (hitMarker > 0) hitMarker = Math.max(0, hitMarker - dt);
    if (hurtShow > 0) hurtShow = Math.max(0, hurtShow - dt);
    if (muzzleFlash > 0) muzzleFlash = Math.max(0, muzzleFlash - dt);
    if (spreadBloom > 0) spreadBloom = Math.max(0, spreadBloom - dt * 3.0);
    gunKick += (0 - gunKick) * Math.min(1, dt * 16);
    if (shownScore < score) {
      shownScore += (score - shownScore) * Math.min(1, dt * 9);
      if (score - shownScore < 0.6) shownScore = score;
    }

    // --- Player movement ---
    const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const sprintKey = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const inputLen = Math.hypot(forward, strafe);
    let wishX = 0;
    let wishY = 0;
    if (inputLen > 0) {
      const fx = Math.cos(player.yaw);
      const fy = Math.sin(player.yaw);
      const rx = -fy;
      const ry = fx;
      const fNorm = forward / inputLen;
      const sNorm = strafe / inputLen;
      wishX = fx * fNorm + rx * sNorm;
      wishY = fy * fNorm + ry * sNorm;
    }
    sprinting = sprintKey && forward > 0 && !aiming && inputLen > 0;
    const speed = (sprinting ? 4.75 : 3.25) * (aimingT > 0.3 ? 0.62 : 1) * (reloading ? 0.88 : 1);
    const accel = inputLen > 0 ? 14 : 11;
    player.velX += (wishX * speed - player.velX) * Math.min(1, dt * accel);
    player.velY += (wishY * speed - player.velY) * Math.min(1, dt * accel);
    const beforeX = player.x;
    const beforeY = player.y;
    const movedRes = moveCircle(player, PLAYER_RADIUS, player.velX * dt, player.velY * dt);
    if (!movedRes.movedX) player.velX = 0;
    if (!movedRes.movedY) player.velY = 0;
    const movedDist = Math.hypot(player.x - beforeX, player.y - beforeY);
    if (movedDist > 0.0004) {
      bobPhase += movedDist * (sprinting ? 11.2 : 9.0);
      stepAccum += movedDist;
      const stepLen = sprinting ? 1.42 : 1.22;
      if (stepAccum >= stepLen) {
        stepAccum -= stepLen;
        stepParity = !stepParity;
        audio.step(stepParity);
      }
    }
    bobAmt += ((movedDist > 0.0012 && inputLen > 0 ? 1 : 0) - bobAmt) * Math.min(1, dt * 9);
    aimingT += ((aiming ? 1 : 0) - aimingT) * Math.min(1, dt * 13);

    // --- Reloading & automatic fire ---
    if (reloading) {
      reloadTimer -= dt;
      if (reloadTimer <= 0) {
        reloading = false;
        reloadTimer = 0;
        ammo = MAG_SIZE;
        fireCooldown = Math.max(fireCooldown, 0.1);
        audio.reloadEnd();
      }
    }
    if (fireCooldown > 0) fireCooldown -= dt;
    if (mouseDown && !reloading && fireCooldown <= 0 && state === 'playing') {
      fireShot();
    }

    // --- Flow field + enemies + projectiles + waves ---
    flowTimer -= dt;
    if (flowTimer <= 0) {
      computeFlowField();
      flowTimer = 0.22;
    }
    updateEnemies(dt);
    if (state !== 'playing') return;
    updateProjectiles(dt);
    if (state !== 'playing') return;
    updateWaves(dt);
    if (state !== 'playing') return;
    updatePickups(dt);
    updateEffects(dt);

    app.classList.toggle('low-health', health <= 30 && state === 'playing');
    ui.damage.style.opacity = damageFlash > 0.01 ? Math.min(1, damageFlash).toFixed(2) : '0';
    ui.comicFlash.style.opacity = screenFlash > 0.01 ? Math.min(1, screenFlash).toFixed(2) : '0';
    updateHud();
  }

  function updateHud() {
    if (!ui.hud) return;
    const wdef = WAVE_DEFS[waveIndex] || WAVE_DEFS[0];
    setText(ui.waveNumber, pad2(waveIndex + 1));
    setText(ui.waveName, wdef.name);
    const remaining = waveState === 'active' ? enemies.length + waveQueue.length : 0;
    setText(ui.enemyCount, String(remaining));
    setText(ui.kills, String(kills));
    const hp = clamp(health, 0, MAX_HP);
    setText(ui.healthNum, String(Math.ceil(hp)));
    const hpWidth = ((hp / MAX_HP) * 100).toFixed(2) + '%';
    if (ui.healthFill.__width !== hpWidth) {
      ui.healthFill.__width = hpWidth;
      ui.healthFill.style.width = hpWidth;
    }
    ui.healthCard.classList.toggle('low', hp <= 30);
    ui.healthCard.classList.toggle('mid', hp > 30 && hp <= 60);
    setText(ui.score, fmt(Math.round(shownScore)));

    setText(ui.ammoNum, String(ammo));
    if (lastPips !== ammo) {
      lastPips = ammo;
      const pips = ui.ammoPips.children;
      for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('spent', i >= ammo);
    }
    ui.ammoCard.classList.toggle('empty', ammo === 0 && !reloading);
    ui.ammoCard.classList.toggle('reloading', reloading);
    const reloadPct = reloading ? clamp(1 - reloadTimer / RELOAD_TIME, 0, 1) * 100 : 0;
    const reloadStr = reloadPct.toFixed(1) + '%';
    if (ui.reloadFill.__w !== reloadStr) {
      ui.reloadFill.__w = reloadStr;
      ui.reloadFill.style.width = reloadStr;
    }
    let tipKey = 'hidden';
    if (reloading) tipKey = 'reloading';
    else if (ammo <= 3 && state === 'playing') tipKey = 'low';
    if (tipKey !== lastReloadTip) {
      lastReloadTip = tipKey;
      if (tipKey === 'hidden') {
        ui.reloadTip.classList.remove('show', 'reloading');
      } else if (tipKey === 'reloading') {
        ui.reloadTip.classList.add('show', 'reloading');
        ui.reloadTip.innerHTML = '正在装填中…';
      } else {
        ui.reloadTip.classList.add('show');
        ui.reloadTip.classList.remove('reloading');
        ui.reloadTip.innerHTML = '弹药不足 · 按 <kbd>R</kbd> 装填';
      }
    }

    const showCombo = comboMultiplier >= 2 && comboTimer > 0;
    ui.comboBadge.classList.toggle('show', showCombo);
    ui.comboBadge.classList.toggle('hot', comboMultiplier >= 4);
    setText(ui.comboX, '×' + comboMultiplier);
    const cf = clamp(comboTimer / COMBO_WINDOW, 0, 1).toFixed(3);
    if (ui.comboFill.__s !== cf) {
      ui.comboFill.__s = cf;
      ui.comboFill.style.transform = 'scaleX(' + cf + ')';
    }

    const dotKey = waveIndex + '|' + waveState;
    if (dotKey !== lastWaveDotKey) updateWaveDots();

    if (bossEnemy && bossEnemy.hp > 0) {
      const bpct = clamp(bossEnemy.hp / bossEnemy.maxHp, 0, 1) * 100;
      ui.bossFill.style.width = bpct.toFixed(1) + '%';
      ui.bossBar.classList.toggle('enraged', !!bossEnemy.enraged);
      setText(ui.bossPhase, bossEnemy.enraged ? 'ENRAGED!' : 'JELLY KING');
    } else if (lastBossVisible) {
      hideBossBar();
    }
  }

  /* ==========================================================================
     GAME FLOW (START / PAUSE / END / MENU)
     ========================================================================== */
  function clearConfetti() {
    if (confettiTimer) {
      clearTimeout(confettiTimer);
      confettiTimer = 0;
    }
    if (ui.confetti) ui.confetti.innerHTML = '';
  }

  function spawnConfetti(count) {
    clearConfetti();
    const colors = ['#ffd84a', '#ff6dab', '#5fe3ff', '#b5ef66', '#ff9b5d', '#8d5cf6', '#fff5e1'];
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('i');
      piece.className = 'confetti-piece';
      piece.style.left = rand(1, 99).toFixed(1) + '%';
      piece.style.background = pick(colors);
      piece.style.width = rand(7, 12).toFixed(1) + 'px';
      piece.style.height = rand(11, 19).toFixed(1) + 'px';
      piece.style.setProperty('--dur', rand(2.8, 4.6).toFixed(2) + 's');
      piece.style.setProperty('--delay', rand(0, 0.55).toFixed(2) + 's');
      piece.style.setProperty('--drift', rand(-110, 110).toFixed(0) + 'px');
      piece.style.setProperty('--spin', rand(380, 980).toFixed(0) + 'deg');
      if (Math.random() < 0.3) piece.style.borderRadius = '50%';
      ui.confetti.appendChild(piece);
    }
    confettiTimer = setTimeout(function () { clearConfetti(); }, 5600);
  }

  function requestPointerLockSafe() {
    if (isCoarse) return;
    if (lockHintTimer) clearTimeout(lockHintTimer);
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(function () { /* click-to-lock fallback */ });
    } catch (err) { /* ignore */ }
    // Keyboard-resuming from pause is allowed, but Chromium will not re-lock
    // the pointer from an Esc keyup. Nudge the player to click the scene.
    lockHintTimer = setTimeout(function () {
      lockHintTimer = 0;
      if (state === 'playing' && !document.pointerLockElement && everLocked) {
        showMiniToast('鼠标未锁定 · 点击画面即可重新锁定', 2.2);
      }
    }, 450);
  }

  function startGame() {
    closeHowto(true);
    blurActive();
    clearConfetti();
    audio.init();
    audio.setEnabled(soundOn);
    resetRun();
    ui.menu.classList.add('hidden');
    ui.pause.classList.add('hidden');
    ui.result.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    ui.hud.setAttribute('aria-hidden', 'false');
    state = 'playing';
    app.dataset.state = 'playing';
    lastFrame = performance.now();
    pauseStartedAt = 0;
    audio.startMusic(true);
    requestPointerLockSafe();
    startWave(0);
    updateHud();
  }

  function goMenu() {
    closeHowto(true);
    blurActive();
    clearConfetti();
    state = 'menu';
    app.dataset.state = 'menu';
    keys.clear();
    mouseDown = false;
    aiming = false;
    audio.stopMusic();
    if (document.pointerLockElement) document.exitPointerLock();
    hadPointerLock = false;
    pointerLocked = false;
    ui.hud.classList.add('hidden');
    ui.hud.setAttribute('aria-hidden', 'true');
    ui.pause.classList.add('hidden');
    ui.result.classList.add('hidden');
    ui.menu.classList.remove('hidden');
    ui.waveBanner.classList.remove('show');
    ui.miniToast.classList.remove('show');
    ui.pickupToast.classList.remove('show');
    hideBossBar();
    app.classList.remove('low-health');
    ui.damage.style.opacity = '0';
    ui.comicFlash.style.opacity = '0';
    updateBestDom();
    lastFrame = performance.now();
  }

  function pauseGame() {
    if (state !== 'playing') return;
    keys.clear();
    mouseDown = false;
    aiming = false;
    state = 'paused';
    app.dataset.state = 'paused';
    pauseStartedAt = performance.now();
    audio.stopMusic();
    setText(ui.pauseScore, fmt(score));
    setText(ui.pauseWave, (waveIndex + 1) + ' / ' + WAVE_COUNT);
    setText(ui.pauseKills, String(kills));
    ui.pause.classList.remove('hidden');
    if (document.pointerLockElement === canvas) {
      hadPointerLock = false;
      pointerLocked = false;
      document.exitPointerLock();
    }
    updateHud();
  }

  function resumeGame() {
    if (state !== 'paused') return;
    blurActive();
    ui.pause.classList.add('hidden');
    state = 'playing';
    app.dataset.state = 'playing';
    keys.clear();
    mouseDown = false;
    aiming = false;
    fireCooldown = Math.max(fireCooldown, 0.16);
    lastFrame = performance.now();
    audio.startMusic(false);
    requestPointerLockSafe();
    updateHud();
  }

  function endGame(won) {
    if (state !== 'playing') return;
    state = 'result';
    app.dataset.state = 'result';
    keys.clear();
    mouseDown = false;
    aiming = false;
    hadPointerLock = false;
    pointerLocked = false;
    if (document.pointerLockElement) document.exitPointerLock();
    audio.stopMusic();
    app.classList.remove('low-health');
    ui.damage.style.opacity = '0';
    ui.comicFlash.style.opacity = '0';
    ui.waveBanner.classList.remove('show');
    hideBossBar();
    const prevBest = best.score;
    const reached = won ? WAVE_COUNT : waveIndex + 1;
    const isNewRecord = score > prevBest;
    if (score > best.score) best.score = score;
    if (reached > best.wave) best.wave = reached;
    writeSave();
    updateBestDom();

    const acc = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
    const maxCombo = Math.max(1, comboMax);
    ui.resultCard.classList.toggle('win', won);
    ui.resultCard.classList.toggle('lose', !won);
    setText(ui.resultKicker, won ? '任务完成 · 玩具箱和平了' : '挑战结束 · 下次一定行');
    setText(ui.resultTitle, won ? '涂鸦大师！' : '差一点点！');
    setText(ui.resultSub, won
      ? '捣蛋怪们排队认输，玩具箱又恢复了往日的热闹。'
      : '被捣蛋怪淹没啦——调整一下准星，再战一局！');
    setText(ui.resultScore, fmt(score));
    setText(ui.resultKills, String(kills));
    setText(ui.resultCombo, '×' + maxCombo);
    setText(ui.resultAcc, acc + '%');
    setText(ui.resultTime, formatTime(elapsedRun));
    setText(ui.resultBest, fmt(best.score));
    ui.newRecord.classList.toggle('hidden', !(isNewRecord && score > 0));
    ui.result.classList.remove('hidden');
    blurActive();
    if (won) {
      audio.victory();
      spawnConfetti(100);
    } else {
      audio.defeat();
    }
    lastFrame = performance.now();
  }

  function handleStart() {
    if (isCoarse) {
      const w = document.querySelector('.touch-warning');
      if (w) w.style.display = 'flex';
      return;
    }
    audio.init();
    audio.uiClick();
    startGame();
  }

  function openHowto() {
    if (state !== 'menu') return;
    audio.init();
    audio.uiClick();
    ui.howto.classList.remove('hidden');
  }

  function closeHowto(force) {
    if (!ui.howto || ui.howto.classList.contains('hidden')) return;
    ui.howto.classList.add('hidden');
    blurActive();
    if (!force) audio.uiClick();
  }

  /* ==========================================================================
     INPUT EVENTS
     ========================================================================== */
  function onKeyDown(e) {
    const code = e.code;
    const onButton = e.target && e.target.closest && !!e.target.closest('button');
    if (!ui.howto.classList.contains('hidden')) {
      if (code === 'Escape' || ((code === 'Enter' || code === 'NumpadEnter') && !onButton)) {
        e.preventDefault();
        closeHowto(false);
      }
      return;
    }
    if (state === 'menu') {
      if ((code === 'Enter' || code === 'NumpadEnter') && !e.repeat && !onButton) {
        e.preventDefault();
        handleStart();
      }
      return;
    }
    if (state === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        if (performance.now() - pauseStartedAt > 260) resumeGame();
      } else if ((code === 'Enter' || code === 'NumpadEnter') && !onButton) {
        e.preventDefault();
        if (performance.now() - pauseStartedAt > 260) resumeGame();
      }
      return;
    }
    if (state === 'result') {
      if ((code === 'Enter' || code === 'NumpadEnter' || code === 'KeyR') && !e.repeat && !onButton) {
        e.preventDefault();
        startGame();
      } else if (code === 'Escape') {
        e.preventDefault();
        goMenu();
      }
      return;
    }
    if (state === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        pauseGame();
        return;
      }
      if (code === 'KeyR') {
        e.preventDefault();
        if (!e.repeat) startReload(false);
        return;
      }
      if (code === 'Enter' || code === 'NumpadEnter') return;
      if (code === 'Tab' || code === 'Space') {
        e.preventDefault();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(code) >= 0) {
        e.preventDefault();
      }
      keys.add(code);
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onMouseMove(e) {
    if (state !== 'playing') return;
    if (!pointerLocked && e.target !== canvas) return;
    const mx = e.movementX || 0;
    const my = e.movementY || 0;
    if (Math.abs(mx) > 220 || Math.abs(my) > 220) return;
    if (mx === 0 && my === 0) return;
    const zoom = lerp(BASE_PLANE, AIM_PLANE, smoothstep(clamp(aimingT, 0, 1))) / BASE_PLANE;
    const sens = 0.0021 * zoom;
    player.yaw += mx * sens;
    player.pitch = clamp(player.pitch - my * sens * 0.82, -0.52, 0.5);
  }

  function onMouseDown(e) {
    if (state !== 'playing') return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (!pointerLocked && e.target !== canvas) return;
    if (e.button === 0) {
      mouseDown = true;
      if (fireCooldown <= 0) fireShot();
    } else if (e.button === 2) {
      e.preventDefault();
      aiming = true;
    }
  }

  function onMouseUp(e) {
    if (e.button === 0) mouseDown = false;
    if (e.button === 2) aiming = false;
  }

  function onPointerLockChange() {
    const locked = document.pointerLockElement === canvas;
    pointerLocked = locked;
    if (locked) {
      hadPointerLock = true;
      everLocked = true;
    } else {
      const wasLocked = hadPointerLock;
      hadPointerLock = false;
      if (wasLocked && state === 'playing') pauseGame();
    }
  }

  function bindEvents() {
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', function () {
      if (everLocked && state === 'playing') showMiniToast('点击画面即可重新锁定鼠标', 2.0);
    });
    canvas.addEventListener('click', function () {
      if (state === 'playing' && !pointerLocked) requestPointerLockSafe();
    });
    window.addEventListener('blur', function () {
      keys.clear();
      mouseDown = false;
      aiming = false;
      if (state === 'playing') pauseGame();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state === 'playing') pauseGame();
    });
    let resizeRaf = 0;
    window.addEventListener('resize', function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () { resizeRaf = 0; resize(); });
    });

    ui.btnStart.addEventListener('click', handleStart);
    ui.btnHowto.addEventListener('click', openHowto);
    ui.btnHowtoX.addEventListener('click', function () { closeHowto(false); });
    ui.btnHowtoClose.addEventListener('click', function () { closeHowto(false); });
    ui.howto.addEventListener('mousedown', function (e) {
      if (e.target === ui.howto) closeHowto(false);
    });
    for (const btn of ui.soundBtns) {
      if (btn) btn.addEventListener('click', toggleSound);
    }
    ui.btnPauseHud.addEventListener('click', pauseGame);
    ui.btnResume.addEventListener('click', resumeGame);
    ui.btnRestartPause.addEventListener('click', startGame);
    ui.btnMenuPause.addEventListener('click', goMenu);
    ui.btnAgain.addEventListener('click', startGame);
    ui.btnMenuResult.addEventListener('click', goMenu);
  }

  /* ==========================================================================
     FRAME LOOP
     ========================================================================== */
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    realTime += dt;
    // Adaptive render scale: GPU-accelerated browsers stay at full resolution.
    // If a machine is clearly struggling, gently lower the internal pixel count
    // (the DOM HUD and menu stay crisp) instead of stuttering.
    if (state === 'playing' && !document.hidden) {
      qualityTimer -= dt;
      if (qualityTimer <= 0) {
        qualityTime += dt;
        qualityCount++;
        if (qualityCount >= 28) {
          const avgFrame = qualityTime / qualityCount;
          qualityTime = 0;
          qualityCount = 0;
          if (avgFrame > 0.034 && renderQuality > 0.641 && W > 830) {
            renderQuality = Math.max(0.64, renderQuality - 0.12);
            resize();
            qualityTimer = 1.4;
          } else {
            qualityTimer = 1.6;
          }
        }
      }
    } else if (state !== 'playing') {
      qualityTimer = 1.8;
      qualityTime = 0;
      qualityCount = 0;
    }
    if (state === 'playing') {
      let t0 = debugMode ? performance.now() : 0;
      updateGame(dt);
      if (debugMode) framePerf.update = performance.now() - t0;
      renderGame(realTime);
    } else if (state === 'paused' || state === 'result') {
      renderGame(realTime);
    } else {
      renderMenu(realTime);
      drawWanted(realTime);
    }
  }

  /* ==========================================================================
     DEBUG API (?debug=1) — used by automated play-testing only.
     ========================================================================== */
  function buildDebugApi() {
    const findEnemy = function (type, high) {
      const list = enemies.filter(function (e) {
        return e.spawnT <= 0 && (!type || e.type === type) && lineOfSight(e.x, e.y, player.x, player.y);
      });
      if (list.length === 0) return null;
      list.sort(function (a, b) {
        return dist2D(a.x, a.y, player.x, player.y) - dist2D(b.x, b.y, player.x, player.y);
      });
      const e = list[0];
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 0.001;
      player.yaw = Math.atan2(dy, dx);
      const targetZ = e.height * (high === false ? 0.5 : 0.82);
      player.pitch = clamp(Math.atan2(targetZ - EYE_Z, d), -0.52, 0.5);
      return e;
    };
    window.__DOODLE_DEBUG__ = {
      getState: function () {
        return {
          state: state, wave: waveIndex + 1, waveState: waveState, waveName: WAVE_DEFS[waveIndex] ? WAVE_DEFS[waveIndex].name : '',
          score: score, shownScore: shownScore, health: health, ammo: ammo, reloading: reloading, reloadTimer: reloadTimer,
          enemies: enemies.length, queue: waveQueue.length, remaining: enemies.length + waveQueue.length,
          bossHp: bossEnemy ? bossEnemy.hp : null, bossMaxHp: bossEnemy ? bossEnemy.maxHp : null, bossEnraged: bossEnemy ? bossEnemy.enraged : null,
          player: { x: player.x, y: player.y, yaw: player.yaw, pitch: player.pitch },
          kills: kills, shotsFired: shotsFired, shotsHit: shotsHit, comboCount: comboCount, comboMultiplier: comboMultiplier, comboTimer: comboTimer, comboMax: comboMax,
          waveBannerVisible: ui.waveBanner.classList.contains('show'), pauseVisible: !ui.pause.classList.contains('hidden'), resultVisible: !ui.result.classList.contains('hidden'),
          resultTitle: ui.resultTitle.textContent, best: { score: best.score, wave: best.wave }, elapsed: elapsedRun,
          pointerLocked: !!document.pointerLockElement, aiming: aiming, aimingT: aimingT
        };
      },
      getEnemies: function () {
        return enemies.map(function (e) { return { id: e.id, type: e.type, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, spawnT: e.spawnT, enraged: e.enraged }; });
      },
      start: function () { startGame(); },
      pause: pauseGame,
      resume: resumeGame,
      toMenu: goMenu,
      setNoSpread: function (v) { debugNoSpread = !!v; },
      setGod: function (v) { debugGod = !!v; },
      teleport: function (x, y, yaw, pitch) {
        if (!circleHitsWall(x, y, PLAYER_RADIUS)) { player.x = x; player.y = y; }
        if (typeof yaw === 'number') player.yaw = yaw;
        if (typeof pitch === 'number') player.pitch = clamp(pitch, -0.52, 0.5);
        player.velX = 0; player.velY = 0;
        computeFlowField();
      },
      spawnAt: function (type, x, y) {
        if (!ENEMY_DEFS[type] || circleHitsWall(x, y, ENEMY_DEFS[type].radius)) return false;
        spawnEnemy(type, x, y, { instant: true, silent: true });
        updateHud();
        return true;
      },
      spawnHeartAt: function (x, y) { spawnPickup(x, y); pickups[pickups.length - 1] && (pickups[pickups.length - 1].t = 0); return pickups.length; },
      clearEnemies: function () { enemies.length = 0; bossEnemy = null; hideBossBar(); waveQueue = []; updateHud(); },
      aimNearest: function (type, high) { const e = findEnemy(type, high); return e ? { id: e.id, type: e.type, x: e.x, y: e.y, hp: e.hp } : null; },
      fire: function () { fireCooldown = 0; return fireShot(); },
      setAmmo: function (n) { ammo = clamp(Math.round(n), 0, MAG_SIZE); reloading = false; reloadTimer = 0; fireCooldown = 0; updateHud(); },
      hurt: function (n) { invuln = 0; damagePlayer(Math.abs(n), player.x + 1, player.y); },
      startWaveNow: function (i) {
        enemies.length = 0; projectiles.length = 0; pickups.length = 0; particles.length = 0; comicTexts.length = 0;
        nextEnemyId = 1; bossEnemy = null; hideBossBar();
        waveIndex = clamp(i, 0, WAVE_COUNT - 1) - 1;
        startWave(clamp(i, 0, WAVE_COUNT - 1));
      },
      waveClear: function () {
        enemies.length = 0; waveQueue = []; bossEnemy = null; hideBossBar();
        if (waveState === 'active') handleWaveCleared();
      },
      skipIntermission: function () { if (waveState === 'intermission') waveInterTimer = 0; },
      finishVictoryDelay: function () { if (waveState === 'victoryPending') victoryDelay = 0; },
      step: function (seconds) {
        const n = Math.max(1, Math.round(seconds / (1 / 60)));
        for (let i = 0; i < n; i++) {
          if (state !== 'playing') break;
          updateGame(1 / 60);
        }
        return { state: state, steps: n };
      },
      audioInfo: function () {
        return { ctx: audio.ctx ? audio.ctx.state : 'none', enabled: audio.enabled, musicOn: audio.musicOn, musicStep: audio.musicStep, soundOn: soundOn };
      },
      getPerf: function () { return Object.assign({}, framePerf); },
      getRenderSize: function () { return { w: W, h: H, viewportW: window.innerWidth, viewportH: window.innerHeight }; }
    };
  }

  /* ==========================================================================
     INIT
     ========================================================================== */
  function init() {
    collectUI();
    ART = window.DoodleArt;
    if (!ART || !window.DoodleAudio) {
      showFatal('游戏资源未能加载。请确认 js 文件夹与 index.html 在同一目录下。');
      return;
    }
    ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      showFatal('当前浏览器不支持 Canvas 2D，请换用新版 Edge、Chrome 或 Firefox。');
      return;
    }
    isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    debugMode = /(?:\?|&)debug=1(?:&|$)/.test(window.location.search);
    readSave();
    audio = new window.DoodleAudio();
    audio.enabled = soundOn;
    assets = {
      walls: ART.createWallTextures(),
      floors: ART.createFloorTiles(),
      enemies: ART.createEnemySprites(),
      heart: ART.createHeartSprite(),
      globs: ART.createProjectileSprites()
    };
    buildAtmosphere();
    buildHudFurniture();
    buildEnemyGuide();
    resize();
    resetRun();
    bindEvents();
    updateBestDom();
    updateSoundUI();
    drawWanted(0);
    state = 'menu';
    app.dataset.state = 'menu';
    ui.hud.classList.add('hidden');
    ui.hud.setAttribute('aria-hidden', 'true');
    if (debugMode) buildDebugApi();
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
