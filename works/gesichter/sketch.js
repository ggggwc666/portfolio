// ============================================================
// 包豪斯几何风格表情 · 互动工作台
// 画布 380 × 570
// 玩法一「互动表情」：鼠标行为触发表情 + 分区触摸（汤姆猫式）+ 点击挨一拳
// 玩法二「一拳剧场」：五幕默片叙事《一拳简史》
// 背景：六种可切换动效（经典视差 / 点阵 / 斜纹 / 波纹 / 方块阵 / 放射扇）
//       统一由「情绪能量」驱动，表情越激烈背景越活跃
// 图元：圆 / 半圆 / 四分之一圆 / 三角 / 矩形 / 弧
// ============================================================

const HEAD_X = 190;                       // 头部中心 x（固定基准）
const HEAD_Y = 286;                       // 头部中心 y（固定基准）
const BASE_D = 254;                       // 基准头径

// ---------- 全局状态：控制台直接修改这个对象 ----------
const state = {
  paper: '#f3ecde',
  ink: '#141210',
  red: '#c62a22',
  blue: '#1f4f9c',
  yellow: '#f0b62a',
  headSize: 254,
  eyeSize: 58,
  mouthSize: 70,
  pupilFollow: 1,
  parallax: 1,
  blinkRate: 1,
  expression: 'calm',
  hair: true,
  ears: true,
  nose: true,
  blush: true,
  signature: true,
  follow: true,
  pressMouth: true,
  autoBlink: true,
  sound: false,
  storyMode: false,                       // 默认「互动表情」玩法
  storyCaption: true,
  bgMotion: true,                         // 背景鼠标动态
  bgStyle: 0,                             // 背景动效：0经典 1点阵 2斜纹 3波纹 4方块 5放射
  bgSpeed: 1,                             // 背景速度倍率
  reactEmotion: true,                     // 自动表情反应
  touchReact: true,                       // 分区触摸（汤姆猫式）
  bubbles: true                           // 拟声气泡
};

// ---------- 表情预设：每个表情有独立眉 / 眼 / 嘴的几何造型 ----------
const EXPRESSIONS = {
  calm:      { label: '平静', glyph: '⌣', brow: 'flat',     eye: 'round',  mouth: 'smile',  cheek: 0.35 },
  happy:     { label: '开心', glyph: '◡', brow: 'high',     eye: 'arch',   mouth: 'grin',   cheek: 1.1  },
  shy:       { label: '害羞', glyph: '•', brow: 'soft',     eye: 'down',   mouth: 'pout',   cheek: 2.4  },
  surprised: { label: '惊讶', glyph: '○', brow: 'raise',    eye: 'wide',   mouth: 'o',      cheek: 0    },
  angry:     { label: '愤怒', glyph: '∧', brow: 'v',        eye: 'slash',  mouth: 'shout',  cheek: 0    },
  sad:       { label: '忧伤', glyph: '⌢', brow: 'invert',   eye: 'tear',   mouth: 'frown',  cheek: 0    },
  sleepy:    { label: '困倦', glyph: 'z', brow: 'low',      eye: 'line',   mouth: 'yawn',   cheek: 0    },
  silly:     { label: '搞怪', glyph: '≈', brow: 'mismatch', eye: 'wonky',  mouth: 'tongue', cheek: 0.6  }
};

// ---------- 鼠标行为 → 表情的触发说明 ----------
const REACTIONS = {
  calm:      '待机 · 移动鼠标试试',
  happy:     '悬停脸部 → 开心',
  shy:       '停在脸颊 → 害羞',
  surprised: '靠近额头 → 惊讶',
  angry:     '快速甩动鼠标 → 愤怒',
  sleepy:    '静止 2.5 秒 → 困倦'
};

// ---------- 五幕默片剧本《一拳简史》 ----------
const STORY = [
  { num: '01', title: '体面的早晨', mood: 'calm',
    caption: '早上九点，它还是一张体面的脸。',
    bruiseL: 0,    bruiseR: 0,    stars: 0, bandage: false, coffee: false, tone: 523 },
  { num: '02', title: '第一拳', mood: 'surprised',
    caption: '十点，左边挨了一记。谁打的？画外。',
    bruiseL: 1,    bruiseR: 0,    stars: 2, bandage: false, coffee: false, tone: 150 },
  { num: '03', title: '还手', mood: 'angry',
    caption: '它决定还手，结果被两边夹击了。',
    bruiseL: 0.9,  bruiseR: 0.9,  stars: 3, bandage: false, coffee: false, tone: 150 },
  { num: '04', title: '抽象派', mood: 'sad',
    caption: '中午，它已经不太像包豪斯了。',
    bruiseL: 1,    bruiseR: 0.75, stars: 4, bandage: true,  coffee: false, tone: 220 },
  { num: '05', title: '和解', mood: 'happy',
    caption: '下午各退一步，贴了膏药，喝了杯咖啡。',
    bruiseL: 0,    bruiseR: 0,    stars: 0, bandage: true,  coffee: true,  tone: 659 }
];

const STORY_INTERVAL = 3200;              // 自动演出每幕停留时间

// ---------- 背景动态元素 ----------
const BG_SHAPES = [
  { x: 76,  y: 104, type: 'dot', size: 12, col: 'blue'   },
  { x: 316, y: 152, type: 'tri', size: 13, col: 'red'    },
  { x: 44,  y: 236, type: 'bar', size: 16, col: 'yellow' },
  { x: 330, y: 336, type: 'dot', size: 9,  col: 'ink'    },
  { x: 104, y: 452, type: 'tri', size: 11, col: 'yellow' },
  { x: 268, y: 452, type: 'bar', size: 12, col: 'blue'   }
];
const TRAIL_COLS = [[198, 42, 34], [31, 79, 156], [240, 182, 42]];
let trail = [];                           // 鼠标轨迹残影
let prevTrailX = -999, prevTrailY = -999;

// ---------- 背景动效的时间与能量 ----------
let bgAcc = 0;                            // 背景时间累积（受速度倍率与表情能量影响）
let bgEnergy = 0.3;                       // 平滑后的「情绪能量」，越大背景越活跃
let chipSeeds = [];                       // 方块阵里每个小方块的随机种子

let tiltX = 0, tiltY = 0;                 // 头部视差
let pupilX = 0, pupilY = 0;               // 瞳孔偏移
let browLift = 0, mouthOpen = 0;
let blinkT = 0, nextBlink = 0, earStretch = 0;
let hasPointer = false;
let audioOsc = null;

// ---------- 表情反应状态 ----------
let reactMood = 'calm';
let mouseSpeed = 0;                       // 平滑后的鼠标速度
let lastMouseX = -999, lastMouseY = -999;
let lastMoveAt = 0;                       // 上次明显移动的时刻
let reactCooldownUntil = 0;
let lockMood = false;                     // 手动锁定表情

// ---------- 分区触摸（汤姆猫式） ----------
const TOUCH_ZONES = {
  head:  { label: '摸头',   mood: 'happy',     words: ['咕噜噜～', '舒服～', '呼噜…'],         tone: [523, 587, 659], dur: 1400 },
  earL:  { label: '拽左耳', mood: 'surprised', words: ['哎～别拽！', '耳朵要掉啦！'],        tone: [660, 440],      dur: 1300 },
  earR:  { label: '拽右耳', mood: 'surprised', words: ['哎～别拽！', '耳朵要掉啦！'],        tone: [660, 440],      dur: 1300 },
  eye:   { label: '戳眼睛', mood: 'surprised', words: ['别戳眼睛！', '哇！'],                tone: [880, 660],      dur: 900  },
  nose:  { label: '点鼻子', mood: 'silly',     words: ['哔！', '鼻子痒～'],                 tone: [784, 1046],     dur: 1000 },
  cheek: { label: '挠痒痒', mood: 'happy',     words: ['哈哈哈！', '咯咯咯！', '别挠啦～'],   tone: [523, 659, 784], dur: 1500 },
  chin:  { label: '挠下巴', mood: 'happy',     words: ['嘿嘿～', '好痒呀！'],               tone: [440, 554],      dur: 1300 }
};
let touchAct = null;                      // { kind, until, side, words, tick }
let bubble = null;                        // { text, x, y, life, until }
let lastTapZone = '', lastTapAt = 0;
let talk = null;                          // { chars, start, until, idx, text }
let micCtx = null, micAnalyser = null, micStream = null, micData = null;

// ---------- 伤势与剧情状态 ----------
let bruiseL = 0, bruiseR = 0;
let bruiseLTarget = 0, bruiseRTarget = 0;
let bruiseHoldUntil = 0;
let punchShake = 0;
let storyStep = 0;
let storyAuto = false;
let storyNextAt = 0;
const BRUISE = [91, 63, 122];             // 淤青紫青色

// ---------- 可选音效 ----------
function playTone(freq, dur) {
  if (!state.sound) return;
  try {
    if (typeof p5 === 'undefined' || !p5.Oscillator) return;
    if (getAudioContext().state !== 'running') userStartAudio();
    if (!audioOsc) {
      audioOsc = new p5.Oscillator('sine');
      audioOsc.amp(0);
      audioOsc.start();
    }
    audioOsc.freq(freq);
    audioOsc.amp(0.06, 0.01);
    setTimeout(function () { if (audioOsc) audioOsc.amp(0, 0.09); }, (dur || 0.09) * 1000);
  } catch (e) { /* 浏览器禁用音频时静默降级 */ }
}

function mouseMoved() { hasPointer = true; }
function mouseDragged() { hasPointer = true; }

function mousePressed() {
  hasPointer = true;
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) return;
  const now = millis();
  if (state.storyMode) { advanceStory(); return; }

  if (!state.touchReact) { takePunch(mouseX); showBubble('咚！', mouseX, 110); return; }

  const zone = hitZone(mouseX, mouseY);
  // 同一部位快速连点 = 拍脸，保留「挨一拳」玩法
  if (zone !== 'blank' && zone === lastTapZone && now - lastTapAt < 360) {
    takePunch(mouseX);
    showBubble('啪！别打脸！', mouseX, 110);
    lastTapAt = 0;
    return;
  }
  lastTapAt = now;
  lastTapZone = zone;

  if (zone === 'blank' || !TOUCH_ZONES[zone]) {
    takePunch(mouseX);
    showBubble('咚！', mouseX, 110);
    return;
  }
  triggerTouch(zone, mouseX, mouseY);
}

// 把画布坐标换算到头部局部坐标（半径 127），再判断摸到了哪个部位
function hitZone(mx, my) {
  const lx = (mx - (HEAD_X + tiltX)) / (state.headSize / BASE_D);
  const ly = (my - (HEAD_Y + tiltY)) / (state.headSize / BASE_D);
  if (state.hair && ly < -96 && Math.abs(lx) < 108) return 'head';
  if (state.ears && lx < -116 && ly > -56 && ly < 64) return 'earL';
  if (state.ears && lx > 116 && ly > -56 && ly < 64) return 'earR';
  if (ly > -66 && ly < -4 && Math.abs(lx) < 90) return 'eye';
  if (state.nose && lx > -22 && lx < 56 && ly > 18 && ly < 92) return 'nose';
  if (ly >= 90 && ly < 140 && Math.abs(lx) < 82) return 'chin';
  if (Math.abs(lx) > 52 && Math.abs(lx) < 126 && ly > 0 && ly < 92) return 'cheek';
  if (ly < -70 && Math.abs(lx) < 108) return 'head';
  return 'blank';
}

function triggerTouch(kind, x, y) {
  const cfg = TOUCH_ZONES[kind];
  if (!cfg) return;
  talk = null;
  touchAct = {
    kind: kind,
    until: millis() + cfg.dur,
    side: kind === 'earL' || kind === 'eye' ? -1 : 1,
    words: cfg.words,
    tick: 0,
    nextTick: 0
  };
  const word = cfg.words[Math.floor(Math.random() * cfg.words.length)];
  showBubble(word, x, 96);
  playTone(cfg.tone[0], 0.08);
  if (cfg.tone[1]) setTimeout(function () { playTone(cfg.tone[1], 0.08); }, 90);
  if (cfg.tone[2]) setTimeout(function () { playTone(cfg.tone[2], 0.09); }, 180);
  if (typeof updateStatus === 'function') updateStatus(pupilX, mouthOpen, 0, cfg.mood);
}

function showBubble(text, x, y) {
  if (!state.bubbles) return;
  bubble = {
    text: text,
    x: constrain(x, 78, 302),
    y: constrain(y, 52, 470),
    until: millis() + 1500,
    life: 1
  };
}

// 打字跟读：逐字张嘴 + 气泡复述
function startTalk(text) {
  const chars = Array.from(String(text || '').trim());
  if (!chars.length) return;
  touchAct = null;
  const display = chars.slice(0, 26).join('');
  talk = {
    text: display,
    chars: chars.slice(0, 26),
    start: millis(),
    until: millis() + chars.length * 165 + 400,
    idx: -1
  };
  showBubble('「' + display + '」', HEAD_X, 74);
  if (bubble) bubble.until = talk.until + 300;
}

function startMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
  return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
    micStream = stream;
    const AC = window.AudioContext || window.webkitAudioContext;
    micCtx = new AC();
    const src = micCtx.createMediaStreamSource(stream);
    micAnalyser = micCtx.createAnalyser();
    micAnalyser.fftSize = 256;
    src.connect(micAnalyser);
    micData = new Uint8Array(micAnalyser.frequencyBinCount);
    talk = null;
    touchAct = { kind: 'mic', until: Infinity, words: [], tick: 0, nextTick: 0 };
    showBubble('我在听…', HEAD_X, 96);
    if (bubble) bubble.until = Infinity;
    return true;
  });
}

function stopMic() {
  if (micStream) micStream.getTracks().forEach(function (t) { t.stop(); });
  if (micCtx) micCtx.close();
  micStream = null; micAnalyser = null; micCtx = null; micData = null;
  if (touchAct && touchAct.kind === 'mic') touchAct = null;
  if (bubble && bubble.until === Infinity) bubble.until = millis() + 400;
}

function micLevel() {
  if (!micAnalyser || !micData) return 0;
  micAnalyser.getByteTimeDomainData(micData);
  let sum = 0;
  for (let i = 0; i < micData.length; i++) {
    const v = (micData[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / micData.length) * 6);
}

// ---------- 剧情控制 ----------
function onStoryChanged() {
  punchShake = 1;
  if (storyAuto) storyNextAt = millis() + STORY_INTERVAL;
  playTone(STORY[storyStep].tone, 0.16);
  if (typeof syncUI === 'function') syncUI();
}

function advanceStory() {
  if (!state.storyMode) return;
  if (storyStep < STORY.length - 1) {
    storyStep++;
    onStoryChanged();
  } else if (storyAuto) {
    stopStoryAuto();
  } else {
    storyStep = 0;
    onStoryChanged();
  }
}

function setStoryStep(i) {
  storyStep = constrain(i, 0, STORY.length - 1);
  onStoryChanged();
}

function startStoryAuto() {
  state.storyMode = true;
  storyAuto = true;
  storyStep = 0;
  onStoryChanged();
  if (typeof syncUI === 'function') syncUI();
}

function stopStoryAuto() {
  storyAuto = false;
  if (typeof syncUI === 'function') syncUI();
}

function resetStory() {
  storyAuto = false;
  storyStep = 0;
  onStoryChanged();
}

// ---------- 自由模式的「挨一拳」 ----------
function takePunch(fromX) {
  if (fromX < HEAD_X) bruiseLTarget = 1;
  else bruiseRTarget = 1;
  bruiseHoldUntil = millis() + 2200;
  punchShake = 1;
  playTone(150, 0.22);
}

function doubleClicked() {
  if (!state.touchReact && typeof randomizeAll === 'function') randomizeAll();
}

function drawSpark(x, y, r) {
  beginShape();
  vertex(x, y - r);
  vertex(x + r * 0.26, y - r * 0.26);
  vertex(x + r, y);
  vertex(x + r * 0.26, y + r * 0.26);
  vertex(x, y + r);
  vertex(x - r * 0.26, y + r * 0.26);
  vertex(x - r, y);
  vertex(x - r * 0.26, y - r * 0.26);
  endShape(CLOSE);
}

// ============================================================
// 八种表情的独立几何造型（同一圆脸骨架，五官各不相同）
// ============================================================
function drawBrowBar(x, y, w, h, ang) {
  push();
  translate(x, y);
  rotate(ang);
  fill(state.ink);
  rect(-w / 2, -h / 2, w, h);
  pop();
}

function drawBrows(exp, lift) {
  const L = lift * 0.3;                    // 鼠标只做轻微浮动，不抹平表情特征
  switch (exp.brow) {
    case 'flat':
      drawBrowBar(-52, -74 - L, 58, 10, -0.05);
      drawBrowBar(54, -76 - L, 62, 10, 0.06);
      break;
    case 'high':
      drawBrowBar(-52, -82 - L, 54, 8, -0.12);
      drawBrowBar(54, -84 - L, 58, 8, 0.12);
      break;
    case 'soft':
      drawBrowBar(-52, -68 - L, 46, 7, 0.16);
      drawBrowBar(54, -68 - L, 46, 7, -0.16);
      break;
    case 'raise':
      drawBrowBar(-52, -88 - L, 48, 11, -0.22);
      drawBrowBar(54, -88 - L, 48, 11, 0.22);
      break;
    case 'v':
      drawBrowBar(-52, -70 - L, 68, 14, 0.36);
      drawBrowBar(54, -70 - L, 68, 14, -0.36);
      break;
    case 'invert':
      drawBrowBar(-52, -76 - L, 64, 11, -0.32);
      drawBrowBar(54, -76 - L, 64, 11, 0.32);
      break;
    case 'low':
      drawBrowBar(-52, -58 - L, 50, 9, -0.06);
      drawBrowBar(54, -58 - L, 50, 9, 0.06);
      break;
    case 'mismatch':
      drawBrowBar(-52, -88 - L, 52, 10, -0.24);
      drawBrowBar(54, -60 - L, 64, 14, 0.34);
      break;
  }
}

function drawEyeShape(style, side, eyeK, pupilX, pupilY, squash) {
  const x = side < 0 ? -48 : 52;
  const w = (side < 0 ? 58 : 64) * eyeK;
  const s = side < 0 ? 1 : -1;              // 内端方向：左眼内端在右，右眼内端在左
  const PAPER = state.paper, INK = state.ink, RED = state.red, BLUE = state.blue;

  push();
  translate(x, -20);
  scale(1, squash);
  noStroke();

  if (style === 'arch') {
    // 开心：两道向上弯起的笑眼
    noFill();
    stroke(INK);
    strokeWeight(9 * eyeK);
    arc(0, 6, w, 44 * eyeK, PI, TWO_PI);
    noStroke();
  } else if (style === 'line') {
    // 困倦：闭着的横线眼 + 下垂眼角
    fill(INK);
    rect(-w / 2, -2, w, 7);
    rect(side < 0 ? -w / 2 - 2 : w / 2 - 2, 3, 4, 10);
  } else if (style === 'down') {
    // 害羞：下垂半圆眼 + 低处小瞳
    fill(PAPER);
    arc(0, -10, w, 46 * eyeK, 0, PI, CHORD);
    fill(INK);
    ellipse(pupilX * 0.4, 8 + pupilY * 0.3, 16 * eyeK, 12 * eyeK);
    rect(-w / 2, -12, w, 5);
  } else if (style === 'wide') {
    // 惊讶：大圆眼 + 小瞳孔
    const ww = w * 1.32;
    fill(PAPER);
    ellipse(0, 0, ww, ww * 1.04);
    fill(INK);
    ellipse(pupilX * 0.55, pupilY * 0.55, 17 * eyeK, 17 * eyeK);
  } else if (style === 'slash') {
    // 愤怒：斜切上眼皮压出的凶眼
    fill(PAPER);
    quad(-w * 0.50, -8 - s * 10, w * 0.50, -8 + s * 10,
         w * 0.40, 26 * eyeK, -w * 0.40, 26 * eyeK);
    fill(INK);
    ellipse(pupilX * 0.5 - s * 5, 12, 14 * eyeK, 14 * eyeK);
    quad(-w * 0.54, -16 - s * 10, w * 0.54, -16 + s * 10,
         w * 0.54, -6 + s * 10, -w * 0.54, -6 - s * 10);
  } else if (style === 'tear') {
    // 忧伤：半垂眼 + 纸白泪滴（蓝脸上用白色才看得见）
    fill(PAPER);
    arc(0, -6, w, 44 * eyeK, 0, PI, CHORD);
    fill(INK);
    ellipse(pupilX * 0.4, 7 + pupilY * 0.3, 15 * eyeK, 13 * eyeK);
    rect(-w / 2, -8, w, 5);
    if (side < 0) {
      fill(PAPER);
      ellipse(-w * 0.34, 34, 12, 13);
      triangle(-w * 0.34 - 6, 32, -w * 0.34 + 6, 32, -w * 0.34, 54);
    }
  } else if (style === 'wonky') {
    // 搞怪：左眼同心圆，右眼红色星形
    if (side < 0) {
      fill(PAPER);
      ellipse(0, 0, w * 1.15, w * 1.15);
      noFill();
      stroke(BLUE);
      strokeWeight(5);
      ellipse(0, 0, w * 0.76, w * 0.76);
      noStroke();
      fill(INK);
      ellipse(pupilX * 0.4, pupilY * 0.4, 13 * eyeK, 13 * eyeK);
    } else {
      fill(RED);
      drawSpark(0, 0, w * 0.62);
      fill(PAPER);
      ellipse(pupilX * 0.3, pupilY * 0.3, 13 * eyeK, 13 * eyeK);
    }
  } else {
    // 平静：标准圆眼 + 圆瞳
    fill(PAPER);
    ellipse(0, 0, w, w);
    fill(INK);
    ellipse(pupilX, pupilY, 26 * eyeK, 26 * eyeK);
  }
  pop();
}

function drawMouth(exp, mouthOpen, lean) {
  const PAPER = state.paper, INK = state.ink, RED = state.red;
  const w = state.mouthSize;
  const open = constrain(mouthOpen, 0, 1);

  push();
  rotate(lean * 0.26);                     // 挨打时嘴跟着歪
  noStroke();
  switch (exp.mouth) {
    case 'grin': {
      const h = 30 + open * 44;
      fill(INK);
      arc(-2, 82, w * 1.18, h, 0, PI, CHORD);
      fill(PAPER);
      rect(-w * 0.48, 84, w * 0.96, 8);
      fill(RED);
      arc(-2, 96 + open * 14, w * 0.62, 18 + open * 20, 0, PI, CHORD);
      break;
    }
    case 'pout':
      fill(INK);
      arc(-2, 98, w * 0.46, 10 + open * 16, 0, PI, CHORD);
      fill(RED);
      ellipse(-2, 102, 8, 5);
      break;
    case 'o':
      fill(INK);
      ellipse(-2, 106, 36 + open * 8, 44 + open * 16);
      fill(RED);
      ellipse(-2, 118 + open * 4, 20, 14);
      break;
    case 'shout': {
      const h = 30 + open * 34;
      fill(INK);
      rect(-w * 0.52, 78, w * 1.04, h);
      fill(PAPER);
      for (let i = 0; i < 4; i++) {
        const tx = -w * 0.44 + i * (w * 0.24);
        triangle(tx, 78, tx + w * 0.20, 78, tx + w * 0.10, 91);
      }
      fill(RED);
      arc(-2, 78 + h, w * 0.70, 18, PI, TWO_PI, CHORD);
      break;
    }
    case 'frown':
      fill(INK);
      arc(-2, 118, w * 1.05, 28, PI, TWO_PI, CHORD);
      break;
    case 'yawn':
      fill(INK);
      ellipse(-2, 106, 34 + open * 6, 42 + open * 26);
      fill(RED);
      ellipse(-2, 118 + open * 6, 20, 20 + open * 12);
      fill(PAPER);
      rect(-15, 88, 28, 7);
      break;
    case 'tongue': {
      push();
      translate(-2, 96);
      rotate(-0.18);
      fill(INK);
      beginShape();
      vertex(-w * 0.55, -8);
      vertex(-w * 0.32, 6);
      vertex(-w * 0.10, -8);
      vertex(w * 0.12, 8);
      vertex(w * 0.36, -6);
      vertex(w * 0.55, 6);
      vertex(w * 0.45, 16);
      vertex(-w * 0.48, 16);
      endShape(CLOSE);
      fill(PAPER);
      rect(-w * 0.22, -4, 10, 10);
      fill(RED);
      rect(-2, 10, 18, 30);
      ellipse(7, 40, 18, 16);
      pop();
      break;
    }
    default:                              // 平静：浅浅的月牙笑
      fill(INK);
      arc(-2, 88, w, 18 + open * 40, 0, PI, CHORD);
      if (open > 0.35) {
        fill(RED);
        arc(-2, 92 + open * 8, w * 0.6, 14 * open + 6, 0, PI, CHORD);
      }
  }
  pop();
}

function drawMoodSymbol(mood) {
  const INK = state.ink, RED = state.red, YELLOW = state.yellow;
  noStroke();
  if (mood === 'happy') {
    for (let i = 0; i < 3; i++) {
      fill(i % 2 === 0 ? RED : YELLOW);
      push();
      translate(-112 - i * 6, -44 + i * 16);
      rotate(-0.5 + i * 0.5);
      rect(0, 0, 6, 18);
      pop();
      push();
      translate(112 + i * 6, -44 + i * 16);
      rotate(0.5 - i * 0.5);
      rect(-6, 0, 6, 18);
      pop();
    }
  } else if (mood === 'shy') {
    // 脸颊斜纹（反白压在腮红上）+ 一颗小红心
    fill(state.paper);
    for (let i = 0; i < 3; i++) {
      push();
      translate(-94 + i * 8, 34);
      rotate(-0.55);
      rect(0, 0, 3, 15);
      pop();
      push();
      translate(76 + i * 8, 28);
      rotate(-0.55);
      rect(0, 0, 3, 15);
      pop();
    }
    fill(RED);
    push();
    translate(132, -84);
    ellipse(-6, 0, 13, 13);
    ellipse(6, 0, 13, 13);
    triangle(-12, 4, 12, 4, 0, 19);
    pop();
  } else if (mood === 'surprised') {
    fill(RED);
    rect(104, -116, 8, 26);
    ellipse(108, -80, 9, 9);
    fill(YELLOW);
    push(); translate(-108, -96); rotate(-0.6); rect(0, 0, 5, 16); pop();
    push(); translate(116, -46); rotate(0.9); rect(0, 0, 5, 16); pop();
  } else if (mood === 'angry') {
    fill(RED);
    push(); translate(-100, -98); rotate(-0.5); rect(0, 0, 7, 24); pop();
    push(); translate(100, -102); rotate(0.5); rect(0, 0, 7, 24); pop();
    push(); translate(-112, -88); rotate(0.5); rect(0, 0, 7, 24); pop();
    push(); translate(112, -92); rotate(-0.5); rect(0, 0, 7, 24); pop();
  } else if (mood === 'sleepy') {
    fill(INK);
    textFont('Helvetica, Arial, sans-serif');
    textSize(18);
    textAlign(LEFT, BASELINE);
    text('Z', 94, -96);
    textSize(12);
    text('z', 114, -116);
  } else if (mood === 'silly') {
    fill(INK);
    textFont('Helvetica, Arial, sans-serif');
    textSize(26);
    textAlign(LEFT, BASELINE);
    text('?', 100, -96);
    fill(RED);
    ellipse(-108, -92, 9, 9);
  }
}

function setup() {
  pixelDensity(1);
  const cnv = createCanvas(380, 570);
  cnv.parent('canvas-holder');
  frameRate(60);
  nextBlink = millis() + 3200;
  lastMouseX = HEAD_X; lastMouseY = HEAD_Y;
  cnv.elt.addEventListener('mouseleave', function () { hasPointer = false; });
  cnv.elt.addEventListener('dblclick', function (e) { e.preventDefault(); });
  initBgSeeds();                          // 生成方块阵的随机种子
  if (typeof buildWorkbench === 'function') buildWorkbench();
}

// ---------- 鼠标行为 → 表情 ----------
function updateReaction() {
  const now = millis();
  const dx = mouseX - lastMouseX;
  const dy = mouseY - lastMouseY;
  const step = hasPointer ? Math.sqrt(dx * dx + dy * dy) : 0;
  mouseSpeed = lerp(mouseSpeed, step, 0.22);
  if (step > 2) lastMoveAt = now;
  lastMouseX = mouseX;
  lastMouseY = mouseY;

  if (!state.reactEmotion || lockMood || !hasPointer || state.storyMode) return;

  const onFace = dist(mouseX, mouseY, HEAD_X + tiltX, HEAD_Y + tiltY) < state.headSize / 2;
  const nearCheek = onFace &&
    Math.abs(mouseX - HEAD_X) > state.headSize * 0.18 &&
    mouseY > HEAD_Y - 10 && mouseY < HEAD_Y + 75;
  const nearForehead = onFace && mouseY < HEAD_Y - 72;

  let next = 'calm';
  if (mouseSpeed > 16) next = 'angry';
  else if (nearForehead) next = 'surprised';
  else if (nearCheek) next = 'shy';
  else if (onFace) next = 'happy';
  else if (now - lastMoveAt > 2600) next = 'sleepy';

  if (next !== reactMood && now > reactCooldownUntil) {
    const tones = { calm: 440, happy: 659, shy: 587, surprised: 784, angry: 220, sleepy: 294 };
    playTone(tones[next], 0.07);
    reactMood = next;
    reactCooldownUntil = now + 280;
  }
}

// ============================================================
// 背景：六种动效 + 统一的三块角标 + 磁吸小几何 + 鼠标轨迹
// 0 经典视差 / 1 点阵呼吸 / 2 斜纹流动 / 3 波纹扩散 / 4 方块阵 / 5 放射扇
// ============================================================
function initBgSeeds() {
  chipSeeds = [];                         // 方块阵：18 个随机小方块
  for (let i = 0; i < 18; i++) {
    chipSeeds.push({
      x: random(14, 366),                 // 初始横坐标
      y: random(14, 556),                 // 初始纵坐标
      s: random(7, 18),                   // 边长
      spin: random(-0.7, 0.7),            // 自转速度
      dy: random(0.18, 0.6),              // 上飘速度
      ph: random(TWO_PI)                   // 相位，避免整齐划一
    });
  }
}

// 1·点阵：网格圆点呼吸，鼠标附近的点变大并翻成方块
function bgDots(mx, my) {
  noStroke();
  const step = 26;
  for (let x = 13; x < width; x += step) {
    for (let y = 13; y < height; y += step) {
      const d = dist(x, y, mx, my);
      const near = Math.max(0, 1 - d / 130);                  // 0~1，越靠鼠标越大
      const pulse = Math.sin(bgAcc * 2 + (x + y) * 0.045) * 0.5 + 0.5;
      const s = 3 + pulse * 5 + near * 12 + bgEnergy * 5;
      fill(lerpColor(color(state.paper), color(state.ink), 0.18 + near * 0.5 + bgEnergy * 0.2));
      ellipse(x, y, s, s);
      if (near > 0.55) {                                      // 近处：旋成方块
        push();
        translate(x, y);
        rotate(bgAcc * 0.9 + d * 0.02);
        fill(near > 0.86 ? state.red : state.blue);
        rect(-s / 2, -s / 2, s, s);
        pop();
      }
    }
  }
}

// 2·斜纹：45° 条纹持续流动，能量高时夹进红色细线
function bgStripes() {
  push();
  translate(width / 2, height / 2);
  rotate(-PI / 4);
  noStroke();
  const step = 22;
  const shift = (bgAcc * 22) % step;
  const base = lerpColor(color(state.paper), color(state.ink), 0.13);
  for (let x = -540; x < 540; x += step) {
    fill(base);
    rect(x + shift, -540, 9, 1080);
    if (bgEnergy > 0.45) {                                  // 红色细线随能量淡入
      fill(198, 42, 34, 90 * Math.min(1, (bgEnergy - 0.45) * 2.2));
      rect(x + shift + step * 0.55, -540, 3, 1080);
    }
  }
  pop();
}

// 3·波纹：以鼠标为圆心不断外扩的同心圆
function bgRings(mx, my) {
  noFill();
  const c = color(state.ink);
  const count = 7 + Math.floor(bgEnergy * 8);
  const spread = 44;
  for (let i = 0; i < count; i++) {
    const r = (bgAcc * 86 + i * spread) % 470;               // 半径循环回卷
    if (r < 2) continue;
    const a = 1 - r / 470;
    stroke(red(c), green(c), blue(c), 96 * a);
    strokeWeight(1.6);
    ellipse(mx, my, r * 2, r * 2);
    if (i % 3 === 0 && bgEnergy > 0.4) {                     // 每隔三圈补一道红
      stroke(198, 42, 34, 88 * a * Math.min(1, bgEnergy));
      ellipse(mx, my, r * 2 + 4, r * 2 + 4);
    }
  }
  noStroke();
}

// 4·方块阵：细网格 + 小方块上飘，能量把它们从脸边推开
function bgChips() {
  const gc = color(state.ink);
  stroke(red(gc), green(gc), blue(gc), 24);
  strokeWeight(1);
  const gx = (bgAcc * 12) % 44;
  for (let x = -44; x <= width + 44; x += 44) line(x + gx, 0, x + gx, height);
  for (let y = 0; y <= height; y += 44) line(0, y, width, y);
  noStroke();
  for (let i = 0; i < chipSeeds.length; i++) {
    const c = chipSeeds[i];
    c.y -= c.dy * (60 * Math.min(deltaTime, 50) / 1000) * (0.8 + bgEnergy * 1.8);
    if (c.y < -26) c.y = height + 26;                        // 飘出顶部就从底部回来
    const d = dist(c.x, c.y, HEAD_X, HEAD_Y);
    const away = Math.max(0, 1 - d / 210) * bgEnergy * 26;   // 离脸越近推得越远
    const nx = (c.x - HEAD_X) / Math.max(d, 1);
    const ny = (c.y - HEAD_Y) / Math.max(d, 1);
    push();
    translate(c.x + Math.sin(bgAcc * 0.9 + c.ph) * 10 + nx * away,
              c.y + ny * away);
    rotate(bgAcc * c.spin + c.ph);
    const sz = c.s * (1 + bgEnergy * 0.45);
    if (i % 4 === 0) fill(state.red);
    else if (i % 4 === 1) fill(state.blue);
    else fill(lerpColor(color(state.paper), color(state.ink), 0.22));
    rect(-sz / 2, -sz / 2, sz, sz);
    pop();
  }
}

// 5·放射扇：以脸心为圆心的 36 瓣扇形缓慢旋转 + 环绕几何
function bgRadial() {
  const cx = HEAD_X + tiltX * 0.5, cy = HEAD_Y + tiltY * 0.5;
  push();
  translate(cx, cy);
  rotate(bgAcc * 0.22);
  noStroke();
  const n = 36;
  const R = 470;
  const ink = color(state.ink);                             // 扇瓣与骨架共用的墨色
  for (let i = 0; i < n; i++) {
    if (i % 2 !== 0) continue;                               // 只画偶数瓣，形成明暗交替
    const a0 = (TWO_PI / n) * i;
    fill(red(ink), green(ink), blue(ink), 24 + bgEnergy * 16);
    arc(0, 0, R, R, a0, a0 + TWO_PI / n, PIE);
  }
  // 一圈细环当骨架
  noFill();
  stroke(red(ink), green(ink), blue(ink), 45);
  strokeWeight(1);
  ellipse(0, 0, 348, 348);
  noStroke();
  // 12 个环绕几何：圆 / 方交替，随能量外扩
  for (let i = 0; i < 12; i++) {
    const ang = (TWO_PI / 12) * i + bgAcc * 0.4;
    const rr = 196 + Math.sin(bgAcc * 1.6 + i) * 12 + bgEnergy * 30;
    push();
    translate(Math.cos(ang) * rr, Math.sin(ang) * rr);
    rotate(ang * 2 + bgAcc * 0.5);
    noStroke();
    if (i % 3 === 0) fill(state.red);
    else if (i % 3 === 1) fill(state.blue);
    else fill(state.yellow);
    if (i % 2 === 0) rect(-5, -5, 10, 10);
    else ellipse(0, 0, 11, 11);
    pop();
  }
  pop();
}

function drawBackground(mx, my) {
  const INK = state.ink;
  const RED = state.red, BLUE = state.blue, YELLOW = state.yellow;
  const mOn = state.bgMotion ? 1 : 0;
  const style = mOn ? state.bgStyle : 0;   // 关掉背景动态时退回经典静态
  const bx = mOn ? (mx - HEAD_X) / HEAD_X : 0;
  const by = mOn ? (my - HEAD_Y) / HEAD_Y : 0;
  const colMap = { red: RED, blue: BLUE, yellow: YELLOW, ink: INK };

  // 背景时间：速度倍率 × 情绪能量，表情越激烈转得越快
  const dt = Math.min(deltaTime, 50) / 1000;
  bgAcc += dt * state.bgSpeed * (0.7 + bgEnergy * 0.9);

  // ---------- 底纹（六选一）----------
  if (style === 1) bgDots(mx, my);
  else if (style === 2) bgStripes();
  else if (style === 3) bgRings(mx, my);
  else if (style === 4) bgChips();
  else if (style === 5) bgRadial();

  // ---------- 三块海报角标：所有模式共用的骨架 ----------
  // 左下四分之一圆：慢速视差，能量高时半径外扩
  push();
  translate(bx * 7, by * 7);
  fill(RED);
  arc(0, height, 300 + bgEnergy * 30, 300 + bgEnergy * 30, -PI / 2, 0, PIE);
  pop();

  // 右上黄方块：中速视差 + 随鼠标旋转 + 能量自转
  push();
  translate(340 + bx * 14, 40 + by * 14);
  rotate(bx * 0.24 + bgAcc * 0.10 * bgEnergy);
  fill(YELLOW);
  rect(-40, -40, 80, 80);
  pop();

  // 左上黑短条：快速视差 + 随横向拉伸
  push();
  translate(bx * 20, by * 8);
  fill(INK);
  rect(0, 0, 58 + Math.abs(bx) * 22 + bgEnergy * 18, 14);
  pop();

  // ---------- 磁吸小几何（仅经典模式，避免和底纹打架）----------
  if (style === 0) {
    for (let i = 0; i < BG_SHAPES.length; i++) {
      const s = BG_SHAPES[i];
      let px = s.x + bx * (10 + i * 1.6);
      let py = s.y + by * (10 + i * 1.6);
      let scaleS = 1;
      if (state.bgMotion && hasPointer) {
        const d = dist(mx, my, px, py);
        if (d < 120 && d > 0.1) {
          const force = (1 - d / 120);
          px += Math.cos(Math.atan2(py - my, px - mx)) * force * 34;
          py += Math.sin(Math.atan2(py - my, px - mx)) * force * 34;
          scaleS = 1 + force * 0.45;
        }
      }
      push();
      translate(px, py);
      fill(colMap[s.col]);
      const r = s.size * scaleS;
      if (s.type === 'dot') ellipse(0, 0, r, r);
      else if (s.type === 'tri') triangle(0, -r * 0.7, r * 0.7, r * 0.6, -r * 0.7, r * 0.6);
      else rect(-r, -r * 0.18, r * 2, r * 0.36);
      pop();
    }
  }

  // ---------- 鼠标轨迹残影 ----------
  if (state.bgMotion && hasPointer) {
    const spd = dist(mouseX, mouseY, prevTrailX, prevTrailY);
    if (spd > 3 && frameCount % 3 === 0) {
      trail.push({
        x: mouseX, y: mouseY, life: 1,
        size: random(4, 9),
        col: TRAIL_COLS[frameCount % 3],
        square: frameCount % 2 === 0
      });
      if (trail.length > 26) trail.shift();
    }
    prevTrailX = mouseX; prevTrailY = mouseY;
  }
  for (let i = trail.length - 1; i >= 0; i--) {
    const p = trail[i];
    fill(p.col[0], p.col[1], p.col[2], 135 * p.life);
    if (p.square) rect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    else ellipse(p.x, p.y, p.size, p.size);
    p.life -= 0.045;
    p.size *= 0.97;
    if (p.life <= 0) trail.splice(i, 1);
  }
}

// ---------- 拟声气泡（包豪斯几何对话卡） ----------
function drawBubble() {
  if (!bubble || !state.bubbles) return;
  if (millis() > bubble.until) { bubble = null; return; }
  const life = bubble.until === Infinity ? 1 : Math.min(1, (bubble.until - millis()) / 350);
  const textStr = bubble.text;
  textFont('Helvetica, Arial, "PingFang SC", "Microsoft YaHei", sans-serif');
  textSize(13);
  const lines = [];
  let cur = '';
  for (let i = 0; i < textStr.length; i++) {
    if (cur && textWidth(cur + textStr[i]) > 250) { lines.push(cur); cur = ''; }
    cur += textStr[i];
  }
  if (cur) {
    if (lines.length && cur.length <= 3) lines[lines.length - 1] += cur;
    else lines.push(cur);
  }
  let bw = 0;
  for (let i = 0; i < lines.length; i++) bw = Math.max(bw, textWidth(lines[i]));
  bw = Math.min(310, bw + 26);
  const bh = 22 + lines.length * 19;
  const bx = constrain(bubble.x - bw / 2, 10, width - bw - 10);
  const by = constrain(bubble.y - bh, 12, height - bh - 12);

  push();
  noStroke();
  fill(state.yellow);
  rect(bx + 4, by + 4, bw, bh);
  fill(state.paper);
  stroke(state.ink);
  strokeWeight(2);
  rect(bx, by, bw, bh);
  // 尖角尾巴朝下指向脸
  fill(state.paper);
  triangle(bubble.x - 7, by + bh - 1, bubble.x + 7, by + bh - 1, bubble.x, by + bh + 11);
  stroke(state.ink);
  line(bubble.x - 7, by + bh, bubble.x, by + bh + 11);
  line(bubble.x, by + bh + 11, bubble.x + 7, by + bh);
  // 左上角红色小方标
  noStroke();
  fill(state.red);
  rect(bx, by, 8, 8);
  fill(state.ink);
  textAlign(CENTER, TOP);
  for (let i = 0; i < lines.length; i++) {
    text(lines[i], bx + bw / 2, by + 10 + i * 19);
  }
  pop();
}

function draw() {
  const PAPER = state.paper;
  const INK = state.ink;
  const RED = state.red;
  const BLUE = state.blue;
  const YELLOW = state.yellow;

  const now = millis();
  const sc = state.storyMode ? STORY[storyStep] : null;
  let mood;
  if (sc) mood = sc.mood;
  else if (lockMood) mood = state.expression;
  else if (state.reactEmotion) mood = reactMood;
  else mood = state.expression;

  // 分区触摸 / 跟读：临时接管表情与动作
  let touchAmt = 0, touchKind = '';
  if (touchAct && now < touchAct.until && !sc) {
    touchAmt = Math.min(1, (touchAct.until - now) / 320);
    touchKind = touchAct.kind;
    if (touchKind === 'mic') mood = 'happy';
    else mood = TOUCH_ZONES[touchKind].mood;
    if (mouseIsPressed && state.touchReact && touchKind !== 'mic') {
      touchAct.until = now + 420;          // 按住持续抚摸 / 挠痒
      if (now > touchAct.nextTick) {
        touchAct.nextTick = now + 620;
        const w = touchAct.words[Math.floor(Math.random() * touchAct.words.length)];
        showBubble(w, mouseX, 96);
        playTone(TOUCH_ZONES[touchKind].tone[Math.floor(Math.random() * TOUCH_ZONES[touchKind].tone.length)], 0.06);
      }
    }
  }
  let talkOpen = 0;
  if (talk && now < talk.until && !sc) {
    mood = 'happy';
    const idx = Math.floor((now - talk.start) / 165);
    if (idx !== talk.idx && idx < talk.chars.length) {
      talk.idx = idx;
      const c = talk.chars[idx].charCodeAt(0) || 0;
      playTone(320 + (c % 13) * 28, 0.06);
    }
    talkOpen = 0.35 + 0.65 * Math.abs(Math.sin((now - talk.start) * 0.021));
  }
  if (touchKind === 'mic') {
    const lv = micLevel();
    talkOpen = lv > 0.08 ? constrain(0.25 + lv * 1.2, 0, 1) : 0;
    if (bubble && bubble.until === Infinity) {
      bubble.text = lv > 0.14 ? '嗯嗯！' : '我在听…';
      if (lv > 0.14 && now > (touchAct.nextTick || 0)) {
        touchAct.nextTick = now + 700;
        playTone(360 + Math.floor(lv * 240), 0.06);
      }
    }
  }
  const exp = EXPRESSIONS[mood] || EXPRESSIONS.calm;
  const faceScale = state.headSize / BASE_D;
  const eyeK = state.eyeSize / 58;

  // 触摸专属动作量
  let touchTX = 0, touchTY = 0, touchRot = 0;
  let touchEarL = 0, touchEarR = 0, touchNose = 0, touchMouth = 0, touchBlush = 0;
  let touchEyeL = 1, touchEyeR = 1;
  const a = touchAmt, t = now * 0.001;
  if (a > 0) {
    if (touchKind === 'head') {
      touchTY = Math.sin(t * 8) * 4 * a;
      touchRot = Math.sin(t * 8) * 0.045 * a;
      touchEyeL = touchEyeR = 1 - 0.22 * a;
      touchBlush = 0.3 * a;
    } else if (touchKind === 'earL' || touchKind === 'earR') {
      const s = touchKind === 'earL' ? -1 : 1;
      if (s < 0) touchEarL = a; else touchEarR = a;
      touchRot = s * 0.13 * a;
      touchTY = 5 * a;
      touchEyeL = touchEyeR = 1 - 0.16 * a;
    } else if (touchKind === 'eye') {
      if (touchAct.side < 0) touchEyeL = 1 - 0.72 * a;
      else touchEyeR = 1 - 0.72 * a;
      touchTY = 3 * a;
    } else if (touchKind === 'nose') {
      touchNose = 0.42 * a;
      touchRot = -0.03 * a;
    } else if (touchKind === 'cheek') {
      touchTX = Math.sin(t * 26) * 4 * a;
      touchRot = Math.sin(t * 26) * 0.045 * a;
      touchMouth = 0.55 * a;
      touchBlush = 0.9 * a;
    } else if (touchKind === 'chin') {
      touchMouth = 0.9 * a;
      touchTY = -4 * a;
      touchRot = Math.sin(t * 10) * 0.03 * a;
    }
  }

  background(PAPER);
  noStroke();

  let mx = hasPointer ? mouseX : HEAD_X;
  let my = hasPointer ? mouseY : HEAD_Y;

  // 背景能量：表情强度 + 鼠标速度 + 伤势，平滑后驱动背景的活跃度
  let moodEnergy = 0.25;
  if (mood === 'happy') moodEnergy = 0.60;
  else if (mood === 'surprised') moodEnergy = 0.80;
  else if (mood === 'angry') moodEnergy = 1.15;
  else if (mood === 'shy') moodEnergy = 0.42;
  else if (mood === 'sad') moodEnergy = 0.32;
  else if (mood === 'sleepy') moodEnergy = 0.05;
  else if (mood === 'silly') moodEnergy = 0.70;
  moodEnergy += mouthOpen * 0.5 + Math.min(mouseSpeed / 40, 0.5) + Math.max(bruiseL, bruiseR) * 0.4;
  bgEnergy = lerp(bgEnergy, Math.min(moodEnergy, 1.4), 0.08);

  // ---------------- 背景动态 ----------------
  drawBackground(mx, my);

  // ---------------- 剧情与伤势推进 ----------------
  if (state.storyMode) {
    bruiseLTarget = sc.bruiseL;
    bruiseRTarget = sc.bruiseR;
    if (storyAuto && millis() >= storyNextAt) advanceStory();
  } else if (millis() > bruiseHoldUntil) {
    bruiseLTarget = 0;
    bruiseRTarget = 0;
  }
  bruiseL = lerp(bruiseL, bruiseLTarget, 0.10);
  bruiseR = lerp(bruiseR, bruiseRTarget, 0.10);
  punchShake = lerp(punchShake, 0, 0.12);

  let hurt = Math.max(bruiseL, bruiseR);
  let lean = bruiseL - bruiseR;

  // ---------------- 头部视差与表情反应 ----------------
  let targetTiltX = constrain((mx - HEAD_X) * 0.035, -9, 9) * state.parallax;
  let targetTiltY = constrain((my - HEAD_Y) * 0.025, -7, 7) * state.parallax;
  tiltX = lerp(tiltX, targetTiltX, 0.10);
  tiltY = lerp(tiltY, targetTiltY, 0.10);
  updateReaction();

  let followK = state.follow ? state.pupilFollow : 0;
  let targetPupilX = constrain((mx - HEAD_X) * 0.075, -12, 12) * followK;
  let targetPupilY = constrain((my - HEAD_Y) * 0.075, -11, 11) * followK;
  if (mood === 'shy') targetPupilY += 6;                 // 害羞时视线往下
  pupilX = lerp(pupilX, targetPupilX, 0.12);
  pupilY = lerp(pupilY, targetPupilY, 0.12);

  let mouseBrow = hasPointer ? constrain(map(my, 40, 430, 9, -4), -4, 9) : 0;
  browLift = lerp(browLift, mouseBrow, 0.10);

  let onFace = hasPointer && dist(mx, my, HEAD_X + tiltX, HEAD_Y + tiltY) < state.headSize / 2;
  let hoverOpen = onFace ? 0.05 : 0;       // 悬停不再把每个表情的嘴都撑成同一形状
  let pressOpen = state.pressMouth && mouseIsPressed ? 1 : 0;
  mouthOpen = lerp(mouthOpen, Math.max(hoverOpen, pressOpen, touchMouth, talkOpen), 0.22);

  earStretch = lerp(earStretch, constrain((mx - HEAD_X) * 0.006, -1, 1) * state.parallax, 0.10);

  if (state.autoBlink && millis() > nextBlink && blinkT === 0) {
    blinkT = 0.001;
    nextBlink = millis() + random(3600, 7000) / state.blinkRate;
    playTone(330, 0.05);
  }
  if (blinkT > 0) {
    blinkT += 1 / 6;
    if (blinkT >= 1) blinkT = 0;
  }
  let blinkAmt = blinkT > 0 ? sin(blinkT * PI) : 0;

  // ---------------- 脸部整体 ----------------
  push();
  translate(HEAD_X + tiltX + lean * 10 + touchTX + random(-1, 1) * punchShake * 9,
            HEAD_Y + tiltY + touchTY + random(-1, 1) * punchShake * 9);
  rotate(lean * 0.13 + touchRot + random(-1, 1) * punchShake * 0.025);
  scale(faceScale);

  if (state.ears) {
    fill(RED);
    arc(-BASE_D / 2, 4, 54 - earStretch * 14 + touchEarL * 58, 96 + touchEarL * 34, PI / 2, PI * 1.5, CHORD);
    fill(YELLOW);
    arc(BASE_D / 2, 4, 54 + earStretch * 14 + touchEarR * 58, 96 + touchEarR * 34, -PI / 2, PI / 2, CHORD);
  }

  fill(BLUE);
  ellipse(0, 0, BASE_D, BASE_D);

  if (state.hair) {
    fill(INK);
    arc(0, 0, BASE_D, BASE_D, 4.00, 5.42, CHORD);
  }

  // 眉毛：每种表情独立造型
  drawBrows(exp, browLift);

  // 眼睛：眨眼 + 挨打肿胀统一压扁，再叠加各表情专属眼形
  let blinkSq = 1 - blinkAmt * 0.92;
  let lSq = constrain(blinkSq * touchEyeL * (1 - bruiseL * 0.86 + bruiseR * 0.14), 0.10, 1.4);
  let rSq = constrain(blinkSq * touchEyeR * (1 - bruiseR * 0.86 + bruiseL * 0.14), 0.10, 1.4);

  if (bruiseL > 0.03) {
    fill(BRUISE[0], BRUISE[1], BRUISE[2], 185 * bruiseL);
    ellipse(-48, -18, 76, 68);
  }
  if (bruiseR > 0.03) {
    fill(BRUISE[0], BRUISE[1], BRUISE[2], 185 * bruiseR);
    ellipse(52, -18, 82, 72);
  }

  drawEyeShape(exp.eye, -1, eyeK, pupilX, pupilY, lSq);
  drawEyeShape(exp.eye, 1, eyeK, pupilX, pupilY, rSq);

  // 鼻子
  if (state.nose) {
    push();
    translate(18, 58);
    rotate(lean * 0.28);
    scale(1 + touchNose);
    translate(-18, -58);
    fill(lerpColor(color(YELLOW), color(RED), Math.max(hurt * 0.85, touchNose * 1.8)));
    triangle(-4, 30, -4, 88, 40, 88);
    pop();
  }

  // 嘴：每种表情独立造型
  drawMouth(exp, mouthOpen, lean);

  fill(RED);
  rect(72, 102 + mouthOpen * 3, 13, 13);

  if (state.blush) {
    let cheekS = 1 + (mouthOpen * 0.35 + exp.cheek * 0.5 + touchBlush);
    fill(RED);
    ellipse(-84, 40, 20 * cheekS, 20 * cheekS);
    ellipse(84, 32, 16 * cheekS, 16 * cheekS);
  }

  // 脸颊淤青
  if (bruiseL > 0.03) {
    fill(BRUISE[0], BRUISE[1], BRUISE[2], 150 * bruiseL);
    ellipse(-80, 52, 54 * bruiseL, 42 * bruiseL);
  }
  if (bruiseR > 0.03) {
    fill(BRUISE[0], BRUISE[1], BRUISE[2], 150 * bruiseR);
    ellipse(80, 52, 54 * bruiseR, 42 * bruiseR);
  }

  // 剧情道具
  if (sc && sc.bandage) {
    push();
    translate(-78, 48);
    rotate(-0.45);
    fill(PAPER);
    rect(-24, -7, 48, 14);
    fill(RED);
    rect(-5, -3, 10, 6);
    fill(INK);
    rect(-20, -3, 4, 6);
    rect(16, -3, 4, 6);
    pop();
  }
  if (sc && sc.coffee) {
    push();
    translate(112, 138);
    fill(PAPER);
    rect(-13, -7, 26, 22);
    fill(INK);
    arc(13, 3, 12, 12, -PI / 2, PI / 2, CHORD);
    fill(RED);
    rect(-7, -17, 3, 10);
    rect(3, -19, 3, 12);
    pop();
  }

  // 表情专属符号（挨打时让位给星星与淤青）
  if (!sc && hurt < 0.25) drawMoodSymbol(mood);

  // 星星
  let starCount = sc ? sc.stars : (hurt > 0.2 ? 3 : 0);
  let starPts = [[-140, -76, 15], [136, -34, 12], [-118, 96, 10], [144, 88, 9]];
  for (let i = 0; i < Math.min(starCount, starPts.length); i++) {
    fill(i % 2 === 0 ? YELLOW : RED);
    drawSpark(starPts[i][0], starPts[i][1], starPts[i][2] * (sc ? 1 : hurt));
  }

  pop();

  // 固定标识
  if (state.signature) {
    push();
    translate(356, 470);
    rotate(-PI / 2);
    fill(INK);
    textFont('Helvetica, Arial, sans-serif');
    textSize(10);
    textAlign(LEFT, BASELINE);
    text('GESICHTER · 1923', 0, 0);
    pop();
  }

  // 拟声气泡
  drawBubble();

  // 默片字幕卡（仅剧场模式）
  if (state.storyMode && state.storyCaption && sc) {
    push();
    fill(INK);
    rect(20, 486, 340, 58);
    textFont('Helvetica, Arial, "PingFang SC", "Microsoft YaHei", sans-serif');
    textAlign(LEFT, BASELINE);
    fill(YELLOW);
    textSize(9);
    text('ACT ' + sc.num + ' / 05 · ' + sc.title, 30, 503);
    fill(PAPER);
    textSize(11);
    text(sc.caption, 30, 527);
    pop();
  }

  // 控制台状态反馈
  if (typeof updateStatus === 'function' && frameCount % 8 === 0) {
    updateStatus(pupilX, mouthOpen, hurt, mood);
  }
}
