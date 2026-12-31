// ============================================================
// 包豪斯表情互动工作台 · 控制台逻辑
// 负责把界面控件映射到 sketch.js 里的全局 state
// ============================================================

const DEFAULT_STATE = JSON.parse(JSON.stringify(state));

const PALETTES = [
  { name: '经典', paper: '#f3ecde', ink: '#141210', red: '#c62a22', blue: '#1f4f9c', yellow: '#f0b62a' },
  { name: '黑白', paper: '#e8e6e1', ink: '#111111', red: '#6f6c68', blue: '#2b2a28', yellow: '#bdb8ae' },
  { name: '暖调', paper: '#f6e8d8', ink: '#2b1b16', red: '#d9482b', blue: '#b25c2e', yellow: '#e8a52c' },
  { name: '冷调', paper: '#e6edf0', ink: '#12222e', red: '#c1432f', blue: '#1b5e9e', yellow: '#6fa8a0' }
];

// 六种背景动效：图标用极简 SVG 示意各自的纹理
const BG_ICONS = {
  classic: '<g fill="currentColor"><circle cx="9" cy="8" r="4.5"/><rect x="24" y="3" width="9" height="9"/><rect x="4" y="17" width="12" height="2.6"/></g>',
  dots: '<g fill="currentColor"><circle cx="6" cy="6" r="1.6"/><circle cx="15" cy="6" r="2.2"/><circle cx="24" cy="6" r="1.6"/><circle cx="33" cy="6" r="1.6"/><circle cx="6" cy="13" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="24" cy="13" r="1.6"/><circle cx="33" cy="13" r="2.4"/><circle cx="6" cy="20" r="2.2"/><circle cx="15" cy="20" r="1.6"/><circle cx="24" cy="20" r="1.6"/><circle cx="33" cy="20" r="1.6"/></g>',
  stripes: '<g stroke="currentColor" stroke-width="2.6"><line x1="-2" y1="20" x2="10" y2="2"/><line x1="8" y1="22" x2="20" y2="4"/><line x1="18" y1="22" x2="30" y2="4"/><line x1="28" y1="22" x2="40" y2="4"/></g>',
  rings: '<g fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="18" cy="12" r="4"/><circle cx="18" cy="12" r="8"/><circle cx="18" cy="12" r="12"/></g>',
  chips: '<g fill="currentColor"><rect x="4" y="4" width="6" height="6"/><rect x="16" y="2" width="8" height="8"/><rect x="27" y="6" width="5" height="5"/><rect x="8" y="14" width="7" height="7"/><rect x="22" y="16" width="6" height="6"/></g>',
  radial: '<g stroke="currentColor" stroke-width="1.8"><line x1="18" y1="12" x2="6" y2="2"/><line x1="18" y1="12" x2="18" y2="1"/><line x1="18" y1="12" x2="31" y2="3"/><line x1="18" y1="12" x2="33" y2="14"/><line x1="18" y1="12" x2="28" y2="22"/><line x1="18" y1="12" x2="12" y2="22"/><line x1="18" y1="12" x2="3" y2="16"/></g>'
};
const BG_STYLES = [
  { key: 'classic', label: '经典视差' },
  { key: 'dots',    label: '点阵呼吸' },
  { key: 'stripes', label: '斜纹流动' },
  { key: 'rings',   label: '波纹扩散' },
  { key: 'chips',   label: '方块阵' },
  { key: 'radial',  label: '放射扇' }
];

const PART_CHIPS = [  { key: 'hair', label: '头发' },
  { key: 'ears', label: '耳朵' },
  { key: 'nose', label: '鼻子' },
  { key: 'blush', label: '腮红' },
  { key: 'signature', label: '标识' }
];

const MOTION_CHIPS = [
  { key: 'follow', label: '视线跟随' },
  { key: 'pressMouth', label: '按住张嘴' },
  { key: 'autoBlink', label: '自动眨眼' },
  { key: 'bgMotion', label: '背景动态' },
  { key: 'reactEmotion', label: '表情反应' },
  { key: 'touchReact', label: '分区触摸' },
  { key: 'bubbles', label: '拟声气泡' },
  { key: 'sound', label: '音效' }
];

const STORY_CHIPS = [
  { key: 'storyMode', label: '剧情模式' },
  { key: 'storyCaption', label: '显示字幕' }
];

const SLIDERS = [
  { id: 's-head', out: 'o-head', key: 'headSize', fmt: v => Math.round(v) },
  { id: 's-eye', out: 'o-eye', key: 'eyeSize', fmt: v => Math.round(v) },
  { id: 's-mouth', out: 'o-mouth', key: 'mouthSize', fmt: v => Math.round(v) },
  { id: 's-pupil', out: 'o-pupil', key: 'pupilFollow', fmt: v => Number(v).toFixed(2) },
  { id: 's-parallax', out: 'o-parallax', key: 'parallax', fmt: v => Number(v).toFixed(2) },
  { id: 's-blink', out: 'o-blink', key: 'blinkRate', fmt: v => Number(v).toFixed(1) },
  { id: 's-bgspeed', out: 'o-bgspeed', key: 'bgSpeed', fmt: v => Number(v).toFixed(1) + '×' }
];

const COLOR_INPUTS = [
  { id: 'c-paper', key: 'paper' },
  { id: 'c-ink', key: 'ink' },
  { id: 'c-red', key: 'red' },
  { id: 'c-blue', key: 'blue' },
  { id: 'c-yellow', key: 'yellow' }
];

function $(id) { return document.getElementById(id); }

// ---------------- 初始化 ----------------
function buildWorkbench() {
  buildStory();
  buildExpressions();
  buildBackdrops();
  buildPalettes();
  buildChips('part-toggles', PART_CHIPS);
  buildChips('motion-toggles', MOTION_CHIPS);
  buildChips('story-toggles', STORY_CHIPS);
  bindColors();
  bindSliders();
  bindActions();
  syncUI();
}

function buildStory() {
  const wrap = $('story-steps');
  wrap.innerHTML = '';
  STORY.forEach(function (s, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'story-step';
    b.dataset.index = i;
    b.textContent = s.num;
    b.title = s.title;
    b.addEventListener('click', function () {
      state.storyMode = true;
      setStoryStep(i);
      syncUI();
    });
    wrap.appendChild(b);
  });
}

function syncStoryUI() {
  const sc = STORY[storyStep];
  document.querySelectorAll('.story-step').forEach(function (b) {
    const i = Number(b.dataset.index);
    b.classList.toggle('active', i === storyStep && state.storyMode);
    b.classList.toggle('done', i < storyStep && state.storyMode);
  });
  $('story-title').textContent = 'ACT ' + sc.num + ' / 05 · ' + sc.title;
  $('story-caption').textContent = sc.caption;
  const autoBtn = $('btn-story-auto');
  autoBtn.textContent = storyAuto ? '■ 停止演出' : '▶ 自动演出';
  autoBtn.classList.toggle('playing', storyAuto);
}

function buildExpressions() {
  const grid = $('expression-grid');
  grid.innerHTML = '';
  Object.keys(EXPRESSIONS).forEach(function (key, i) {
    const e = EXPRESSIONS[key];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'exp-btn';
    b.dataset.key = key;
    b.innerHTML = '<span class="num">' + String(i + 1).padStart(2, '0') + '</span>' +
                  '<span class="name">' + e.label + '</span>' +
                  '<span class="glyph">' + e.glyph + '</span>';
    b.addEventListener('click', function () { setExpression(key); });
    grid.appendChild(b);
  });
}

function buildBackdrops() {
  const wrap = $('bg-grid');
  wrap.innerHTML = '';
  BG_STYLES.forEach(function (s, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bg-btn';
    b.dataset.index = i;
    b.title = '切换到「' + s.label + '」背景';
    b.innerHTML = '<svg class="bg-ico" viewBox="0 0 36 24" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
                  BG_ICONS[s.key] + '</svg>' + s.label;
    b.addEventListener('click', function () { setBackdrop(i); });
    wrap.appendChild(b);
  });
}

// 切换背景：顺手把背景动态打开，避免"切了却不动"
function setBackdrop(i) {
  state.bgStyle = Math.max(0, Math.min(BG_STYLES.length - 1, i));
  state.bgMotion = true;
  syncUI();
  playTone(523 + state.bgStyle * 62, 0.06);
}

function buildPalettes() {
  const wrap = $('palette-presets');
  wrap.innerHTML = '';
  PALETTES.forEach(function (p, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pal-btn';
    b.dataset.index = i;
    b.title = '应用「' + p.name + '」配色';
    const sw = [p.red, p.blue, p.yellow, p.ink].map(c => '<i style="background:' + c + '"></i>').join('');
    b.innerHTML = '<span class="swatches">' + sw + '</span>' + p.name;
    b.addEventListener('click', function () {
      ['paper', 'ink', 'red', 'blue', 'yellow'].forEach(k => { state[k] = p[k]; });
      syncUI();
      playTone(587, 0.06);
    });
    wrap.appendChild(b);
  });
}

function buildChips(containerId, list) {
  const wrap = $(containerId);
  wrap.innerHTML = '';
  list.forEach(function (item) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.key = item.key;
    b.textContent = item.label;
    b.addEventListener('click', function () {
      state[item.key] = !state[item.key];
      syncUI();
      playTone(state[item.key] ? 659 : 392, 0.05);
    });
    wrap.appendChild(b);
  });
}

function bindColors() {
  COLOR_INPUTS.forEach(function (item) {
    $(item.id).addEventListener('input', function (e) {
      state[item.key] = e.target.value;
      updateCode();
      markCustomPalette();
    });
  });
}

function bindSliders() {
  SLIDERS.forEach(function (s) {
    const el = $(s.id);
    el.value = state[s.key];
    el.addEventListener('input', function (e) {
      state[s.key] = Number(e.target.value);
      $(s.out).textContent = s.fmt(state[s.key]);
      updateCode();
    });
  });
}

function bindActions() {
  $('mode-react').addEventListener('click', function () {
    state.storyMode = false;
    storyAuto = false;
    syncUI();
    playTone(494, 0.06);
  });
  $('mode-story').addEventListener('click', function () {
    state.storyMode = true;
    syncUI();
    playTone(392, 0.06);
  });
  $('btn-lock-mood').addEventListener('click', function () {
    lockMood = !lockMood;
    state.storyMode = false;
    storyAuto = false;
    syncUI();
    playTone(lockMood ? 659 : 392, 0.06);
  });
  $('btn-next-act').addEventListener('click', function () {
    state.storyMode = true;
    advanceStory();
    syncUI();
  });
  $('btn-story-auto').addEventListener('click', function () {
    if (storyAuto) stopStoryAuto();
    else startStoryAuto();
    syncUI();
  });
  $('btn-story-reset').addEventListener('click', function () {
    state.storyMode = true;
    resetStory();
    syncUI();
  });
  $('btn-punch').addEventListener('click', function () {
    state.storyMode = false;
    if (typeof takePunch === 'function') takePunch(HEAD_X - 60);
    syncUI();
  });
  // 打字跟读
  $('btn-talk').addEventListener('click', function () {
    const v = $('talk-input').value;
    if (!v.trim()) { $('talk-input').focus(); return; }
    state.storyMode = false;
    syncUI();
    if (typeof startTalk === 'function') startTalk(v);
  });
  $('talk-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') $('btn-talk').click();
  });
  // 麦克风跟读
  $('btn-mic').addEventListener('click', function () {
    if (touchAct && touchAct.kind === 'mic') {
      if (typeof stopMic === 'function') stopMic();
      this.textContent = '麦克风跟读';
      this.classList.remove('active');
      $('mic-status').textContent = '';
      return;
    }
    const btn = this;
    $('mic-status').textContent = '请求权限…';
    Promise.resolve(typeof startMic === 'function' && startMic()).then(function (ok) {
      if (ok) {
        state.storyMode = false;
        syncUI();
        btn.textContent = '停止跟读';
        btn.classList.add('active');
        $('mic-status').textContent = '对着麦克风说话，它会张嘴跟着动';
      } else {
        $('mic-status').textContent = '浏览器不支持麦克风，试试打字跟读';
      }
    }).catch(function () {
      $('mic-status').textContent = '未授权麦克风，试试打字跟读';
    });
  });
  $('btn-random').addEventListener('click', randomizeAll);
  $('btn-reset').addEventListener('click', function () {
    Object.assign(state, DEFAULT_STATE);
    lockMood = false;
    if (typeof stopMic === 'function') stopMic();
    talk = null; touchAct = null; bubble = null;
    $('btn-mic').textContent = '麦克风跟读';
    $('btn-mic').classList.remove('active');
    $('mic-status').textContent = '';
    resetStory();
    syncUI();
    playTone(440, 0.08);
  });
  $('btn-save').addEventListener('click', function () {
    saveCanvas('GESICHTER-' + state.expression, 'png');
  });
  $('btn-copy').addEventListener('click', function () {
    const text = $('code-out').textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(copyFeedback, copyFallback);
    } else { copyFallback(); }
    function copyFallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      copyFeedback();
    }
    function copyFeedback() {
      const b = $('btn-copy');
      const old = b.textContent;
      b.textContent = '已复制 ✓';
      setTimeout(function () { b.textContent = old; }, 1200);
    }
  });
  $('btn-immersive').addEventListener('click', function () {
    const on = document.body.classList.toggle('immersive');
    this.textContent = on ? '退出沉浸' : '沉浸模式';
  });

  window.addEventListener('keydown', function (e) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    if (k === 'r') { randomizeAll(); }
    else if (k === 'b') { setBackdrop((state.bgStyle + 1) % BG_STYLES.length); }
    else if (k === 's') { e.preventDefault(); saveCanvas('GESICHTER-' + state.expression, 'png'); }
    else if (/^[1-8]$/.test(k)) {
      setExpression(Object.keys(EXPRESSIONS)[Number(k) - 1]);
    }
    else if (e.code === 'Space') {
      e.preventDefault();
      if (state.storyMode) advanceStory();
      else if (typeof takePunch === 'function') takePunch(HEAD_X - 60);
      syncUI();
    }
    else if (e.key === 'ArrowRight') {
      e.preventDefault();
      state.storyMode = true;
      advanceStory();
      syncUI();
    }
  });
}

// ---------------- 状态同步 ----------------
function setExpression(key) {
  if (!EXPRESSIONS[key]) return;
  state.storyMode = false;
  storyAuto = false;
  lockMood = true;                         // 手动选表情即锁定，不再被自动反应覆盖
  state.expression = key;
  syncUI();
  playTone(494, 0.06);
}

function syncUI() {
  // 模式按钮
  $('mode-react').classList.toggle('active', !state.storyMode);
  $('mode-story').classList.toggle('active', state.storyMode);
  $('story-note').classList.toggle('playing', state.storyMode);
  // 表情按钮：高亮当前实际生效的表情
  const activeMood = state.storyMode ? STORY[storyStep].mood
                   : (lockMood || !state.reactEmotion ? state.expression : reactMood);
  document.querySelectorAll('.exp-btn').forEach(function (b) {
    b.classList.toggle('active', b.dataset.key === activeMood);
  });
  const lockBtn = $('btn-lock-mood');
  lockBtn.textContent = lockMood ? '✓ 已锁定表情（点击解除）' : '锁定所选表情';
  lockBtn.classList.toggle('locked', lockMood);
  // 颜色
  COLOR_INPUTS.forEach(function (item) { $(item.id).value = state[item.key]; });
  // 滑块
  SLIDERS.forEach(function (s) {
    $(s.id).value = state[s.key];
    $(s.out).textContent = s.fmt(state[s.key]);
  });
  // chips
  document.querySelectorAll('.chip').forEach(function (b) {
    const on = !!state[b.dataset.key];
    b.classList.toggle('on', on);
    b.classList.toggle('off', !on);
  });
  // 背景动效高亮
  document.querySelectorAll('.bg-btn').forEach(function (b) {
    b.classList.toggle('active', Number(b.dataset.index) === state.bgStyle);
  });
  // 配色预设高亮
  document.querySelectorAll('.pal-btn').forEach(function (b) {
    const p = PALETTES[Number(b.dataset.index)];
    const match = ['paper', 'ink', 'red', 'blue', 'yellow'].every(k => state[k] === p[k]);
    b.classList.toggle('active', match);
  });
  syncStoryUI();
  updateCode();
}

function markCustomPalette() {
  document.querySelectorAll('.pal-btn').forEach(b => b.classList.remove('active'));
}

function updateCode() {
  const lines = [
    'const state = {',
    "  paper: '" + state.paper + "', ink: '" + state.ink + "',",
    "  red: '" + state.red + "', blue: '" + state.blue + "', yellow: '" + state.yellow + "',",
    '  headSize: ' + state.headSize + ', eyeSize: ' + state.eyeSize + ', mouthSize: ' + state.mouthSize + ',',
    '  pupilFollow: ' + state.pupilFollow + ', parallax: ' + state.parallax + ', blinkRate: ' + state.blinkRate + ',',
    "  expression: '" + state.expression + "',",
    '  hair: ' + state.hair + ', ears: ' + state.ears + ', nose: ' + state.nose + ',',
    '  blush: ' + state.blush + ', signature: ' + state.signature + ',',
    '  follow: ' + state.follow + ', pressMouth: ' + state.pressMouth + ', autoBlink: ' + state.autoBlink + ',',
    "  sound: " + state.sound + ', storyMode: ' + state.storyMode + ', storyCaption: ' + state.storyCaption + ',',
    '  bgMotion: ' + state.bgMotion + ', bgStyle: ' + state.bgStyle + ', bgSpeed: ' + state.bgSpeed + ',',
    '  reactEmotion: ' + state.reactEmotion + ',',
    '  touchReact: ' + state.touchReact + ', bubbles: ' + state.bubbles,
    '};'
  ];
  $('code-out').textContent = lines.join('\n');
}

// ---------------- 随机生成 ----------------
function jitter(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
    return Math.max(0, Math.min(255, Math.round(v + (Math.random() - 0.5) * amt * 2)));
  });
  return '#' + ch.map(v => v.toString(16).padStart(2, '0')).join('');
}

function randomizeAll() {
  state.storyMode = false;                 // 随机捏脸时锁定为所选表情
  storyAuto = false;
  lockMood = true;
  const p = PALETTES[Math.floor(Math.random() * PALETTES.length)];
  ['paper', 'ink', 'red', 'blue', 'yellow'].forEach(function (k) {
    state[k] = jitter(p[k], k === 'paper' ? 6 : 14);
  });
  const keys = Object.keys(EXPRESSIONS);
  state.expression = keys[Math.floor(Math.random() * keys.length)];
  state.headSize = Math.round(random(224, 284));
  state.eyeSize = Math.round(random(50, 68));
  state.mouthSize = Math.round(random(58, 84));
  state.pupilFollow = Number(random(0.6, 1.6).toFixed(2));
  state.parallax = Number(random(0.5, 1.5).toFixed(2));
  state.blinkRate = Number(random(0.6, 1.8).toFixed(1));
  state.hair = Math.random() > 0.2;
  state.ears = Math.random() > 0.2;
  state.nose = Math.random() > 0.1;
  state.blush = Math.random() > 0.4;
  state.signature = Math.random() > 0.3;
  state.follow = true;
  syncUI();
  playTone(784, 0.12);
}

// ---------------- 画布状态反馈 ----------------
function updateStatus(pupil, open, punch, mood) {
  $('fps').textContent = Math.round(frameRate()) + ' FPS';
  if (state.storyMode) {
    const sc = STORY[storyStep];
    $('stage-status').textContent = 'ACT ' + sc.num + ' · ' + sc.title + (storyAuto ? ' · 演出中' : '');
    return;
  }
  $('react-desc').textContent = lockMood
    ? '已锁定 · ' + EXPRESSIONS[mood].label
    : (REACTIONS[mood] || '待机');
  document.querySelectorAll('.exp-btn').forEach(function (b) {
    b.classList.toggle('active', b.dataset.key === mood);
  });
  if (punch > 0.25) {
    $('stage-status').textContent = '哎哟！· 鼻青脸肿 · 正在消肿';
    return;
  }
  if (talk && millis() < talk.until) {
    $('stage-status').textContent = '跟读中 · 张嘴学说话';
    return;
  }
  if (touchAct && millis() < touchAct.until) {
    const label = touchAct.kind === 'mic' ? '麦克风跟读' : (TOUCH_ZONES[touchAct.kind] || {}).label;
    if (label) {
      $('stage-status').textContent = label + ' · ' + EXPRESSIONS[mood].label;
      return;
    }
  }
  const dir = pupil > 2 ? '右' : (pupil < -2 ? '左' : '中');
  $('stage-status').textContent = '互动表情 · ' + EXPRESSIONS[mood].label + ' · 视线' + dir;
}
