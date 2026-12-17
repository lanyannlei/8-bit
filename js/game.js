// 《沁沁的游戏世界冒险》v3.3.0 核心引擎（A路线：超级马里奥 / 冒险岛 轻快街机爽玩版）
(function () {
  // OPT-10：调试钩子仅在 ?debug=1 或 localhost 下激活，线上正式链接默认关闭
  const DEBUG_MODE = /[?&]debug=1/.test(location.search) || location.hostname === "localhost";
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  // 逻辑视口：高度固定 540；宽度默认 960（16:9）。在比 16:9 更宽的手机/屏幕上按屏幕比例横向加宽（最多 1600），
  // 画面铺满整屏（无黑边、不拉伸），世界/HUD 按新宽度渲染 —— 由 resizeStageToViewport() 在窗口/方向变化时更新。
  const H = 540;
  let W = 960;
  const GRAVITY = 1550;
  const HERO_DRAW_SIZE = 96; // 256px aligned sprite scaled to 96px (~72px visual height)
  const HERO_ANCHOR_X = (104 / 256) * HERO_DRAW_SIZE;
  const HERO_ANCHOR_Y = (234 / 256) * HERO_DRAW_SIZE;

  // DOM Elements
  const elCrt = document.getElementById("crt-overlay");
  const btnBoost = document.getElementById("btn-boost");
  const btnCrt = document.getElementById("btn-crt");
  const btnMute = document.getElementById("btn-mute");
  const btnPause = document.getElementById("btn-pause");
  const btnToggleStriker = document.getElementById("btn-toggle-striker");
  const btnSkipCutscene = document.getElementById("btn-skip-cutscene");
  const titleOverlay = document.getElementById("title-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const victoryOverlay = document.getElementById("victory-overlay");
  const touchControls = document.getElementById("touch-controls");
  const touchAssist = document.querySelector(".touch-assist");

  // ===== OPT-04：轻量进度持久化（eightbit_save_v1）=====
  // 只存「解锁进度 / 全作通关 / 各关最佳评级」，不存局内实时坐标，保持短局节奏；读写全部 try/catch 兼容隐私模式
  const SAVE_KEY = "eightbit_save_v1";
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        return {
          unlockedStage: Math.max(1, Math.min(10, d.unlockedStage | 0 || 1)),
          clearedAll: !!d.clearedAll,
          bestRanks: (d.bestRanks && typeof d.bestRanks === "object") ? d.bestRanks : {},
          strikerUnlocked: !!d.strikerUnlocked, // 番外好友章：星萌射手入队（第 11 关通关后常驻）
          strikerAssist: d.strikerAssist !== false // 主关卡是否带好友助阵（老存档默认开）
        };
      }
    } catch (e) {}
    return { unlockedStage: 1, clearedAll: false, bestRanks: {}, strikerUnlocked: false, strikerAssist: true };
  }
  let save = loadSave();
  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  const RANK_ORDER = { S: 3, A: 2, B: 1 };
  const UNLOCK_NEXT = { 2: 3, 4: 5, 6: 7, 8: 9, 10: 10, 11: 10 }; // 首领击败后解锁的下一关（10 = 全作通关；番外 11 不推进主流程）
  function unlockStage(id) {
    if (!id) return;
    if (id > save.unlockedStage) { save.unlockedStage = id; persistSave(); }
  }
  function recordClear(id, rank, gems) {
    if (!id) return;
    const next = UNLOCK_NEXT[id] || id;
    if (next > save.unlockedStage) save.unlockedStage = next;
    if (id === 10) save.clearedAll = true; // 击破虚空星皇 → 自由选关 / Boss 连战 常驻解锁
    if (id === 11) save.strikerUnlocked = true; // 番外好友章通关 → 星萌射手常驻入队
    const prev = save.bestRanks[id];
    if (!prev || RANK_ORDER[rank] > RANK_ORDER[prev.rank] || (RANK_ORDER[rank] === RANK_ORDER[prev.rank] && gems > (prev.gems | 0))) {
      save.bestRanks[id] = { rank, gems: gems | 0 };
    }
    persistSave();
  }
  function applySaveUI() {
    const dbg = document.getElementById("debug-shortcuts");
    // 首页默认不显示全部直通关卡按钮；仅调试模式（?debug=1 / localhost）下按原逻辑提供快捷入口
    if (dbg) dbg.classList.toggle("hidden", !DEBUG_MODE || (!godMode && !save.clearedAll));
    // 番外好友章入口：全作通关后出现；解锁后标题页「好友番外」常驻
    const spBtn = document.getElementById("btn-sp-level");
    if (spBtn) spBtn.classList.toggle("hidden", !save.clearedAll);
    const spDirect = document.getElementById("btn-start-l11");
    if (spDirect) spDirect.classList.toggle("hidden", !save.clearedAll);
    syncStrikerToggleUI();
  }

  // ===== 番外好友：主关卡助阵开关 =====
  // 第 11 关剧情强制出场；通关解锁后，主关卡由 strikerAssist 存档位决定，可用 T / 暂停菜单随时切换。
  function isStrikerForced() { return !!(level && level.id === 11); }
  function shouldStrikerJoin() {
    return !!(level && (level.id === 11 || (save.strikerUnlocked && save.strikerAssist)));
  }
  function syncStrikerToggleUI() {
    if (!btnToggleStriker) return;
    const usable = !!save.strikerUnlocked && !isStrikerForced();
    btnToggleStriker.classList.toggle("hidden", !usable);
    btnToggleStriker.textContent = save.strikerAssist ? "⚽ 好友助阵：开（T键切换）" : "⚽ 好友助阵：关（T键切换）";
  }
  function spawnStrikerNow() {
    if (striker || !hero || !window.StarStrikerModule) return;
    const SM = window.StarStrikerModule;
    striker = new SM.StarStrikerCompanion({
      spriteImage: document.getElementById("preload-striker-strip"),
      portraitImage: document.getElementById("preload-striker-portrait"),
      layout: "strip6x1",
      displaySize: 90,
      x: hero.x + hero.w * 0.5 - (hero.dir || 1) * 52,
      y: hero.y + hero.h // 射手 y 是脚底，必须对齐主角脚底而不是顶部
    });
  }
  function syncStrikerPresence() {
    const join = shouldStrikerJoin();
    document.body.classList.toggle("striker-joined", join);
    const strikerBtn = document.getElementById("btn-striker");
    if (strikerBtn) strikerBtn.classList.toggle("hidden", !join);
    if (!join) {
      striker = null;
      strikerBoost = { ratio: 1, timer: 0 };
    } else {
      spawnStrikerNow();
    }
    syncStrikerToggleUI();
  }
  function toggleStrikerAssist() {
    if (!save.strikerUnlocked || isStrikerForced()) return;
    if (scene !== "playing" && scene !== "paused") return;
    save.strikerAssist = !save.strikerAssist;
    persistSave();
    syncStrikerPresence();
    if (hero) {
      addFloatText(hero.x + hero.w / 2, hero.y - 30,
        save.strikerAssist ? "好友助阵开启!" : "好友暂时休息",
        save.strikerAssist ? "#ffe066" : "#b9cdf2", 16, true);
    }
  }

  // Input State
  const keys = { left: false, right: false, jump: false, attack: false, skill: false, boost: false };
  const justPressed = { jump: false, attack: false, skill: false, assistQ: false, assistE: false, trioR: false, strikerF: false };
  // OPT-09：原生 Gamepad API —— 左摇杆/十字键移动，A/B/X/Y 跳/攻/大招/援护，LB/RB 援护/合体，Start 暂停，0.2 死区防漂移
  const gpHold = { left: false, right: false, jump: false, attack: false, skill: false, assistQ: false, assistE: false, trioR: false, boost: false };
  let gpStartBtn = false;
  function pollGamepad() {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const dz = 0.2;
      const ax = gp.axes[0] || 0;
      const pressed = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
      gpHold.left = pressed(14) || ax < -dz;
      gpHold.right = pressed(15) || ax > dz;
      const map = [[0, "jump"], [1, "attack"], [2, "skill"], [3, "assistQ"], [4, "assistE"], [5, "trioR"]];
      for (const [i, key] of map) {
        const p = pressed(i);
        if (p && !gpHold[key]) justPressed[key] = true; // 上升沿触发单发指令
        gpHold[key] = p;
      }
      gpHold.boost = pressed(10) || pressed(7);
      const st = pressed(9);
      if (st && !gpStartBtn && (scene === "playing" || scene === "paused")) togglePause();
      gpStartBtn = st;
      break; // 只取第一个已连接手柄
    }
  }
  let boostToggle = false;
  // OPT-05：触控判定以主指针（pointer: coarse）为准，避免 Windows 触控本 / 精确触控板误弹虚拟按键；
  // 非粗指针设备默认隐藏，捕获到真实 touchstart 且用户未手动关闭（eightbit_pad_hidden !== "1"）时再唤出；手动切换记忆优先
  let isTouchDevice = ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
  try {
    isTouchDevice = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  } catch (e) {}
  window.addEventListener("touchstart", () => {
    if (isTouchDevice) return;
    let manualHidden = false;
    try { manualHidden = localStorage.getItem("eightbit_pad_hidden") === "1"; } catch (e) {}
    if (manualHidden) return;
    isTouchDevice = true;
    if (scene === "playing" && touchControls) touchControls.classList.remove("hidden");
    if (typeof syncViewportGate === "function") syncViewportGate();
  }, { once: true, capture: true });

  // Global Game State
  let scene = "cutscene"; // cutscene | title | playing | paused | stageClear | victory
  let prevScene = "playing";
  let time = 0;
  let cutsceneTimer = 0;
  let bannerTimer = 0;
  let bannerText = "";
  let bannerSub = "";
  let godMode = false; // 爸爸守护·无敌模式（连点左上角头像5次开关）
  let godHearts = []; // 满屏爱心特效
  // ===== 第三关：熔核星殿 运行时机关 =====
  let lavaVents = [];     // 岩浆柱/熔岩球（冰剑凝浆可冻结）
  let updrafts = [];      // 间歇热气流
  let turrets = [];       // 火球发射口
  let switches = [];      // 晶石开关
  let gates = [];         // 封锁门
  let burnPatches = [];   // 余烬史莱姆灼烧地板
  let lavaChunks = [];    // 天降星火残留的炙热岩浆块
  let frozenPlats = [];   // 冰剑凝浆生成的黑曜石冰台
  let surge = null;       // 熔潮奔逃（Zone3 追击熔潮）
  // ===== 第四关：星穹终焉塔 运行时机关 =====
  let phaseBlocks = [];   // 相位星砖（A 青 / B 金，每 2.2s 交替显隐）
  let starRelays = [];    // 星能中继晶石（星链弹反阵）
  let voidLasers = [];    // 虚空激光（红线预警 + 爆发）
  let lowGravZones = [];  // 低重力星域（0.65x 重力）
  let starBridgeActive = false; // 隐藏星桥是否被连携闪电激活
  let phaseClock = 0;     // 相位星砖全局节拍
  let zeroGTimer = 0;     // Boss4 失重反转领域倒计时（低重力）
  let bossRush = false;   // Boss 连战模式（全通后解锁）
  // ===== 星光伙伴（最终 Boss 战三人小队）=====
  let companions = [];    // 星辉盾卫 + 星织魔导师
  let trioUlt = { charge: 0, active: false, timer: 0, fGuard: false, fMage: false, fBurst: false, fStriker: false }; // 羁绊槽 + 合体必杀
  // ===== 番外好友章：星萌射手（沁沁的好朋友 / 踢球小伙伴）=====
  let striker = null;               // StarStrikerCompanion 实例（F 键 / ⚽ 呼叫助战）
  let strikerBoost = { ratio: 1, timer: 0 }; // 向阳星光加油：移速加成
  let storyDialog = null;           // StoryDialogOverlay 番外剧情对话条（active 时暂停玩法逻辑）
  let spBossSpawned = false;        // 第 11 关果冻王是否已登场
  let spSunlight = 0;               // 向阳星草坪日光滤镜余晖（转场淡入用）
  let hitstop = 0;
  let shakeTimer = 0;
  let shakeMag = 0;
  let whiteFlash = 0;

  // Run Stats
  let stats = {
    coins: 0,
    totalCoins: 0,
    gems: 0,
    kills: 0,
    combo: 0,
    maxCombo: 1,
    comboTimer: 0,
    elapsed: 0,
    score: 0,
    parries: 0  // 累计弹反次数（结局统计）
  };

  // World Objects
  let level = null;
  let camX = 0;
  let hero = null;
  let enemies = [];
  let projectiles = []; // both player & enemy projectiles
  let particles = [];
  let floatTexts = [];
  let pickups = [];     // dynamic dropped pickups (potions, coins, iceOrb, shield)
  let fireflies = [];
  let boss = null;
  let geysers = [];
  let meteors = [];
  let shockwaves = [];
  let icicles = [];     // 第二关悬挂冰锥机关

  // Initialize ambient fireflies / volcanic sparks
  for (let i = 0; i < 40; i++) {
    fireflies.push({
      x: Math.random() * W,
      y: Math.random() * (H - 120),
      r: 1.5 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
      speed: 12 + Math.random() * 22
    });
  }

  // ===================== HELPERS =====================
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function addShake(mag, dur = 0.16) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function addFloatText(x, y, text, color = "#ffe866", size = 18, big = false) {
    floatTexts.push({
      x, y, text, color, size: big ? 26 : size,
      vy: big ? -75 : -55,
      life: big ? 1.05 : 0.85,
      maxLife: big ? 1.05 : 0.85,
      big
    });
  }

  function spawnParticles(x, y, color, count = 10, speed = 150, gravity = 320, size = 4) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        color,
        size: size * (0.7 + Math.random() * 0.7),
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        gravity
      });
    }
  }

  function spawnSmoke(x, y, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 75;
      particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        color: i % 2 === 0 ? "#eef5ff" : "#b8c7dc",
        size: 8 + Math.random() * 10,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        gravity: -40,
        circle: true
      });
    }
  }

  function addCombo(amount = 1) {
    stats.combo += amount;
    stats.comboTimer = 2.8;
    if (stats.combo > stats.maxCombo) stats.maxCombo = stats.combo;
  }

  function createHero(x, y) {
    return {
      x, y,
      w: 36, h: 64,
      vx: 0, vy: 0,
      dir: 1,
      grounded: false,
      onIce: false,
      coyote: 0,
      jumpBuf: 0,
      jumpsLeft: 2,
      hp: 100, maxHp: 100,
      mp: 35, maxMp: 100,
      invuln: 0,
      hurtTimer: 0,
      atkTimer: 0,
      atkCooldown: 0,
      atkCombo: 0,
      atkComboReset: 0,
      iceBuff: 0,       // 12s Ice Wave on every slash!
      shield: false,    // Absorbs 1 hit
      stompStreak: 0,
      animTime: 0,
      scaleX: 1, scaleY: 1,
      checkpoint: { x, y },
      thinGhost: 0,     // 热气流穿行薄横格的保持计时（脱离前不恢复实心，防止被挤出/瞬移）
      afterimages: []
    };
  }

  // ===================== LEVEL LOADING =====================
  function startLevel(stageNum, keepProgress = false) {
    if (stageNum === 2) level = GameLevels.buildBossLevel();
    else if (stageNum === 3) level = GameLevels.buildLevel2();
    else if (stageNum === 4) level = GameLevels.buildBoss2Level();
    else if (stageNum === 5) level = GameLevels.buildLevel3();
    else if (stageNum === 6) level = GameLevels.buildBoss3Level();
    else if (stageNum === 7) level = GameLevels.buildLevel4();
    else if (stageNum === 8) level = GameLevels.buildBoss4Level();
    else if (stageNum === 9) level = GameLevels.buildLevel5();
    else if (stageNum === 10) level = GameLevels.buildBoss5Level();
    else if (stageNum === 11) level = GameLevels.buildLevel11();
    else level = GameLevels.buildLevel1();
    camX = 0;
    projectiles = [];
    particles = [];
    floatTexts = [];
    pickups = [];
    geysers = [];
    meteors = [];
    shockwaves = [];
    icicles = [];
    boss = null;
    // 第三关机关重置
    lavaVents = (level.lavaVents || []).map((v) => ({ ...v, frozen: false }));
    updrafts = level.updrafts || [];
    turrets = (level.turrets || []).map((t) => ({ ...t, timer: 1.4 }));
    switches = (level.switches || []).map((s) => ({ ...s, hit: false }));
    gates = (level.gates || []).map((g) => ({ ...g, open: false }));
    burnPatches = [];
    lavaChunks = [];
    frozenPlats = [];
    surge = level.surge ? { ...level.surge, active: false, x: 0 } : null;

    // ===== 第四关：星穹终焉塔 运行时机关 =====
    phaseBlocks = (level.phaseBlocks || []).map((b) => ({ ...b, active: true, flicker: 0 }));
    starRelays = (level.starRelays || []).map((r) => ({ ...r, flash: 0 }));
    voidLasers = (level.voidLasers || []).map((l) => ({ ...l, timer: l.phase || 0, state: "idle" }));
    lowGravZones = level.lowGravZones || [];
    starBridgeActive = false;
    phaseClock = 0;
    zeroGTimer = 0;

    // 蓝宝石按关统计（每关上限 3 颗）：即使延续通关进度也要清零，否则后面各关的宝石不再计数
    stats.gems = 0;
    if (!keepProgress || !hero) {
      stats.coins = 0;
      stats.kills = 0;
      stats.combo = 0;
      stats.maxCombo = 1;
      stats.elapsed = 0;
      stats.score = 0;
      hero = createHero(level.spawn.x, level.spawn.y);
    } else {
      hero.x = level.spawn.x;
      hero.y = level.spawn.y;
      hero.vx = 0;
      hero.vy = 0;
      hero.dir = 1;
      hero.onIce = false;
      hero.hp = hero.maxHp;
      hero.mp = Math.max(hero.mp, 50);
      hero.invuln = 0.8;
      hero.checkpoint = { x: level.spawn.x, y: level.spawn.y };
      hero.thinGhost = 0;
      hero.afterimages = [];
    }

    // Hydrate runtime block states
    level.blocks.forEach((b) => {
      b.used = false;
      b.broken = false;
      b.bumpY = 0;
      b.shakeTimer = 0;
      b.respawnTimer = 0;
    });
    level.bouncePads.forEach((m) => { m.squish = 0; });

    // Hydrate runtime enemies
    enemies = level.enemies.map((e, idx) => ({
      id: idx,
      type: e.type,
      x: e.x, y: e.y,
      baseY: e.y,
      w: e.type === "spitter" || e.type === "imp" ? 36
        : e.type === "icegolem" ? 40
        : e.type === "emberslime" ? 34
        : e.type === "firewisp" ? 30
        : e.type === "shieldgolem" ? 38
        : e.type === "starturret" ? 30
        : e.type === "voidprism" ? 34
        : e.type === "iceslime" ? 34 : 32,
      h: e.type === "bat" || e.type === "frostbat" ? 26
        : e.type === "spitter" || e.type === "imp" ? 36
        : e.type === "icegolem" ? 38
        : e.type === "emberslime" ? 32
        : e.type === "firewisp" ? 34
        : e.type === "shieldgolem" ? 42
        : e.type === "starturret" ? 30
        : e.type === "phaseknight" ? 42
        : e.type === "voidprism" ? 34
        : e.type === "iceslime" ? 32 : 32,
      minX: e.minX, maxX: e.maxX,
      vx: e.type === "spitter" ? 0
        : e.type === "starturret" ? 0
        : e.type === "voidprism" ? 0
        : e.type === "phaseknight" ? -60
        : e.type === "bat" ? -85
        : e.type === "frostbat" ? -95
        : e.type === "emberslime" ? -46
        : e.type === "firewisp" ? -35
        : e.type === "shieldgolem" ? -55
        : e.type === "iceslime" ? -46 : -72,
      vy: 0,
      dir: -1,
      hp: e.type === "imp" || e.type === "icegolem" || e.type === "shieldgolem" ? 3
        : e.type === "phaseknight" ? 3
        : e.type === "spitter" || e.type === "iceslime" || e.type === "emberslime" || e.type === "firewisp" ? 2
        : e.type === "starturret" || e.type === "voidprism" ? 2 : 1,
      maxHp: e.type === "imp" || e.type === "icegolem" || e.type === "shieldgolem" ? 3
        : e.type === "phaseknight" ? 3
        : e.type === "spitter" || e.type === "iceslime" || e.type === "emberslime" || e.type === "firewisp" ? 2
        : e.type === "starturret" || e.type === "voidprism" ? 2 : 1,
      state: "patrol", // patrol | telegraph | charge | shell_idle | shell_spin | dead
      timer: 0,
      shootCd: 1.0 + (idx % 3) * 0.45,
      hitFlash: 0,
      deadTimer: 0,
      anim: Math.random() * 10
    }));

    // Hydrate collectibles
    level.collectibles.forEach((c) => { c.collected = false; });

    // Hydrate icicle traps (第二关：寒冰遗迹)
    icicles = (level.icicles || []).map((ic, idx) => ({
      x: ic.x, y: ic.y,
      baseY: ic.y,
      h: ic.h || 46,
      floorY: ic.floorY || GameLevels.GROUND_Y,
      state: "idle", // idle | shake | fall | broken
      timer: 0,
      vy: 0,
      seed: idx * 1.7
    }));

    // Init Boss if Boss Stage (2 = 熔岩巨怪, 4 = 霜寒领主/冰霜巨龙, 6 = 星核炎魔, 8 = 星穹织梦者)
    if (stageNum === 2 || stageNum === 4 || stageNum === 6 || stageNum === 8) {
      const isWarden = stageNum === 4;
      const isEmber = stageNum === 6;
      const isWeaver = stageNum === 8;
      boss = {
        kind: isWeaver ? "astralweaver" : isEmber ? "emberlord" : isWarden ? "warden" : "golem",
        name: isWeaver ? "首领：星穹织梦者 · 零号星核" : isEmber ? "首领：星核炎魔 · 烬渊" : isWarden ? "首领：霜寒领主" : "首领：熔岩巨怪",
        x: isWeaver ? 480 : isEmber ? 480 : 775, y: isWeaver ? 225 : isEmber ? 300 : 318,
        w: isWeaver ? 112 : isEmber ? 150 : 165, h: isWeaver ? 112 : isEmber ? 190 : 210,
        hp: isWeaver ? 2600 : isEmber ? 2100 : isWarden ? 3200 : 2800,
        maxHp: isWeaver ? 2600 : isEmber ? 2100 : isWarden ? 3200 : 2800,
        displayHp: isWeaver ? 2600 : isEmber ? 2100 : isWarden ? 3200 : 2800,
        phase: 1,
        state: "idle", // idle | fireball_telegraph | fireball_shoot | ring_telegraph | ring_burst | slam_raise | slam_warn | slam_drop | slam_stuck | meteor_rain | geyser_warn | roar | defeated (+ emberlord: orb_telegraph | orb_shoot | leap_telegraph | leap | transition | starfall | tide | rush)
        timer: isWeaver ? 1.6 : 1.3,
        patternIdx: 0,
        shotsLeft: 0,
        hitFlash: 0,
        stunTimer: 0,
        warnX: 380,
        // ===== 星核炎魔 专属运行时字段 =====
        baseY: isWeaver ? 225 : isEmber ? 300 : 0,
        invulnT: 0,        // 阶段转换演出无敌
        tideLevel: 540,    // 熔岩潮汐液面（540 = 未上涨）
        rushDir: 0,
        // ===== 星穹织梦者 专属运行时字段 =====
        rings: isWeaver ? 4 : 0,       // 星环层数（二阶段碎 2 环）
        anchorX: isWeaver ? 480 : 0,   // 贝塞尔浮游锚点
        anchorY: isWeaver ? 225 : 0,
        floatT: 0,                     // 浮游相位
        bezierT: 0,
        dashers: [],                   // 相位分身斩数据
        voidWave: null,                // 失重反转领域光波
        rainCols: [],                  // 左右交替光雨
        chargeT: 0,                    // 超新星 3 连发间隔
        parryCount: 0,                 // 超新星弹反计数（破盾）
        shieldLayer: 0,                // 超新星护盾层数（仅三阶段 HP≤500 时设为 3）
        healFruitDrops: 0,             // 二次弹反破防回血星果（限 2 次）
        fist: {
          homeX: isWeaver ? 452 : isEmber ? 360 : 618, homeY: isWeaver ? 162 : isEmber ? 326 : 326,
          x: isWeaver ? 452 : isEmber ? 360 : 618, y: isWeaver ? 162 : isEmber ? 326 : 326,
          w: isWeaver ? 56 : isEmber ? 66 : 74, h: isWeaver ? 56 : isEmber ? 64 : 72,
          vulnerable: false,
          flash: 0
        }
      };
    }

    // ===== 归途最终 Boss：像素主宰 · 虚空星皇（45 点 = 4500 HP，三阶段）=====
    if (stageNum === 10) {
      boss = {
        kind: "voidemperor",
        name: "首领：像素主宰 · 虚空星皇",
        x: 480, y: 240, w: 130, h: 150,
        hp: 4500, maxHp: 4500, displayHp: 4500,
        phase: 1,
        state: "idle", // idle | duet | ring | blink | shield_up | sweep | vortex | storm | countdown | shift | roar | defeated
        timer: 1.4,
        patternIdx: 0,
        shotsLeft: 0,
        hitFlash: 0,
        stunTimer: 0,
        warnX: 380,
        baseY: 240,
        invulnT: 0,
        tideLevel: 540,
        rushDir: 0,
        rings: 0,
        anchorX: 480, anchorY: 240,
        floatT: 0,
        bezierT: 0,
        dashers: [],
        voidWave: null,
        rainCols: [],
        chargeT: 0,
        parryCount: 0,
        shieldLayer: 0,       // 二阶段虚空代码护盾 3 层（免平 A）
        healFruitDrops: 0,
        countdownT: 0,        // 三阶段世界重启倒计时（6s）
        glitchT: 0,           // 花屏瞬移演出
        fist: {
          homeX: 420, homeY: 170,
          x: 420, y: 170,
          w: 60, h: 60,
          vulnerable: false,
          flash: 0
        }
      };
    }

    // ===== 星光伙伴参战：最终 Boss 战 + 番外好友章（星辉盾卫 + 星织魔导师）=====
    // 番外第11关：剧情设定「盾卫和魔导笑着跟在后面护航」→ 三人小队 + 星萌射手 = 四人组队
    companions = [];
    trioUlt.charge = 0;
    trioUlt.active = false;
    trioUlt.timer = 0;
    if ((stageNum === 8 || stageNum === 9 || stageNum === 10 || stageNum === 11) && hero) {
      const feetY = hero.y + hero.h;
      companions = [
        { id: "star_guardian", name: "星辉盾卫", x: hero.x - 90, y: feetY, facing: 1, state: "jump", stateTimer: 1.1, bobPhase: 0, speed: 220, shieldCd: 3.6, smashCd: 4.2, shieldT: 0, assistCd: 0 },
        { id: "star_mage", name: "星织魔导师", x: hero.x + 90, y: feetY, facing: -1, state: "jump", stateTimer: 1.1, bobPhase: 0, speed: 240, healCd: 5.2, shotCd: 1.8, assistCd: 0 }
      ];
      if (stageNum !== 11) { // 番外章开场有剧情对话，避免登场提示刷屏干扰
        addFloatText(hero.x - 90, hero.y - 70, "星辉盾卫：前排交给我!", "#ffd24d", 16, true);
        addFloatText(hero.x + 90, hero.y - 104, "星织魔导师：星力增幅准备完毕!", "#9d7bff", 16, true);
      }
    }

    scene = "playing";
    bannerText = level.name;
    const subs = {
      1: "踩头连跳 · 踢龟壳清屏 · 挥剑弹反 · 集齐 3 颗蓝宝石!",
      2: "提示：用冰蓝剑弹反金色火球可破防，猛砍砸地硬直的巨拳!",
      3: "小心冰面打滑! 预判冰锥坠落 · 集齐 3 颗蓝宝石!",
      4: "提示：弹反极寒晶核破防，躲开冰晶爆裂环，二段跳越过冰浪!",
      5: "挥剑凝浆造路 · 热气流攀升 · 弹反火球开晶门! 熔潮奔逃快跑!",
      6: "弹反金红星火破防! 冰剑劈开岩浆块垫脚，小心熔岩潮汐!",
      7: "低重力星域 · 相位星砖随节拍显隐! 弹反星弹穿过中继晶石!",
      8: "弹反星弹破防! 观察星环预警 · 冰蓝剑劈真身，终局连携弹反!",
      9: "伙伴全员集结! Q盾卫壁垒 · E魔导治愈 · 攒满羁绊按 R 合体必杀!",
      10: "三阶段决战! 弹反金色星核球 · Q/E 援护 · 蓄满羁绊按 R 极光破晓斩!",
      11: "按 F / 点 ⚽ 呼叫好朋友: 踢出弹跳足球 · 砸晕贪吃星云果冻王!"
    };
    bannerSub = subs[stageNum] || subs[1];
    bannerTimer = 3.2;

    titleOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    victoryOverlay.classList.add("hidden");
    btnSkipCutscene.classList.add("hidden");
    if (isTouchDevice) touchControls.classList.remove("hidden");

    RetroAudio.playBGM((stageNum === 2 || stageNum === 4 || stageNum === 6 || stageNum === 8 || stageNum === 10) ? "boss" : stageNum === 3 ? "ice" : stageNum === 5 ? "lava" : (stageNum === 7 || stageNum === 9) ? "space" : "forest");

    // ===== 番外好友章：星萌射手初始化（第 11 关强制出场；其余关卡按助阵开关决定）=====
    striker = null;
    strikerBoost = { ratio: 1, timer: 0 };
    storyDialog = null;
    spBossSpawned = false;
    spSunlight = stageNum === 11 ? 1 : 0;
    const SM = window.StarStrikerModule;
    syncStrikerPresence();
    if (stageNum === 11 && SM && window.Level11FriendData) {
      const D = window.Level11FriendData.LEVEL11_DIALOGUES;
      storyDialog = new SM.StoryDialogOverlay(D.intro, dialogPortraits(), () => {
        bannerText = "⚽ 帮朋友抢回足球!";
        bannerSub = D.banners.goalTip;
        bannerTimer = 3.6;
      });
    }
  }

  function showTitle() {
    scene = "title";
    titleOverlay.classList.remove("hidden");
    pauseOverlay.classList.add("hidden");
    victoryOverlay.classList.add("hidden");
    btnSkipCutscene.classList.add("hidden");
    touchControls.classList.add("hidden");
    RetroAudio.stopBGM();
  }

  function togglePause() {
    if (scene === "playing") {
      prevScene = scene;
      scene = "paused";
      pauseOverlay.classList.remove("hidden");
      syncStrikerToggleUI();
    } else if (scene === "paused") {
      scene = prevScene;
      pauseOverlay.classList.add("hidden");
      RetroAudio.unlock(); // 暂停期间音频若被系统打断（来电/切后台），点「继续」时借这次手势恢复
    }
  }

  // 通关快照：用时 / 最终得分 / S-A-B 评级（首领结算面板与「普通关→首领战」开场横幅共用）
  function stageSummary(isBossCleared) {
    const mins = String(Math.floor(stats.elapsed / 60)).padStart(2, "0");
    const secs = String(Math.floor(stats.elapsed % 60)).padStart(2, "0");
    const finalScore = stats.score + stats.coins * 20 + stats.gems * 500 + hero.hp * 10;
    let rank = "B";
    if (finalScore >= 4200 || (isBossCleared && hero.hp >= 65)) rank = "S";
    else if (finalScore >= 2400 || hero.hp >= 35) rank = "A";
    return { mins, secs, finalScore, rank };
  }

  // 普通关 → 对应首领关：触碰终点传送门后不再弹结算确认面板，直接切入首领战
  const STAGE_TO_BOSS = {
    1: { id: 2, label: "第一关", name: "熔岩巨怪" },
    3: { id: 4, label: "第二关", name: "霜寒领主" },
    5: { id: 6, label: "第三关", name: "星核炎魔 · 烬渊" },
    7: { id: 8, label: "终章", name: "星穹织梦者 · 零号星核" },
    9: { id: 10, label: "真·终章", name: "虚空星皇" }
  };
  function enterBossFromStage() {
    const info = (level && STAGE_TO_BOSS[level.id]) || STAGE_TO_BOSS[1];
    const sm = stageSummary(false);
    const sub = `评级 ${sm.rank} · 用时 ${sm.mins}:${sm.secs} · 金币 ${stats.coins} · 蓝宝石 ${stats.gems}/3`;
    unlockStage(info.id); // OPT-04：通关普通关即解锁对应首领关
    startLevel(info.id, true);
    // 开场横幅改成「上一关成绩 + 首领战开场」：keepProgress 保留金币/分数/击杀，蓝宝石按关清零
    bannerText = `${info.label}通关 → 首领战 · ${info.name}`;
    bannerSub = sub;
    bannerTimer = 3.8;
  }

  function showVictory(isBossCleared) {
    scene = "victory";
    RetroAudio.stopBGM();
    RetroAudio.playSFX("victory");
    touchControls.classList.add("hidden");
    victoryOverlay.classList.remove("hidden");
    const strikerImg = document.getElementById("victory-striker-img");
    if (strikerImg) strikerImg.classList.add("hidden"); // 每次结算先复位，条件满足再亮出四人合影

    const { mins, secs, finalScore, rank } = stageSummary(isBossCleared);
    recordClear(level ? level.id : 1, rank, stats.gems); // OPT-04：记录通关/评级/最高蓝宝石，击败 Boss10 常驻解锁连战

    document.getElementById("victory-badge").textContent = rank;

    // 结算文案与下一步（仅首领击败后弹出；普通关通关已在 enterBossFromStage 直接进入首领战）
    const id = level ? level.id : 1;
    let vTitle, vSub, nextLabel, nextFn;
    if (bossRush && (id === 2 || id === 4 || id === 6 || id === 8)) {
      // Boss 连战模式：2→4→6→8→10 首领连战
      const nextStage = id + 2;
      vTitle = `Boss 连战 · 第 ${id / 2} 首领击破!`;
      vSub = "连战继续，下一首领已在等待!";
      nextLabel = "⚔ 连战：迎战下一首领";
      nextFn = () => startLevel(nextStage, true);
    } else if (bossRush && id === 10) {
      vTitle = "Boss 连战完成 · 五首领全灭!";
      vSub = `连战通关! 总弹反 ${stats.parries} 次 · 收集星币 ${stats.coins} 枚。`;
      nextLabel = "再战一轮连战";
      nextFn = () => startLevel(2, true);
      if (striker) {
        if (strikerImg) strikerImg.classList.remove("hidden");
        vSub += " ★ 星光冒险团 · 四人连战纪念合影（好友特别客串）";
      }
    } else if (id === 2) {
      vTitle = "冒险大捷 · 首领击败！";
      vSub = "熔岩巨怪已被星晶冰蓝剑彻底击碎！穿越永冬之门，第二关《寒冰遗迹》开启！";
      nextLabel = "❄ 进入第二关：寒冰遗迹";
      nextFn = () => startLevel(3, true);
    } else if (id === 4) {
      vTitle = "冒险大捷 · 冰龙陨落！";
      vSub = "冰霜巨龙崩碎，寒冰遗迹重见天日——火山裂谷之上，第三关《熔核星殿》开启！";
      nextLabel = "🌋 进入第三关：熔核星殿";
      nextFn = () => startLevel(5, true);
    } else if (id === 6) {
      vTitle = "冒险大捷 · 三首领全灭！";
      vSub = "星核碎片到手！但星穹塔顶的零号星核仍在侵蚀现实——终章第四关《星穹终焉塔》开启！";
      nextLabel = "🌌 进入终章：星穹终焉塔";
      nextFn = () => startLevel(7, true);
    } else if (id === 8) {
      vTitle = "冒险大捷 · 零号星核净化!";
      vSub = `零号星核被星光净化！但归途之路尽头，像素主宰·虚空星皇正吞噬星海——真·终章《星海原核·归途之战》开启! 总弹反 ${stats.parries} 次。`;
      nextLabel = "🌠 进入真·终章：星海原核";
      nextFn = () => startLevel(9, true);
    } else if (id === 10) {
      vTitle = "真·全作通关 · 归途达成!";
      vSub = `虚空星皇被《星穹同心·极光破晓斩》劈开，像素穹顶崩解，归途真结局解锁——你和两位伙伴一起回家了! 总弹反 ${stats.parries} 次 · 收集星币 ${stats.coins} 枚。已解锁：自由选关 · Boss 连战!`;
      // 三人通关合影后的彩蛋：归途星门传来好朋友的踢球声 → 番外好友章入口
      if (!save.strikerUnlocked) {
        vSub += " ★ 归途星门外传来熟悉的踢球声——番外《向阳星草坪》开启!";
        nextLabel = "⚽ 番外：帮好朋友找回足球";
        nextFn = () => startLevel(11, false);
      } else {
        // 带好朋友重通第 10 关：四人纪念合影彩蛋
        nextLabel = "⚔ Boss 连战（五首领连战）";
        nextFn = () => { bossRush = true; startLevel(2, true); };
        if (striker) {
          const simg = document.getElementById("victory-striker-img");
          if (simg) simg.classList.remove("hidden");
          vSub += " ★ 星光冒险团 · 四人通关纪念合影（好友特别客串纪念）";
        }
      }
      window.__gameCleared = true;
    } else if (id === 11) {
      // 番外好友章通关：星萌射手正式入队
      vTitle = "★ 好友伙伴解锁：星萌射手！★";
      vSub = `果冻王爆成漫天彩色像素糖果，足球稳稳落回好朋友怀里！星萌射手（Star-Striker）正式加入星光冒险团——全部关卡与 Boss 连战均可按 F 键（触屏点 ⚽）呼叫好朋友并肩作战!`;
      nextLabel = "★ 回到标题 · 带她继续冒险";
      nextFn = () => showTitle();
    } else {
      vTitle = "冒险大捷!";
      vSub = "关卡完成!";
      nextLabel = "继续冒险";
      nextFn = () => showTitle();
    }

    document.getElementById("victory-title").textContent = vTitle;
    document.getElementById("victory-sub").textContent = vSub;
    document.getElementById("stat-time").textContent = `${mins}:${secs}`;
    document.getElementById("stat-coins").textContent = `${stats.coins}`;
    document.getElementById("stat-gems").textContent = `${stats.gems} / 3`;
    document.getElementById("stat-kills").textContent = `${stats.kills}`;
    document.getElementById("stat-combo").textContent = `x${stats.maxCombo}`;
    document.getElementById("stat-score").textContent = `${finalScore}`;

    const nextBtn = document.getElementById("btn-next-action");
    nextBtn.textContent = nextLabel;
    nextBtn.onclick = () => {
      RetroAudio.unlock();
      nextFn();
    };
  }

  // ===================== COMBAT & DAMAGE =====================
  function damageHero(amount, knockDir = -1, fromPit = false) {
    // 掉坑回收：无论是否处于无敌帧都立即传回存档点（无敌帧/无敌模式只免伤害，不阻止回收，避免坠出屏幕延迟复活）
    if (fromPit) {
      const canHurt = hero.invuln <= 0 && !godMode;
      if (canHurt) {
        hero.hp = Math.max(0, hero.hp - amount);
        hero.invuln = 1.15;
        hero.hurtTimer = 0.28;
        stats.combo = 0;
        RetroAudio.playSFX("hurt");
        addShake(7, 0.2);
        spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#ff5c6c", 14, 170);
        addFloatText(hero.x + hero.w / 2, hero.y - 10, `-${amount}`, "#ff5964", 18);
      }
      hero.x = hero.checkpoint.x;
      hero.y = hero.checkpoint.y - 18;
      hero.vx = 0;
      hero.vy = -120;
      if (hero.hp <= 0) {
        hero.hp = Math.round(hero.maxHp * 0.65);
        hero.y = hero.checkpoint.y - 20;
        hero.vy = -100;
        hero.invuln = 2.0;
        addFloatText(hero.x + 20, hero.y - 24, "星光复活! 再试一次!", "#ffe866", 18, true);
        spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#ffe866", 24, 210);
      }
      return;
    }
    if (hero.invuln > 0) return;
    if (godMode) return; // 爸爸守护·无敌模式：免伤
    if (hero.shield) {
      hero.shield = false;
      hero.invuln = 1.0;
      RetroAudio.playSFX("reflect");
      spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#7cf2ff", 16, 180);
      addFloatText(hero.x + hero.w / 2, hero.y - 10, "星光护盾抵挡!", "#7cf2ff", 15);
      return;
    }

    hero.hp = Math.max(0, hero.hp - amount);
    hero.invuln = 1.15;
    hero.hurtTimer = 0.28;
    stats.combo = 0;
    RetroAudio.playSFX("hurt");
    addShake(7, 0.2);
    spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#ff5c6c", 14, 170);
    addFloatText(hero.x + hero.w / 2, hero.y - 10, `-${amount}`, "#ff5964", 18);

    hero.vx = knockDir * 240;
    hero.vy = -280;

    // Mario/Adventure-Island friendly recovery: if HP hits 0, bounce back to checkpoint with half HP instead of harsh Game Over!
    if (hero.hp <= 0) {
      hero.hp = Math.round(hero.maxHp * 0.65);
      hero.x = hero.checkpoint.x;
      hero.y = hero.checkpoint.y - 20;
      hero.vx = 0;
      hero.vy = -100;
      hero.invuln = 2.0;
      addFloatText(hero.x + 20, hero.y - 24, "星光复活! 再试一次!", "#ffe866", 18, true);
      spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#ffe866", 24, 210);
    }
  }

  function killEnemy(e, label = null, bigCrit = false) {
    if (e.state === "dead") return;
    e.state = "dead";
    e.deadTimer = 0.45;
    stats.kills++;
    addCombo(1);
    stats.score += bigCrit ? 350 : 120;
    hero.mp = Math.min(hero.maxMp, hero.mp + (bigCrit ? 18 : 10));
    hitstop = bigCrit ? 0.055 : 0.032;
    addShake(bigCrit ? 8 : 4, bigCrit ? 0.18 : 0.1);
    RetroAudio.playSFX(bigCrit ? "crit" : "enemyHit");
    spawnParticles(e.x + e.w / 2, e.y + e.h / 2, bigCrit ? "#ff5252" : "#7cf2ff", bigCrit ? 20 : 12, 200);
    if (label) {
      addFloatText(e.x + e.w / 2, e.y - 8, label, bigCrit ? "#ff3b4e" : "#ffe866", 18, bigCrit);
    }
    // Fun Mario-style coin pop on enemy defeat
    pickups.push({
      x: e.x + e.w / 2, y: e.y,
      vx: (Math.random() - 0.5) * 90, vy: -290,
      kind: "coin", life: 8
    });
  }

  function performAttack() {
    if (hero.atkCooldown > 0) return;
    hero.atkTimer = 0.22;
    hero.atkCooldown = 0.26;
    hero.atkCombo = (hero.atkCombo % 3) + 1;
    hero.atkComboReset = 0.7;
    hero.scaleX = 1.16;
    hero.scaleY = 0.9;
    RetroAudio.playSFX("slash");

    // Ice Blade Power-up: launch free Ice Wave on every swing!
    if (hero.iceBuff > 0) {
      RetroAudio.playSFX("iceWave");
      projectiles.push({
        owner: "hero",
        kind: "iceWave",
        x: hero.x + (hero.dir > 0 ? hero.w + 4 : -34),
        y: hero.y + 10,
        w: 32, h: 42,
        vx: hero.dir * 520, vy: 0,
        damage: 110,
        pierce: 2,
        life: 0.9
      });
    }

    // Generous melee hitbox in front of hero
    const reach = hero.atkCombo === 3 ? 74 : 62;
    const hitBox = {
      x: hero.dir > 0 ? hero.x + hero.w - 6 : hero.x - reach + 6,
      y: hero.y - 6,
      w: reach,
      h: hero.h + 12
    };

    // 1. Deflect enemy projectiles (Venom Orbs & Boss Fireballs!)
    for (const pr of projectiles) {
      if (pr.owner === "enemy" && !pr.reflected && rectsOverlap(hitBox, pr)) {
        if (pr.reflectable !== false) {
          pr.owner = "hero";
          pr.reflected = true;
          pr.vx = Math.abs(pr.vx) * (hero.dir > 0 ? 1.55 : -1.55);
          pr.vy = pr.fromBoss ? -35 : -15;
          pr.damage = pr.fromBoss ? (pr.kind === "homingOrb" ? 520 : 380) : 999;
          pr.life = 2.0;
          hero.mp = Math.min(hero.maxMp, hero.mp + 26);
          stats.parries++;
          // 羁绊充能：普通弹反 +25；三阶段金色星核球弹反 +35 且拖延世界重启倒计时
          const isCountdownGold = boss && boss.kind === "voidemperor" && boss.phase === 3 && pr.kind === "goldCore";
          addTrioCharge(isCountdownGold ? 35 : 25);
          if (isCountdownGold) {
            boss.countdownT = Math.min(9, boss.countdownT + 1.5);
            addFloatText(pr.x, pr.y - 20, "★ 金核弹反! 倒计时 +1.5s!", "#ffe866", 18, true);
          }
          hitstop = 0.06;
          addShake(7, 0.16);
          RetroAudio.playSFX("reflect");
          spawnParticles(pr.x + pr.w / 2, pr.y + pr.h / 2, "#7cf2ff", 18, 220);
          addFloatText(pr.x, pr.y - 12, "999 弹反!", "#ff3b4e", 22, true);
        } else {
          // Regular lava fireballs can still be sliced cleanly into sparks!
          pr.life = 0;
          hero.mp = Math.min(hero.maxMp, hero.mp + 8);
          RetroAudio.playSFX("enemyHit");
          spawnParticles(pr.x, pr.y, "#ffae42", 10, 150);
          addFloatText(pr.x, pr.y - 8, "劈碎!", "#7cf2ff", 14);
        }
      }
    }

    // 2. Hit enemies
    for (const e of enemies) {
      if (e.state === "dead") continue;
      if (!rectsOverlap(hitBox, e)) continue;

      if (e.type === "beetle" && e.state === "patrol") {
        // First slash curls beetle into kickable shell!
        e.state = "shell_idle";
        e.vx = 0;
        e.hitFlash = 0.2;
        RetroAudio.playSFX("enemyHit");
        spawnParticles(e.x + e.w / 2, e.y + e.h / 2, "#56e5f0", 10, 150);
        addFloatText(e.x + e.w / 2, e.y - 10, "缩壳! 再踢飞!", "#56e5f0", 14);
      } else if (e.type === "beetle" && (e.state === "shell_idle" || e.state === "shell_spin")) {
        // Kick the shell zooming!
        e.state = "shell_spin";
        e.vx = hero.dir * 440;
        e.dir = hero.dir;
        e.timer = 0;
        hitstop = 0.04;
        addShake(5, 0.12);
        RetroAudio.playSFX("kickShell");
        spawnParticles(e.x + e.w / 2, e.y + e.h / 2, "#ffe866", 12, 180);
        addFloatText(e.x + e.w / 2, e.y - 12, "龟壳飞踢!", "#ffe866", 16);
      } else {
        // 黑曜盾卫：正面举盾免疫斩击（绕后或突刺硬直时破防）
        const fromBehind = Math.sign((hero.x + hero.w / 2) - (e.x + e.w / 2)) !== e.dir;
        if (e.type === "shieldgolem" && e.state !== "recover" && !fromBehind) {
          e.hitFlash = 0.12;
          RetroAudio.playSFX("blockBump");
          spawnParticles(e.x + e.w / 2 - e.dir * 16, e.y + e.h / 2, "#8c76b8", 8, 130);
          addFloatText(e.x + e.w / 2, e.y - 12, "盾牌格挡! 绕后砍!", "#c9b3f2", 14);
          continue;
        }
        const dmg = (hero.atkCombo === 3 ? 2 : 1) * (godMode ? 10 : 1); // 父爱守护：攻击力 1000%
        e.hp -= dmg;
        e.hitFlash = 0.2;
        e.vx = hero.dir * 180;
        e.vy = -120;
        if (e.hp <= 0) {
          killEnemy(e, hero.atkCombo === 3 ? "999" : null, hero.atkCombo === 3);
        } else {
          RetroAudio.playSFX("enemyHit");
          spawnParticles(e.x + e.w / 2, e.y + e.h / 2, "#7cf2ff", 10, 140);
          addFloatText(e.x + e.w / 2, e.y - 10, e.type === "imp" ? "冰霜克制!" : `-${dmg}`, "#7cf2ff", 14);
        }
      }
    }

    // 3. Slash golden chests
    for (const c of level.chests) {
      if (!c.opened && rectsOverlap(hitBox, c)) {
        openChest(c);
      }
    }

    // 4. Slash ? blocks & bricks from the side!
    for (const b of level.blocks) {
      if (!b.broken && (b.kind === "q" || b.kind === "brick") && rectsOverlap(hitBox, b)) {
        triggerBlock(b);
      }
    }
    // 4.2 第四关：冰蓝剑劈碎不稳星核块（可作垫脚星台前的障碍）
    for (const b of level.blocks) {
      if (!b.broken && b.kind === "starcore" && rectsOverlap(hitBox, b)) {
        b.broken = true;
        stats.score += 40;
        RetroAudio.playSFX("brickBreak");
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#c7b3ff", 12, 190);
        addFloatText(b.x + b.w / 2, b.y - 10, "星核块碎裂!", "#c7b3ff", 14);
      }
    }

    // 4.5 冰剑凝浆：挥砍岩浆柱/熔岩球/炙热岩浆块 → 黑曜石冰台
    for (const v of lavaVents) {
      if (!v.frozen && rectsOverlap(hitBox, v)) freezeVent(v);
    }
    for (const ch of lavaChunks) {
      if (!ch.frozen && rectsOverlap(hitBox, ch)) freezeChunk(ch);
    }
    // 4.6 近战点亮晶石开关（正解是弹反火球，这里保底防卡关）
    for (const sw of switches) {
      if (!sw.hit && rectsOverlap(hitBox, sw)) activateSwitch(sw, false);
    }

    // 5. Hit Boss Fist or Boss Body
    if (boss && boss.state !== "defeated") {
      const isWeaver = boss.kind === "astralweaver";
      const isVoidEmperor = boss.kind === "voidemperor";
      // 浮空 Boss（织梦者/虚空星皇）：挥剑判定向上加高，保证主台起跳可及
      const atkBox = (isWeaver || isVoidEmperor)
        ? { x: hitBox.x, y: hero.y - 112, w: hitBox.w, h: hero.h + 132 }
        : hitBox;
      const fBox = { x: boss.fist.x, y: boss.fist.y, w: boss.fist.w, h: boss.fist.h };
      const bBox = isWeaver
        ? { x: boss.x - 38, y: boss.y - 38, w: 76, h: 76 }
        : isVoidEmperor
          ? { x: boss.x - 65, y: boss.y - 75, w: 130, h: 150 }
          : { x: boss.x - 86, y: boss.y - 100, w: 170, h: 210 };
      if (rectsOverlap(atkBox, fBox)) {
        const mult = boss.fist.vulnerable ? 1.45 : 0.7;
        const dmg = Math.round((hero.atkCombo === 3 ? 135 : 85) * mult);
        damageBoss(dmg, boss.fist.x + boss.fist.w / 2, boss.fist.y, boss.fist.vulnerable && hero.atkCombo === 3);
        boss.fist.flash = 0.16;
      } else if (rectsOverlap(atkBox, bBox)) {
        const mult = boss.stunTimer > 0 ? 1.55 : 1.0;
        const dmg = Math.round((hero.atkCombo === 3 ? 130 : 80) * mult);
        damageBoss(dmg, boss.x - 30, boss.y - 20, boss.stunTimer > 0);
        if (isWeaver) {
          boss.hitFlash = 0.16;
          hitstop = Math.max(hitstop, 0.035); // 冰剑命中 35ms 顿帧
        }
      }
      // 相位分身斩：冰蓝剑劈中真身（金边）→ 1.2s 断招
      if (isWeaver && boss.state === "mirage" && boss.dashers) {
        for (const d of boss.dashers) {
          if (d.real && !d.hit && rectsOverlap(atkBox, { x: d.x - 34, y: d.y - 26, w: 68, h: 52 })) {
            d.hit = true;
            boss.stunTimer = 1.2;
            boss.fist.vulnerable = true;
            damageBoss(220, d.x, d.y, true);
            addFloatText(d.x, d.y - 36, "识破真身! 断招 1.2s!", "#ffe866", 20, true);
            spawnParticles(d.x, d.y, "#ffe866", 18, 240);
            hitstop = 0.055;
          }
        }
      }
    }
  }

  function performUltimate() {
    if (hero.mp < hero.maxMp) {
      addFloatText(hero.x + hero.w / 2, hero.y - 14, "蓝量不足!", "#7fb3ff", 13);
      return;
    }
    hero.mp = 0;
    hero.atkTimer = 0.28;
    hero.scaleX = 1.24;
    hero.scaleY = 0.86;
    RetroAudio.playSFX("ultimate");
    addShake(7, 0.22);
    spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#7cf2ff", 24, 240);
    addFloatText(hero.x + hero.w / 2, hero.y - 20, "★ 星光冰蓝大剑气!", "#7cf2ff", 18, true);

    projectiles.push({
      owner: "hero",
      kind: "ultimateWave",
      x: hero.x + (hero.dir > 0 ? hero.w : -60),
      y: hero.y - 18,
      w: 58, h: 90,
      vx: hero.dir * 580, vy: 0,
      damage: 290,
      pierce: 99,
      life: 1.35
    });
  }

  // ===== 第三关机制：冰剑凝浆 / 晶石开关 =====
  function freezeVent(v) {
    v.frozen = true;
    frozenPlats.push({ x: v.x - 10, y: v.y + 2, w: v.w + 20, h: 24, life: 3.5, src: v });
    RetroAudio.playSFX("freeze");
    hitstop = Math.max(hitstop, 0.025);
    spawnParticles(v.x + v.w / 2, v.y + 8, "#bfeaff", 12, 170);
    spawnParticles(v.x + v.w / 2, v.y + 8, "#eafcff", 6, 110);
    addFloatText(v.x + v.w / 2, v.y - 12, "叮咚! 黑曜石冰台!", "#8fe8ff", 15);
  }

  function freezeChunk(ch) {
    ch.frozen = true;
    frozenPlats.push({ x: ch.x - 4, y: ch.y - 2, w: ch.w + 8, h: ch.h + 2, life: 12, src: ch });
    RetroAudio.playSFX("freeze");
    spawnParticles(ch.x + ch.w / 2, ch.y + 6, "#bfeaff", 12, 170);
    addFloatText(ch.x + ch.w / 2, ch.y - 12, "叮咚! 可踩踏!", "#8fe8ff", 15);
  }

  function activateSwitch(sw, byReflect) {
    sw.hit = true;
    if (gates[sw.gate]) gates[sw.gate].open = true;
    RetroAudio.playSFX("powerup");
    addShake(4, 0.14);
    spawnParticles(sw.x + sw.w / 2, sw.y + sw.h / 2, "#ffd24d", 18, 190);
    addFloatText(
      sw.x + sw.w / 2, sw.y - 16,
      byReflect ? "弹反命中晶石! 封锁门开启!" : "晶石开关激活! 封锁门开启!",
      "#ffe866", 16, true
    );
  }

  function triggerBlock(b) {
    if (b.kind === "q") {
      if (b.used) {
        RetroAudio.playSFX("blockBump");
        return;
      }
      b.used = true;
      b.bumpY = -10;
      RetroAudio.playSFX("blockBump");
      spawnParticles(b.x + b.w / 2, b.y, "#ffe866", 10, 140);

      if (b.reward === "coinBurst") {
        RetroAudio.playSFX("coin", 2);
        for (let i = 0; i < 4; i++) {
          pickups.push({
            x: b.x + b.w / 2, y: b.y - 8,
            vx: (i - 1.5) * 65, vy: -310 - i * 18,
            kind: "coin", life: 9
          });
        }
        addFloatText(b.x + b.w / 2, b.y - 16, "+4 金币!", "#ffe866", 15);
      } else if (b.reward === "potion") {
        RetroAudio.playSFX("powerup");
        pickups.push({ x: b.x + b.w / 2, y: b.y - 18, vx: 45, vy: -260, kind: "potion", life: 14 });
      } else if (b.reward === "iceOrb") {
        RetroAudio.playSFX("powerup");
        pickups.push({ x: b.x + b.w / 2, y: b.y - 18, vx: 50, vy: -270, kind: "iceOrb", life: 14 });
        addFloatText(b.x + b.w / 2, b.y - 22, "极寒剑气强化!", "#7cf2ff", 15);
      }
    } else if (b.kind === "brick") {
      b.broken = true;
      stats.score += 30;
      RetroAudio.playSFX("brickBreak");
      addShake(3, 0.08);
      spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#c96838", 14, 210, 620, 6);
      if (Math.random() < 0.45) {
        pickups.push({ x: b.x + b.w / 2, y: b.y, vx: (Math.random() - 0.5) * 60, vy: -250, kind: "coin", life: 8 });
      }
    }
  }

  function openChest(c) {
    c.opened = true;
    hitstop = 0.05;
    addShake(6, 0.16);
    RetroAudio.playSFX("chest");
    spawnSmoke(c.x + c.w / 2, c.y + 8, 16);
    spawnParticles(c.x + c.w / 2, c.y + 6, "#ffe866", 20, 210);
    addFloatText(c.x + c.w / 2, c.y - 18, "999", "#ff334b", 26, true);
    stats.score += 400;

    // Coin fountain
    for (let i = 0; i < 6; i++) {
      pickups.push({
        x: c.x + c.w / 2, y: c.y,
        vx: (i - 2.5) * 58, vy: -320 - Math.random() * 70,
        kind: "coin", life: 10
      });
    }
    if (c.reward === "potion") {
      pickups.push({ x: c.x + c.w / 2, y: c.y - 8, vx: 0, vy: -360, kind: "potion", life: 15 });
    } else if (c.reward === "iceOrb") {
      pickups.push({ x: c.x + c.w / 2, y: c.y - 8, vx: 0, vy: -360, kind: "iceOrb", life: 15 });
    } else if (c.reward === "gem") {
      pickups.push({ x: c.x + c.w / 2, y: c.y - 10, vx: 0, vy: -380, kind: "gem", life: 30 });
    }
  }

  function damageBoss(dmg, fx, fy, isCrit = false, isTrue = false) {
    if (!boss || boss.state === "defeated") return;
    if (godMode) dmg = Math.round(dmg * 10); // 父爱守护：攻击力 1000%
    // 虚空代码护盾（二阶段）：免平 A，仅真伤/破盾手段可穿透
    if (boss.kind === "voidemperor" && boss.shieldLayer > 0 && !isTrue) {
      boss.hitFlash = 0.12;
      addFloatText(fx, fy - 16, "虚空代码护盾格挡!", "#c07cff", 15);
      RetroAudio.playSFX("blockBump", 1.05);
      spawnParticles(fx, fy, "#c07cff", 8, 150);
      return;
    }
    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hitFlash = 0.16;
    hero.mp = Math.min(hero.maxMp, hero.mp + (isCrit ? 16 : 9));
    stats.score += dmg;
    addCombo(1);
    hitstop = isCrit ? 0.055 : 0.028;
    addShake(isCrit ? 9 : 4, isCrit ? 0.2 : 0.09);
    RetroAudio.playSFX(isCrit ? "crit" : "enemyHit");
    // Ice vs Fire sparks!
    spawnParticles(fx, fy, "#7cf2ff", 10, 200);
    spawnParticles(fx, fy, "#ff8826", 8, 170);
    addFloatText(fx, fy - 16, isCrit ? `999!` : `-${dmg}`, isCrit ? "#ff3b4e" : "#7cf2ff", isCrit ? 26 : 18, isCrit);

    // Phase 2 Transition at <= 55% HP
    if (boss.kind === "astralweaver") {
      // 星穹织梦者：HP 15 点碎两环 Glitch（~1500）；HP 5 点进入终局（~500）
      if (boss.phase === 1 && boss.hp <= 1500 && boss.hp > 0) {
        boss.phase = 2;
        boss.state = "shift";
        boss.timer = 1.2;
        boss.rings = 2;
        boss.invulnT = 1.2;
        boss.fist.vulnerable = false;
        RetroAudio.playSFX("bossRoar");
        addShake(12, 0.5);
        whiteFlash = Math.max(whiteFlash, 0.5);
        spawnParticles(boss.x, boss.y, "#c07cff", 26, 300);
        addFloatText(boss.x, boss.y - 90, "二阶段：星环碎裂! 相位重构!", "#c07cff", 22, true);
        pickups.push({ x: 320, y: 120, vx: 0, vy: 40, kind: "potion", life: 16 });
        pickups.push({ x: 620, y: 100, vx: 0, vy: 40, kind: "iceOrb", life: 16 });
      } else if (boss.phase === 2 && boss.hp <= 500 && boss.hp > 0) {
        boss.phase = 3;
        boss.state = "charge";
        boss.timer = 3.0;
        boss.rings = 0;
        boss.chargeT = 0;
        boss.parryCount = 0;
        boss.shieldLayer = 3;
        boss.invulnT = 1.0;
        RetroAudio.playSFX("bossRoar", 1.3);
        addShake(14, 0.6);
        addFloatText(boss.x, boss.y - 90, "终局：超新星 3 连发蓄力!", "#ff5924", 22, true);
      }
    } else if (boss.kind === "voidemperor") {
      // 虚空星皇：血量按「点」计（1 点 = 100 HP，maxHp 4500 = 45 点）；阈值统一按 maxHp 百分比换算，调总血量时阶段联动不失效
      // 二阶段 ≤ 31 点（31/45）开 3 层虚空代码护盾；三阶段 ≤ 15 点（15/45）世界重启倒计时；≤ 12 点（12/45）合体必杀触发斩杀彩蛋
      const veP2 = Math.round(boss.maxHp * 31 / 45);
      const veP3 = Math.round(boss.maxHp * 15 / 45);
      if (boss.phase === 1 && boss.hp <= veP2 && boss.hp > 0) {
        boss.phase = 2;
        boss.state = "shield_up";
        boss.timer = 1.3;
        boss.shieldLayer = 3;
        boss.invulnT = 1.2;
        boss.fist.vulnerable = false;
        RetroAudio.playSFX("bossRoar");
        addShake(12, 0.5);
        whiteFlash = Math.max(whiteFlash, 0.5);
        spawnParticles(boss.x, boss.y, "#c07cff", 26, 300);
        addFloatText(boss.x, boss.y - 100, "二阶段：虚空代码护盾 3 层! 需重锤破盾!", "#c07cff", 21, true);
        pickups.push({ x: 320, y: 120, vx: 0, vy: 40, kind: "potion", life: 16 });
        pickups.push({ x: 620, y: 100, vx: 0, vy: 40, kind: "iceOrb", life: 16 });
      } else if (boss.phase === 2 && boss.hp <= veP3 && boss.hp > 0) {
        boss.phase = 3;
        boss.state = "countdown";
        boss.timer = 2.2;
        boss.shieldLayer = 0;
        boss.countdownT = 6.0;
        boss.invulnT = 1.0;
        RetroAudio.playSFX("bossRoar", 1.3);
        addShake(14, 0.6);
        addFloatText(boss.x, boss.y - 100, "终局：世界重启倒计时 6 秒! 弹反金色星核球拖延!", "#ff5924", 21, true);
      }
    } else if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.55 && boss.hp > 0) {
      boss.phase = 2;
      boss.state = "roar";
      boss.timer = 1.4;
      boss.fist.vulnerable = false;
      RetroAudio.playSFX("bossRoar");
      addShake(12, 0.45);
      addFloatText(boss.x - 40, boss.y - 125, boss.kind === "warden" ? "霜寒领主狂暴了!!" : "熔岩巨怪狂暴了!!", boss.kind === "warden" ? "#7cf2ff" : "#ff5924", 24, true);
      // Generous Phase-2 recovery potion!
      pickups.push({ x: 320, y: 120, vx: 0, vy: 40, kind: "potion", life: 16 });
      pickups.push({ x: 460, y: 100, vx: 0, vy: 40, kind: "iceOrb", life: 16 });
    }

    // Defeated!
    if (boss.hp <= 0) {
      boss.state = "defeated";
      boss.timer = 2.5;
      projectiles = [];
      meteors = [];
      geysers = [];
      shockwaves = [];
      // 清理 Boss 专属残留（分身 / 光雨列 / 失重光波），避免胜利演出时定格在画面里
      if (boss.dashers) boss.dashers = [];
      if (boss.rainCols) boss.rainCols = [];
      boss.voidWave = null;
      RetroAudio.playSFX("bossRoar");
      addShake(14, 0.8);
      whiteFlash = 0.65;
      for (let i = 0; i < 16; i++) {
        pickups.push({
          x: boss.x - 60 + (Math.random() - 0.5) * 140,
          y: boss.y - 40,
          vx: -120 - Math.random() * 260,
          vy: -260 - Math.random() * 240,
          kind: "coin", life: 10
        });
      }
    }
  }

  // ===================== UPDATE LOOP =====================
  function update(dt) {
    time += dt;
    pollGamepad(); // OPT-09：手柄采样放在最顶部，暂停态下也能用 Start 恢复
    if (whiteFlash > 0) whiteFlash = Math.max(0, whiteFlash - dt * 1.8);

    // 番外剧情对话条：对话期间冻结玩法逻辑（点击画面 / 空格推进）
    if (storyDialog && storyDialog.active) return;

    if (scene === "cutscene") {
      cutsceneTimer += dt;
      if (cutsceneTimer > 3.6) {
        whiteFlash = 0.9;
        showTitle();
      }
      return;
    }
    if (scene !== "playing") return;

    if (hitstop > 0) {
      hitstop -= dt;
      return;
    }

    stats.elapsed += dt;
    if (bannerTimer > 0) bannerTimer -= dt;
    // 爸爸守护·满屏爱心上飘
    for (let i = godHearts.length - 1; i >= 0; i--) {
      const h = godHearts[i];
      h.life -= dt;
      h.y -= h.speed * dt;
      h.x += Math.sin(h.phase + h.life * 2.2) * h.sway * dt;
      if (h.life <= 0) godHearts.splice(i, 1);
    }
    if (shakeTimer > 0) {
      shakeTimer -= dt;
      if (shakeTimer <= 0) shakeMag = 0;
    }
    if (stats.comboTimer > 0) {
      stats.comboTimer -= dt;
      if (stats.comboTimer <= 0) stats.combo = 0;
    }

    updateMovingPlatforms(dt);
    updateBlocks(dt);
    updateHero(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updatePickups(dt);
    updateCollectiblesAndWorld(dt);
    updateIcicles(dt);
    updateCitadel(dt);
    updateSpire(dt);
    if (boss) updateBoss(dt);
    updateCompanions(dt); // 星光伙伴（最终 Boss 战三人小队）
    updateStrikerBridge(dt); // 番外好友：星萌射手（跟随 / 射门 / 加油）
    updateParticlesAndTexts(dt);

    // Smooth horizontal camera
    if (level.width > W) {
      const targetCam = clamp(hero.x - W * 0.36, 0, level.width - W);
      camX += (targetCam - camX) * Math.min(1, dt * 8.5);
    } else {
      // 固定竞技场（设计宽 960）：逻辑视口更宽时把竞技场居中，两侧由背景补满
      camX = (level.width - W) / 2;
    }

    justPressed.jump = false;
    justPressed.attack = false;
    justPressed.skill = false;
    justPressed.assistQ = false;
    justPressed.assistE = false;
    justPressed.trioR = false;
    justPressed.strikerF = false;
  }

  // ===================== ICICLE TRAPS (第二关：寒冰遗迹) =====================
  function updateIcicles(dt) {
    if (!icicles.length) return;
    const heroCX = hero.x + hero.w / 2;
    for (const ic of icicles) {
      if (ic.state === "idle") {
        // Trigger: hero passes directly beneath the hanging icicle
        if (Math.abs(heroCX - (ic.x + 12)) < 46 && hero.y + hero.h > ic.y + 6) {
          ic.state = "shake";
          ic.timer = 0.55;
          RetroAudio.playSFX("spit", 1.6);
        }
      } else if (ic.state === "shake") {
        ic.timer -= dt;
        if (ic.timer <= 0) {
          ic.state = "fall";
          ic.vy = 60;
        }
      } else if (ic.state === "fall") {
        ic.vy += 1750 * dt;
        ic.y += ic.vy * dt;
        const box = { x: ic.x, y: ic.y, w: 24, h: ic.h };
        if (rectsOverlap(hero, box)) {
          damageHero(14, hero.x < ic.x ? -1 : 1, false);
        }
        if (ic.y + ic.h >= ic.floorY) {
          ic.state = "broken";
          ic.timer = 5.5;
          addShake(4, 0.16);
          RetroAudio.playSFX("brickBreak");
          spawnParticles(ic.x + 12, ic.floorY - 6, "#bfeaff", 12, 220, 260, 3);
          spawnParticles(ic.x + 12, ic.floorY - 6, "#eafcff", 8, 160, 300, 2);
        }
      } else if (ic.state === "broken") {
        ic.timer -= dt;
        if (ic.timer <= 0) {
          // Refreeze and hang again for replayability
          ic.state = "idle";
          ic.y = ic.baseY;
          ic.vy = 0;
        }
      }
    }
  }

  // ===================== 第三关：熔核星殿 机关 =====================
  // ===================== 第四关：星穹终焉塔 机关 =====================
  // 相位星砖：每 2.2s A/B 交替显隐；切换前 0.6s 闪烁 + 滴答提示音
  // 星能中继晶石：弹反星弹穿过 → 连携闪电清障 / 激活隐藏星桥
  // 虚空激光：红线预警 → 短暂爆发灼烧
  function updateSpire(dt) {
    if (!phaseBlocks.length && !starRelays.length && !voidLasers.length) return;

    phaseClock += dt;
    const PHASE_PERIOD = 2.2;
    const cycle = Math.floor(phaseClock / PHASE_PERIOD);
    const activeGroup = cycle % 2 === 0 ? "A" : "B";
    const sinceSwitch = phaseClock - cycle * PHASE_PERIOD;
    const warning = sinceSwitch > PHASE_PERIOD - 0.6; // 切换前 0.6s 闪烁

    for (const pb of phaseBlocks) {
      const shouldActive = pb.group === activeGroup;
      if (pb.active !== shouldActive && !warning) {
        pb.active = shouldActive;
      }
      pb.flicker = warning ? (Math.floor(time * 14) % 2) : 0;
    }
    if (warning && Math.floor(sinceSwitch * 6) !== Math.floor((sinceSwitch - dt) * 6)) {
      RetroAudio.playSFX("warn", 2.2);
    }

    for (const r of starRelays) {
      if (r.flash > 0) r.flash -= dt;
    }

    for (const l of voidLasers) {
      l.timer -= dt;
      if (l.timer <= 0) {
        // idle 2.6s → 预警 1.1s → 爆发 0.35s
        if (l.state === "idle") { l.state = "warn"; l.timer = 1.1; }
        else if (l.state === "warn") { l.state = "burn"; l.timer = 0.35; RetroAudio.playSFX("spit", 1.6); }
        else { l.state = "idle"; l.timer = 2.6; }
      }
      if (l.state === "burn") {
        const beam = l.axis === "v"
          ? { x: l.x - 12, y: l.y, w: 24, h: l.len }
          : { x: l.x, y: l.y - 12, w: l.len, h: 24 };
        if (rectsOverlap(hero, beam) && hero.invuln <= 0) {
          damageHero(10, hero.x < l.x ? -1 : 1, false);
          spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#c07cff", 8, 160);
        }
      }
    }
  }

  // 星链弹反阵：弹反星弹穿过中继晶石 → 连携闪电
  function triggerStarRelay(relay) {
    if (relay.flash > 0.4) return;
    relay.flash = 1.0;
    RetroAudio.playSFX("reflect", 1.35);
    RetroAudio.playSFX("crit");
    addShake(8, 0.3);
    whiteFlash = Math.max(whiteFlash, 0.35);
    spawnParticles(relay.x + relay.w / 2, relay.y + relay.h / 2, "#7cf2ff", 26, 300);
    spawnParticles(relay.x + relay.w / 2, relay.y + relay.h / 2, "#ffe866", 16, 220);
    addFloatText(relay.x + relay.w / 2, relay.y - 18, "★ 星链连携闪电!", "#7cf2ff", 18, true);
    stats.score += 150;

    // 清障：击碎全部星核块 + 冲开封锁门
    for (const b of level.blocks) {
      if (b.kind === "starcore" && !b.broken) {
        b.broken = true;
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, "#c7b3ff", 8, 180);
      }
    }
    for (const g of gates) g.open = true;
    // 激活隐藏星桥
    if (!starBridgeActive) {
      starBridgeActive = true;
      addFloatText(hero.x + hero.w / 2, hero.y - 40, "隐藏星桥显现!", "#8fe8ff", 16, true);
    }
    // 连携闪电顺带清扫近处小怪（爽快清屏）
    for (const e of enemies) {
      if (e.state === "dead") continue;
      const dist = Math.abs(e.x - relay.x);
      if (dist < 260) {
        e.hitFlash = 0.3;
        killEnemy(e, "⚡ 连携闪电!", false);
      }
    }
  }

  function updateCitadel(dt) {
    if (!lavaVents.length && !updrafts.length && !turrets.length &&
      !burnPatches.length && !lavaChunks.length && !frozenPlats.length && !surge) return;

    // 冰剑凝浆冰台倒计时（3.5s，最后 1 秒闪烁提示碎裂）
    for (let i = frozenPlats.length - 1; i >= 0; i--) {
      const fp = frozenPlats[i];
      fp.life -= dt;
      if (fp.life <= 0) {
        spawnParticles(fp.x + fp.w / 2, fp.y + fp.h / 2, "#bfeaff", 10, 150);
        RetroAudio.playSFX("brickBreak", 1.4);
        if (fp.src && typeof fp.src.frozen === "boolean") fp.src.frozen = false;
        frozenPlats.splice(i, 1);
      }
    }

    // 岩浆柱/熔岩球接触灼烧
    for (const v of lavaVents) {
      if (v.frozen) continue;
      if (rectsOverlap(hero, v)) damageHero(10, hero.x < v.x ? -1 : 1, false);
    }

    // 火球发射口：周期开火（可弹反!）
    for (const t of turrets) {
      t.timer -= dt;
      if (t.timer <= 0) {
        t.timer = t.period;
        projectiles.push({
          owner: "enemy",
          kind: "fireball",
          reflectable: true,
          x: t.x + (t.dir > 0 ? 24 : -24), y: t.y - 10,
          w: 20, h: 20,
          vx: t.dir * 230, vy: 0,
          life: 3.2
        });
        RetroAudio.playSFX("spit", 1.2);
      }
    }

    // 灼烧地板（冰属性攻击可熄灭）
    for (let i = burnPatches.length - 1; i >= 0; i--) {
      const bp = burnPatches[i];
      bp.life -= dt;
      if (bp.life <= 0) { burnPatches.splice(i, 1); continue; }
      if (rectsOverlap(hero, bp)) damageHero(8, 1, false);
    }

    // 炙热岩浆块（冰剑凝浆可冻结成冰台）
    for (const ch of lavaChunks) {
      if (ch.frozen) continue;
      ch.life -= dt;
      if (rectsOverlap(hero, ch)) damageHero(10, hero.x < ch.x ? -1 : 1, false);
    }
    lavaChunks = lavaChunks.filter((c) => c.life > 0 && !c.frozen);

    // 封锁门保底：20 秒未开启自动解锁（防卡关）
    for (const sw of switches) {
      const g = gates[sw.gate];
      if (!sw.hit && g && !g.open) {
        g.autoT = (g.autoT || 0) + dt;
        if (g.autoT > 20) activateSwitch(sw, false);
      }
    }

    // 熔潮奔逃：追击熔潮墙（防挫败——永不超车，只施压）
    if (surge) {
      if (!surge.active) {
        if (hero.x > surge.triggerX) {
          surge.active = true;
          surge.x = hero.x - 720;
          addFloatText(hero.x + 40, hero.y - 30, "⚠ 熔潮奔逃! 快跑!", "#ff7a26", 22, true);
          RetroAudio.playSFX("bossRoar");
          addShake(6, 0.3);
        }
      } else {
        if (surge.x < surge.endX) {
          const closing = surge.x > hero.x - 300;
          surge.x += surge.speed * (closing ? 0.62 : 1.15) * dt;
          surge.x = Math.min(surge.x, surge.endX);
        }
        if (hero.x - surge.x < 74 && hero.x > surge.x - 120) {
          damageHero(10, 1, false);
          hero.vx = Math.max(hero.vx, 260);
        }
        if (Math.random() < 0.35) {
          spawnParticles(surge.x + 16, 180 + Math.random() * 260, "#ff7a26", 1, 60, -30, 4);
        }
      }
    }
  }

  function updateMovingPlatforms(dt) {
    for (const mp of level.movingPlatforms) {
      const oldX = mp.x;
      mp.x += mp.dir * mp.speed * dt;
      if (mp.x <= mp.minX) { mp.x = mp.minX; mp.dir = 1; }
      if (mp.x >= mp.maxX) { mp.x = mp.maxX; mp.dir = -1; }
      mp.dx = mp.x - oldX;
      // Boss4 双子公转副台：上下缓浮（baseY 缓存）
      if (mp.bobAmp) {
        if (mp.baseY === undefined) mp.baseY = mp.y;
        mp.y = mp.baseY + Math.sin(time * (mp.bobSpeed || 0.8)) * mp.bobAmp;
      }
    }
  }

  function updateBlocks(dt) {
    for (const b of level.blocks) {
      if (b.bumpY < 0) b.bumpY = Math.min(0, b.bumpY + 65 * dt);
      if (b.kind === "crumble" || b.kind === "hot") {
        if (b.broken) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) {
            b.broken = false;
            b.shakeTimer = 0;
          }
        } else if (b.shakeTimer > 0) {
          b.shakeTimer -= dt;
          if (b.shakeTimer <= 0) {
            b.broken = true;
            b.respawnTimer = b.kind === "hot" ? 3.0 : 3.8;
            RetroAudio.playSFX("brickBreak");
            spawnParticles(
              b.x + b.w / 2, b.y + b.h / 2,
              b.kind === "hot" ? "#ff7a26" : "#a3704d",
              10, 140, 500, 5
            );
          }
        }
      }
    }
    for (const m of level.bouncePads) {
      if (m.squish > 0) m.squish = Math.max(0, m.squish - dt * 3.5);
    }
  }

  function getSolidRects() {
    const solids = [];
    for (const p of level.platforms) {
      // 第四关：隐藏星桥未激活时不可站
      if (p.hidden && !starBridgeActive) continue;
      solids.push(p);
    }
    for (const mp of level.movingPlatforms) solids.push(mp);
    for (const b of level.blocks) {
      if (!b.broken) solids.push(b);
    }
    // 第四关：相位星砖（仅当前显隐组为实体）
    for (const pb of phaseBlocks) {
      if (pb.active) solids.push(pb);
    }
    // 第三关：封锁门（未开启时为实体）+ 冰剑凝浆黑曜石冰台
    for (const g of gates) {
      if (!g.open) solids.push(g);
    }
    for (const fp of frozenPlats) {
      if (fp.life > 0) solids.push(fp);
    }
    return solids;
  }

  function updateHero(dt) {
    // Ice slide dust trail
    if (hero.onIce && hero.grounded && Math.abs(hero.vx) > 180 && Math.random() < 0.35) {
      spawnParticles(hero.x + hero.w / 2 - hero.dir * 14, hero.y + hero.h - 4, "#dff4ff", 1, 55, 210, 3);
    }

    if (hero.invuln > 0) hero.invuln -= dt;
    if (hero.hurtTimer > 0) hero.hurtTimer -= dt;
    if (hero.atkTimer > 0) hero.atkTimer -= dt;
    if (hero.atkCooldown > 0) hero.atkCooldown -= dt;
    if (hero.iceBuff > 0) hero.iceBuff = Math.max(0, hero.iceBuff - dt);
    if (hero.thinGhost > 0) hero.thinGhost = Math.max(0, hero.thinGhost - dt);
    if (hero.atkComboReset > 0) {
      hero.atkComboReset -= dt;
      if (hero.atkComboReset <= 0) hero.atkCombo = 0;
    }

    // Smoothly return squash/stretch to 1
    hero.scaleX += (1 - hero.scaleX) * Math.min(1, dt * 14);
    hero.scaleY += (1 - hero.scaleY) * Math.min(1, dt * 14);

    // Passive slight MP trickle during Boss fight so player is never starved
    if (boss && boss.state !== "defeated") {
      hero.mp = Math.min(hero.maxMp, hero.mp + dt * 2.8);
    }

    const boosting = boostToggle || keys.boost || gpHold.boost;
    const maxSpeed = boosting ? 345 : 265;
    const accel = hero.grounded ? (hero.onIce ? 1150 : 2100) : 1450;

    if (hero.hurtTimer <= 0) {
      let move = 0;
      if (keys.left || gpHold.left) move -= 1;
      if (keys.right || gpHold.right) move += 1;
      if (move !== 0) {
        hero.dir = move;
        hero.vx += move * accel * dt;
        hero.vx = clamp(hero.vx, -maxSpeed, maxSpeed);
      } else {
        const friction = hero.grounded ? (hero.onIce ? 240 : 1900) : 600;
        if (Math.abs(hero.vx) <= friction * dt) hero.vx = 0;
        else hero.vx -= Math.sign(hero.vx) * friction * dt;
      }
    }

    // Coyote time & Jump buffer
    if (hero.grounded) {
      hero.coyote = 0.13;
      hero.jumpsLeft = 2;
      hero.stompStreak = 0;
    } else {
      hero.coyote = Math.max(0, hero.coyote - dt);
    }
    if (justPressed.jump) hero.jumpBuf = 0.13;
    else hero.jumpBuf = Math.max(0, hero.jumpBuf - dt);

    // Execute Jump or Starlight Double Jump
    if (hero.jumpBuf > 0) {
      if (hero.coyote > 0) {
        hero.vy = -595;
        hero.grounded = false;
        hero.coyote = 0;
        hero.jumpBuf = 0;
        hero.jumpsLeft = 1;
        hero.scaleX = 0.84;
        hero.scaleY = 1.18;
        RetroAudio.playSFX("jump");
        spawnParticles(hero.x + hero.w / 2, hero.y + hero.h, "#d4f5a2", 6, 90, 260, 4);
      } else if (hero.jumpsLeft > 0) {
        hero.vy = -545;
        hero.jumpsLeft = 0;
        hero.jumpBuf = 0;
        hero.scaleX = 0.86;
        hero.scaleY = 1.16;
        RetroAudio.playSFX("doubleJump");
        spawnParticles(hero.x + hero.w / 2, hero.y + hero.h, "#ffe866", 14, 150, 140, 5);
      }
    }

    // Variable jump height (short tap = nimble hop, hold = full leap)
    if (!keys.jump && hero.vy < -230) {
      hero.vy += GRAVITY * 1.1 * dt;
    }

    if (justPressed.attack) performAttack();
    if (justPressed.skill) performUltimate();

    // 第三关：热气流上升力（周期喷发，空中可微调横移）
    let updraftLift = false;
    for (const u of updrafts) {
      const active = u.period === 0 || ((time + u.phase) % u.period) < u.period * 0.64;
      if (!active) continue;
      const inCol = hero.x + hero.w > u.x - 26 && hero.x < u.x + 26 &&
        hero.y + hero.h > u.top && hero.y < u.bottom;
      if (inCol) {
        updraftLift = true;
        hero.vy = Math.max(-330, hero.vy - 2900 * dt);
        if (Math.random() < 0.28) {
          spawnParticles(hero.x + hero.w / 2, hero.y + hero.h, "#ff9d4d", 1, 40, -40, 3);
        }
      }
    }

    // Gravity（第四关：低重力星域 0.65x；Boss4 失重反转领域）
    let gravScale = 1;
    for (const z of lowGravZones) {
      if (hero.x + hero.w / 2 > z.x1 && hero.x + hero.w / 2 < z.x2) gravScale = 0.65;
    }
    if (zeroGTimer > 0) gravScale = Math.min(gravScale, 0.65);
    hero.vy = Math.min(820, hero.vy + GRAVITY * gravScale * dt);

    const solids = getSolidRects();
    // 热气流穿行：薄横格（h<=30，问号砖/可碎砖除外）在角色完全脱离前保持可穿过。
    // 之前只看“此刻是否还在气柱内且上升中”，角色漂出气柱边缘或气流停歇时会被横向挤出/顶到平台底部（表现为瞬移）。
    const isThinPass = (s) => s.h <= 30 && s.kind !== "q" && s.kind !== "brick";
    const passThin = updraftLift || hero.thinGhost > 0;

    // Horizontal move & collide
    hero.x += hero.vx * dt;
    hero.x = clamp(hero.x, 4, level.width - hero.w - 4);
    for (const s of solids) {
      if (rectsOverlap(hero, s)) {
        if (passThin && isThinPass(s)) continue;
        if (hero.vx > 0) hero.x = s.x - hero.w;
        else if (hero.vx < 0) hero.x = s.x + s.w;
        hero.vx = 0;
      }
    }

    // Vertical move & collide
    const wasGrounded = hero.grounded;
    hero.grounded = false;
    hero.y += hero.vy * dt;
    for (const s of solids) {
      if (rectsOverlap(hero, s)) {
        if (passThin && isThinPass(s)) continue;
        if (hero.vy >= 0) {
          hero.y = s.y - hero.h;
          if (!wasGrounded && hero.vy > 240) {
            hero.scaleX = 1.16;
            hero.scaleY = 0.86;
          }
          hero.vy = 0;
          hero.grounded = true;
          hero.onIce = !!s.ice;
          // Ride moving platform horizontally
          if (s.dx) hero.x += s.dx;
          // Trigger crumble bridge / 过热塌陷砖
          if ((s.kind === "crumble" || s.kind === "hot") && s.shakeTimer <= 0) {
            s.shakeTimer = s.kind === "hot" ? 0.6 : 0.72;
          }
        } else if (hero.vy < 0) {
          hero.y = s.y + s.h;
          hero.vy = 40;
          // Mario-style headbutt on ? or Brick block!
          if (s.kind === "q" || s.kind === "brick") {
            triggerBlock(s);
          }
        }
      }
    }
    // 仍与薄横格重叠（气流中穿行 / 刚漂出气柱 / 气流停歇）→ 续期穿行状态，直到完全脱离后再恢复实心
    if (passThin) {
      for (const s of solids) {
        if (isThinPass(s) && rectsOverlap(hero, s)) {
          hero.thinGhost = 0.1;
          break;
        }
      }
    }

    // Bounce Mushrooms
    for (const m of level.bouncePads) {
      if (hero.vy >= 0 && rectsOverlap(hero, m)) {
        hero.vy = m.power;
        hero.grounded = false;
        hero.jumpsLeft = 1; // still keep 1 air jump!
        hero.scaleX = 0.78;
        hero.scaleY = 1.26;
        m.squish = 1.0;
        RetroAudio.playSFX("bounce");
        spawnParticles(m.x + m.w / 2, m.y, "#ffeb7a", 14, 170);
        addFloatText(m.x + m.w / 2, m.y - 12, "Duang!", "#ff88a8", 16);
      }
    }

    // Pit / Lava fall recovery
    if (level.lavaBounce && hero.y > 496) {
      // 星核王座熔岩池：扣血 + 向上弹射 + 1.5s 无敌（防一失足直接暴毙）
      damageHero(12, -hero.dir, false);
      hero.y = Math.min(hero.y, 500);
      hero.vy = -520;
      hero.invuln = Math.max(hero.invuln, 1.5);
      spawnParticles(hero.x + hero.w / 2, hero.y + hero.h, "#ff7a26", 12, 200);
    } else if (level.starNet && hero.y > 496) {
      // 终焉竞技场底部星光反弹网：扣血 + 弹回 + 1.5s 无敌
      damageHero(8, -hero.dir, false);
      hero.y = Math.min(hero.y, 502);
      hero.vy = -560;
      hero.invuln = Math.max(hero.invuln, 1.5);
      spawnParticles(hero.x + hero.w / 2, hero.y + hero.h, "#7cf2ff", 14, 220);
      addFloatText(hero.x + hero.w / 2, hero.y - 10, "星光反弹!", "#7cf2ff", 15);
    } else if (hero.y > H + 35) {
      damageHero(15, -hero.dir, true);
    }

    // Afterimages when boosting or ice-buffed
    if ((boosting && Math.abs(hero.vx) > 260) || hero.iceBuff > 0) {
      if (Math.floor(time * 30) % 2 === 0) {
        hero.afterimages.push({ x: hero.x, y: hero.y, dir: hero.dir, alpha: 0.42 });
        if (hero.afterimages.length > 6) hero.afterimages.shift();
      }
    }
    hero.afterimages.forEach((a) => { a.alpha -= dt * 2.4; });
    hero.afterimages = hero.afterimages.filter((a) => a.alpha > 0.02);

    if (Math.abs(hero.vx) > 15 && hero.grounded) {
      hero.animTime += dt * (boosting ? 11 : 8.5);
    } else {
      hero.animTime += dt * 3;
    }
  }

  function updateEnemies(dt) {
    const solids = getSolidRects();

    for (const e of enemies) {
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.state === "dead") {
        e.deadTimer -= dt;
        continue;
      }

      e.anim += dt;
      const distX = (hero.x + hero.w / 2) - (e.x + e.w / 2);
      const distY = (hero.y + hero.h / 2) - (e.y + e.h / 2);

      // AI per enemy type
      if (e.type === "mushroom") {
        if (e.state === "patrol") {
          e.x += e.vx * dt;
          if (e.x <= e.minX) { e.x = e.minX; e.vx = 78; e.dir = 1; }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -78; e.dir = -1; }
          if (Math.abs(distX) < 235 && Math.abs(distY) < 62) {
            e.state = "telegraph";
            e.timer = 0.42;
            e.dir = Math.sign(distX) || 1;
            e.vx = 0;
          }
        } else if (e.state === "telegraph") {
          e.timer -= dt;
          if (e.timer <= 0) {
            e.state = "charge";
            e.timer = 0.88;
            e.vx = e.dir * 225;
          }
        } else if (e.state === "charge") {
          e.x += e.vx * dt;
          e.timer -= dt;
          if (e.x <= e.minX || e.x >= e.maxX || e.timer <= 0) {
            e.x = clamp(e.x, e.minX, e.maxX);
            e.state = "patrol";
            e.vx = -e.dir * 78;
          }
        }
      } else if (e.type === "beetle") {
        if (e.state === "patrol") {
          e.x += e.vx * dt;
          if (e.x <= e.minX) { e.x = e.minX; e.vx = 66; e.dir = 1; }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -66; e.dir = -1; }
        } else if (e.state === "shell_idle") {
          e.timer += dt;
          if (e.timer > 6.5) {
            // Pops back out if left alone too long
            e.state = "patrol";
            e.vx = e.dir * 66;
          }
        } else if (e.state === "shell_spin") {
          e.x += e.vx * dt;
          e.timer += dt;
          // Bounce at platform bounds
          if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); RetroAudio.playSFX("blockBump"); }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); RetroAudio.playSFX("blockBump"); }
          // Bowl over ALL other enemies in path!
          for (const other of enemies) {
            if (other !== e && other.state !== "dead" && rectsOverlap(e, other)) {
              killEnemy(other, "999 保龄全倒!", true);
            }
          }
          if (e.timer > 4.2) {
            killEnemy(e, "碎裂!", false);
          }
        }
      } else if (e.type === "spitter") {
        e.dir = distX >= 0 ? 1 : -1;
        e.shootCd -= dt;
        if (e.shootCd <= 0.45 && e.shootCd > 0 && Math.abs(distX) < 430) {
          e.state = "telegraph";
        } else {
          e.state = "patrol";
        }
        if (e.shootCd <= 0 && Math.abs(distX) < 430) {
          e.shootCd = 2.35;
          projectiles.push({
            owner: "enemy",
            kind: "venom",
            reflectable: true,
            x: e.x + e.w / 2 - 9,
            y: e.y + 8,
            w: 18, h: 18,
            vx: e.dir * 215,
            vy: -45,
            gravity: 75,
            life: 2.6
          });
        }
      } else if (e.type === "bat") {
        e.x += e.vx * dt;
        if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); e.dir = 1; }
        if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); e.dir = -1; }
        const swoop = Math.abs(distX) < 170 ? Math.sin(e.anim * 5) * 44 : Math.sin(e.anim * 3.5) * 20;
        e.y = e.baseY + swoop;
      } else if (e.type === "imp") {
        e.x += e.vx * dt;
        if (e.x <= e.minX) { e.x = e.minX; e.vx = 85; e.dir = 1; }
        if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -85; e.dir = -1; }
        e.shootCd -= dt;
        if (e.shootCd <= 0 && Math.abs(distX) < 380) {
          e.shootCd = 2.4;
          const throwDir = distX >= 0 ? 1 : -1;
          projectiles.push({
            owner: "enemy",
            kind: "ember",
            reflectable: true,
            x: e.x + e.w / 2, y: e.y + 6,
            w: 16, h: 16,
            vx: throwDir * 210, vy: -240,
            gravity: 560,
            life: 2.2
          });
        }
      } else if (e.type === "iceslime") {
        // 冰晶史莱姆：慢速巡逻，主角靠近时朝向跳跃扑击（带滞空）
        if (e.y < e.baseY || e.vy !== 0) {
          e.vy += 1150 * dt;
          e.y += e.vy * dt;
          if (e.y >= e.baseY) {
            e.y = e.baseY;
            e.vy = 0;
            spawnParticles(e.x + e.w / 2, e.y + e.h, "#bfeaff", 6, 110, 220, 3);
            RetroAudio.playSFX("landSoft");
          }
        }
        if (e.vy === 0 && e.y >= e.baseY) {
          e.x += e.vx * dt;
          if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); e.dir = 1; }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); e.dir = -1; }
          e.shootCd -= dt;
          if (e.shootCd <= 0 && Math.abs(distX) < 320 && Math.abs(distY) < 180) {
            e.shootCd = 2.1;
            e.dir = distX >= 0 ? 1 : -1;
            e.vx = e.dir * 135;
            e.vy = -420;
            RetroAudio.playSFX("spit", 1.35);
          }
        }
      } else if (e.type === "frostbat") {
        // 寒霜蝙蝠：巡航，主角靠近时悬停预警后高速俯冲
        if (e.state === "patrol") {
          e.x += e.vx * dt;
          if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); e.dir = 1; }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); e.dir = -1; }
          e.y = e.baseY + Math.sin(e.anim * 3.5) * 20;
          if (Math.abs(distX) < 230 && Math.abs(distY) < 200) {
            e.state = "telegraph";
            e.timer = 0.55;
            RetroAudio.playSFX("warn");
          }
        } else if (e.state === "telegraph") {
          e.timer -= dt;
          e.dir = distX >= 0 ? 1 : -1;
          e.y = e.baseY + Math.sin(e.anim * 14) * 7;
          if (e.timer <= 0) {
            e.state = "charge";
            e.timer = 0.85;
            e.vx = clamp(distX * 1.35, -270, 270);
            e.vy = clamp(distY * 1.35, -240, 240);
          }
        } else if (e.state === "charge") {
          e.timer -= dt;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.timer <= 0) e.state = "return";
        } else if (e.state === "return") {
          e.y += (e.baseY - e.y) * dt * 3;
          e.x += e.vx * 0.35 * dt;
          if (Math.abs(e.y - e.baseY) < 10) {
            e.y = e.baseY;
            e.vy = 0;
            e.vx = e.dir < 0 ? -95 : 95;
            e.state = "patrol";
          }
        }
      } else if (e.type === "icegolem") {
        // 冰铠雪人：巡逻+抛掷雪球，头戴冰盔免疫踩头
        e.x += e.vx * dt;
        if (e.x <= e.minX) { e.x = e.minX; e.vx = 85; e.dir = 1; }
        if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -85; e.dir = -1; }
        e.shootCd -= dt;
        if (e.shootCd <= 0.55 && e.shootCd > 0 && Math.abs(distX) < 420) {
          e.state = "telegraph";
        } else {
          e.state = "patrol";
        }
        if (e.shootCd <= 0 && Math.abs(distX) < 420) {
          e.shootCd = 2.6;
          const throwDir = distX >= 0 ? 1 : -1;
          projectiles.push({
            owner: "enemy",
            kind: "snowball",
            reflectable: true,
            x: e.x + e.w / 2, y: e.y + 6,
            w: 16, h: 16,
            vx: throwDir * 230, vy: -260,
            gravity: 560,
            life: 2.4
          });
        }
      } else if (e.type === "emberslime") {
        // 余烬史莱姆：小跳巡逻，落地留下 1.5 秒灼烧地板
        if (e.y < e.baseY || e.vy !== 0) {
          e.vy += 1150 * dt;
          e.y += e.vy * dt;
          if (e.y >= e.baseY) {
            e.y = e.baseY;
            e.vy = 0;
            spawnParticles(e.x + e.w / 2, e.y + e.h, "#ff7a33", 6, 110, 220, 3);
            RetroAudio.playSFX("landSoft");
            // 落地灼烧地板
            burnPatches.push({ x: e.x - 10, y: e.y + e.h - 12, w: e.w + 20, h: 12, life: 1.5 });
          }
        }
        if (e.vy === 0 && e.y >= e.baseY) {
          e.x += e.vx * dt;
          if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); e.dir = 1; }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); e.dir = -1; }
          e.shootCd -= dt;
          if (e.shootCd <= 0 && Math.abs(distX) < 300 && Math.abs(distY) < 160) {
            e.shootCd = 1.9;
            e.dir = distX >= 0 ? 1 : -1;
            e.vx = e.dir * 120;
            e.vy = -400;
            RetroAudio.playSFX("spit", 1.5);
          }
        }
      } else if (e.type === "firewisp") {
        // 赤炎浮灵：悬停漂浮，蓄力 0.8 秒后直射 1 发慢速火球（弹反靶子!）
        e.x += e.vx * dt;
        if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); e.dir = 1; }
        if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); e.dir = -1; }
        e.dir = distX >= 0 ? 1 : -1;
        if (e.state === "telegraph") {
          e.timer -= dt;
          if (e.timer <= 0) {
            e.state = "patrol";
            e.shootCd = 2.8;
            const len = Math.max(1, Math.hypot(distX, distY));
            projectiles.push({
              owner: "enemy",
              kind: "fireball",
              reflectable: true,
              x: e.x + e.w / 2 - 10, y: e.y + e.h / 2 - 10,
              w: 20, h: 20,
              vx: (distX / len) * 225,
              vy: (distY / len) * 225,
              life: 3.0
            });
            RetroAudio.playSFX("spit", 0.9);
          }
        } else {
          e.shootCd -= dt;
          if (e.shootCd <= 0 && Math.abs(distX) < 430) {
            e.state = "telegraph";
            e.timer = 0.8;
            RetroAudio.playSFX("warn");
          }
        }
        e.y = e.baseY + Math.sin(e.anim * 2.6) * 24;
      } else if (e.type === "shieldgolem") {
        // 黑曜盾卫：持盾缓步推进，短距突刺后有破绽
        if (e.state === "patrol") {
          e.dir = distX >= 0 ? 1 : -1;
          e.x += e.dir * 55 * dt;
          if (e.x <= e.minX) e.x = e.minX;
          if (e.x >= e.maxX) e.x = e.maxX;
          e.shootCd -= dt;
          if (e.shootCd <= 0 && Math.abs(distX) > 70 && Math.abs(distX) < 230 && Math.abs(distY) < 80) {
            e.state = "telegraph";
            e.timer = 0.5;
            RetroAudio.playSFX("warn");
          }
        } else if (e.state === "telegraph") {
          e.timer -= dt;
          if (e.timer <= 0) {
            e.state = "thrust";
            e.timer = 0.32;
          }
        } else if (e.state === "thrust") {
          e.timer -= dt;
          e.x += e.dir * 310 * dt;
          e.x = clamp(e.x, e.minX, e.maxX);
          if (e.timer <= 0) {
            e.state = "recover";
            e.timer = 0.75;
          }
        } else if (e.state === "recover") {
          e.timer -= dt;
          if (e.timer <= 0) {
            e.state = "patrol";
            e.shootCd = 2.6;
          }
        }
      } else if (e.type === "starturret") {
        // 星界浮游炮：悬停星能炮台，1.8s 一发可弹反星能球（弹反一击必杀）
        e.y = e.baseY + Math.sin(e.anim * 2.0) * 16;
        e.dir = distX >= 0 ? 1 : -1;
        e.shootCd -= dt;
        if (e.shootCd <= 0 && Math.abs(distX) < 520) {
          e.shootCd = 1.8;
          const len = Math.max(1, Math.hypot(distX, distY));
          projectiles.push({
            owner: "enemy",
            kind: "starOrb",
            reflectable: true,
            x: e.x + e.w / 2 - 11, y: e.y + e.h / 2 - 11,
            w: 22, h: 22,
            vx: (distX / len) * 235,
            vy: (distY / len) * 235,
            life: 3.2
          });
          RetroAudio.playSFX("spit", 1.8);
          spawnParticles(e.x + e.w / 2, e.y + e.h / 2, "#7cf2ff", 6, 130);
        }
      } else if (e.type === "phaseknight") {
        // 相位骑士：消失 → 瞬移主角背后 → 0.35s 蓝光残影预警 → 短距斩
        if (e.state === "patrol") {
          e.x += e.vx * dt * 0.55;
          if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); }
          if (e.x >= e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); }
          e.dir = distX >= 0 ? 1 : -1;
          e.shootCd -= dt;
          if (e.shootCd <= 0 && Math.abs(distX) < 340 && Math.abs(distY) < 120) {
            e.shootCd = 3.2;
            e.state = "vanish";
            e.timer = 0.5;
            RetroAudio.playSFX("teleport");
            spawnParticles(e.x + e.w / 2, e.y + e.h / 2, "#6f7fd8", 12, 170);
          }
        } else if (e.state === "vanish") {
          e.timer -= dt;
          if (e.timer <= 0) {
            // 瞬移至主角背后
            const behind = hero.x + hero.w / 2 - hero.dir * 130;
            e.x = clamp(behind - e.w / 2, e.minX, e.maxX);
            e.dir = hero.dir * -1;
            e.state = "appear";
            e.timer = 0.35;
            spawnParticles(e.x + e.w / 2, e.y + e.h / 2, "#6f7fd8", 10, 150);
          }
        } else if (e.state === "appear") {
          e.timer -= dt; // 0.35s 蓝光残影预警（可被挥剑打断反杀）
          if (e.timer <= 0) {
            e.state = "slash";
            e.timer = 0.28;
            RetroAudio.playSFX("slash", 1.3);
          }
        } else if (e.state === "slash") {
          e.timer -= dt;
          e.x += e.dir * 320 * dt;
          if (e.timer <= 0) {
            e.state = "recover";
            e.timer = 1.2;
          }
        } else if (e.state === "recover") {
          e.timer -= dt;
          if (e.timer <= 0) e.state = "patrol";
        }
      } else if (e.type === "voidprism") {
        // 虚空棱镜：1.0s 红线蓄力 → 短促虚空激光（不可弹反，近身 2 刀碎）
        e.y = e.baseY + Math.sin(e.anim * 1.7) * 14;
        e.dir = distX >= 0 ? 1 : -1;
        if (e.state === "telegraph") {
          e.timer -= dt;
          if (e.timer <= 0) {
            e.state = "burn";
            e.timer = 0.35;
            RetroAudio.playSFX("spit", 0.7);
            addShake(3, 0.1);
          }
        } else if (e.state === "burn") {
          e.timer -= dt;
          const beam = { x: e.x - 260, y: e.y + e.h / 2 - 11, w: 520, h: 22 };
          if (rectsOverlap(hero, beam) && hero.invuln <= 0) {
            damageHero(10, hero.x < e.x ? -1 : 1, false);
          }
          if (e.timer <= 0) {
            e.state = "patrol";
            e.shootCd = 2.4;
          }
        } else {
          e.shootCd -= dt;
          if (e.shootCd <= 0 && Math.abs(distX) < 460 && Math.abs(distY) < 130) {
            e.state = "telegraph";
            e.timer = 1.0;
            RetroAudio.playSFX("warn", 1.4);
          }
        }
      }

      // Hero <-> Enemy Collision
      if (rectsOverlap(hero, e)) {
        const heroBottomPrev = (hero.y + hero.h) - hero.vy * dt;
        const isStomp = hero.vy > 0 && heroBottomPrev <= e.y + e.h * 0.58;

        if (e.type === "beetle" && e.state === "shell_idle") {
          // Touching curled shell kicks it cleanly!
          const kickDir = (hero.x + hero.w / 2) <= (e.x + e.w / 2) ? 1 : -1;
          e.state = "shell_spin";
          e.vx = kickDir * 440;
          e.timer = 0;
          hero.x += -kickDir * 6;
          RetroAudio.playSFX("kickShell");
          addFloatText(e.x + e.w / 2, e.y - 12, "龟壳发射!", "#ffe866", 16);
          continue;
        }

        if (isStomp) {
          if (e.type === "imp" || e.type === "icegolem" || e.type === "shieldgolem") {
            // Flame helmet / Ice armor / 重盾 protects against stomp! Safe bounce + hint
            const armored = e.type === "imp";
            hero.vy = -420;
            hero.jumpsLeft = 1;
            RetroAudio.playSFX("blockBump");
            spawnParticles(e.x + e.w / 2, e.y, armored ? "#ff7b24" : e.type === "shieldgolem" ? "#8c76b8" : "#8fd8f5", 10, 150);
            addFloatText(
              e.x + e.w / 2, e.y - 14,
              armored ? "火焰盔! 用冰剑砍!" : e.type === "shieldgolem" ? "举盾! 绕到背后砍!" : "冰甲! 用冰剑砍!",
              armored ? "#ff9c42" : e.type === "shieldgolem" ? "#c9b3f2" : "#8fd8f5", 14
            );
          } else if (e.type === "beetle" && e.state === "patrol") {
            e.state = "shell_idle";
            e.vx = 0;
            e.timer = 0;
            hero.vy = keys.jump ? -540 : -400;
            hero.jumpsLeft = 1;
            RetroAudio.playSFX("stomp", 1);
            addFloatText(e.x + e.w / 2, e.y - 12, "缩壳! 碰它踢飞!", "#56e5f0", 14);
          } else {
            // Classic Mario Stomp Kill + Combo Bounce!
            hero.stompStreak++;
            hero.vy = keys.jump ? -565 : -425;
            hero.jumpsLeft = 1;
            hero.scaleX = 1.15;
            hero.scaleY = 0.85;
            RetroAudio.playSFX("stomp", hero.stompStreak);
            const txt = hero.stompStreak >= 2 ? `连踩 x${hero.stompStreak}!` : "踩扁!";
            killEnemy(e, txt, hero.stompStreak >= 3);
          }
        } else {
          // Side contact hurts hero (unless kicking an already-moving shell from behind)
          if (e.type === "beetle" && e.state === "shell_spin" && e.timer < 0.22) continue;
          const knock = (hero.x + hero.w / 2) < (e.x + e.w / 2) ? -1 : 1;
          damageHero(e.type === "imp" || e.type === "icegolem" || (e.type === "shieldgolem" && e.state === "thrust") ? 18 : 12, knock, false);
        }
      }
    }

    enemies = enemies.filter((e) => e.state !== "dead" || e.deadTimer > 0);
  }

  function updateProjectiles(dt) {
    for (const pr of projectiles) {
      pr.life -= dt;
      if (pr.gravity) pr.vy += pr.gravity * dt;
      // 追尾星核球：190px/s 追踪主角
      if (pr.homing && pr.homing > 0 && pr.owner === "enemy") {
        pr.homing -= dt;
        const len = Math.max(1, Math.hypot((hero.x + hero.w / 2) - pr.x, (hero.y + hero.h / 2) - pr.y));
        const sp = 190;
        pr.vx += (((hero.x + hero.w / 2) - pr.x) / len * sp - pr.vx) * Math.min(1, dt * 3.2);
        pr.vy += (((hero.y + hero.h / 2) - pr.y) / len * sp - pr.vy) * Math.min(1, dt * 3.2);
      }
      // 星织魔导新月星轨弹：追踪 Boss
      if (pr.kind === "companionBolt" && boss && boss.state !== "defeated" && pr.life > 0) {
        const len = Math.max(1, Math.hypot(boss.x - pr.x, boss.y - pr.y));
        const sp = 470;
        pr.vx += ((boss.x - pr.x) / len * sp - pr.vx) * Math.min(1, dt * 6);
        pr.vy += ((boss.y - pr.y) / len * sp - pr.vy) * Math.min(1, dt * 6);
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.owner === "hero") {
        // Hit enemies
        for (const e of enemies) {
          if (e.state === "dead") continue;
          if (rectsOverlap(pr, e)) {
            killEnemy(e, pr.reflected ? "999 弹反!" : "极寒斩!", pr.reflected || pr.kind === "ultimateWave");
            if (pr.pierce > 0) pr.pierce--;
            else pr.life = 0;
          }
        }
        // 冰剑剑气凝浆：命中岩浆柱/熔岩球/炙热岩浆块 → 黑曜石冰台
        for (const v of lavaVents) {
          if (!v.frozen && rectsOverlap(pr, v)) {
            freezeVent(v);
            if (pr.kind !== "ultimateWave") pr.life = 0;
          }
        }
        for (const ch of lavaChunks) {
          if (!ch.frozen && rectsOverlap(pr, ch)) {
            freezeChunk(ch);
            if (pr.kind !== "ultimateWave") pr.life = 0;
          }
        }
        // 冰属性熄灭余烬灼烧地板
        for (const bp of burnPatches) {
          if (bp.life > 0 && rectsOverlap(pr, bp)) {
            bp.life = 0;
            spawnParticles(bp.x + bp.w / 2, bp.y, "#bfeaff", 8, 130);
            addFloatText(bp.x + bp.w / 2, bp.y - 10, "冰霜熄灭!", "#8fe8ff", 13);
          }
        }
        // 晶石开关：剑气/弹反火球均可激活
        for (const sw of switches) {
          if (!sw.hit && rectsOverlap(pr, sw)) activateSwitch(sw, !!pr.reflected);
        }
        // 星链弹反阵：星弹穿过中继晶石 → 连携闪电清障/激活星桥（判定放宽为晶石立柱）
        for (const r of starRelays) {
          const relayCol = { x: r.x - 34, y: 130, w: r.w + 68, h: 340 };
          if (rectsOverlap(pr, relayCol)) triggerStarRelay(r);
        }
        // Hit Boss! (each projectile can only damage the boss once)
        if (boss && boss.state !== "defeated") {
          const isWeaver = boss.kind === "astralweaver";
          const isVoidEmperor = boss.kind === "voidemperor";
          const bBox = isWeaver
            ? { x: boss.x - 38, y: boss.y - 38, w: 76, h: 76 }
            : isVoidEmperor
              ? { x: boss.x - 65, y: boss.y - 75, w: 130, h: 150 }
              : { x: boss.x - 86, y: boss.y - 102, w: 170, h: 215 };
          const fBox = { x: boss.fist.x, y: boss.fist.y, w: boss.fist.w, h: boss.fist.h };
          if (!pr.hitBoss && (rectsOverlap(pr, bBox) || rectsOverlap(pr, fBox))) {
            pr.hitBoss = true;
            const isReflected = !!pr.reflected;

            // ===== Boss4 打乒乓：追尾星核球弹反 → Boss 反弹 → 二次弹反 =====
            if (isWeaver && pr.kind === "homingOrb" && isReflected && (pr.bounceStage || 0) < 1) {
              pr.hitBoss = false;
              pr.bounceStage = 1;
              pr.owner = "enemy";
              pr.reflected = false;
              pr.fromBoss = true;
              const len = Math.max(1, Math.hypot(hero.x - pr.x, hero.y - pr.y));
              pr.vx = ((hero.x - pr.x) / len) * 330;
              pr.vy = ((hero.y - pr.y) / len) * 330;
              pr.life = 2.6;
              addShake(6, 0.18);
              addFloatText(boss.x, boss.y - 70, "零号星核反弹! 再弹回去!", "#ffd24d", 17, true);
              RetroAudio.playSFX("bossRoar", 1.4);
              continue;
            }

            damageBoss(pr.damage || 120, pr.x, pr.y, isReflected || pr.kind === "ultimateWave", isReflected || pr.kind === "ultimateWave" || pr.kind === "companionBolt");
            if (pr.kind === "companionBolt") addTrioCharge(12); // 星弹命中为羁绊槽充能
            if (isReflected) {
              const isEmber = boss.kind === "emberlord";
              if (isWeaver) {
                // 星穹织梦者：弹反破防 1.8s 坠低 + 打乒乓二次弹反巨额奖励
                if (pr.kind === "homingOrb" && (pr.bounceStage || 0) >= 1) {
                  boss.stunTimer = 2.5;
                  hitstop = Math.max(hitstop, 0.1);
                  whiteFlash = Math.max(whiteFlash, 0.5);
                  addShake(12, 0.4);
                  spawnParticles(boss.x, boss.y, "#ffe866", 30, 320);
                  addFloatText(boss.x, boss.y - 80, "★ 打乒乓成功! 4 点伤害!", "#ffe866", 22, true);
                  // 防挫败：低血量时掉回血星果（限 2 次）
                  if (hero.hp <= 25 && boss.healFruitDrops < 2) {
                    boss.healFruitDrops++;
                    pickups.push({ x: boss.x, y: boss.y, vx: 40, vy: -240, kind: "potion", life: 14 });
                    addFloatText(boss.x, boss.y - 40, "回血星果掉落!", "#ff6b86", 15);
                  }
                } else {
                  boss.stunTimer = 1.8;
                  boss.anchorY = 300; // 坠落至主台上方低空
                  boss.fist.vulnerable = true;
                  addFloatText(boss.x, boss.y - 70, "星环破防! 眩晕中!", "#ffe866", 19, true);
                }
                if (pr.kind === "supernova") {
                  boss.shieldLayer = Math.max(0, boss.shieldLayer - 1);
                  boss.parryCount++;
                  addFloatText(
                    boss.x, boss.y - 96,
                    boss.shieldLayer > 0 ? `超新星护盾碎裂! 剩 ${boss.shieldLayer} 层` : "护盾全破! 星光斩击预备!",
                    "#7cf2ff", 18, true
                  );
                }
              } else {
                boss.stunTimer = isEmber ? (boss.state === "tide" ? 2.5 : 2.0) : 2.6;
                boss.fist.vulnerable = true;
                if (isEmber) {
                  boss.state = "idle";
                  boss.timer = 1.2;
                  boss.tideLevel = 540; // 弹反大号星核球 → 提前终止熔岩潮汐
                }
                addFloatText(
                  boss.x - 20, boss.y - 118,
                  boss.kind === "warden" ? "晶核破防! 眩晕中!" : isEmber ? "星核破防! 眩晕中!" : "金核破防! 眩晕中!",
                  "#ffe866", 20, true
                );
              }
            }
            if (pr.kind !== "ultimateWave") pr.life = 0;
          }
        }
      } else {
        // Enemy projectile hits hero
        if (rectsOverlap(pr, hero)) {
          const knock = pr.vx >= 0 ? 1 : -1;
          damageHero(pr.fromBoss ? 15 : 12, knock, false);
          pr.life = 0;
        }
      }

      if (pr.y > H + 30) pr.life = 0;
    }
    projectiles = projectiles.filter((p) => p.life > 0);
  }

  function updatePickups(dt) {
    const solids = getSolidRects();
    for (const pk of pickups) {
      pk.life -= dt;
      pk.vy = Math.min(620, pk.vy + 1050 * dt);
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      for (const s of solids) {
        if (pk.x > s.x && pk.x < s.x + s.w && pk.y + 12 >= s.y && pk.y <= s.y + 18 && pk.vy > 0) {
          pk.y = s.y - 12;
          pk.vy = -pk.vy * 0.35;
          pk.vx *= 0.65;
          if (Math.abs(pk.vy) < 40) pk.vy = 0;
        }
      }
      const box = { x: pk.x - 16, y: pk.y - 16, w: 32, h: 32 };
      if (rectsOverlap(hero, box)) {
        collectItem(pk.kind, pk.x, pk.y);
        pk.life = 0;
      }
    }
    pickups = pickups.filter((p) => p.life > 0);
  }

  function collectItem(kind, x, y) {
    if (kind === "coin") {
      stats.coins++;
      stats.totalCoins++;
      stats.score += 25;
      hero.mp = Math.min(hero.maxMp, hero.mp + 3.5);
      RetroAudio.playSFX("coin", Math.min(6, stats.combo + 1));
      spawnParticles(x, y, "#ffe866", 6, 95);
    } else if (kind === "gem") {
      stats.gems = Math.min(3, stats.gems + 1);
      stats.score += 500;
      hero.mp = hero.maxMp;
      RetroAudio.playSFX("gem");
      spawnParticles(x, y, "#5ce1ff", 20, 190);
      addFloatText(x, y - 16, `蓝宝石 ${stats.gems}/3!`, "#5ce1ff", 20, true);
    } else if (kind === "potion") {
      hero.hp = Math.min(hero.maxHp, hero.hp + 35);
      RetroAudio.playSFX("powerup");
      spawnParticles(x, y, "#ff5c77", 14, 150);
      addFloatText(x, y - 14, "+35 生命!", "#ff6b86", 17);
    } else if (kind === "iceOrb") {
      hero.iceBuff = 12.0;
      hero.shield = true;
      hero.mp = Math.min(hero.maxMp, hero.mp + 40);
      RetroAudio.playSFX("powerup");
      spawnParticles(x, y, "#7cf2ff", 22, 210);
      addFloatText(x, y - 18, "极寒剑气 + 护盾 (12秒)!", "#7cf2ff", 18, true);
    }
  }

  function updateCollectiblesAndWorld(dt) {
    for (const c of level.collectibles) {
      if (c.collected) continue;
      const box = { x: c.x - 14, y: c.y - 14, w: 28, h: 28 };
      if (rectsOverlap(hero, box)) {
        c.collected = true;
        collectItem(c.kind, c.x, c.y);
      }
    }

    // Checkpoints
    for (const cp of level.checkpoints) {
      if (!cp.lit && Math.abs(hero.x - cp.x) < 44) {
        cp.lit = true;
        hero.checkpoint = { x: cp.x - 10, y: cp.y - 74 };
        hero.hp = cp.fullHeal ? hero.maxHp : Math.min(hero.maxHp, hero.hp + 35);
        if (cp.bondPrecharge && companions.length && !trioUlt.active) {
          trioUlt.charge = Math.max(trioUlt.charge, 50); // 羁绊预充 50%
          addFloatText(cp.x, cp.y - 76, "羁绊预充 50%! 合体必杀充能中!", "#ffd24d", 16);
        }
        RetroAudio.playSFX("checkpoint");
        spawnParticles(cp.x, cp.y - 24, "#ffaa33", 20, 170);
        addFloatText(cp.x, cp.y - 54, `存档点激活：${cp.label}!`, "#ffe866", 17);
      }
    }

    // Stage 1 End Portal：通关普通关 → 直接切入对应首领战（不弹结算确认面板）
    if (level.portal && rectsOverlap(hero, level.portal)) {
      RetroAudio.playSFX("teleport");
      whiteFlash = 0.85;
      enterBossFromStage();
    }
  }

  // ===================== 星光伙伴（最终 Boss 战三人小队）=====================
  // 羁绊充能（v3 配置）：普攻 +3 / 弹反 +25 / 盾卫格挡·破盾 +18 / 魔导命中·治愈 +12 / 紧急护援 +20 / 倒计时金核弹反 +35
  function addTrioCharge(amt) {
    if (!companions.length || trioUlt.active) return;
    trioUlt.charge = Math.min(100, trioUlt.charge + amt);
  }

  function triggerTrioUltimate() {
    if (!companions.length || trioUlt.active || trioUlt.charge < 100) return;
    const quad = !!striker; // 星萌射手在场 → 四人合体必杀升级
    trioUlt.active = true;
    trioUlt.timer = 0;
    trioUlt.fGuard = trioUlt.fMage = trioUlt.fBurst = trioUlt.fStriker = false;
    trioUlt.quad = quad;
    companions.forEach((c) => { c.state = "jump"; c.stateTimer = 0.9; });
    if (striker) striker.triggerUltimatePose(2.4);
    bannerText = quad ? "星穹齐心 · 极光流星大满贯" : "星穹同心 · 极光破晓斩";
    bannerSub = quad
      ? "星辉盾卫 + 星织魔导师 + 星萌射手 + 星晶冰蓝剑 四人合体必杀发动!"
      : "星辉盾卫 + 星织魔导师 + 星晶冰蓝剑 三人合体必杀发动!";
    bannerTimer = quad ? 4.0 : 3.2;
    whiteFlash = Math.max(whiteFlash, 0.5);
    hitstop = Math.max(hitstop, 0.08);
    RetroAudio.playSFX("powerup", 1.3);
  }

  function updateCompanions(dt) {
    // 触屏 Q/E/R 援护按键：有伙伴在场才显示（只在状态变化时动 DOM）
    if (touchAssist) {
      const show = companions.length > 0;
      if (touchAssist._shown !== show) {
        touchAssist._shown = show;
        touchAssist.classList.toggle("hidden", !show);
      }
    }
    if (!companions.length) return;

    // ===== 合体必杀《星穹同心·极光破晓斩》时间轴（3.2s 四段式）=====
    if (trioUlt.active) {
      trioUlt.timer += dt;
      const t = trioUlt.timer;
      // 二段 0.8s：星陨镇压（盾卫）——400 真伤 + 震碎全部护盾
      if (!trioUlt.fGuard && t >= 0.8) {
        trioUlt.fGuard = true;
        companions[0].state = "ultimate";
        if (boss && boss.state !== "defeated") {
          boss.stunTimer = Math.max(boss.stunTimer, 3.2);
          boss.fist.vulnerable = true;
          if (boss.kind === "astralweaver") boss.anchorY = 300;
          if (boss.kind === "voidemperor") {
            if (boss.shieldLayer > 0) {
              boss.shieldLayer = 0;
              addFloatText(boss.x, boss.y - 110, "虚空代码护盾全碎!", "#ffd24d", 19, true);
            }
            damageBoss(400, boss.x, boss.y, true, true);
          } else if (boss.kind === "astralweaver") {
            boss.shieldLayer = 0;
            boss.parryCount = Math.max(boss.parryCount, 3);
            damageBoss(400, boss.x, boss.y, true, true);
          }
        }
        addFloatText(companions[0].x, companions[0].y - 80, "星陨镇压! 锁定目标!", "#ffd24d", 17, true);
        RetroAudio.playSFX("bossRoar", 1.15);
      }
      // 三段 1.5s：星穹共鸣（魔导）——星力增幅
      if (!trioUlt.fMage && t >= 1.5) {
        trioUlt.fMage = true;
        companions[1].state = "ultimate";
        spawnParticles(companions[1].x, companions[1].y - 40, "#7cf2ff", 22, 260);
        addFloatText(companions[1].x, companions[1].y - 80, "星轨共鸣! 星力增幅满载!", "#9d7bff", 17, true);
        RetroAudio.playSFX("powerup", 1.15);
      }
      // 四段 2.2s：极光破晓斩（三人同频）——800 真伤 + 120ms 顿帧 + 2.5s 硬直
      if (!trioUlt.fBurst && t >= 2.2) {
        trioUlt.fBurst = true;
        hero.invuln = Math.max(hero.invuln, 1.2);
        whiteFlash = Math.max(whiteFlash, 0.9);
        hitstop = Math.max(hitstop, 0.12);
        addShake(16, 0.7);
        if (boss && boss.state !== "defeated") {
          // 终结斩杀彩蛋：Boss 剩余血量 ≤ 12 点（maxHp×12/45）时发动 → 对波破界慢动作斩杀
          if (boss.kind === "voidemperor" && boss.hp <= boss.maxHp * 12 / 45) {
            damageBoss(9999, boss.x, boss.y, true, true);
            addFloatText(hero.x + hero.w / 2, hero.y - 84, "★ 对波破界 · 慢动作斩杀! ★", "#fff2a8", 26, true);
          } else {
            damageBoss(800, boss.x, boss.y, true, true);
          }
          boss.stunTimer = Math.max(boss.stunTimer, 2.5);
        }
        addFloatText(hero.x + hero.w / 2, hero.y - 70, "★ 极光破晓斩! ★", "#fff2a8", 26, true);
        RetroAudio.playSFX("crit", 1.35);
      }
      // 五段 2.9s（四人版）：星萌射手跃起踢出《超级流星点球》追加 +300 真伤（总真伤 1500）+ 4 秒提速护佑
      if (trioUlt.quad && !trioUlt.fStriker && t >= 2.9 && striker) {
        trioUlt.fStriker = true;
        striker.setState("ultimate", 1.4);
        addShake(10, 0.35);
        if (boss && boss.state !== "defeated") {
          damageBoss(300, boss.x + boss.w * 0.3, boss.y + boss.h * 0.35, true, true);
          addFloatText(boss.x + boss.w * 0.3, boss.y - 40, "⚽ 超级流星点球!", "#ffe066", 22, true);
        }
        strikerBoost = { ratio: 1.22, timer: 4 };
        spawnParticles(hero.x + hero.w / 2, hero.y - 30, "#ffe066", 26, 240);
        addFloatText(hero.x + hero.w / 2, hero.y - 46, "向阳黄加速护佑 +22%!", "#ffe066", 15, true);
        RetroAudio.playSFX("kickShell", 1.2);
      }
      if (t >= (trioUlt.quad ? 4.0 : 3.2)) {
        trioUlt.active = false;
        trioUlt.charge = 0;
        trioUlt.timer = 0;
        trioUlt.fGuard = trioUlt.fMage = trioUlt.fBurst = false;
        trioUlt.fStriker = false;
        trioUlt.quad = false;
      }
      return; // 合体演出期间伙伴不执行常规行动
    }

    // 羁绊蓄满：按 R 键发动（5 秒未按自动发动兜底，防呆）
    if (trioUlt.charge >= 100 && boss && boss.state !== "defeated") {
      trioUlt.fullT = (trioUlt.fullT || 0) + dt;
      if (justPressed.trioR || trioUlt.fullT > 5) triggerTrioUltimate();
      return;
    }
    trioUlt.fullT = 0;

    const heroFeetY = hero.y + hero.h;
    for (const c of companions) {
      c.bobPhase += dt * 6;
      if (c.assistCd > 0) c.assistCd -= dt;
      if (c.stateTimer > 0) {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0 && c.state !== "idle") c.state = "idle";
      }

      // 跟随主角：盾卫贴身左侧护驾 / 魔导稍远右侧压阵
      const offset = c.id === "star_guardian" ? -62 : 78;
      const targetX = hero.x + hero.w / 2 + offset - 20;
      const dx = targetX - c.x;
      if (Math.abs(dx) > 8 && (c.state === "idle" || c.state === "run")) {
        c.x += Math.sign(dx) * Math.min(Math.abs(dx), c.speed * dt);
        c.facing = dx >= 0 ? 1 : -1;
        if (c.stateTimer <= 0) c.state = "run";
      } else if (c.state === "run" && c.stateTimer <= 0) {
        c.state = "idle";
      }
      c.y += (heroFeetY - c.y) * Math.min(1, dt * 7);

      if (c.id === "star_guardian") {
        // ===== Q 主动援护：星辉绝对壁垒 + 星陨碎甲锤（8s CD）=====
        if (justPressed.assistQ && c.assistCd <= 0) {
          c.assistCd = 8;
          c.shieldCd = 0; c.smashCd = 0; // 立即触发壁垒与重锤
          addFloatText(c.x + 20, c.y - 76, "Q·星辉援护!", "#ffd24d", 16, true);
          RetroAudio.playSFX("powerup", 1.0);
        }
        // ===== 星辉绝对壁垒：Boss 弹幕来袭时展开 3s 星光护盾，格挡并反弹附近敌弹 =====
        if (c.shieldT > 0) {
          c.shieldT -= dt;
          for (const pr of projectiles) {
            if (pr.owner !== "enemy" || pr.life <= 0) continue;
            const px = pr.x + pr.w / 2, py = pr.y + pr.h / 2;
            const gx = hero.x + hero.w / 2, gy = hero.y + hero.h / 2;
            if (Math.hypot(px - gx, py - gy) < 128) {
              pr.life = 0;
              spawnParticles(px, py, "#ffd24d", 12, 210);
              addFloatText(px, py - 12, "星辉格挡!", "#ffd24d", 14);
              addTrioCharge(18); // 盾卫格挡充能
              RetroAudio.playSFX("blockBump", 1.1);
            }
          }
        } else {
          c.shieldCd -= dt;
          const enemyShotNear = projectiles.some(
            (pr) => pr.owner === "enemy" && Math.hypot(pr.x - hero.x, pr.y - hero.y) < 330
          );
          const bossThreatening = boss && boss.state !== "idle" && boss.state !== "defeated";
          if (c.shieldCd <= 0 && (enemyShotNear || bossThreatening || hero.hp <= hero.maxHp * 0.3)) {
            c.shieldCd = 8;
            c.shieldT = 3.0;
            c.state = "skill"; c.stateTimer = 1.2;
            addFloatText(c.x + 20, c.y - 76, "星辉绝对壁垒!", "#ffd24d", 15, true);
            spawnParticles(c.x + 20, c.y - 40, "#ffd24d", 16, 220);
            // 紧急护援（主角低血触发）额外充能
            if (hero.hp <= hero.maxHp * 0.3) addTrioCharge(20);
            RetroAudio.playSFX("powerup", 0.95);
          }
        }

        // ===== 星陨碎甲锤：跃起重砸 Boss（300 伤 / 一锤碎 2 层虚空护盾）=====
        c.smashCd -= dt;
        if (c.smashCd <= 0 && boss && boss.state !== "defeated" && !(boss.invulnT > 0)) {
          c.smashCd = 5.5;
          c.state = "attack"; c.stateTimer = 0.6;
          // 短距跃向 Boss
          const leapDir = Math.sign(boss.x - c.x) || 1;
          c.x += leapDir * Math.min(180, Math.abs(boss.x - c.x) * 0.55);
          c.facing = leapDir;
          spawnParticles(boss.x, boss.y + 40, "#ffd24d", 18, 260);
          addShake(7, 0.18);
          if (boss.kind === "voidemperor" && boss.shieldLayer > 0) {
            const before = boss.shieldLayer;
            boss.shieldLayer = Math.max(0, boss.shieldLayer - 2); // 一锤碎 2 层
            addFloatText(boss.x, boss.y - 100, `星陨碎甲锤! 破 ${before - boss.shieldLayer} 层 剩 ${boss.shieldLayer} 层`, "#ffd24d", 16, true);
            addTrioCharge(18);
            damageBoss(300, boss.x, boss.y + 30, false, true);
          } else {
            if (boss.kind === "astralweaver" && boss.shieldLayer > 0) {
              boss.shieldLayer--;
              addFloatText(boss.x, boss.y - 92, `星陨碎甲锤! 护盾碎裂 剩 ${boss.shieldLayer} 层`, "#ffd24d", 16, true);
            } else {
              addFloatText(boss.x, boss.y - 92, "星陨碎甲锤!", "#ffd24d", 15, true);
            }
            addTrioCharge(18);
            damageBoss(300, boss.x, boss.y + 30, false, true);
          }
          boss.stunTimer = Math.max(boss.stunTimer, 0.8); // 短硬直
          RetroAudio.playSFX("crit", 1.05);
        }
      } else {
        // ===== E 主动援护：星尘治愈环 / 新月星轨弹（9s CD）=====
        if (justPressed.assistE && c.assistCd <= 0) {
          c.assistCd = 9;
          if (hero.hp < hero.maxHp * 0.85) c.healCd = 0;
          else c.shotCd = 0;
          addFloatText(c.x + 20, c.y - 76, "E·星织援护!", "#9d7bff", 16, true);
          RetroAudio.playSFX("powerup", 1.0);
        }
        // ===== 星尘治愈环：主角 HP ≤ 65% 时回血 20 并驱散减速 =====
        c.healCd -= dt;
        if (c.healCd <= 0 && hero.hp < hero.maxHp * 0.65 && boss && boss.state !== "defeated") {
          c.healCd = 9;
          c.state = "skill"; c.stateTimer = 1.1;
          hero.hp = Math.min(hero.maxHp, hero.hp + 20);
          hero.onIce = false;
          spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#ff8fc9", 20, 190);
          addFloatText(hero.x + hero.w / 2, hero.y - 24, "星尘治愈 +20", "#7dffd4", 15, true);
          addTrioCharge(12); // 魔导治愈充能
          RetroAudio.playSFX("powerup", 1.05);
        }

        // ===== 新月星轨弹：连发 3 颗追踪星晶弹（共 200 伤）=====
        c.shotCd -= dt;
        if (c.shotCd <= 0 && boss && boss.state !== "defeated" && !(boss.invulnT > 0)) {
          c.shotCd = 2.6;
          c.state = "attack"; c.stateTimer = 0.5;
          for (let bi = 0; bi < 3; bi++) {
            const bx = c.x + 20 + bi * 10, by = c.y - 44;
            const len = Math.max(1, Math.hypot(boss.x - bx, boss.y - by));
            projectiles.push({
              owner: "hero",
              kind: "companionBolt",
              compFrom: "mage",
              x: bx - 10, y: by - 10, w: 20, h: 20,
              vx: (boss.x - bx) / len * 470,
              vy: (boss.y - by) / len * 470,
              homing: 0.9,
              damage: 67,
              pierce: 0,
              life: 2.2
            });
          }
          RetroAudio.playSFX("iceWave", 1.25);
        }
      }
    }
  }

  // ===================== 番外好友：星萌射手桥接（F 键 / ⚽ 按钮） =====================
  function dialogPortraits() {
    return {
      striker: striker && striker.portraitImage ? striker.portraitImage : null,
      guardian: SpriteBank.companions && SpriteBank.companions.guardianPortrait ? SpriteBank.companions.guardianPortrait : null,
      mage: SpriteBank.companions && SpriteBank.companions.magePortrait ? SpriteBank.companions.magePortrait : null,
      hero: SpriteBank.hero && SpriteBank.hero.portrait ? SpriteBank.hero.portrait : null
    };
  }

  function strikerEnv() {
    const aliveEnemies = enemies.filter((e) => e.hp > 0 && e.state !== "dead");
    return {
      hero,
      groundY: GameLevels.GROUND_Y,
      targets: boss && boss.state !== "defeated" ? [boss, ...aliveEnemies] : aliveEnemies,
      goalTargets: (level.switches || []).filter((s) => s.soccer && !s.hit),
      enemyProjectiles: projectiles.filter((p) => p.owner === "enemy" && p.reflectable && !p.reflected && p.life > 0),
      onBounce: (x, y) => {
        spawnParticles(x, y + 8, "#ffe066", 5, 110, 300, 3);
      },
      onHitTarget: (t, dmg, sourceType) => {
        if (t === boss) {
          damageBoss(dmg, t.x + t.w / 2, t.y + t.h * 0.4, false, false);
          if (boss.kind === "jellyking" && sourceType === "soccer") {
            boss.stunTimer = 2.5; // 足球砸中果冻王：彩虹眩晕，头顶足球震歪
            boss.vy = -210;
            addFloatText(boss.x + boss.w / 2, boss.y - 60, "⚽ 砸中啦! 眩晕!", "#ffe066", 18, true);
          }
        } else {
          t.hp -= 1; // 弹跳足球清杂兵
          t.hitFlash = 0.16;
          addFloatText(t.x + t.w / 2, t.y - 14, "⚽ -1", "#ffe066", 15);
          if (t.hp <= 0) killEnemy(t, "⚽ 射门!", false);
          addTrioCharge(8);
        }
        RetroAudio.playSFX("enemyHit", 1.1);
        spawnParticles(t.x + t.w / 2, t.y + t.h * 0.4, "#ffe066", 8, 160);
      },
      onReflect: (p) => {
        addTrioCharge(15);
        addFloatText(p.x, p.y - 16, "⚽ 足球弹反!", "#ffe066", 16, true);
        RetroAudio.playSFX("reflect", 1.15);
      },
      onGoalTrigger: (g) => {
        activateSwitch(g, false); // 复用晶石开关链路：点亮球门靶 → 封锁墙开启
        addFloatText(g.x + g.w / 2, g.y - 20, "⚽ 射门命中! 球门机关开启!", "#ffe066", 17, true);
      },
      onSpeedBoost: (ratio, sec) => {
        strikerBoost = { ratio, timer: sec };
        bannerText = "向阳星光加油!";
        bannerSub = `全队移速 +${Math.round((ratio - 1) * 100)}% · 羁绊槽充能!`;
        bannerTimer = 2.0;
      },
      onBondGain: (val) => addTrioCharge(val),
      onSpawnBonusCoins: (x, y, count) => {
        for (let i = 0; i < count; i++) {
          pickups.push({ kind: "coin", x: x + (i - 1) * 26, y: y - i * 12, vy: -160 - i * 30, vx: (Math.random() - 0.5) * 90, life: 6 });
        }
      },
      onSfx: (name) => RetroAudio.playSFX(name === "kickShell" ? "kickShell" : "powerup")
    };
  }

  function updateStrikerBridge(dt) {
    if (strikerBoost.timer > 0) {
      strikerBoost.timer -= dt;
      if (strikerBoost.timer <= 0) strikerBoost.ratio = 1;
    }
    if (spSunlight > 0) spSunlight = Math.max(0, spSunlight - dt * 0.4);
    if (!striker || scene !== "playing") return;

    // 第 11 关：果冻王触发式登场（越过 triggerX）
    if (level.spBoss && !spBossSpawned && !boss && hero.x > level.spBoss.triggerX) {
      spBossSpawned = true;
      const bs = level.spBoss.bossSpawn;
      const SM = window.StarStrikerModule;
      boss = new SM.JellyKingBoss({
        x: bs.x, y: bs.y, minX: bs.minX, maxX: bs.maxX,
        groundY: GameLevels.GROUND_Y, hp: bs.hp
      });
      // 适配现有 Boss 通用字段（updateBoss / damageBoss / Cut-in 链路依赖）
      Object.assign(boss, {
        kind: "jellyking",
        name: "番外首领：贪吃星云果冻王",
        displayHp: bs.hp,
        state: "fight",
        timer: 0,
        phase: 1,
        hitFlash: 0,
        shieldLayer: 0,
        fist: { x: bs.x, y: bs.y, w: 40, h: 40, vulnerable: false, flash: 0 }
      });
      whiteFlash = Math.max(whiteFlash, 0.5);
      addShake(9, 0.3);
      bannerText = "番外首领登场";
      bannerSub = "贪吃星云果冻王 — 用足球砸晕它! (⚽ / F 键)";
      bannerTimer = 3.0;
      RetroAudio.playSFX("bossRoar", 1.0);
    }

    // F 键 / ⚽ 触屏：呼叫好朋友射门或加油
    if (justPressed.strikerF) {
      striker.triggerAssist(strikerEnv());
    }
    striker.update(dt, strikerEnv());
  }

  // ===================== BOSS AI (熔岩巨怪) =====================
  function updateBoss(dt) {
    if (boss.hitFlash > 0) boss.hitFlash -= dt;
    if (boss.fist.flash > 0) boss.fist.flash -= dt;
    boss.displayHp += (boss.hp - boss.displayHp) * Math.min(1, dt * 6);

    if (boss.state === "defeated") {
      boss.timer -= dt;
      if (Math.random() < 0.45) {
        spawnParticles(
          boss.x + (Math.random() - 0.5) * 170,
          boss.y + (Math.random() - 0.5) * 180,
          boss.kind === "astralweaver"
            ? (Math.random() < 0.5 ? "#ffe866" : "#7cf2ff")
            : (Math.random() < 0.5 ? "#ff9924" : "#7cf2ff"),
          14, 240
        );
      }
      // 星穹织梦者：净化光柱 + 现实传送门演出
      if (boss.kind === "astralweaver" && Math.random() < 0.4) {
        spawnParticles(boss.x, boss.y + 120, "#fff6d8", 8, 120);
      }
      if (boss.timer <= 0) {
        showVictory(true);
      }
      return;
    }

    // 星核炎魔 · 烬渊：独立状态机
    if (boss.kind === "emberlord") {
      updateEmberlord(dt);
      return;
    }

    // 星穹织梦者 · 零号星核：独立状态机
    if (boss.kind === "astralweaver") {
      updateAstralweaver(dt);
      return;
    }

    // 像素主宰 · 虚空星皇：独立状态机（三阶段）
    if (boss.kind === "voidemperor") {
      updateVoidEmperor(dt);
      return;
    }

    // 番外趣味首领 · 贪吃星云果冻王：足球砸晕机制（module 自带状态机）
    if (boss.kind === "jellyking") {
      boss.update(dt, {
        onSpawnJellyShot: (shot) => {
          projectiles.push({
            kind: "jellyshot", owner: "enemy",
            x: shot.x, y: shot.y, w: 22, h: 22,
            vx: shot.vx, vy: shot.vy,
            damage: 140, reflectable: true, reflected: false,
            life: 3.4
          });
          RetroAudio.playSFX("spit", 0.9);
        }
      });
      if (boss.defeated && boss.state !== "defeated") {
        boss.state = "defeated";
        boss.timer = 3.2;
        whiteFlash = Math.max(whiteFlash, 0.8);
        addShake(12, 0.5);
        RetroAudio.playSFX("bossRoar", 1.2);
        // 第三幕入队对话：抢回足球 & 约定下次再玩 → 对话结束再进结算
        const SM = window.StarStrikerModule;
        if (SM && window.Level11FriendData) {
          const D = window.Level11FriendData.LEVEL11_DIALOGUES;
          storyDialog = new SM.StoryDialogOverlay(D.victory, dialogPortraits(), () => {
            boss.timer = 1.4;
          });
        }
      }
      return;
    }

    // Stunned state (after player deflects Golden Fireball!)
    if (boss.stunTimer > 0) {
      boss.stunTimer -= dt;
      // Lower fist onto ground vulnerably while stunned
      boss.fist.x += (560 - boss.fist.x) * Math.min(1, dt * 6);
      boss.fist.y += (GameLevels.GROUND_Y - boss.fist.h - boss.fist.y) * Math.min(1, dt * 6);
      boss.fist.vulnerable = true;
      if (boss.stunTimer <= 0) {
        boss.fist.vulnerable = false;
        boss.state = "idle";
        boss.timer = 0.8;
      }
      updateBossHazards(dt);
      return;
    }

    boss.timer -= dt;

    if (boss.state === "roar") {
      if (boss.timer <= 0) {
        boss.state = "meteor_rain";
        boss.timer = 2.4;
        spawnBossMeteors();
      }
    } else if (boss.state === "idle") {
      // Return fist smoothly to guard position
      boss.fist.vulnerable = false;
      boss.fist.x += (boss.fist.homeX - boss.fist.x) * Math.min(1, dt * 5);
      boss.fist.y += (boss.fist.homeY + Math.sin(time * 4) * 8 - boss.fist.y) * Math.min(1, dt * 5);

      if (boss.timer <= 0) {
        const patterns = boss.kind === "warden"
          ? (boss.phase === 1
            ? ["ring", "slam", "fireball", "ring", "slam"]
            : ["ring", "slam", "meteor", "fireball", "geyser"])
          : (boss.phase === 1
            ? ["fireball", "slam", "fireball", "slam"]
            : ["fireball", "slam", "meteor", "geyser"]);
        const next = patterns[boss.patternIdx % patterns.length];
        boss.patternIdx++;

        if (next === "fireball") {
          boss.state = "fireball_telegraph";
          boss.timer = 0.72;
          boss.shotsLeft = boss.phase === 1 ? 2 : 3;
        } else if (next === "ring") {
          boss.state = "ring_telegraph";
          boss.timer = 0.85;
        } else if (next === "slam") {
          boss.state = "slam_warn";
          boss.timer = 0.92;
          boss.warnX = clamp(hero.x - 16, 150, 560);
        } else if (next === "meteor") {
          boss.state = "meteor_rain";
          boss.timer = 2.5;
          spawnBossMeteors();
        } else if (next === "geyser") {
          boss.state = "geyser_warn";
          boss.timer = 2.1;
          spawnBossGeysers();
        }
      }
    } else if (boss.state === "fireball_telegraph") {
      if (boss.timer <= 0) {
        boss.state = "fireball_shoot";
        boss.timer = 0.1;
      }
    } else if (boss.state === "fireball_shoot") {
      if (boss.timer <= 0) {
        const isGoldCore = boss.shotsLeft === 1; // Last shot is ALWAYS the deflectable Golden Star Core!
        const targetY = clamp(hero.y + 18, 250, 412);
        const dy = targetY - (boss.y + 15);
        const icyBoss = boss.kind === "warden";
        // 冰龙吐息弹幕：普通冰晶弹带扇形上下散布，晶核始终瞄准主角
        const spread = icyBoss && !isGoldCore ? (boss.shotsLeft === 2 ? -115 : 115) : 0;
        projectiles.push({
          owner: "enemy",
          fromBoss: true,
          kind: isGoldCore ? (icyBoss ? "goldCore" : "goldFireball") : (icyBoss ? "iceShard" : "fireball"),
          reflectable: isGoldCore,
          x: boss.x - 44,
          y: boss.y + 12,
          w: isGoldCore ? 30 : 24,
          h: isGoldCore ? 30 : 24,
          vx: isGoldCore ? -295 : -345,
          vy: clamp(dy * 0.45, -90, 90) + spread,
          life: 3.4
        });
        RetroAudio.playSFX("iceWave");
        boss.shotsLeft--;
        if (boss.shotsLeft <= 0) {
          boss.state = "idle";
          boss.timer = boss.phase === 1 ? 1.55 : 1.15;
        } else {
          boss.timer = 0.56;
        }
      }
    } else if (boss.state === "ring_telegraph") {
      // 冰霜巨龙后仰蓄力：龙头收回到胸前聚气
      boss.fist.x += (boss.x - 135 - boss.fist.x) * Math.min(1, dt * 6);
      boss.fist.y += (boss.y - 45 - boss.fist.y) * Math.min(1, dt * 6);
      if (Math.random() < 0.5) {
        spawnParticles(boss.x - 40, boss.y + 20, "#8fe8ff", 2, 130);
      }
      if (boss.timer <= 0) {
        boss.state = "ring_burst";
        boss.timer = 0.15;
      }
    } else if (boss.state === "ring_burst") {
      if (boss.timer <= 0) {
        // 寒霜爆裂环：冰晶弹全方向散射（二阶段 10 发）
        const cx = boss.x - 40, cy = boss.y + 20;
        const n = boss.phase === 2 ? 10 : 8;
        for (let i = 0; i < n; i++) {
          const ang = (Math.PI * 2 / n) * i + Math.PI / n;
          projectiles.push({
            owner: "enemy",
            fromBoss: true,
            kind: "iceShard",
            reflectable: false,
            x: cx - 12, y: cy - 12,
            w: 24, h: 24,
            vx: Math.cos(ang) * 255,
            vy: Math.sin(ang) * 255,
            life: 3.0
          });
        }
        RetroAudio.playSFX("iceWave");
        addShake(5, 0.18);
        spawnParticles(cx, cy, "#8fe8ff", 20, 230);
        boss.state = "idle";
        boss.timer = boss.phase === 1 ? 1.6 : 1.2;
      }
    } else if (boss.state === "slam_warn") {
      // Raise fist ominously above target X
      boss.fist.x += (boss.warnX - boss.fist.x) * Math.min(1, dt * 8);
      boss.fist.y += (145 - boss.fist.y) * Math.min(1, dt * 8);
      if (boss.timer <= 0) {
        boss.state = "slam_drop";
      }
    } else if (boss.state === "slam_drop") {
      boss.fist.y += 1180 * dt;
      if (boss.fist.y >= GameLevels.GROUND_Y - boss.fist.h) {
        boss.fist.y = GameLevels.GROUND_Y - boss.fist.h;
        boss.state = "slam_stuck";
        boss.timer = 2.55;
        boss.fist.vulnerable = true;
        RetroAudio.playSFX("bossSlam");
        addShake(11, 0.3);
        spawnParticles(boss.fist.x + boss.fist.w / 2, GameLevels.GROUND_Y, boss.kind === "warden" ? "#8fe8ff" : "#ff8826", 20, 230);
        // Check direct slam hit on hero
        if (rectsOverlap(hero, boss.fist)) {
          damageHero(20, -1, false);
        }
        // Launch jumpable low fire shockwave leftward!
        shockwaves.push({
          x: boss.fist.x - 14,
          y: GameLevels.GROUND_Y - 28,
          w: 36, h: 28,
          vx: -310,
          life: 2.4
        });
      }
    } else if (boss.state === "slam_stuck") {
      // Emit steam particles showing it's stuck & vulnerable
      if (Math.random() < 0.25) {
        particles.push({
          x: boss.fist.x + Math.random() * boss.fist.w,
          y: boss.fist.y,
          vx: (Math.random() - 0.5) * 20,
          vy: -45,
          color: "#d9eeff",
          size: 7,
          life: 0.45,
          maxLife: 0.45,
          gravity: -20,
          circle: true
        });
      }
      if (boss.timer <= 0) {
        boss.fist.vulnerable = false;
        boss.state = "idle";
        boss.timer = 1.0;
      }
    } else if (boss.state === "meteor_rain" || boss.state === "geyser_warn") {
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.1;
      }
    }

    updateBossHazards(dt);
  }

  // ===================== BOSS AI · 星核炎魔·烬渊 (Emberlord Core) =====================
  // 严格三段式：前摇预警 → 判定生效 → 后摇破绽；防复读用固定序列 + 贴身强制换位
  function updateEmberlord(dt) {
    if (boss.invulnT > 0) boss.invulnT -= dt;
    boss.timer -= dt;

    // 眩晕（弹反金红星火 / 撞墙过热）：星核外露任由连斩
    if (boss.stunTimer > 0) {
      boss.stunTimer -= dt;
      boss.fist.vulnerable = true;
      if (Math.random() < 0.2) {
        spawnParticles(boss.x + (Math.random() - 0.5) * 120, boss.y + 50, "#ffd24d", 2, 90);
      }
      if (boss.stunTimer <= 0) {
        boss.fist.vulnerable = false;
        boss.state = "idle";
        boss.timer = 0.8;
      }
      updateEmberHazards(dt);
      return;
    }

    // 浮空悬停（星核驱动，无步行）
    const hover = boss.baseY + Math.sin(time * 2.6) * 6;
    if (boss.state !== "rush" && boss.state !== "leap" && boss.state !== "slam_drop" && boss.state !== "tide" && boss.state !== "tide_warn") {
      boss.y += (hover - boss.y) * Math.min(1, dt * 3);
    }

    if (boss.state === "idle") {
      boss.fist.vulnerable = false;
      boss.fist.x += (boss.fist.homeX - boss.fist.x) * Math.min(1, dt * 5);
      boss.fist.y += (boss.fist.homeY + Math.sin(time * 4) * 8 - boss.fist.y) * Math.min(1, dt * 5);

      if (boss.timer <= 0) {
        // 阶段转换：HP 降至 55% → 1.6s 无敌爆甲 + 无伤害击退气浪
        if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.55) {
          boss.state = "transition";
          boss.timer = 1.6;
          boss.invulnT = 1.6;
          const push = (hero.x + hero.w / 2) < boss.x ? -1 : 1;
          hero.vx = push * 320;
          hero.vy = -180;
          addShake(12, 0.4);
          RetroAudio.playSFX("bossRoar");
          spawnParticles(boss.x, boss.y + 60, "#ffd24d", 30, 300);
          addFloatText(boss.x, boss.y - 60, "★ 星核暴走! 外甲碎裂!", "#ff7a26", 22, true);
          updateEmberHazards(dt);
          return;
        }
        const patterns = boss.phase === 1
          ? ["orb", "slam", "orb", "leap", "slam"]
          : ["meteor", "orb", "tide", "rush", "meteor", "slam"];
        let next = patterns[boss.patternIdx % patterns.length];
        boss.patternIdx++;
        // 贴身防连死：太近时强制换位跃
        if (Math.abs(hero.x - boss.x) < 150 && (next === "orb" || next === "meteor")) next = "leap";

        if (next === "orb") {
          boss.state = "orb_telegraph";
          boss.timer = 0.5;
        } else if (next === "slam") {
          boss.state = "slam_telegraph";
          boss.timer = 0.65;
          boss.warnX = clamp(hero.x - 16, 210, 690);
        } else if (next === "leap") {
          boss.state = "leap_telegraph";
          boss.timer = 0.4;
        } else if (next === "meteor") {
          boss.state = "starfall";
          boss.timer = 2.6;
          spawnStarfall();
        } else if (next === "tide") {
          boss.state = "tide_warn";
          boss.timer = 1.1;
          RetroAudio.playSFX("warn");
        } else if (next === "rush") {
          boss.state = "rush_setup";
          boss.timer = 0.75;
          boss.rushDir = hero.x < boss.x ? -1 : 1;
          RetroAudio.playSFX("bossRoar");
        }
      }
    } else if (boss.state === "transition") {
      if (Math.random() < 0.5) {
        spawnParticles(
          boss.x + (Math.random() - 0.5) * 160,
          boss.y + (Math.random() - 0.5) * 160,
          Math.random() < 0.5 ? "#3c2444" : "#ff9d2e", 3, 160
        );
      }
      if (boss.timer <= 0) {
        boss.phase = 2;
        boss.state = "idle";
        boss.timer = 1.2;
        boss.patternIdx = 0;
      }
    } else if (boss.state === "orb_telegraph") {
      // 胸口星核蓄能（0.5s）
      if (Math.random() < 0.55) spawnParticles(boss.x + 8, boss.y + 82, "#ffd24d", 2, 140);
      if (boss.timer <= 0) {
        boss.state = "orb_shoot";
        boss.timer = 0.45;
        boss.shotsLeft = 3;
      }
    } else if (boss.state === "orb_shoot") {
      if (boss.timer <= 0) {
        const isGold = boss.shotsLeft === 1; // 第 3 颗为高亮金红星火球（可弹反破防!）
        const ox = boss.x + 8, oy = boss.y + 82;
        const tx = hero.x + hero.w / 2, ty = hero.y + hero.h / 2;
        const len = Math.max(1, Math.hypot(tx - ox, ty - oy));
        projectiles.push({
          owner: "enemy",
          fromBoss: true,
          kind: isGold ? "goldFireball" : "fireball",
          reflectable: isGold,
          x: ox - (isGold ? 15 : 12), y: oy - (isGold ? 15 : 12),
          w: isGold ? 30 : 24, h: isGold ? 30 : 24,
          vx: ((tx - ox) / len) * 245,
          vy: ((ty - oy) / len) * 245,
          life: 3.2
        });
        RetroAudio.playSFX(isGold ? "warn" : "spit", 1.1);
        boss.shotsLeft--;
        if (boss.shotsLeft <= 0) {
          boss.state = "idle";
          boss.timer = boss.phase === 1 ? 1.5 : 1.15;
        } else {
          boss.timer = 0.45;
        }
      }
    } else if (boss.state === "slam_telegraph") {
      // 熔岩重拳：举拳蓄力 0.65s
      boss.fist.x += (boss.warnX - boss.fist.x) * Math.min(1, dt * 8);
      boss.fist.y += (145 - boss.fist.y) * Math.min(1, dt * 8);
      if (boss.timer <= 0) boss.state = "slam_drop";
    } else if (boss.state === "slam_drop") {
      boss.fist.y += 1180 * dt;
      if (boss.fist.y >= GameLevels.GROUND_Y - boss.fist.h) {
        boss.fist.y = GameLevels.GROUND_Y - boss.fist.h;
        boss.state = "slam_stuck";
        boss.timer = 0.9;
        boss.fist.vulnerable = true;
        RetroAudio.playSFX("bossSlam");
        addShake(11, 0.3);
        spawnParticles(boss.fist.x + boss.fist.w / 2, GameLevels.GROUND_Y, "#ff7a26", 22, 240);
        if (rectsOverlap(hero, boss.fist)) {
          damageHero(20, hero.x < boss.fist.x ? -1 : 1, false);
        }
        // 双向贴地火浪（二段跳躲避）
        for (const dir of [-1, 1]) {
          shockwaves.push({
            x: boss.fist.x + (dir < 0 ? -14 : boss.fist.w - 22),
            y: GameLevels.GROUND_Y - 28,
            w: 36, h: 28,
            vx: dir * 300,
            life: 2.2
          });
        }
      }
    } else if (boss.state === "slam_stuck") {
      if (Math.random() < 0.25) spawnSmoke(boss.fist.x + boss.fist.w / 2, boss.fist.y, 1);
      if (boss.timer <= 0) {
        boss.fist.vulnerable = false;
        boss.state = "idle";
        boss.timer = 1.0;
      }
    } else if (boss.state === "leap_telegraph") {
      if (Math.random() < 0.4) spawnParticles(boss.x, boss.y + 150, "#ff9d2e", 2, 120);
      if (boss.timer <= 0) {
        boss.state = "leap";
        boss.timer = 0.85;
        boss.leapFromX = boss.x;
        boss.leapToX = clamp(hero.x < 480 ? 640 : 320, 220, 700);
        boss.leapT = 0;
        RetroAudio.playSFX("bossSlam");
      }
    } else if (boss.state === "leap") {
      boss.leapT += dt;
      const t = clamp(boss.leapT / 0.85, 0, 1);
      boss.x = boss.leapFromX + (boss.leapToX - boss.leapFromX) * t;
      boss.y = boss.baseY - Math.sin(t * Math.PI) * 130;
      if (rectsOverlap(hero, { x: boss.x - 60, y: boss.y + 40, w: 150, h: 150 })) {
        damageHero(14, hero.x < boss.x ? -1 : 1, false);
      }
      if (t >= 1) {
        boss.state = "idle";
        boss.timer = 0.8;
        addShake(7, 0.2);
        spawnParticles(boss.x, boss.baseY + 170, "#ff7a26", 16, 200);
      }
    } else if (boss.state === "starfall") {
      // 天降星火施法中：陨石在 updateEmberHazards 里结算
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 2.0; // 防复读互斥：预留 2s 给玩家冰冻岩浆块
      }
    } else if (boss.state === "tide_warn") {
      if (Math.random() < 0.4) spawnParticles(Math.random() * 960, 515, "#ff5a1e", 2, 120);
      if (boss.timer <= 0) {
        boss.state = "tide";
        boss.timer = 4.5;
        // 发 1 颗慢速大号可弹反星核球
        const ox = boss.x + 8, oy = boss.y + 82;
        const tx = hero.x + hero.w / 2, ty = hero.y + hero.h / 2;
        const len = Math.max(1, Math.hypot(tx - ox, ty - oy));
        projectiles.push({
          owner: "enemy",
          fromBoss: true,
          kind: "goldCore",
          reflectable: true,
          x: ox - 15, y: oy - 15, w: 30, h: 30,
          vx: ((tx - ox) / len) * 185,
          vy: ((ty - oy) / len) * 185,
          life: 5
        });
        RetroAudio.playSFX("warn");
        addFloatText(boss.x, boss.y - 40, "⚠ 熔岩潮汐! 弹反星核球!", "#ff7a26", 20, true);
      }
    } else if (boss.state === "tide") {
      boss.y += (190 - boss.y) * Math.min(1, dt * 3);
      boss.tideLevel += (428 - boss.tideLevel) * Math.min(1, dt * 1.6);
      // 潮汐熔岩：扣血 + 弹跳（防暴毙）
      if (hero.y + hero.h > boss.tideLevel + 8 && boss.tideLevel < 520) {
        damageHero(12, hero.x < boss.x ? -1 : 1, false);
        hero.vy = -430;
        hero.invuln = Math.max(hero.invuln, 1.2);
      }
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.8; // 潮汐后喘息平缓期
      }
    } else if (boss.state === "rush_setup") {
      const edgeX = boss.rushDir < 0 ? 700 : 210;
      boss.x += (edgeX - boss.x) * Math.min(1, dt * 4);
      if (boss.timer <= 0) {
        boss.state = "rush";
        boss.timer = 1.1;
        RetroAudio.playSFX("bossSlam");
      }
    } else if (boss.state === "rush") {
      boss.x += boss.rushDir * 520 * dt;
      if (Math.random() < 0.6) {
        spawnParticles(boss.x + (Math.random() - 0.5) * 100, boss.y + 90, "#ff9d2e", 2, 140);
      }
      // 撞击判定（站左右副台可完全规避）
      if (rectsOverlap(hero, { x: boss.x - 70, y: boss.y + 55, w: 160, h: 140 })) {
        damageHero(18, boss.rushDir, false);
      }
      const hitWall = (boss.rushDir < 0 && boss.x <= 120) || (boss.rushDir > 0 && boss.x >= 840);
      if (hitWall || boss.timer <= 0) {
        boss.x = clamp(boss.x, 120, 840);
        boss.state = "idle";
        boss.stunTimer = 2.5; // 撞墙过热 → 整场最大爆发窗口
        boss.fist.vulnerable = true;
        addShake(12, 0.35);
        spawnParticles(boss.x, boss.y + 90, "#ffffff", 22, 260);
        addFloatText(boss.x, boss.y - 30, "过热虚弱! 全力输出!", "#ffe866", 20, true);
      }
    }

    updateEmberHazards(dt);
  }

  // ===================== Boss4：星穹织梦者 · 零号星核 =====================
  // 三阶段：星环散射/十字星芒/相位分身 → 冰火星陨/失重反转/打乒乓 → 光雨+超新星3连发
  function updateAstralweaver(dt) {
    if (boss.invulnT > 0) boss.invulnT -= dt;

    // 核心弱点窗口跟随本体
    boss.fist.x = boss.x - boss.fist.w / 2;
    boss.fist.y = boss.y - boss.fist.h / 2;

    // 被弹反破防坠低眩晕
    if (boss.stunTimer > 0) {
      boss.stunTimer -= dt;
      boss.anchorY = 300;
      boss.fist.vulnerable = true;
      if (Math.random() < 0.3) {
        spawnParticles(boss.x + (Math.random() - 0.5) * 80, boss.y + (Math.random() - 0.5) * 80, "#ffe866", 3, 120);
      }
      if (boss.stunTimer <= 0) {
        boss.fist.vulnerable = false;
        boss.anchorY = 190;
        boss.state = "idle";
        boss.timer = 1.0;
      }
      updateWeaverHazards(dt);
      return;
    }

    boss.timer -= dt;

    // 贝塞尔式浮游（锚点缓移 + 双频正弦）
    boss.floatT += dt;
    if (boss.state !== "mirage") {
      const targetX = boss.anchorX + Math.sin(boss.floatT * 0.55) * 150;
      const targetY = boss.anchorY + Math.sin(boss.floatT * 1.35) * 26;
      boss.x += (targetX - boss.x) * Math.min(1, dt * 2.2);
      boss.y += (targetY - boss.y) * Math.min(1, dt * 2.2);
    }

    // 本体接触伤害（轻微）
    if (boss.invulnT <= 0 && rectsOverlap(hero, { x: boss.x - 42, y: boss.y - 42, w: 84, h: 84 })) {
      damageHero(10, hero.x < boss.x ? -1 : 1, false);
    }

    if (boss.state === "idle") {
      if (boss.timer <= 0) {
        if (boss.phase === 3) {
          boss.state = "charge";
          boss.timer = 3.0;
          boss.chargeT = 0;
          RetroAudio.playSFX("warn", 0.8);
          addFloatText(boss.x, boss.y - 80, "超新星蓄力中…", "#ff5924", 18, true);
        } else {
          const patterns = boss.phase === 1
            ? ["volley", "laser", "volley", "mirage", "laser"]
            : ["rain", "homing", "zerog", "laser", "rain", "homing", "mirage"];
          const next = patterns[boss.patternIdx % patterns.length];
          boss.patternIdx++;
          if (next === "volley") {
            boss.state = "volley_tele";
            boss.timer = 0.55;
            RetroAudio.playSFX("warn", 1.2);
          } else if (next === "laser") {
            boss.state = "laser_warn";
            boss.timer = 0.85;
            boss.laserMode = Math.random() < 0.5 ? "plus" : "cross";
            boss.anchorX = 480;
            RetroAudio.playSFX("teleport", 1.1);
          } else if (next === "mirage") {
            boss.state = "mirage";
            boss.timer = 1.6;
            spawnWeaverMirages();
          } else if (next === "rain") {
            boss.state = "rain";
            boss.timer = 2.4;
            spawnWeaverRain();
            addFloatText(boss.x, boss.y - 80, "冰火星陨!", "#c07cff", 18, true);
          } else if (next === "zerog") {
            boss.state = "zerog";
            boss.timer = 0.8;
            RetroAudio.playSFX("bossRoar", 1.5);
            addFloatText(boss.x, boss.y - 80, "失重反转领域!", "#7cf2ff", 18, true);
          } else if (next === "homing") {
            boss.state = "homing_tele";
            boss.timer = 0.6;
            RetroAudio.playSFX("warn", 0.9);
          }
        }
      }
    } else if (boss.state === "volley_tele") {
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.1;
        // 星环散射：5 颗扇形下坠星弹，正中 1 颗可弹反
        for (let i = -2; i <= 2; i++) {
          const center = i === 0;
          projectiles.push({
            owner: "enemy",
            kind: "starOrb",
            reflectable: center,
            fromBoss: true,
            x: boss.x - 11, y: boss.y + 30,
            w: 22, h: 22,
            vx: i * 95,
            vy: 200 + Math.abs(i) * 20,
            life: 3.4
          });
        }
        RetroAudio.playSFX("spit", 1.2);
        spawnParticles(boss.x, boss.y + 30, "#7cf2ff", 12, 180);
      }
    } else if (boss.state === "laser_warn") {
      if (boss.timer <= 0) {
        boss.state = "laser";
        boss.timer = 0.7;
        boss.laserT = 0.7;
        RetroAudio.playSFX("bossSlam", 1.4);
        addShake(7, 0.25);
      }
    } else if (boss.state === "laser") {
      boss.timer -= dt * 0; // laserT 单独递减
      boss.laserT -= dt;
      if (boss.laserMode === "plus") {
        for (const bm of getWeaverLaserBeams()) {
          if (rectsOverlap(hero, bm) && hero.invuln <= 0) {
            damageHero(12, hero.x < boss.x ? -1 : 1, false);
          }
        }
      } else {
        // 斜十字：点到直线距离判定（±22px 光束半宽）
        const hx = hero.x + hero.w / 2, hy = hero.y + hero.h / 2;
        const d1 = Math.abs((hy - boss.y) - (hx - boss.x)) / Math.SQRT2;
        const d2 = Math.abs((hy - boss.y) + (hx - boss.x)) / Math.SQRT2;
        if ((d1 < 22 || d2 < 22) && hero.invuln <= 0) {
          damageHero(12, hero.x < boss.x ? -1 : 1, false);
        }
      }
      if (boss.laserT <= 0) {
        boss.state = "idle";
        boss.timer = 1.2;
      }
    } else if (boss.state === "mirage") {
      // 相位分身斩：真身金边，冰蓝剑劈真身断 1.2s（performAttack 判定）
      for (const d of boss.dashers) {
        d.x += d.vx * dt;
        if (!d.hit && rectsOverlap(hero, { x: d.x - 34, y: d.y - 26, w: 68, h: 52 })) {
          d.hit = true;
          damageHero(15, d.vx > 0 ? 1 : -1, false);
        }
      }
      boss.dashers = boss.dashers.filter((d) => d.x > -120 && d.x < 1080);
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.0;
        boss.dashers = []; // 分身斩结束立即清除，避免残影定格留在场上
      }
    } else if (boss.state === "shift") {
      // 二阶段碎环 Glitch 演出
      if (Math.random() < 0.5) {
        boss.x += (Math.random() - 0.5) * 26;
        spawnParticles(boss.x, boss.y, "#c07cff", 4, 160);
      }
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.0;
      }
    } else if (boss.state === "rain") {
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.4;
      }
    } else if (boss.state === "zerog") {
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 2.2;
        zeroGTimer = 6.0;
        boss.voidWave = { x: -140, y: 462, w: 150, h: 40, vx: 210, dir: 1 };
        addFloatText(hero.x + hero.w / 2, hero.y - 40, "失重 6 秒! 底部光波横扫!", "#7cf2ff", 16, true);
      }
    } else if (boss.state === "homing_tele") {
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.5;
        // 追尾星核球：190px/s 追踪 3.5s，可弹反打乒乓
        projectiles.push({
          owner: "enemy",
          kind: "homingOrb",
          reflectable: true,
          fromBoss: true,
          x: boss.x - 14, y: boss.y + 24,
          w: 28, h: 28,
          vx: 0, vy: 0,
          homing: 3.5,
          life: 6.0
        });
        RetroAudio.playSFX("spit", 0.8);
      }
    } else if (boss.state === "charge") {
      // 终局 3.0s 蓄力（期间光雨持续）
      boss.chargeT += dt;
      if (Math.random() < 0.6) {
        const a = Math.random() * Math.PI * 2;
        spawnParticles(
          boss.x + Math.cos(a) * 90, boss.y + Math.sin(a) * 90,
          "#ffe866", 2, 60
        );
      }
      spawnWeaverLightRain(dt);
      if (boss.timer <= 0) {
        boss.state = "final";
        boss.timer = 2.2;
        boss.shotsLeft = 3;
        boss.chargeT = 0;
        addFloatText(boss.x, boss.y - 80, "超新星 3 连发! 逐颗弹反!", "#ff5924", 19, true);
      }
    } else if (boss.state === "final") {
      boss.chargeT += dt;
      if (boss.shotsLeft > 0 && boss.chargeT >= 0.65) {
        boss.chargeT = 0;
        boss.shotsLeft--;
        projectiles.push({
          owner: "enemy",
          kind: "supernova",
          reflectable: true,
          fromBoss: true,
          x: boss.x - 16, y: boss.y + 20,
          w: 32, h: 32,
          vx: (hero.x - boss.x) * 0.42,
          vy: 235,
          life: 4.0
        });
        RetroAudio.playSFX("bossSlam", 1.6 + (2 - boss.shotsLeft) * 0.25);
        addShake(6, 0.16);
      }
      spawnWeaverLightRain(dt);
      if (boss.shotsLeft <= 0 && boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 1.2;
      }
    }

    updateWeaverHazards(dt);
  }

  // 星穹织梦者场地危害：失重光波 / 星陨下落物 / 光雨列
  function updateWeaverHazards(dt) {
    if (zeroGTimer > 0) zeroGTimer = Math.max(0, zeroGTimer - dt);
    // 底部横扫光波
    if (boss.voidWave) {
      const wv = boss.voidWave;
      wv.x += wv.vx * dt;
      if (rectsOverlap(hero, wv) && hero.invuln <= 0) {
        damageHero(14, wv.dir, false);
      }
      if (wv.x > 1060) boss.voidWave = null;
    }
    // 冰火星陨 / 不稳星核块：下落 + 砸地停驻（冰剑劈砍→freezeChunk 垫脚星台）
    for (const ch of lavaChunks) {
      if (ch.frozen) continue;
      if (ch.vy !== undefined && ch.vy !== 0) {
        ch.vy = Math.min(760, ch.vy + 1250 * dt);
        ch.y += ch.vy * dt;
        if (ch.y >= (ch.floorY ?? 448) - ch.h) {
          ch.y = (ch.floorY ?? 448) - ch.h;
          ch.vy = 0;
          addShake(4, 0.1);
          spawnParticles(ch.x + ch.w / 2, ch.y + ch.h, ch.star ? "#c7b3ff" : "#ff7a26", 8, 150);
          RetroAudio.playSFX("landSoft");
        }
      }
    }
    // 光雨 / 星陨预警列更新：预警 → 光柱伤害
    if (boss.rainCols && boss.rainCols.length) {
      for (const col of boss.rainCols) {
        col.warn -= dt;
        col.life -= dt;
        if (col.mark || col.warn > 0 || col.life <= 0.25) continue;
        const beam = { x: col.x, y: 60, w: 70, h: 460 };
        if (rectsOverlap(hero, beam) && hero.invuln <= 0) {
          damageHero(12, hero.x < col.x + 35 ? -1 : 1, false);
        }
      }
      boss.rainCols = boss.rainCols.filter((c) => c.life > 0);
    }
  }

  // 冰火星陨：2 熔岩陨石 + 2 不稳星核块（带 0.9s 预警标记）
  function spawnWeaverRain() {
    const marks = [180, 360, 560, 760];
    marks.forEach((mx, idx) => {
      const star = idx >= 2;
      lavaChunks.push({
        x: mx - 20, y: -60 - idx * 40,
        w: 40, h: 26,
        vy: 40,
        floorY: 448,
        life: 6.0,
        frozen: false,
        star
      });
    });
    boss.rainCols = marks.map((mx) => ({ x: mx - 22, warn: 0.9, life: 2.2, mark: true }));
  }

  // 终局左右交替光雨（间隙宽，躲空档即可）
  function spawnWeaverLightRain(dt) {
    if (!boss.rainTimer) boss.rainTimer = 0.45;
    boss.rainTimer -= dt;
    if (boss.rainTimer <= 0) {
      boss.rainTimer = 0.85;
      const leftSide = Math.floor(time / 0.85) % 2 === 0;
      const x = leftSide ? 60 + Math.random() * 260 : 620 + Math.random() * 260;
      boss.rainCols.push({ x, warn: 0.75, life: 1.35, mark: false });
    }
  }

  // 相位分身斩：真身金边 + 2 幻影错位横斩
  function spawnWeaverMirages() {
    RetroAudio.playSFX("teleport");
    boss.dashers = [
      { x: boss.x, y: boss.y + 70, vx: hero.x < boss.x ? -320 : 320, real: true, hit: false },
      { x: 80, y: 320, vx: 300, real: false, hit: false },
      { x: 880, y: 250, vx: -300, real: false, hit: false }
    ];
    addFloatText(boss.x, boss.y - 80, "相位分身斩! 劈真身!", "#7cf2ff", 18, true);
  }

  // 十字/斜十字星芒激光束矩形（28px 宽）
  function getWeaverLaserBeams() {
    const cx = boss.x, cy = boss.y;
    if (boss.laserMode === "plus") {
      return [
        { x: cx - 14, y: 0, w: 28, h: 540 },
        { x: camX - 20, y: cy - 14, w: W + 40, h: 28 }
      ];
    }
    // 斜十字用两根旋转感的斜向窄矩形近似（宽 28 → 斜向 40 覆盖）
    return [
      { x: cx - 280, y: cy - 280, w: 560, h: 40, diag: 1 },
      { x: cx - 280, y: cy + 240, w: 560, h: 40, diag: -1 }
    ];
  }

  function spawnStarfall() {
    RetroAudio.playSFX("bossRoar");
    // 3 道预警框：1 道锁定主角当前 X，2 道错开分布（复用第二关冰锥预警状态机）
    const heroX = clamp(hero.x + 12, 210, 730);
    const slots = [heroX, heroX < 480 ? 640 : 280, heroX < 480 ? 280 : 640];
    slots.forEach((sx, idx) => {
      meteors.push({
        x: sx + (Math.random() - 0.5) * 24,
        y: -40,
        warnTimer: 0.95 + idx * 0.16,
        vy: 0,
        w: 32, h: 32,
        life: 3.5
      });
    });
  }

  function updateEmberHazards(dt) {
    // 熔岩火浪
    for (const sw of shockwaves) {
      sw.x += sw.vx * dt;
      sw.life -= dt;
      if (rectsOverlap(hero, sw)) {
        damageHero(14, sw.vx > 0 ? 1 : -1, false);
        sw.life = 0;
      }
    }
    shockwaves = shockwaves.filter((s) => s.life > 0 && s.x > -60 && s.x < 1020);

    // 天降星火：陨石坠落 → 残留炙热岩浆块（挥剑凝浆可冻结垫脚!）
    for (const m of meteors) {
      if (m.warnTimer > 0) {
        m.warnTimer -= dt;
      } else {
        m.vy = Math.min(620, m.vy + 1050 * dt);
        m.y += m.vy * dt;
        if (rectsOverlap(hero, m)) {
          damageHero(15, -1, false);
          m.life = 0;
        }
        if (m.y + m.h >= GameLevels.GROUND_Y) {
          spawnParticles(m.x + 16, GameLevels.GROUND_Y, "#ff7b24", 12, 170);
          RetroAudio.playSFX("enemyHit");
          lavaChunks.push({ x: m.x - 4, y: GameLevels.GROUND_Y - 26, w: 40, h: 26, life: 4.0, frozen: false });
          m.life = 0;
        }
      }
    }
    meteors = meteors.filter((m) => m.life > 0);

    // 熔岩潮汐液面回落
    if (boss.state !== "tide") {
      boss.tideLevel += (540 - boss.tideLevel) * Math.min(1, dt * 1.1);
    }
  }

  // ===================== 归途最终 Boss AI：像素主宰 · 虚空星皇（三阶段）=====================
  function fireAimedShot(kind, speed, dmg, extra = {}) {
    const bx = boss.x, by = boss.y;
    const len = Math.max(1, Math.hypot((hero.x + hero.w / 2) - bx, (hero.y + hero.h / 2) - by));
    projectiles.push({
      owner: "enemy",
      kind,
      fromBoss: true,
      x: bx - 14, y: by - 4, w: 28, h: 28,
      vx: ((hero.x + hero.w / 2) - bx) / len * speed,
      vy: ((hero.y + hero.h / 2) - by) / len * speed,
      damage: dmg,
      reflectable: true,
      life: 3.2,
      ...extra
    });
  }

  function updateVoidEmperor(dt) {
    if (boss.hitFlash > 0) boss.hitFlash -= dt;
    if (boss.fist.flash > 0) boss.fist.flash -= dt;
    if (boss.glitchT > 0) boss.glitchT -= dt;
    boss.floatT += dt;
    boss.displayHp += (boss.hp - boss.displayHp) * Math.min(1, dt * 6);

    // 浮游锚点（缓慢公转起伏）
    const targetY = boss.baseY + Math.sin(boss.floatT * 1.15) * 14;
    boss.y += (targetY - boss.y) * Math.min(1, dt * 3);
    boss.x += (boss.anchorX - boss.x) * Math.min(1, dt * 2.2);
    boss.fist.homeX = boss.x - 72;
    boss.fist.homeY = boss.y + 26;
    boss.fist.x = boss.fist.homeX;
    boss.fist.y = boss.fist.homeY + Math.sin(boss.floatT * 4) * 8;

    // ===== 三阶段：世界重启倒计时（6s，弹反金色星核球 +1.5s 拖延）=====
    if (boss.phase === 3 && boss.state !== "defeated") {
      boss.countdownT -= dt;
      boss.chargeT += dt;
      if (boss.chargeT > 1.1) {
        // 持续飘出大号金色星核球
        boss.chargeT = 0;
        projectiles.push({
          owner: "enemy",
          kind: "goldCore",
          fromBoss: true,
          x: boss.x - 22 + (Math.random() - 0.5) * 90,
          y: boss.y - 10,
          w: 44, h: 44,
          vx: (Math.random() - 0.5) * 130,
          vy: -120,
          gravity: 210,
          reflectable: true,
          damage: 18,
          life: 6.5
        });
      }
      if (boss.countdownT <= 0) {
        boss.countdownT = 6.0;
        damageHero(30, hero.x < boss.x ? -1 : 1, false);
        whiteFlash = Math.max(whiteFlash, 0.55);
        addShake(14, 0.6);
        addFloatText(boss.x, boss.y - 130, "世界重启冲击! 弹反金色星核球拖延倒计时!", "#ff5924", 20, true);
        RetroAudio.playSFX("bossRoar", 1.25);
      }
    }

    // 眩晕硬直
    if (boss.stunTimer > 0) {
      boss.stunTimer -= dt;
      boss.fist.vulnerable = true;
      if (boss.stunTimer <= 0) {
        boss.fist.vulnerable = false;
        boss.state = "idle";
        boss.timer = 0.8;
      }
      return;
    }

    boss.timer -= dt;
    if (boss.invulnT > 0) boss.invulnT = Math.max(0, boss.invulnT - dt);
    if (boss.invulnT > 0) return;

    if (boss.state === "idle") {
      boss.fist.vulnerable = false;
      if (boss.timer <= 0) {
        const patterns = boss.phase === 1
          ? ["duet", "ring", "blink", "duet", "ring"]
          : boss.phase === 2
            ? ["sweep", "vortex", "ring", "duet", "sweep"]
            : ["storm", "ring", "blink", "storm"];
        const next = patterns[boss.patternIdx % patterns.length];
        boss.patternIdx++;
        if (next === "duet") {
          boss.state = "duet"; boss.timer = 0.55; boss.shotsLeft = 5;
          addFloatText(boss.x, boss.y - 110, "冰火二重奏!", "#7cf2ff", 17, true);
        } else if (next === "ring") {
          boss.state = "ring"; boss.timer = 0.85;
          addFloatText(boss.x, boss.y - 110, "星环四连星弹!", "#ffd24d", 17, true);
        } else if (next === "blink") {
          boss.state = "blink"; boss.timer = 0.7; boss.glitchT = 0.7;
          addFloatText(boss.x, boss.y - 110, "花屏高空瞬移!", "#c07cff", 17, true);
          RetroAudio.playSFX("teleport");
        } else if (next === "sweep") {
          boss.state = "sweep"; boss.timer = 1.7;
          boss.sweepY = clamp(hero.y + hero.h / 2, 140, 420);
          addFloatText(boss.x, boss.y - 110, "终焉横扫激光! 用壁垒/跳跃躲避!", "#ff5924", 17, true);
        } else if (next === "vortex") {
          boss.state = "vortex"; boss.timer = 1.2;
          addFloatText(boss.x, boss.y - 110, "引力星涡! 挣脱!", "#9d7bff", 17, true);
        } else if (next === "storm") {
          boss.state = "storm"; boss.timer = 1.5; boss.shotsLeft = 9;
          addFloatText(boss.x, boss.y - 110, "星海乱流弹幕!", "#ff5924", 17, true);
        }
      }
    } else if (boss.state === "duet") {
      // 冰火二重奏：冰晶 + 火球交替点名
      if (boss.timer <= 0) {
        boss.timer = 0.55;
        boss.shotsLeft--;
        fireAimedShot(boss.shotsLeft % 2 === 0 ? "iceShard" : "fireball", 300, 13);
        RetroAudio.playSFX("iceWave", 1.1);
        if (boss.shotsLeft <= 0) { boss.state = "idle"; boss.timer = 0.9; }
      }
    } else if (boss.state === "ring") {
      // 星环四连星弹：2 金核可弹反 + 2 普弹
      if (boss.timer <= 0) {
        boss.state = "idle"; boss.timer = 1.0;
        for (let i = 0; i < 4; i++) {
          const ang = Math.PI / 2 + (i - 1.5) * 0.42;
          const gold = i === 1 || i === 2;
          projectiles.push({
            owner: "enemy",
            kind: gold ? "goldCore" : "fireball",
            fromBoss: true,
            x: boss.x - 16, y: boss.y - 6, w: 32, h: 32,
            vx: Math.cos(ang) * 320, vy: Math.sin(ang) * 320,
            reflectable: true,
            damage: gold ? 16 : 12,
            life: 3.2
          });
        }
        RetroAudio.playSFX("bossRoar", 1.1);
      }
    } else if (boss.state === "blink") {
      // 花屏瞬移：Glitch 换位 + 3 连点射
      if (boss.timer <= 0) {
        boss.state = "idle"; boss.timer = 1.0;
        boss.glitchT = 0.35;
        boss.anchorX = 220 + Math.random() * 520;
        boss.y = boss.baseY - 40;
        spawnParticles(boss.x, boss.y, "#c07cff", 22, 280);
        RetroAudio.playSFX("teleport", 1.1);
        for (let i = 0; i < 3; i++) fireAimedShot("goldFireball", 280 + i * 30, 14);
      }
    } else if (boss.state === "sweep") {
      // 终焉横扫激光：0.9s 红线预警 → 0.8s 横扫光束（随主角高度缓移）
      const t = 1.7 - boss.timer;
      boss.sweepY += clamp((hero.y + hero.h / 2) - boss.sweepY, -60 * dt, 60 * dt);
      if (t > 0.9 && boss.timer > 0) {
        if (Math.abs((hero.y + hero.h / 2) - boss.sweepY) < 34) {
          damageHero(15, hero.x < boss.x ? -1 : 1, false);
        }
      }
      if (boss.timer <= 0) { boss.state = "idle"; boss.timer = 1.0; }
    } else if (boss.state === "vortex") {
      // 引力星涡：持续把主角拖向星皇，结束时爆一圈弹
      hero.vx += (boss.x - hero.x) * dt * 1.6;
      spawnParticles(boss.x, boss.y + 40, "#9d7bff", 3, 120);
      if (boss.timer <= 0) {
        boss.state = "idle"; boss.timer = 1.1;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          projectiles.push({
            owner: "enemy",
            kind: "fireball",
            fromBoss: true,
            x: boss.x - 12, y: boss.y, w: 24, h: 24,
            vx: Math.cos(ang) * 260, vy: Math.sin(ang) * 260,
            reflectable: true, damage: 12, life: 2.6
          });
        }
        RetroAudio.playSFX("bossRoar", 1.15);
      }
    } else if (boss.state === "storm") {
      // 星海乱流弹幕：全屏随机流星雨
      if (boss.timer <= 0 && boss.shotsLeft > 0) {
        boss.timer = 0.17;
        boss.shotsLeft--;
        projectiles.push({
          owner: "enemy",
          kind: boss.shotsLeft % 3 === 0 ? "goldCore" : "fireball",
          fromBoss: true,
          x: 60 + Math.random() * 820, y: -20,
          w: 26, h: 26,
          vx: (Math.random() - 0.5) * 120, vy: 250 + Math.random() * 140,
          reflectable: true,
          damage: 12,
          life: 3.4
        });
        if (boss.shotsLeft <= 0) { boss.state = "idle"; boss.timer = 1.0; }
      }
    } else {
      // shield_up / countdown / shift 等过渡态：演出结束回到 idle
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 0.85;
      }
    }
  }

  function spawnBossMeteors() {
    RetroAudio.playSFX("bossRoar");
    const slots = [120, 260, 410, 550];
    slots.forEach((sx, idx) => {
      meteors.push({
        x: sx + (Math.random() - 0.5) * 35,
        y: -40,
        warnTimer: 0.95 + idx * 0.16,
        vy: 0,
        w: 32, h: 32,
        life: 3.5
      });
    });
    // Guarantee helpful supply drop in Phase 2!
    pickups.push({
      x: 190 + Math.random() * 260,
      y: 40,
      vx: 0, vy: 30,
      kind: Math.random() < 0.55 ? "potion" : "iceOrb",
      life: 14
    });
  }

  function spawnBossGeysers() {
    const xs = [clamp(hero.x + 12, 110, 590), clamp(hero.x + (hero.x < 340 ? 190 : -190), 110, 590)];
    xs.forEach((gx) => {
      geysers.push({ x: gx - 24, w: 48, warn: 1.0, active: 0.85 });
    });
  }

  function updateBossHazards(dt) {
    // Shockwaves
    for (const sw of shockwaves) {
      sw.x += sw.vx * dt;
      sw.life -= dt;
      if (rectsOverlap(hero, sw)) {
        damageHero(14, -1, false);
        sw.life = 0;
      }
    }
    shockwaves = shockwaves.filter((s) => s.life > 0 && s.x > -60);

    // Meteors
    for (const m of meteors) {
      if (m.warnTimer > 0) {
        m.warnTimer -= dt;
      } else {
        m.vy = Math.min(620, m.vy + 1050 * dt);
        m.y += m.vy * dt;
        if (rectsOverlap(hero, m)) {
          damageHero(15, -1, false);
          m.life = 0;
        }
        if (m.y + m.h >= GameLevels.GROUND_Y) {
          spawnParticles(m.x + 16, GameLevels.GROUND_Y, "#ff7b24", 12, 170);
          RetroAudio.playSFX("enemyHit");
          m.life = 0;
        }
      }
    }
    meteors = meteors.filter((m) => m.life > 0);

    // Geysers
    for (const g of geysers) {
      if (g.warn > 0) {
        g.warn -= dt;
        if (g.warn <= 0) RetroAudio.playSFX("bossSlam");
      } else {
        g.active -= dt;
        const gBox = { x: g.x + 6, y: GameLevels.GROUND_Y - 155, w: g.w - 12, h: 155 };
        if (rectsOverlap(hero, gBox)) {
          damageHero(16, -1, false);
        }
      }
    }
    geysers = geysers.filter((g) => g.warn > 0 || g.active > 0);
  }

  function updateParticlesAndTexts(dt) {
    for (const p of particles) {
      p.life -= dt;
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const f of floatTexts) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
    }
    floatTexts = floatTexts.filter((f) => f.life > 0);
  }

  // ===================== RENDERING =====================
  function render() {
    ctx.save();
    if (shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    }

    if (scene === "cutscene") {
      renderCutscene();
    } else if (scene === "title") {
      renderTitleBackdrop();
    } else if (level) {
      if (level.meadow) renderMeadowSky(); // 番外《向阳星草坪》专属白昼天空（覆盖默认夜景）
      else renderBackground(level.theme);
      ctx.save();
      ctx.translate(-Math.round(camX), 0);
      renderWorld();
      ctx.restore();
      // 番外白昼转场余晖：仅开局短暂淡入，之后天空本身已是明快白昼
      if (level.meadow && spSunlight > 0) {
        ctx.fillStyle = `rgba(255, 248, 214, ${spSunlight * 0.18})`;
        ctx.fillRect(0, 0, W, H);
      }
      renderHUD();
      renderTrioCutin(); // 三人/四人合体必杀 Cut-in（屏幕空间）
      if (storyDialog && storyDialog.active) storyDialog.draw(ctx, W, H); // 番外好友章剧情对话条（最上层）
    }

    if (whiteFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${whiteFlash})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // 过场字幕自适应排版：按画布实际显示比例换算逻辑字号（各机型 CSS 字号都接近 14~15px，不再竖屏缩成蚂蚁字），
  // 太长自动折两行，字幕框宽度跟随文字自适应（不再固定 440 导致文字溢出错位/压画面）
  function layoutCutsceneSubtitle(g, w, h, dispScale) {
    const msg = "⚡ 次元传送启动 · 正在像素化进入《沁沁的游戏世界冒险》...";
    const maxTextW = w - 28;
    let fs = clamp(15, 14 / dispScale, 36);
    const setFont = () => { g.font = `800 ${fs}px sans-serif`; };
    setFont();
    let lines = [msg];
    // 宽屏（iPad/横屏/桌面）一行放下且两侧松弛；手机竖屏按目标字号一行太满 → 自动折两行，留出舒适边距
    if (g.measureText(msg).width > maxTextW * 0.88) {
      // 逐字符找断点，取两行较均衡的方案（优先空格/标点后断开）
      let best = null;
      for (let i = 4; i < msg.length - 4; i++) {
        const a = msg.slice(0, i).trim(), b = msg.slice(i).trim();
        const wa = g.measureText(a).width, wb = g.measureText(b).width;
        let score = Math.max(wa, wb);
        if (msg[i - 1] === " " || msg[i] === " " || "·《".includes(msg[i - 1]) || "·》".includes(msg[i])) score -= 18;
        if (msg[i] === "《") score -= 26; // 尽量让《书名号》整段留在第二行
        if (!best || score < best.score) best = { a, b, score };
      }
      lines = [best.a, best.b];
    }
    const measure = () => Math.max(...lines.map((l) => g.measureText(l).width));
    let lineW = measure();
    if (lineW > maxTextW) {
      fs = Math.max(11, fs * maxTextW / lineW);
      setFont();
      lineW = measure();
    }
    const padX = Math.max(12, fs * 0.72), padY = Math.max(6, fs * 0.4);
    const lh = fs * 1.24;
    const boxW = Math.min(w - 12, lineW + padX * 2);
    const boxH = padY * 2 + lh * lines.length - fs * 0.14;
    const bottomGap = clamp(10, 12 / dispScale, 26);
    return { lines, fs, lh, padX, padY, boxW, boxH, bx: (w - boxW) / 2, by: h - boxH - bottomGap, lineW };
  }

  function renderCutscene() {
    ctx.fillStyle = "#080716";
    ctx.fillRect(0, 0, W, H);
    if (SpriteBank.cutscene) {
      // 按 cover 铺满逻辑视口：宽屏横向加宽时裁掉上下少量边缘，不拉伸变形
      const zoom = 1 + Math.min(0.14, cutsceneTimer * 0.04);
      const img = SpriteBank.cutscene;
      const iw = img.naturalWidth || 960, ih = img.naturalHeight || 540;
      const sc = Math.max(W / iw, H / ih) * zoom;
      const dw = iw * sc, dh = ih * sc;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }

    // Animated swirling pixel lightning energy rings
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const ang = time * 4.5 + i * 0.45;
      const rad = 110 + Math.sin(time * 3 + i) * 55;
      const px = W / 2 + Math.cos(ang) * rad * 1.4;
      const py = H / 2 + Math.sin(ang * 1.3) * rad * 0.75;
      ctx.fillStyle = i % 2 === 0 ? "#8cf4ff" : "#ffffff";
      ctx.fillRect(px, py, 6, 6);
    }
    // Vertical teleport beams
    const beamAlpha = 0.25 + 0.25 * Math.sin(time * 12);
    ctx.fillStyle = `rgba(110, 232, 255, ${beamAlpha})`;
    ctx.fillRect(W / 2 - 90, 0, 14, H);
    ctx.fillRect(W / 2 + 76, 0, 14, H);
    ctx.restore();

    // Subtitle pill（自适应宽高 / 字号 / 自动折行）
    const dispScale = (canvas.clientWidth > 0 ? canvas.clientWidth : W) / W; // 每个逻辑像素对应的 CSS 像素
    const sub = layoutCutsceneSubtitle(ctx, W, H, dispScale);
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 28, 0.82)";
    ctx.fillRect(sub.bx, sub.by, sub.boxW, sub.boxH);
    ctx.strokeStyle = "#8ceeff";
    ctx.lineWidth = 2;
    ctx.strokeRect(sub.bx, sub.by, sub.boxW, sub.boxH);
    ctx.fillStyle = "#e8fbff";
    ctx.font = `800 ${sub.fs}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    sub.lines.forEach((line, i) => {
      ctx.fillText(line, W / 2, sub.by + sub.padY + sub.lh * (i + 0.5) - sub.fs * 0.05);
    });
    ctx.restore();
  }

  function renderTitleBackdrop() {
    // Sunset-to-starry pixel sky matching Demo Screenshot 4
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#101b3b");
    grad.addColorStop(0.45, "#42306b");
    grad.addColorStop(0.75, "#c9746b");
    grad.addColorStop(1, "#f2b263");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars
    const titleStars = Math.max(45, Math.round(W / 21));
    for (let i = 0; i < titleStars; i++) {
      const sx = (i * 197) % W;
      const sy = (i * 89) % 220;
      const tw = Math.sin(time * 3 + i) > 0 ? 3 : 2;
      ctx.fillStyle = i % 3 === 0 ? "#fff5b0" : "#cce8ff";
      ctx.fillRect(sx, sy, tw, tw);
    }

    // Sunset mountains
    ctx.fillStyle = "#3f2e5e";
    drawMountainRange(0, 390, 180, 120, 6);
    ctx.fillStyle = "#261c42";
    drawMountainRange(60, 420, 150, 85, 7);

    // Left & right lush apple trees
    drawPixelTree(ctx, 88, 448, true);
    drawPixelTree(ctx, W - 92, 448, true);

    // Grass ground
    SpriteBank.drawPlatform(ctx, { x: 0, y: 448, w: W, h: 100 }, "forest", time);

    // Real pixel hero standing heroically in center!
    const bob = Math.sin(time * 3.5) * 3;
    const img = SpriteBank.hero.idle;
    if (img) {
      const sz = 148;
      ctx.drawImage(img, W / 2 - sz * 0.44, 448 - sz * 0.9 + bob, sz, sz);
    }
  }

  function drawMountainRange(offset, baseY, span, peakH, count) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    // 至少铺满整个逻辑视口宽度（宽屏 W 更大时自动多画几座）
    const peaks = Math.max(count, Math.ceil(W / span) + 1);
    for (let i = -1; i <= peaks; i++) {
      const x = i * span - (offset % span);
      ctx.lineTo(x, baseY);
      ctx.lineTo(x + span * 0.5, baseY - peakH * (0.75 + ((i * 7) % 3) * 0.14));
      ctx.lineTo(x + span, baseY);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawPixelTree(ctx, cx, groundY, hasApples = false) {
    // Trunk
    ctx.fillStyle = "#361c14";
    ctx.fillRect(cx - 18, groundY - 125, 36, 125);
    ctx.fillStyle = "#6e3d24";
    ctx.fillRect(cx - 14, groundY - 120, 28, 120);
    ctx.fillStyle = "#8c5232";
    ctx.fillRect(cx - 8, groundY - 120, 8, 120);
    // Layered pixel foliage
    const puffs = [
      [0, -145, 58, "#184f29"],
      [-36, -125, 42, "#184f29"],
      [36, -125, 42, "#184f29"],
      [0, -155, 50, "#2f853b"],
      [-32, -135, 36, "#2f853b"],
      [32, -135, 36, "#2f853b"],
      [-12, -168, 34, "#5ac447"],
      [18, -158, 28, "#5ac447"]
    ];
    puffs.forEach(([ox, oy, r, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx + ox, groundY + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    if (hasApples) {
      const apples = [[-26, -130], [18, -152], [32, -118], [-8, -162]];
      apples.forEach(([ax, ay]) => {
        ctx.fillStyle = "#e62e3d";
        ctx.fillRect(cx + ax, groundY + ay, 10, 10);
        ctx.fillStyle = "#ff99a8";
        ctx.fillRect(cx + ax + 2, groundY + ay + 2, 3, 3);
      });
    }
  }

  // Falling snow particles (shared by ice / boss2 themes)
  function drawSnowfall() {
    const flakes = Math.max(60, Math.round(W / 16));
    for (let i = 0; i < flakes; i++) {
      const sx = ((i * 149) + Math.sin(time * 0.8 + i * 1.7) * 26) % W;
      const drawX = sx < 0 ? sx + W : sx;
      const sy = (i * 83 + time * (28 + (i % 4) * 12)) % (H + 30) - 15;
      const r = 2 + (i % 3);
      ctx.fillStyle = i % 3 === 0 ? "rgba(232, 250, 255, 0.9)" : "rgba(190, 230, 250, 0.7)";
      ctx.fillRect(drawX, sy, r, r);
    }
  }

  // Snowy pine tree (第二关：寒冰遗迹 背景树)
  function drawIcePine(ctx, cx, groundY) {
    const layers = [
      { w: 72, h: 70, y: groundY - 78 },
      { w: 58, h: 62, y: groundY - 132 },
      { w: 42, h: 56, y: groundY - 182 }
    ];
    ctx.fillStyle = "#2c1c12";
    ctx.fillRect(cx - 7, groundY - 22, 14, 22);
    for (const l of layers) {
      ctx.fillStyle = "#14324e";
      ctx.beginPath();
      ctx.moveTo(cx - l.w / 2, l.y + l.h);
      ctx.lineTo(cx, l.y);
      ctx.lineTo(cx + l.w / 2, l.y + l.h);
      ctx.closePath();
      ctx.fill();
      // Snow caps
      ctx.fillStyle = "#cfeaff";
      ctx.beginPath();
      ctx.moveTo(cx - l.w * 0.30, l.y + l.h * 0.42);
      ctx.lineTo(cx, l.y);
      ctx.lineTo(cx + l.w * 0.30, l.y + l.h * 0.42);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 番外《向阳星草坪》专属白昼天空：晴空渐变 + 蓬松白云 + 远山 + 暖阳，覆盖默认紫色夜景
  function renderMeadowSky() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#7fd0ff");
    sky.addColorStop(0.55, "#bfeaff");
    sky.addColorStop(1, "#eaf8d8");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // 暖阳（右上角，带柔和光晕）
    const sunX = W * 0.86, sunY = H * 0.16;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
    glow.addColorStop(0, "rgba(255,246,180,0.95)");
    glow.addColorStop(0.35, "rgba(255,232,140,0.45)");
    glow.addColorStop(1, "rgba(255,232,140,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.7);
    ctx.fillStyle = "#fff6c0";
    ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
    // 蓬松白云（随相机缓慢视差移动）
    const clouds = [
      { x: 120, y: 90, s: 1.0, p: 0.12 }, { x: 420, y: 60, s: 0.75, p: 0.16 },
      { x: 700, y: 120, s: 1.15, p: 0.1 }, { x: 980, y: 70, s: 0.85, p: 0.14 },
      { x: 1300, y: 100, s: 1.0, p: 0.12 }, { x: 1650, y: 65, s: 0.7, p: 0.18 }
    ];
    for (const c of clouds) {
      const cx = ((c.x - camX * c.p) % (W + 260) + (W + 260)) % (W + 260) - 130;
      const cy = c.y;
      const s = c.s;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.beginPath();
      ctx.arc(cx, cy, 26 * s, 0, Math.PI * 2);
      ctx.arc(cx + 30 * s, cy - 12 * s, 34 * s, 0, Math.PI * 2);
      ctx.arc(cx + 66 * s, cy, 24 * s, 0, Math.PI * 2);
      ctx.arc(cx + 32 * s, cy + 14 * s, 30 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // 远山剪影（视差）
    ctx.fillStyle = "rgba(120, 190, 130, 0.55)";
    ctx.beginPath();
    ctx.moveTo(0, H);
    const off = -(camX * 0.25) % 420;
    for (let i = -1; i < 5; i++) {
      const bx = off + i * 420;
      ctx.lineTo(bx, H * 0.78);
      ctx.lineTo(bx + 210, H * 0.55);
      ctx.lineTo(bx + 420, H * 0.78);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  function renderBackground(theme) {
    if (theme === "boss") {
      // Stormy volcanic night sky (matches Demo Screenshot 1)
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#140b24");
      grad.addColorStop(0.5, "#3b173d");
      grad.addColorStop(0.85, "#6b1f27");
      grad.addColorStop(1, "#ff6a1a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Storm clouds
      ctx.fillStyle = "#261030";
      const bossClouds = Math.max(8, Math.ceil((W + 160) / 170));
      for (let i = 0; i < bossClouds; i++) {
        const cx = ((i * 170 + time * 10) % (W + 160)) - 80;
        ctx.beginPath();
        ctx.arc(cx, 62 + (i % 2) * 20, 68, 0, Math.PI * 2);
        ctx.fill();
      }

      // Erupting background volcano on left-mid!
      ctx.fillStyle = "#2b1226";
      ctx.beginPath();
      ctx.moveTo(75, 448);
      ctx.lineTo(225, 210);
      ctx.lineTo(275, 210);
      ctx.lineTo(430, 448);
      ctx.closePath();
      ctx.fill();
      // Glowing lava streams down volcano cone
      ctx.fillStyle = "#ff771a";
      ctx.fillRect(238, 210, 24, 10);
      ctx.fillStyle = "#ffef70";
      ctx.fillRect(244, 210, 12, 6);
      // Rising volcano embers
      for (let i = 0; i < 14; i++) {
        const ey = 205 - ((time * 48 + i * 27) % 130);
        const ex = 250 + Math.sin(time * 3 + i) * (12 + (205 - ey) * 0.25);
        ctx.fillStyle = i % 2 === 0 ? "#ffe65c" : "#ff661a";
        ctx.fillRect(ex, ey, 4, 4);
      }

      // Distant volcanic ridges
      ctx.fillStyle = "#1d0e21";
      drawMountainRange(0, 448, 210, 90, 6);

      // Molten Lava Pool on right beneath Boss
      ctx.fillStyle = "#cc2b0a";
      ctx.fillRect(685, 444, 290, 110);
      ctx.fillStyle = "#ff7b1a";
      ctx.fillRect(685, 444, 290, 14);
      for (let lx = 695; lx < 955; lx += 28) {
        const wy = 446 + Math.sin(time * 5 + lx * 0.1) * 3;
        ctx.fillStyle = "#fff078";
        ctx.fillRect(lx, wy, 14, 4);
      }

      // Volcanic Cave Arch on far right
      ctx.fillStyle = "#160d1c";
      ctx.beginPath();
      ctx.arc(925, 395, 130, Math.PI, 0);
      ctx.lineTo(1055, 540);
      ctx.lineTo(795, 540);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (theme === "ice") {
      // Frozen ruins: deep polar night + aurora + snowy peaks + falling snow
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#071227");
      grad.addColorStop(0.45, "#12294f");
      grad.addColorStop(0.78, "#28517f");
      grad.addColorStop(1, "#3c6c9e");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Aurora ribbons
      for (let r = 0; r < 3; r++) {
        const baseY = 95 + r * 42;
        ctx.fillStyle = r === 0 ? "rgba(110, 230, 255, 0.16)" : r === 1 ? "rgba(120, 255, 200, 0.12)" : "rgba(150, 190, 255, 0.14)";
        for (let x = -40; x < W + 40; x += 16) {
          const y = baseY + Math.sin(x * 0.012 + time * 0.7 + r * 2) * 22 + Math.sin(x * 0.03 - time * 0.5) * 9;
          ctx.fillRect(x, y, 16, 16 + Math.sin(x * 0.02 + time + r) * 5);
        }
      }

      // Twinkling icy stars
      const iceStars = Math.max(55, Math.round(W / 17.5));
      for (let i = 0; i < iceStars; i++) {
        const sx = ((i * 173) - camX * 0.04) % W;
        const drawX = sx < 0 ? sx + W : sx;
        const sy = (i * 67) % 170;
        const bright = Math.sin(time * 3.5 + i) > 0.2;
        ctx.fillStyle = bright ? "#ffffff" : "#9fd8f5";
        ctx.fillRect(drawX, sy, bright ? 3 : 2, bright ? 3 : 2);
      }

      // Snow-capped distant peaks (parallax 0.22)
      ctx.fillStyle = "#2b4a74";
      drawMountainRange(camX * 0.22, 375, 205, 130, 6);
      ctx.fillStyle = "#dff0ff";
      const capCount = Math.ceil(W / 180) + 2;
      for (let i = -1; i < capCount; i++) {
        const mx = i * 180 - (camX * 0.22 % 180);
        ctx.beginPath();
        ctx.moveTo(mx + 52, 288);
        ctx.lineTo(mx + 90, 245);
        ctx.lineTo(mx + 128, 288);
        ctx.closePath();
        ctx.fill();
      }

      // Mid-distance icy pine silhouette (parallax 0.42)
      ctx.fillStyle = "#12304c";
      const pineSpacing = 52;
      const startPine = Math.floor((camX * 0.42) / pineSpacing) - 1;
      const icePineCount = Math.ceil(W / pineSpacing) + 3;
      for (let i = startPine; i < startPine + icePineCount; i++) {
        const px = i * pineSpacing - camX * 0.42;
        const ph = 70 + ((Math.abs(i * 37)) % 50);
        ctx.beginPath();
        ctx.moveTo(px, 455);
        ctx.lineTo(px + 26, 455 - ph);
        ctx.lineTo(px + 52, 455);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#8fd8f5";
        ctx.beginPath();
        ctx.moveTo(px + 12, 455 - ph * 0.62);
        ctx.lineTo(px + 26, 455 - ph);
        ctx.lineTo(px + 40, 455 - ph * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#12304c";
      }

      drawSnowfall();
      return;
    }

    if (theme === "boss2") {
      // Frozen throne cavern: dark glacier walls + aurora glow + icy mist
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#050c1e");
      grad.addColorStop(0.5, "#0e2044");
      grad.addColorStop(0.85, "#1c3a63");
      grad.addColorStop(1, "#3fc6ff");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Glowing ice pillars
      const pillarCount = Math.ceil(W / 210) + 2;
      for (let i = 0; i < pillarCount; i++) {
        const px = 60 + i * 210 - (camX * 0.18 % 210);
        const pw = 46 + (i % 2) * 18;
        const ph = 180 + (i % 3) * 70;
        ctx.fillStyle = "#0a1830";
        ctx.beginPath();
        ctx.moveTo(px, 448);
        ctx.lineTo(px + pw / 2, 448 - ph);
        ctx.lineTo(px + pw, 448);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(120, 220, 255, 0.20)";
        ctx.beginPath();
        ctx.moveTo(px + pw * 0.32, 448);
        ctx.lineTo(px + pw / 2, 448 - ph * 0.88);
        ctx.lineTo(px + pw * 0.68, 448);
        ctx.closePath();
        ctx.fill();
      }

      // Aurora glow band
      ctx.fillStyle = "rgba(110, 230, 255, 0.12)";
      for (let x = -40; x < W + 40; x += 18) {
        const y = 110 + Math.sin(x * 0.01 + time * 0.8) * 26;
        ctx.fillRect(x, y, 18, 26);
      }

      // Frozen crack glow on floor
      ctx.fillStyle = "rgba(120, 220, 255, 0.28)";
      const crackCount = Math.ceil(W / 160) + 2;
      for (let i = 0; i < crackCount; i++) {
        const cx = 90 + i * 160 - (camX * 0.3 % 160);
        ctx.fillRect(cx, 452 + Math.sin(time * 2 + i) * 2, 70, 3);
      }

      drawSnowfall();
      return;
    }

    if (theme === "spire" || theme === "boss4") {
      // 星穹终焉塔：深空靛蓝星野 + 霓虹星青星云 + 星穹塔剪影 + 上升星尘
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#070b24");
      grad.addColorStop(0.45, "#101a4a");
      grad.addColorStop(0.8, "#1c2a6e");
      grad.addColorStop(1, "#2e3f8f");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // 星云带
      const neb = ctx.createRadialGradient(W * 0.72, 120, 30, W * 0.72, 120, 420);
      neb.addColorStop(0, "rgba(124,242,255,0.22)");
      neb.addColorStop(0.5, "rgba(124,120,255,0.12)");
      neb.addColorStop(1, "rgba(124,120,255,0)");
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, W, H);

      // 星野（近远两层视差）
      const spireStars = Math.max(90, Math.round(W / 10.5));
      for (let i = 0; i < spireStars; i++) {
        const sx = ((i * 173) - camX * (i % 3 === 0 ? 0.06 : 0.03)) % W;
        const drawX = sx < 0 ? sx + W : sx;
        const sy = (i * 67) % 330;
        const bright = Math.sin(time * 2.8 + i * 1.7) > 0.1;
        ctx.fillStyle = bright ? "#eafcff" : "#7fa5ff";
        ctx.fillRect(drawX, sy, bright ? 3 : 2, bright ? 3 : 2);
      }

      // 远景星穹塔群剪影（parallax 0.2）
      const towerOffset = (camX * 0.2) % 520;
      for (let i = -1; i < 4; i++) {
        const tx = i * 520 - towerOffset + 160;
        ctx.fillStyle = "#0c1236";
        ctx.fillRect(tx, 180, 70, 290);
        ctx.fillRect(tx - 26, 260, 40, 210);
        ctx.fillRect(tx + 60, 240, 44, 230);
        // 塔尖
        ctx.beginPath();
        ctx.moveTo(tx + 8, 180);
        ctx.lineTo(tx + 35, 108);
        ctx.lineTo(tx + 62, 180);
        ctx.closePath();
        ctx.fill();
        // 霓虹星窗
        ctx.fillStyle = "rgba(124, 242, 255, 0.75)";
        for (let wy = 210; wy < 430; wy += 46) {
          ctx.fillRect(tx + 22, wy, 12, 18);
          ctx.fillRect(tx - 12, wy + 14, 10, 14);
          ctx.fillRect(tx + 74, wy - 6, 10, 14);
        }
        // 顶端星光
        ctx.fillStyle = "#ffe866";
        ctx.fillRect(tx + 32, 100, 6, 6);
      }

      // 中景霓虹星柱（parallax 0.45）
      const neonCount = Math.ceil(W / 190) + 2;
      for (let i = -1; i < neonCount; i++) {
        const px = i * 190 - (camX * 0.45 % 190);
        const ph = 80 + (Math.abs(i * 53) % 110);
        ctx.fillStyle = "#141c52";
        ctx.fillRect(px, 455, 26, -ph + 0);
        ctx.fillRect(px, 455 - ph, 26, ph);
        ctx.fillStyle = "rgba(124,242,255,0.5)";
        ctx.fillRect(px + 10, 455 - ph + 8, 6, ph - 16);
      }

      // 上升星尘（呼应低重力星域）
      const dustCount = Math.max(16, Math.round(W / 60));
      for (let i = 0; i < dustCount; i++) {
        const py = H - ((time * (28 + i * 7) + i * 61) % (H + 40));
        const px = ((i * 137) - camX * 0.5) % W;
        const drawX = px < 0 ? px + W : px;
        ctx.fillStyle = i % 3 === 0 ? "#ffe866" : "#7cf2ff";
        ctx.fillRect(drawX, py, 3, 6);
      }

      // 底部星海薄雾
      const mist = ctx.createLinearGradient(0, H - 90, 0, H);
      mist.addColorStop(0, "rgba(124,242,255,0)");
      mist.addColorStop(1, "rgba(124,242,255,0.18)");
      ctx.fillStyle = mist;
      ctx.fillRect(0, H - 90, W, 90);
      return;
    }

    if (theme === "citadel" || theme === "boss3") {
      // 星陨古堡：暗紫星空 + 火山裂谷 + 古堡剪影 + 飘落火星
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#0d0618");
      grad.addColorStop(0.45, "#241033");
      grad.addColorStop(0.8, "#4a1630");
      grad.addColorStop(1, "#8f2512");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // 星晶蓝星光（与主角武器呼应）
      const citadelStars = Math.max(60, Math.round(W / 16));
      for (let i = 0; i < citadelStars; i++) {
        const sx = ((i * 173) - camX * 0.04) % W;
        const drawX = sx < 0 ? sx + W : sx;
        const sy = (i * 67) % 210;
        const bright = Math.sin(time * 3.5 + i) > 0.2;
        ctx.fillStyle = bright ? "#cfeaff" : "#7fa5ff";
        ctx.fillRect(drawX, sy, bright ? 3 : 2, bright ? 3 : 2);
      }

      // 远景火山古堡剪影（parallax 0.22）
      ctx.fillStyle = "#2a1030";
      drawMountainRange(camX * 0.22, 385, 230, 150, 6);
      const castleOffset = (camX * 0.22) % 460;
      for (let i = -1; i < 4; i++) {
        const cx = i * 460 - castleOffset + 120;
        // 城墙 + 塔楼
        ctx.fillStyle = "#1c0a26";
        ctx.fillRect(cx, 268, 200, 190);
        ctx.fillRect(cx + 18, 210, 42, 250);
        ctx.fillRect(cx + 140, 196, 42, 260);
        // 塔尖
        ctx.beginPath();
        ctx.moveTo(cx + 12, 210);
        ctx.lineTo(cx + 39, 158);
        ctx.lineTo(cx + 66, 210);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + 134, 196);
        ctx.lineTo(cx + 161, 142);
        ctx.lineTo(cx + 188, 196);
        ctx.closePath();
        ctx.fill();
        // 发光窗洞
        ctx.fillStyle = "rgba(255, 130, 40, 0.85)";
        for (let wy = 290; wy < 430; wy += 42) {
          ctx.fillRect(cx + 32, wy, 12, 18);
          ctx.fillRect(cx + 154, wy - 8, 12, 18);
        }
      }

      // 中景黑曜石尖塔（parallax 0.42）
      ctx.fillStyle = "#170722";
      const obsidianCount = Math.ceil(W / 170) + 2;
      for (let i = -1; i < obsidianCount; i++) {
        const px = i * 170 - (camX * 0.42 % 170);
        const ph = 90 + (Math.abs(i * 47) % 90);
        ctx.beginPath();
        ctx.moveTo(px, 455);
        ctx.lineTo(px + 34, 455 - ph);
        ctx.lineTo(px + 68, 455);
        ctx.closePath();
        ctx.fill();
      }

      // 裂谷底部熔岩红光
      ctx.fillStyle = "rgba(255, 90, 20, 0.30)";
      ctx.fillRect(0, 470, W, 70);

      // 飘落火星
      for (let i = 0; i < 18; i++) {
        const ex = ((i * 211 + Math.sin(time * 0.8 + i) * 40) % W + W) % W;
        const ey = ((time * (26 + (i % 4) * 12) + i * 61) % 560);
        ctx.fillStyle = i % 2 === 0 ? "rgba(255, 160, 60, 0.8)" : "rgba(255, 90, 30, 0.7)";
        ctx.fillRect(ex, ey, 3, 3);
      }
      return;
    }

    // Forest Theme: Starry Night Sky + Purple Clouds + Distant Mountains + Layered Pine Forests
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0b1130");
    grad.addColorStop(0.45, "#1f2259");
    grad.addColorStop(0.75, "#422d6e");
    grad.addColorStop(1, "#18333a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Twinkling pixel stars
    const forestStars = Math.max(70, Math.round(W / 13.7));
    for (let i = 0; i < forestStars; i++) {
      const sx = ((i * 173) - camX * 0.04) % W;
      const drawX = sx < 0 ? sx + W : sx;
      const sy = (i * 67) % 250;
      const bright = Math.sin(time * 3.5 + i) > 0.2;
      ctx.fillStyle = bright ? "#ffffff" : "#7fa5ff";
      ctx.fillRect(drawX, sy, bright ? 3 : 2, bright ? 3 : 2);
    }

    // Drifting purple-lavender clouds (parallax 0.12)
    ctx.fillStyle = "#6c4b9e";
    const forestClouds = Math.max(8, Math.ceil((W + 220) / 210));
    for (let i = 0; i < forestClouds; i++) {
      const cx = (((i * 210) - camX * 0.12 + time * 5) % (W + 220));
      const drawX = cx < -120 ? cx + W + 220 : cx;
      const cy = 175 + (i % 3) * 28;
      ctx.beginPath();
      ctx.arc(drawX, cy, 46, 0, Math.PI * 2);
      ctx.arc(drawX + 36, cy - 10, 38, 0, Math.PI * 2);
      ctx.arc(drawX + 68, cy + 4, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant violet mountains (parallax 0.22)
    ctx.fillStyle = "#4c3278";
    drawMountainRange(camX * 0.22, 370, 220, 125, 6);

    // Mid-distance Pine Forest Silhouette (parallax 0.42)
    ctx.fillStyle = "#173c42";
    const pineSpacing = 44;
    const startPine = Math.floor((camX * 0.42) / pineSpacing) - 1;
    const forestPines = Math.ceil(W / pineSpacing) + 3;
    for (let i = startPine; i < startPine + forestPines; i++) {
      const px = i * pineSpacing - camX * 0.42;
      const ph = 75 + ((Math.abs(i * 37)) % 55);
      ctx.beginPath();
      ctx.moveTo(px, 455);
      ctx.lineTo(px + 24, 455 - ph);
      ctx.lineTo(px + 48, 455);
      ctx.closePath();
      ctx.fill();
    }

    // Fireflies (and subtle volcanic glow near end of Stage 1!)
    const volRatio = clamp((camX - 3800) / 1000, 0, 1);
    if (volRatio > 0) {
      ctx.fillStyle = `rgba(255, 80, 20, ${volRatio * 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }
    for (const f of fireflies) {
      const fx = (f.x + Math.sin(time + f.phase) * 25 + W) % W;
      const fy = f.y + Math.cos(time * 1.4 + f.phase) * 14;
      const alpha = 0.35 + 0.55 * Math.abs(Math.sin(time * 2.5 + f.phase));
      ctx.fillStyle = volRatio > 0.4 ? `rgba(255, 130, 50, ${alpha})` : `rgba(175, 255, 130, ${alpha})`;
      ctx.fillRect(fx, fy, f.r, f.r);
    }
  }

  function renderWorld() {
    // Background trees (Stage 1 forest / Stage 3 icy pines)
    if (level.trees) {
      for (const tx of level.trees) {
        if (tx < camX - 140 || tx > camX + W + 140) continue;
        if (level.theme === "ice" || level.theme === "boss2") {
          drawIcePine(ctx, tx, GameLevels.GROUND_Y);
        } else {
          drawPixelTree(ctx, tx, GameLevels.GROUND_Y, false);
        }
      }
    }

    // Platforms
    if (level.theme === "citadel" || level.theme === "boss3") renderUpdrafts(); // 热气流垫在平台后面
    for (const p of level.platforms) {
      if (p.x + p.w < camX - 40 || p.x > camX + W + 40) continue;
      if (p.hidden) continue; // 隐藏星桥由 renderSpireObjects 绘制
      SpriteBank.drawPlatform(ctx, p, level.theme, time);
    }
    for (const mp of level.movingPlatforms) {
      SpriteBank.drawPlatform(ctx, mp, level.theme, time);
    }

    // Interactive Blocks
    for (const b of level.blocks) {
      if (b.broken || b.x + b.w < camX - 40 || b.x > camX + W + 40) continue;
      SpriteBank.drawBlock(ctx, b, time, level.theme);
    }

    // Hanging Icicle Traps (第二关：寒冰遗迹)
    for (const ic of icicles) {
      if (ic.x < camX - 60 || ic.x > camX + W + 60) continue;
      SpriteBank.drawIcicle(ctx, ic, time);
    }

    // Bounce Mushrooms
    for (const m of level.bouncePads) {
      if (m.x + m.w < camX - 40 || m.x > camX + W + 40) continue;
      SpriteBank.drawBounceMushroom(ctx, m);
    }

    // Campfire Checkpoints
    for (const cp of level.checkpoints) {
      const x = cp.x, y = cp.y;
      ctx.fillStyle = "#3a3545";
      ctx.fillRect(x - 16, y - 8, 32, 8);
      ctx.fillStyle = "#6e4226";
      ctx.fillRect(x - 10, y - 14, 20, 7);
      if (cp.lit) {
        const fh = 22 + Math.sin(time * 16) * 5;
        ctx.fillStyle = "#ff6b1a";
        ctx.fillRect(x - 10, y - 12 - fh, 20, fh);
        ctx.fillStyle = "#ffef6e";
        ctx.fillRect(x - 5, y - 10 - fh * 0.65, 10, fh * 0.65);
        // Warm glow
        const g = ctx.createRadialGradient(x, y - 22, 4, x, y - 22, 54);
        g.addColorStop(0, "rgba(255, 190, 60, 0.45)");
        g.addColorStop(1, "rgba(255, 120, 20, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y - 22, 54, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#a3b4d9";
        ctx.font = "700 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("存档点", x, y - 22);
      }
    }

    // Golden Chests
    for (const c of level.chests) {
      const img = c.opened ? SpriteBank.items.chestOpen : SpriteBank.items.chestClosed;
      ctx.drawImage(img, c.x - 3, c.y - 2, 48, 38);
      if (!c.opened && Math.sin(time * 6) > 0.3) {
        ctx.fillStyle = "#fff8b8";
        ctx.fillRect(c.x + 18, c.y - 8, 6, 6);
      }
    }

    // Stage 1 End Portal
    if (level.portal) {
      const pt = level.portal;
      const cx = pt.x + pt.w / 2, cy = pt.y + pt.h / 2;
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 56);
      g.addColorStop(0, "#fff29e");
      g.addColorStop(0.45, "#ff6a26");
      g.addColorStop(0.8, "#9e26ff");
      g.addColorStop(1, "rgba(158, 38, 255, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 38 + Math.sin(time * 6) * 4, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "900 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(level.theme === "ice" ? "❄ 永冬传送门" : "🔥 熔岩传送门", cx, pt.y - 12 + Math.sin(time * 5) * 3);
    }

    // Collectibles
    for (const c of level.collectibles) {
      if (c.collected || c.x < camX - 30 || c.x > camX + W + 30) continue;
      drawPickupSprite(c.kind, c.x, c.y + Math.sin(time * 5 + c.x * 0.03) * 4);
    }
    for (const pk of pickups) {
      drawPickupSprite(pk.kind, pk.x, pk.y);
    }

    // 第三关熔核星殿机关
    if (level.theme === "citadel" || level.theme === "boss3") renderCitadelObjects();

    // 第四关星穹终焉塔机关
    if (level.theme === "spire" || level.theme === "boss4") renderSpireObjects();

    // Boss & Boss Hazards
    if (boss) {
      renderBossHazards();
      if (boss.kind === "jellyking") boss.draw(ctx, camX); // 番外趣味首领：贪吃星云果冻王（模块自带绘制）
      else if (boss.kind === "warden") SpriteBank.drawFrostWarden(ctx, boss, time);
      else if (boss.kind === "emberlord") SpriteBank.drawEmberlord(ctx, boss, time);
      else if (boss.kind === "astralweaver") SpriteBank.drawAstralweaver(ctx, boss, time);
      else if (boss.kind === "voidemperor") SpriteBank.drawVoidEmperor(ctx, boss, time);
      else SpriteBank.drawLavaGolem(ctx, boss, time);
    }

    // Enemies
    for (const e of enemies) {
      if (e.x + e.w < camX - 60 || e.x > camX + W + 60) continue;
      drawEnemy(e);
    }

    // 星光伙伴（盾卫压前排 / 魔导压后排，画在主角之前）
    for (const c of companions) {
      if (c.id === "star_guardian") SpriteBank.drawGuardian(ctx, c, time);
      else SpriteBank.drawMage(ctx, c, time);
    }
    // 番外好友：星萌射手（跟随主角，画在主角之前；自带弹跳足球绘制）
    if (striker) striker.draw(ctx, camX);

    // Hero
    drawHero();

    // Projectiles
    for (const pr of projectiles) {
      drawProjectile(pr);
    }

    // Particles & Floating Combat Text
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      if (p.circle) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), Math.round(p.size), Math.round(p.size));
      }
    }
    ctx.globalAlpha = 1;

    for (const f of floatTexts) {
      ctx.save();
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.font = `900 ${f.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#140b18";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function drawPickupSprite(kind, x, y) {
    if (kind === "coin") {
      const spin = Math.abs(Math.cos(time * 6 + x * 0.04));
      const rx = Math.max(3, 10 * spin);
      ctx.fillStyle = "#5c2b00";
      ctx.beginPath();
      ctx.ellipse(x, y, rx + 2, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd43b";
      ctx.beginPath();
      ctx.ellipse(x, y, rx, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rx > 5) {
        ctx.fillStyle = "#fff8c4";
        ctx.fillRect(x - 2, y - 5, 3, 10);
      }
    } else if (kind === "gem") {
      ctx.drawImage(SpriteBank.items.gem, x - 14, y - 14, 28, 28);
      if (Math.sin(time * 8) > 0) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + 8, y - 12, 4, 4);
      }
    } else if (kind === "potion") {
      ctx.drawImage(SpriteBank.items.potion, x - 13, y - 14, 26, 28);
    } else if (kind === "iceOrb") {
      ctx.save();
      ctx.shadowColor = "#5ee7ff";
      ctx.shadowBlur = 12;
      ctx.drawImage(SpriteBank.items.iceOrb, x - 15, y - 15, 30, 30);
      ctx.restore();
    }
  }

  // 第四关新小怪程序化绘制：星界浮游炮 / 相位骑士 / 虚空棱镜
  function drawSpireEnemy(e) {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    if (e.hitFlash > 0) {
      // OPT-07：受击白剪影——ctx.filter 在 iOS<18 不生效，改为整只怪画进离屏层取白色剪影回贴
      SpriteBank.drawWhitened(ctx, cx, cy, e.w + 96, e.h + 72, (g) => drawSpireEnemyBody(g, e));
    } else {
      drawSpireEnemyBody(ctx, e);
    }
  }

  function drawSpireEnemyBody(g, e) {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    g.save();
    if (e.type === "starturret") {
      // 悬浮星能炮台：旋转八角星环 + 发光核心
      const bob = Math.sin(e.anim * 2) * 3;
      g.translate(cx, cy + bob);
      g.strokeStyle = "#7cf2ff";
      g.lineWidth = 3;
      g.rotate(e.anim * 1.2);
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 17 : 11;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.stroke();
      g.rotate(-e.anim * 2.6);
      g.strokeStyle = "#ffe866";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 12, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#b9f6ff";
      g.beginPath();
      g.arc(0, 0, 6, 0, Math.PI * 2);
      g.fill();
      if (e.shootCd < 0.45) {
        g.fillStyle = "rgba(255,232,102," + (0.35 + 0.3 * Math.sin(e.anim * 22)) + ")";
        g.beginPath();
        g.arc(0, 0, 10, 0, Math.PI * 2);
        g.fill();
      }
    } else if (e.type === "phaseknight") {
      // 相位骑士：披风虚影 + 长刀；vanish 半透明、appear 蓝光残影预警
      g.translate(cx, e.y + e.h);
      if (e.state === "vanish") g.globalAlpha = 0.22;
      if (e.state === "appear") {
        g.globalAlpha = 0.55 + 0.35 * Math.sin(e.timer * 40);
        g.filter = "brightness(1.7) hue-rotate(200deg)";
      }
      const lean = e.state === "slash" ? e.dir * 10 : 0;
      // 披风
      g.fillStyle = "#2b2352";
      g.beginPath();
      g.moveTo(-14 + lean, -6);
      g.lineTo(-22 + lean, -e.h + 8);
      g.lineTo(4 + lean, -e.h + 4);
      g.lineTo(10 + lean, -6);
      g.closePath();
      g.fill();
      // 铠甲躯干
      g.fillStyle = "#4a4478";
      g.fillRect(-11 + lean, -e.h + 6, 22, e.h - 12);
      // 头盔 + 面甲缝隙
      g.fillStyle = "#6d67a8";
      g.fillRect(-9 + lean, -e.h - 4, 18, 14);
      g.fillStyle = "#7cf2ff";
      g.fillRect(-6 + lean, -e.h + 2, 12, 3);
      // 长刀（slash 时前伸）
      const swordLen = e.state === "slash" ? 40 : 28;
      g.strokeStyle = "#cfe8ff";
      g.lineWidth = 4;
      g.beginPath();
      const sx = 10 * e.dir + lean;
      g.moveTo(sx, -e.h * 0.62);
      g.lineTo(sx + swordLen * e.dir, -e.h * 0.62 - 12);
      g.stroke();
      if (e.state === "appear") {
        // 蓝光残影预警环
        g.strokeStyle = "#6f9dff";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, -e.h / 2, 26 + 6 * Math.sin(e.timer * 30), 0, Math.PI * 2);
        g.stroke();
      }
    } else if (e.type === "voidprism") {
      // 虚空棱镜：紫黑晶石 + 蓄力红线 / 虚空激光束
      g.translate(cx, cy);
      if (e.state === "telegraph") {
        // 红线蓄力预警
        const t = 1 - e.timer / 1.0;
        g.strokeStyle = "rgba(255,60,80," + (0.35 + t * 0.5) + ")";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-260, 0);
        g.lineTo(260, 0);
        g.stroke();
      }
      if (e.state === "burn") {
        const beamGrad = g.createLinearGradient(-260, 0, 260, 0);
        beamGrad.addColorStop(0, "rgba(192,124,255,0)");
        beamGrad.addColorStop(0.5, "rgba(220,160,255,0.95)");
        beamGrad.addColorStop(1, "rgba(192,124,255,0)");
        g.fillStyle = beamGrad;
        g.fillRect(-260, -11, 520, 22);
      }
      g.rotate(Math.sin(e.anim * 1.4) * 0.18);
      g.fillStyle = "#3b2258";
      g.beginPath();
      g.moveTo(0, -19);
      g.lineTo(15, 0);
      g.lineTo(0, 19);
      g.lineTo(-15, 0);
      g.closePath();
      g.fill();
      g.strokeStyle = "#c07cff";
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = e.state === "telegraph" ? "#ff3c50" : "#b06cff";
      g.beginPath();
      g.arc(0, 0, 5.5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // "!" 预警与迷你血条
    if (e.state === "telegraph" && e.type === "voidprism") {
      g.fillStyle = "#ff3b4e";
      g.font = "900 18px sans-serif";
      g.textAlign = "center";
      g.fillText("!", e.x + e.w / 2, e.y - 8);
    }
    if (e.maxHp > 1 && e.hp < e.maxHp && e.state !== "dead") {
      g.fillStyle = "#160d1c";
      g.fillRect(e.x, e.y - 10, e.w, 5);
      g.fillStyle = "#ff4f5e";
      g.fillRect(e.x + 1, e.y - 9, (e.w - 2) * (e.hp / e.maxHp), 3);
    }
  }
  function drawEnemy(e) {
    // ===== 第四关新小怪：程序化绘制（无烘焙精灵）=====
    if (e.type === "starturret" || e.type === "phaseknight" || e.type === "voidprism") {
      drawSpireEnemy(e);
      return;
    }
    const bank = SpriteBank.enemies[e.type];
    let img = bank[0];
    if (e.type === "mushroom") {
      if (e.state === "dead") img = bank[3];
      else if (e.state === "telegraph" || e.state === "charge") img = bank[2];
      else img = bank[Math.floor(e.anim * 7) % 2];
    } else if (e.type === "beetle") {
      if (e.state === "shell_idle") img = bank[2];
      else if (e.state === "shell_spin") img = bank[2 + (Math.floor(e.anim * 22) % 2)];
      else img = bank[Math.floor(e.anim * 6) % 2];
    } else if (e.type === "spitter") {
      img = e.state === "telegraph" ? bank[1] : bank[Math.floor(e.anim * 4) % 2];
    } else if (e.type === "iceslime") {
      if (e.state === "dead") img = bank[2];
      else if (e.y < e.baseY - 2 || e.vy !== 0) img = bank[1];
      else img = bank[Math.floor(e.anim * 5) % 2];
    } else if (e.type === "frostbat") {
      img = e.state === "charge" || e.state === "telegraph"
        ? bank[1]
        : bank[Math.floor(e.anim * 8) % 2];
    } else if (e.type === "icegolem") {
      img = e.state === "telegraph" ? bank[1] : bank[Math.floor(e.anim * 4) % 2];
    } else if (e.type === "emberslime") {
      if (e.state === "dead") img = bank[2];
      else if (e.y < e.baseY - 2 || e.vy !== 0) img = bank[1];
      else img = bank[Math.floor(e.anim * 5) % 2];
    } else if (e.type === "firewisp") {
      img = e.state === "telegraph" ? bank[1] : bank[Math.floor(e.anim * 6) % 2];
    } else if (e.type === "shieldgolem") {
      if (e.state === "thrust") img = bank[1];
      else if (e.state === "telegraph") img = bank[2];
      else img = bank[Math.floor(e.anim * 4) % 2];
    } else {
      img = bank[Math.floor(e.anim * 8) % 2];
    }

    ctx.save();
    ctx.translate(e.x + e.w / 2, e.y + e.h);
    if (e.dir > 0 && e.type !== "beetle") ctx.scale(-1, 1);
    if (e.type === "beetle" && e.dir > 0 && e.state === "patrol") ctx.scale(-1, 1);
    if (e.hitFlash > 0) img = SpriteBank.whiteOf(img); // OPT-07：白剪影替代 ctx.filter
    const dw = e.w + 10, dh = e.h + 10;
    ctx.drawImage(img, -dw / 2, -dh + 2, dw, dh);
    ctx.restore();

    // Telegraph exclamation mark for charging Mushroom or Spitter!
    if (e.state === "telegraph") {
      ctx.fillStyle = "#ff3b4e";
      ctx.font = "900 18px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", e.x + e.w / 2, e.y - 8);
    }
    // Mini HP bar for multi-HP elites
    if (e.maxHp > 1 && e.hp < e.maxHp && e.state !== "dead") {
      ctx.fillStyle = "#160d1c";
      ctx.fillRect(e.x, e.y - 10, e.w, 5);
      ctx.fillStyle = "#ff4f5e";
      ctx.fillRect(e.x + 1, e.y - 9, (e.w - 2) * (e.hp / e.maxHp), 3);
    }
  }

  function drawHero() {
    // Boost / Ice-buff afterimages
    for (const a of hero.afterimages) {
      const raw = SpriteBank.hero.run1 || SpriteBank.hero.idle;
      if (!raw) continue;
      const img = SpriteBank.tintOf(raw, "#8fd8ff"); // OPT-07：预着色剪影替代 hue-rotate
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.65;
      ctx.translate(a.x + hero.w / 2, a.y + hero.h);
      ctx.scale(a.dir, 1);
      ctx.drawImage(img, -HERO_ANCHOR_X, -HERO_ANCHOR_Y, HERO_DRAW_SIZE, HERO_DRAW_SIZE);
      ctx.restore();
    }

    // Invulnerability blink
    if (hero.invuln > 0 && Math.floor(hero.invuln * 18) % 2 === 0) return;

    // Pick exact sprite pose
    let img = SpriteBank.hero.idle;
    if (boss && boss.state === "defeated") img = SpriteBank.hero.victory;
    else if (hero.hurtTimer > 0) img = SpriteBank.hero.hurt;
    else if (hero.atkTimer > 0) img = SpriteBank.hero.attack;
    else if (!hero.grounded) img = SpriteBank.hero.jump;
    else if (Math.abs(hero.vx) > 22) img = Math.floor(hero.animTime) % 2 === 0 ? SpriteBank.hero.run1 : SpriteBank.hero.run2;

    const idleBob = (hero.grounded && Math.abs(hero.vx) <= 22 && hero.atkTimer <= 0)
      ? Math.sin(time * 5) * 1.6 : 0;

    ctx.save();
    ctx.translate(hero.x + hero.w / 2, hero.y + hero.h + idleBob);
    ctx.scale(hero.dir * hero.scaleX, hero.scaleY);

    if (img) {
      ctx.drawImage(img, -HERO_ANCHOR_X, -HERO_ANCHOR_Y, HERO_DRAW_SIZE, HERO_DRAW_SIZE);
    } else {
      // Minimal fallback only if image failed
      ctx.fillStyle = "#ff5a5f";
      ctx.fillRect(-18, -64, 36, 64);
    }

    // Extra crisp glowing ice crescent sweep on combo 3 or iceBuff!
    if (hero.atkTimer > 0.04) {
      ctx.strokeStyle = hero.iceBuff > 0 ? "#ffffff" : "#80efff";
      ctx.lineWidth = hero.atkCombo === 3 ? 6 : 3;
      ctx.beginPath();
      ctx.arc(16, -30, hero.atkCombo === 3 ? 46 : 36, -1.0, 0.85);
      ctx.stroke();
    }
    ctx.restore();

    // Starlight Shield Bubble
    if (hero.shield) {
      ctx.save();
      ctx.strokeStyle = "rgba(124, 242, 255, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(hero.x + hero.w / 2, hero.y + hero.h / 2 - 4, 40 + Math.sin(time * 7) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawProjectile(pr) {
    ctx.save();
    if (pr.kind === "iceWave" || pr.kind === "ultimateWave") {
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      ctx.translate(cx, cy);
      if (pr.vx < 0) ctx.scale(-1, 1);
      ctx.shadowColor = "#5ee7ff";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#6cecff";
      ctx.beginPath();
      ctx.arc(-8, 0, pr.h * 0.52, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.arc(-18, 0, pr.h * 0.44, Math.PI * 0.42, -Math.PI * 0.42, true);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-6, 0, pr.h * 0.36, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.arc(-13, 0, pr.h * 0.3, Math.PI * 0.35, -Math.PI * 0.35, true);
      ctx.closePath();
      ctx.fill();
    } else if (pr.kind === "jellyshot") {
      // 贪吃星云果冻王 · 果冻弹（紫果冻圆弹，可被足球顶回 / 挥剑弹反）
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      const wob = Math.sin(time * 14 + pr.life * 9) * 1.6;
      ctx.fillStyle = pr.reflected ? "#72EFDD" : "#9B5DE5";
      ctx.strokeStyle = "#24143A";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + wob, pr.w * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(cx - 4, cy + wob - 4, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === "companionBolt") {
      // 星织魔导·新月星轨弹（青紫追踪星晶）
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      ctx.shadowColor = "#9d7bff";
      ctx.shadowBlur = 18;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, pr.w * 0.7);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.5, "#7cf2ff");
      g.addColorStop(1, "rgba(157,123,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, pr.w * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e6d8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, pr.w * 0.7, pr.w * 0.28, time * 7, 0, Math.PI * 2);
      ctx.stroke();
      // 新月尾迹
      ctx.fillStyle = "rgba(157,123,255,0.55)";
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(cx - (pr.vx / 470) * i * 12, cy - (pr.vy / 470) * i * 12, pr.w * 0.3 / i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pr.kind === "goldFireball" || pr.kind === "goldCore") {
      const icyCore = pr.kind === "goldCore";
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      ctx.shadowColor = pr.reflected ? "#6cecff" : (icyCore ? "#aef4ff" : "#ffe854");
      ctx.shadowBlur = 16;
      ctx.fillStyle = pr.reflected ? "#5ce1ff" : (icyCore ? "#8fe8ff" : "#ffbb24");
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      if (!pr.reflected) {
        ctx.strokeStyle = icyCore ? "#eafcff" : "#fff8a6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 20 + Math.sin(time * 22) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = icyCore ? "#c8f4ff" : "#fff4a6";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚔弹反!", cx, cy - 22);
      }
    } else if (pr.kind === "starOrb" || pr.kind === "homingOrb" || pr.kind === "supernova") {
      // 第四关星弹 / 追尾星核球 / 超新星弹
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      const isSuper = pr.kind === "supernova";
      const isHoming = pr.kind === "homingOrb";
      ctx.shadowColor = pr.reflected ? "#6cecff" : (isSuper ? "#ff8824" : "#7cf2ff");
      ctx.shadowBlur = 18;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, pr.w * 0.62);
      if (pr.reflected) {
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#5ce1ff"); g.addColorStop(1, "rgba(92,225,255,0)");
      } else if (isSuper) {
        g.addColorStop(0, "#fff6d8"); g.addColorStop(0.5, "#ff9d2e"); g.addColorStop(1, "rgba(255,80,20,0)");
      } else {
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, isHoming ? "#c07cff" : "#7cf2ff"); g.addColorStop(1, "rgba(124,242,255,0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, pr.w * 0.62, 0, Math.PI * 2);
      ctx.fill();
      // 旋转星环
      ctx.strokeStyle = pr.reflected ? "#eafcff" : "#ffe866";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, pr.w * 0.62, pr.w * 0.24, time * (isSuper ? 8 : 5), 0, Math.PI * 2);
      ctx.stroke();
      if (!pr.reflected && pr.reflectable !== false) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = isSuper ? "#ffd24d" : "#c8f4ff";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚔弹反!", cx, cy - pr.w * 0.62 - 8);
      }
    } else if (pr.kind === "fireball" || pr.kind === "ember" || pr.kind === "iceShard" || pr.kind === "snowball") {
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      const icy = pr.kind === "iceShard" || pr.kind === "snowball";
      if (pr.kind === "iceShard") {
        // Faceted ice crystal
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 4 + time * 3);
        ctx.fillStyle = pr.reflected ? "#5ce1ff" : "#7fe0ff";
        ctx.fillRect(-pr.w * 0.38, -pr.h * 0.38, pr.w * 0.76, pr.h * 0.76);
        ctx.fillStyle = "#eafcff";
        ctx.fillRect(-pr.w * 0.16, -pr.h * 0.16, pr.w * 0.32, pr.h * 0.32);
        ctx.restore();
      } else if (pr.kind === "snowball") {
        ctx.fillStyle = pr.reflected ? "#5ce1ff" : "#f2fbff";
        ctx.beginPath();
        ctx.arc(cx, cy, pr.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#a8dff5";
        ctx.beginPath();
        ctx.arc(cx + 3, cy + 3, pr.w * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx - 2, cy - 3, pr.w * 0.18, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pr.reflected ? "#5ce1ff" : (icy ? "#7fe0ff" : "#ff4d1a");
        ctx.beginPath();
        ctx.arc(cx, cy, pr.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pr.reflected ? "#ffffff" : (icy ? "#eafcff" : "#ffe65c");
        ctx.beginPath();
        ctx.arc(cx, cy, pr.w * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pr.kind === "venom") {
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
      ctx.fillStyle = pr.reflected ? "#5ce1ff" : "#c63bff";
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderBossHazards() {
    const icy = boss && boss.kind === "warden";

    // 虚空星皇：终焉横扫激光 / 世界重启倒计时 / 花屏 Glitch
    if (boss && boss.kind === "voidemperor") {
      // 终焉横扫激光（0.9s 红线预警 → 0.8s 横扫光束）
      if (boss.state === "sweep") {
        const firing = 1.7 - boss.timer > 0.9;
        const y = boss.sweepY;
        ctx.save();
        if (firing) {
          ctx.strokeStyle = "#ff5924";
          ctx.lineWidth = 26;
          ctx.shadowColor = "#ffb24d";
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.moveTo(camX - 20, y);
          ctx.lineTo(camX + W + 20, y);
          ctx.stroke();
          ctx.strokeStyle = "#fff4c4";
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(camX - 20, y);
          ctx.lineTo(camX + W + 20, y);
          ctx.stroke();
        } else {
          const blink = Math.sin(time * 26) > 0;
          ctx.strokeStyle = blink ? "rgba(255,60,80,0.9)" : "rgba(255,160,80,0.35)";
          ctx.lineWidth = 5;
          ctx.setLineDash([16, 12]);
          ctx.beginPath();
          ctx.moveTo(camX - 20, y);
          ctx.lineTo(camX + W + 20, y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
      // 世界重启倒计时（三阶段大字 + 弧形进度）
      if (boss.phase === 3) {
        const pct = clamp(boss.countdownT / 6, 0, 1);
        const scx = camX + W / 2; // 本函数在世界坐标里绘制：屏幕水平中心 = camX + W/2
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = "bold 26px 'Courier New', monospace";
        ctx.fillStyle = Math.sin(time * 12) > 0 ? "#ff5924" : "#ffe866";
        ctx.shadowColor = "#ff5924";
        ctx.shadowBlur = 16;
        ctx.fillText(`世界重启倒计时 ${boss.countdownT.toFixed(1)}s`, scx, 74);
        ctx.shadowBlur = 0;
        // 进度弧
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(scx, 100, 26, -Math.PI / 2, Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = pct > 0.5 ? "#ffd24d" : "#ff5924";
        ctx.beginPath();
        ctx.arc(scx, 100, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
        ctx.restore();
      }
      // 花屏 Glitch 残影
      if (boss.glitchT > 0) {
        ctx.save();
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? "rgba(192,124,255,0.35)" : "rgba(124,242,255,0.3)";
          const gx = boss.x - 60 + (Math.random() - 0.5) * 30;
          const gy = boss.y - 60 + (Math.random() - 0.5) * 30;
          ctx.fillRect(gx, gy + i * 20, 120, 12);
        }
        ctx.restore();
      }
    }

    // 星穹织梦者：分身斩 / 星芒激光 / 失重光波 / 光雨 / 星陨预警
    if (boss && boss.kind === "astralweaver") {
      // 相位分身斩（真身金边 + 幻影；仅分身斩状态绘制）
      if (boss.state === "mirage") for (const d of boss.dashers) {
        ctx.save();
        ctx.translate(d.x, d.y);
        if (d.vx < 0) ctx.scale(-1, 1);
        ctx.globalAlpha = d.real ? 0.95 : 0.5;
        if (d.real) {
          ctx.shadowColor = "#ffe866";
          ctx.shadowBlur = 18;
        }
        ctx.fillStyle = d.real ? "#8a76c8" : "#4a4478";
        ctx.beginPath();
        ctx.moveTo(-18, 20);
        ctx.lineTo(-10, -26);
        ctx.lineTo(12, -22);
        ctx.lineTo(20, 20);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = d.real ? "#ffe866" : "#6f9dff";
        ctx.lineWidth = 3;
        ctx.stroke();
        // 刀光
        ctx.strokeStyle = d.real ? "#fff4c4" : "#9db4ff";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(22, -14);
        ctx.lineTo(58, -34);
        ctx.stroke();
        ctx.restore();
      }
      // 星芒激光（预警 0.85s → 28px 光束 0.7s）
      if (boss.state === "laser_warn" || boss.state === "laser") {
        const firing = boss.state === "laser";
        const blink = Math.sin(time * 26) > 0;
        const drawBeamLine = (x1, y1, x2, y2) => {
          ctx.save();
          if (firing) {
            ctx.strokeStyle = "#e2b8ff";
            ctx.lineWidth = 28;
            ctx.shadowColor = "#c07cff";
            ctx.shadowBlur = 22;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          } else {
            ctx.strokeStyle = blink ? "rgba(255,60,80,0.85)" : "rgba(255,160,80,0.35)";
            ctx.lineWidth = 5;
            ctx.setLineDash([16, 12]);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        };
        const cx = boss.x, cy = boss.y;
        if (boss.laserMode === "plus") {
          drawBeamLine(cx, -20, cx, H + 20);
          drawBeamLine(camX - 20, cy, camX + W + 20, cy);
        } else {
          drawBeamLine(cx - 320, cy - 320, cx + 320, cy + 320);
          drawBeamLine(cx - 320, cy + 320, cx + 320, cy - 320);
        }
      }
      // 失重反转领域横扫光波
      if (boss.voidWave) {
        const wv = boss.voidWave;
        const g = ctx.createLinearGradient(wv.x, 0, wv.x + wv.w, 0);
        g.addColorStop(0, "rgba(124,242,255,0)");
        g.addColorStop(0.7, "rgba(124,242,255,0.8)");
        g.addColorStop(1, "#eafcff");
        ctx.fillStyle = g;
        ctx.fillRect(wv.x, wv.y, wv.w, wv.h);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = "#b9f6ff";
          ctx.fillRect(wv.x + Math.random() * wv.w, wv.y + Math.random() * wv.h, 6, 6);
        }
      }
      // 光雨 / 星陨预警框
      for (const col of boss.rainCols) {
        if (col.mark) {
          if (col.warn > 0) {
            ctx.fillStyle = "rgba(199,179,255," + (0.25 + 0.2 * Math.sin(time * 20)) + ")";
            ctx.fillRect(col.x, 420, 44, 28);
            ctx.fillStyle = "#c7b3ff";
            ctx.font = "900 12px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("⚠", col.x + 22, 414);
          }
        } else if (col.warn > 0) {
          ctx.fillStyle = "rgba(255,232,102," + (0.22 + 0.2 * Math.sin(time * 24)) + ")";
          ctx.fillRect(col.x, 60, 70, 460);
          ctx.fillStyle = "#ffe866";
          ctx.font = "900 12px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⚠ 光雨", col.x + 35, 52);
        } else if (col.life > 0.25) {
          const g = ctx.createLinearGradient(0, 60, 0, 520);
          g.addColorStop(0, "rgba(255,232,102,0.1)");
          g.addColorStop(0.5, "rgba(255,232,102,0.85)");
          g.addColorStop(1, "rgba(255,232,102,0.1)");
          ctx.fillStyle = g;
          ctx.fillRect(col.x, 60, 70, 460);
          ctx.fillStyle = "#fffbe0";
          ctx.fillRect(col.x + 28, 60, 14, 460);
        }
      }
    }

    // 星核炎魔：熔岩潮汐液面 + 星核冲撞红线 + 重拳蓄力警示
    if (boss && boss.kind === "emberlord") {
      if (boss.tideLevel < 536) {
        // 世界坐标里按可见范围铺满（宽屏时竞技场居中、两侧同样要有熔岩）
        const tideX0 = camX - 20, tideW = W + 40;
        ctx.fillStyle = "#cc2b0a";
        ctx.fillRect(tideX0, boss.tideLevel, tideW, H - boss.tideLevel);
        ctx.fillStyle = "#ff7b1a";
        ctx.fillRect(tideX0, boss.tideLevel, tideW, 14);
        for (let lx = tideX0; lx < tideX0 + tideW; lx += 28) {
          const wy = boss.tideLevel + 2 + Math.sin(time * 5 + lx * 0.1) * 3;
          ctx.fillStyle = "#fff078";
          ctx.fillRect(lx, wy, 14, 4);
        }
      }
      if (boss.state === "rush_setup") {
        const blink = Math.sin(time * 28) > 0;
        ctx.fillStyle = blink ? "rgba(255, 60, 30, 0.4)" : "rgba(255, 160, 60, 0.2)";
        ctx.fillRect(120, boss.y + 112, 720, 12);
        ctx.fillStyle = "#ffdf70";
        ctx.font = "900 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚠ 星核冲撞!", 480, boss.y + 104);
      }
    }

    // Fist Slam Ground Telegraph Box
    if (boss.state === "slam_warn" || boss.state === "slam_telegraph") {
      const blink = Math.sin(time * 28) > 0;
      ctx.fillStyle = icy
        ? (blink ? "rgba(90, 180, 255, 0.38)" : "rgba(190, 235, 255, 0.22)")
        : (blink ? "rgba(255, 50, 40, 0.38)" : "rgba(255, 160, 40, 0.22)");
      ctx.fillRect(boss.warnX - 6, GameLevels.GROUND_Y - 12, boss.fist.w + 12, 14);
      ctx.strokeStyle = icy ? "#54c8ff" : "#ff4747";
      ctx.lineWidth = 2;
      ctx.strokeRect(boss.warnX - 6, GameLevels.GROUND_Y - 12, boss.fist.w + 12, 14);
      ctx.fillStyle = icy ? "#bfeaff" : "#ffdf70";
      ctx.font = "900 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(icy ? "⚠ 冰霜巨龙俯冲!" : "⚠ 巨拳砸地!", boss.warnX + boss.fist.w / 2, GameLevels.GROUND_Y - 22);
    }

    // Low Shockwaves (fire / ice wave)
    for (const sw of shockwaves) {
      ctx.fillStyle = icy ? "#3fa8e8" : "#ff551a";
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y + sw.h);
      ctx.lineTo(sw.x + sw.w * 0.4, sw.y);
      ctx.lineTo(sw.x + sw.w, sw.y + sw.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = icy ? "#eafcff" : "#fff078";
      ctx.fillRect(sw.x + 10, sw.y + 10, 12, 14);
    }

    // Meteors & Vertical Warning Beams (fireballs / falling icicles)
    for (const m of meteors) {
      if (m.warnTimer > 0) {
        ctx.fillStyle = icy ? "rgba(90, 190, 255, 0.22)" : "rgba(255, 70, 35, 0.22)";
        ctx.fillRect(m.x + 8, 0, 16, GameLevels.GROUND_Y);
        ctx.fillStyle = icy ? "#bfeaff" : "#ffeb66";
        ctx.font = "900 16px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("▼", m.x + 16, 42);
      } else {
        ctx.fillStyle = icy ? "#1d4272" : "#3a1e24";
        ctx.fillRect(m.x, m.y, m.w, m.h);
        ctx.fillStyle = icy ? "#7fe0ff" : "#ff6a1a";
        ctx.fillRect(m.x + 4, m.y + 4, m.w - 8, m.h - 8);
        ctx.fillStyle = icy ? "#eafcff" : "#fff078";
        ctx.fillRect(m.x + 10, m.y + 10, 10, 10);
      }
    }

    // Ground Geysers (lava / ice spikes)
    for (const g of geysers) {
      if (g.warn > 0) {
        ctx.fillStyle = icy ? "rgba(90, 190, 255, 0.55)" : "rgba(255, 80, 20, 0.55)";
        ctx.fillRect(g.x, GameLevels.GROUND_Y - 10, g.w, 10);
        ctx.fillStyle = icy ? "#eafcff" : "#fff078";
        ctx.font = "900 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(icy ? "⚠冰刺涌" : "⚠岩浆涌", g.x + g.w / 2, GameLevels.GROUND_Y - 16);
      } else {
        ctx.fillStyle = icy ? "rgba(110, 210, 255, 0.85)" : "rgba(255, 84, 18, 0.85)";
        ctx.fillRect(g.x, GameLevels.GROUND_Y - 155, g.w, 155);
        ctx.fillStyle = icy ? "#e8f9ff" : "#fff280";
        ctx.fillRect(g.x + 12, GameLevels.GROUND_Y - 148, g.w - 24, 148);
      }
    }
  }

  // ===================== 第三关机关渲染 =====================
  function renderUpdrafts() {
    // 间歇热气流（画在平台之前：气柱从横格后方自然穿过，不会糊在平台上）
    for (const u of updrafts) {
      if (u.x < camX - 80 || u.x > camX + W + 80) continue;
      const active = u.period === 0 || ((time + u.phase) % u.period) < u.period * 0.64;
      const h = u.bottom - u.top;
      ctx.save();
      ctx.globalAlpha = active ? 0.85 : 0.16;
      const g = ctx.createLinearGradient(0, u.bottom, 0, u.top);
      g.addColorStop(0, "rgba(255, 120, 30, 0.75)");
      g.addColorStop(0.5, "rgba(255, 170, 60, 0.45)");
      g.addColorStop(1, "rgba(255, 220, 120, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(u.x - 24, u.top, 48, h);
      // 上升像素气流
      for (let i = 0; i < 8; i++) {
        const py = u.bottom - ((time * (90 + i * 16) + i * 53) % h);
        const px = u.x + Math.sin(time * 2.4 + i * 1.3) * 14;
        ctx.fillStyle = i % 2 === 0 ? "#ffd24d" : "#ff9d4d";
        ctx.fillRect(px, py, 4, 8);
      }
      ctx.restore();
      if (!active) {
        ctx.fillStyle = "rgba(255, 160, 60, 0.5)";
        ctx.font = "700 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("热气流蓄势中…", u.x, u.bottom - 12);
      }
    }
  }

  // 冰剑凝浆黑曜石冰台（最后 1 秒闪烁碎裂）——熔核星殿 + 星穹终焉塔（织梦者冰火星陨凝浆台）共用
  function drawFrozenPlatforms() {
    for (const fp of frozenPlats) {
      if (fp.x + fp.w < camX - 40 || fp.x > camX + W + 40) continue;
      const blink = fp.life < 1 && Math.floor(fp.life * 8) % 2 === 0;
      ctx.fillStyle = blink ? "#8fd8f5" : "#1c1030";
      ctx.fillRect(fp.x, fp.y, fp.w, fp.h);
      ctx.fillStyle = blink ? "#eafcff" : "#2b1640";
      ctx.fillRect(fp.x + 2, fp.y + 2, fp.w - 4, fp.h - 6);
      ctx.fillStyle = "#6fe0ff";
      ctx.fillRect(fp.x + 2, fp.y, fp.w - 4, 3);
      for (let gx = fp.x + 8; gx < fp.x + fp.w - 6; gx += 16) {
        ctx.fillStyle = "rgba(140, 220, 255, 0.55)";
        ctx.fillRect(gx, fp.y + 6, 6, 2);
      }
    }
  }

  // 炙热岩浆块 / 不稳星核块（可凝浆）——熔核星殿 + 星穹终焉塔（织梦者冰火星陨）共用
  function drawLavaBlocks() {
    for (const ch of lavaChunks) {
      if (ch.frozen) continue;
      if (ch.x + ch.w < camX - 60 || ch.x > camX + W + 60) continue;
      const glow = 0.75 + 0.25 * Math.sin(time * 8 + ch.x * 0.03);
      const star = !!ch.star;
      ctx.fillStyle = star ? "#251a46" : "#3a1e24";
      ctx.fillRect(ch.x, ch.y, ch.w, ch.h);
      ctx.fillStyle = star ? `rgba(170, 130, 255, ${glow})` : `rgba(255, 110, 26, ${glow})`;
      ctx.fillRect(ch.x + 3, ch.y + 3, ch.w - 6, ch.h - 6);
      ctx.fillStyle = star ? "#e2d4ff" : "#ffd24d";
      ctx.fillRect(ch.x + 10, ch.y + 8, 8, 6);
      if (Math.sin(time * 3 + ch.x * 0.02) > 0.45) {
        ctx.fillStyle = "#bfeaff";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚔凝浆!", ch.x + ch.w / 2, ch.y - 8);
      }
    }
  }

  function renderCitadelObjects() {
    // 岩浆柱 / 熔岩球（冰剑凝浆目标）
    for (const v of lavaVents) {
      if (v.x < camX - 80 || v.x > camX + W + 80) continue;
      if (v.frozen) continue; // 冻结后由 frozenPlats 绘制
      if (v.shape === "column") {
        const g = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
        g.addColorStop(0, "#ffd24d");
        g.addColorStop(0.35, "#ff7b1a");
        g.addColorStop(1, "#c22a08");
        ctx.fillStyle = g;
        ctx.fillRect(v.x, v.y + Math.sin(time * 6) * 3, v.w, v.h);
        ctx.fillStyle = "#fff078";
        for (let i = 0; i < 4; i++) {
          const fy = v.y + ((time * 120 + i * 37) % v.h);
          ctx.fillRect(v.x + 6 + Math.sin(time * 4 + i) * 6, fy, 5, 7);
        }
      } else {
        const pulse = 1 + Math.sin(time * 5 + v.x) * 0.08;
        const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(pulse, pulse);
        const g = ctx.createRadialGradient(0, 0, 3, 0, 0, v.w * 0.7);
        g.addColorStop(0, "#fff078");
        g.addColorStop(0.55, "#ff7b1a");
        g.addColorStop(1, "#c22a08");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, v.w * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // 凝浆提示
      if (Math.sin(time * 3 + v.x * 0.02) > 0.55) {
        ctx.fillStyle = "#bfeaff";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚔凝浆!", v.x + v.w / 2, v.y - 10);
      }
    }

    // 冰剑凝浆黑曜石冰台（最后 1 秒闪烁碎裂）
    drawFrozenPlatforms();

    // 火球发射口
    for (const t of turrets) {
      if (t.x < camX - 80 || t.x > camX + W + 80) continue;
      ctx.fillStyle = "#241428";
      ctx.fillRect(t.x - 22, t.y - 22, 44, 40);
      ctx.fillStyle = "#3c2444";
      ctx.fillRect(t.x - 16, t.y - 16, 32, 28);
      ctx.fillStyle = "#170b20";
      ctx.fillRect(t.x + (t.dir > 0 ? 14 : -26), t.y - 10, 12, 16);
      // 炮口红热
      ctx.fillStyle = "#ff7b1a";
      ctx.fillRect(t.x + (t.dir > 0 ? 16 : -24), t.y - 7, 8, 10);
      if (t.timer < 0.35) {
        ctx.fillStyle = "#ffd24d";
        ctx.fillRect(t.x + (t.dir > 0 ? 18 : -22), t.y - 4, 5, 5);
      }
    }

    // 晶石开关
    for (const sw of switches) {
      const cx = sw.x + sw.w / 2, cy = sw.y + sw.h / 2;
      const glow = sw.hit ? 0.25 : 0.5 + 0.5 * Math.sin(time * 6 + cx * 0.02);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4 + (sw.hit ? 0 : time * 0.8));
      ctx.fillStyle = sw.hit ? "#8fd8f5" : "#ffd24d";
      ctx.fillRect(-11, -11, 22, 22);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
      ctx.strokeStyle = sw.hit ? "rgba(143, 216, 245, 0.4)" : `rgba(255, 210, 77, ${glow})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(sw.x - 3, sw.y - 3, sw.w + 6, sw.h + 6);
      if (!sw.hit && Math.sin(time * 2.2 + cx * 0.01) > 0.4) {
        ctx.fillStyle = "#ffe866";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("弹反火球→晶石", cx, sw.y - 10);
      }
    }

    // 封锁门（能量栅栏）
    for (const g of gates) {
      if (g.open) continue;
      ctx.fillStyle = "rgba(255, 80, 20, 0.18)";
      ctx.fillRect(g.x - 4, g.y, g.w + 8, g.h);
      for (let gy = g.y; gy < g.y + g.h; gy += 18) {
        const on = Math.floor(time * 10 + gy * 0.05) % 2 === 0;
        ctx.fillStyle = on ? "#ff7b1a" : "#a83208";
        ctx.fillRect(g.x, gy, g.w, 10);
      }
      ctx.fillStyle = "#241428";
      ctx.fillRect(g.x - 6, g.y - 10, g.w + 12, 12);
      ctx.fillRect(g.x - 6, g.y + g.h, g.w + 12, 10);
    }

    // 灼烧地板
    for (const bp of burnPatches) {
      if (bp.life <= 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, bp.life * 1.4);
      ctx.fillStyle = "#ff5a1e";
      ctx.fillRect(bp.x, bp.y, bp.w, bp.h);
      ctx.fillStyle = "#ffd24d";
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(bp.x + 6 + i * (bp.w - 14) / 3, bp.y + 2 + Math.sin(time * 9 + i) * 2, 5, 4);
      }
      ctx.restore();
    }

    // 炙热岩浆块（可凝浆）
    drawLavaBlocks();

    // 熔潮奔逃追击墙
    if (surge && surge.active) {
      const sx = surge.x;
      const g = ctx.createLinearGradient(sx - 60, 0, sx + 30, 0);
      g.addColorStop(0, "rgba(255, 60, 10, 0)");
      g.addColorStop(0.75, "rgba(255, 90, 20, 0.85)");
      g.addColorStop(1, "#ffe28a");
      ctx.fillStyle = g;
      ctx.fillRect(sx - 60, 0, 90, H);
      // 潮头泡沫
      for (let i = 0; i < 10; i++) {
        const fy = ((time * 120 + i * 57) % H);
        ctx.fillStyle = i % 2 === 0 ? "#fff078" : "#ff9d2e";
        ctx.fillRect(sx + 14 + Math.sin(time * 4 + i) * 8, fy, 8, 12);
      }
    }
  }

  // ===================== 第四关星穹终焉塔机关渲染 =====================
  function renderSpireObjects() {
    // 隐藏星桥（未激活时淡影提示）
    for (const p of level.platforms) {
      if (!p.hidden) continue;
      if (starBridgeActive) {
        ctx.fillStyle = "#2b2352";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, "#7cf2ff");
        g.addColorStop(1, "rgba(124,242,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, 5);
      } else {
        ctx.fillStyle = "rgba(124, 242, 255, 0.12)";
        ctx.fillRect(p.x, p.y, p.w, p.h);
      }
    }

    // 冰剑凝浆冰台（织梦者冰火星陨凝浆后可踩）
    drawFrozenPlatforms();

    // 相位星砖：A 青 / B 金；切换前 0.6s 闪烁
    for (const pb of phaseBlocks) {
      if (pb.x + pb.w < camX - 40 || pb.x > camX + W + 40) continue;
      const colA = pb.group === "A";
      if (pb.active) {
        ctx.globalAlpha = pb.flicker ? 0.35 : 1;
        ctx.fillStyle = colA ? "#1c4f66" : "#5c4a14";
        ctx.fillRect(pb.x, pb.y, pb.w, pb.h);
        ctx.fillStyle = colA ? "#7cf2ff" : "#ffe866";
        ctx.fillRect(pb.x + 2, pb.y + 2, pb.w - 4, pb.h - 8);
        ctx.fillRect(pb.x + 2, pb.y, pb.w - 4, 3);
        for (let gx = pb.x + 6; gx < pb.x + pb.w - 4; gx += 12) {
          ctx.fillStyle = colA ? "rgba(124,242,255,0.5)" : "rgba(255,232,102,0.5)";
          ctx.fillRect(gx, pb.y + 7, 5, 2);
        }
        ctx.globalAlpha = 1;
      } else {
        // 幽灵态预告
        ctx.globalAlpha = pb.flicker ? 0.5 : 0.16;
        ctx.strokeStyle = colA ? "#7cf2ff" : "#ffe866";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(pb.x, pb.y, pb.w, pb.h);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }

    // 星能中继晶石（星链弹反阵）
    for (const r of starRelays) {
      if (r.x + r.w < camX - 60 || r.x > camX + W + 60) continue;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const flash = r.flash > 0;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(time * 1.6) * 0.12);
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, flash ? 34 : 26);
      g.addColorStop(0, flash ? "#ffffff" : "#7cf2ff");
      g.addColorStop(0.6, flash ? "#7cf2ff" : "#2b6f8f");
      g.addColorStop(1, "rgba(124,242,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, flash ? 34 : 26, 0, Math.PI * 2);
      ctx.fill();
      // 六棱晶石
      ctx.fillStyle = flash ? "#eafcff" : "#3b8fb0";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#b9f6ff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      if (!flash && Math.sin(time * 3 + r.x) > 0.35) {
        ctx.fillStyle = "#b9f6ff";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("弹反星弹穿心!", cx, r.y - 12);
      }
    }

    // 虚空激光
    for (const l of voidLasers) {
      const isV = l.axis === "v";
      const beam = isV
        ? { x: l.x - 12, y: l.y, w: 24, h: l.len }
        : { x: l.x, y: l.y - 12, w: l.len, h: 24 };
      if (l.state === "warn") {
        ctx.fillStyle = "rgba(255, 60, 80, " + (0.3 + 0.25 * Math.sin(time * 22)) + ")";
        if (isV) ctx.fillRect(l.x - 2, l.y, 4, l.len);
        else ctx.fillRect(l.x, l.y - 2, l.len, 4);
      } else if (l.state === "burn") {
        const g = isV
          ? ctx.createLinearGradient(0, l.y, 0, l.y + l.len)
          : ctx.createLinearGradient(l.x, 0, l.x + l.len, 0);
        g.addColorStop(0, "rgba(192,124,255,0)");
        g.addColorStop(0.5, "#e2b8ff");
        g.addColorStop(1, "rgba(192,124,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(beam.x, beam.y, beam.w, beam.h);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        if (isV) ctx.fillRect(l.x - 3, l.y, 6, l.len);
        else ctx.fillRect(l.x, l.y - 3, l.len, 6);
      }
    }

    // 终焉竞技场底部星光反弹网（世界坐标里按可见范围铺满：宽屏时竞技场居中，两侧也要画到）
    if (level.starNet) {
      const netX0 = camX - 48, netW = W + 96;
      const g = ctx.createLinearGradient(0, 496, 0, 540);
      g.addColorStop(0, "rgba(124,242,255,0.15)");
      g.addColorStop(1, "rgba(124,242,255,0.6)");
      ctx.fillStyle = g;
      ctx.fillRect(netX0, 502, netW, 38);
      ctx.strokeStyle = "#7cf2ff";
      ctx.lineWidth = 2;
      for (let nx = netX0; nx < netX0 + netW; nx += 44) {
        ctx.beginPath();
        ctx.moveTo(nx, 540);
        ctx.lineTo(nx + 44, 502);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(234,252,255,0.9)";
      ctx.fillRect(netX0, 502, netW, 3);
    }

    // 冰火星陨 / 不稳星核块（织梦者二阶段「冰火星陨」与三阶段坠落物，可挥剑凝浆成星台）
    drawLavaBlocks();
  }

  // ===================== 三人合体必杀 Cut-in & 羁绊槽 HUD =====================
  function renderTrioCutin() {
    if (!companions.length) return;

    // 羁绊槽（Boss 战左下角；触屏设备上移一点，避开左下 ◀▶ 虚拟按键）
    const gx = 16, gy = isTouchDevice ? H - 112 : H - 74, gw = 214, gh = 15;
    ctx.fillStyle = "rgba(12, 16, 36, 0.82)";
    ctx.fillRect(gx, gy, gw, gh);
    const ratio = trioUlt.active ? 1 : trioUlt.charge / 100;
    const gFill = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    gFill.addColorStop(0, "#ffd24d");
    gFill.addColorStop(1, trioUlt.charge >= 100 || trioUlt.active ? "#ff5924" : "#9d7bff");
    ctx.fillStyle = gFill;
    ctx.fillRect(gx + 2, gy + 2, (gw - 4) * ratio, gh - 4);
    ctx.strokeStyle = trioUlt.charge >= 100 ? "#ffe866" : "#8ea4d2";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx, gy, gw, gh);
    ctx.fillStyle = "#fff";
    ctx.font = "900 10px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(trioUlt.active ? "★ 合体必杀发动中!" : trioUlt.charge >= 100 ? "★ 羁绊蓄满! 合体必杀就绪!" : `羁绊槽 ${Math.floor(trioUlt.charge)}%`, gx + 5, gy + 11);

    // Cut-in 特写立绘
    if (!trioUlt.active) return;
    const t = trioUlt.timer;
    const quad = !!trioUlt.quad && !!striker; // 四人版：星萌射手加入
    const totalDur = quad ? 4.0 : 3.2;
    ctx.save();
    // 底部斜切色带
    ctx.fillStyle = "rgba(10, 8, 28, 0.55)";
    ctx.fillRect(0, H * 0.28, W, H * 0.44);

    // 四色灯带（四人版专属：冰蓝 / 暖金 / 青紫 / 向阳黄，自上而下扫过）
    if (quad) {
      const cols = ["#7cf2ff", "#ffd24d", "#c07cff", "#ffe066"];
      const beamT = Math.min(1, t / 0.5);
      for (let i = 0; i < 4; i++) {
        ctx.globalAlpha = 0.28 * beamT;
        ctx.fillStyle = cols[i];
        ctx.fillRect(W * (0.12 + i * 0.2) - 6, H * 0.28, 12, H * 0.44);
      }
    }

    const slideIn = Math.min(1, t / 0.55);
    const ease = 1 - Math.pow(1 - slideIn, 3);
    const gxPos = -180 + ease * (W * (quad ? 0.2 : 0.26) + 180);
    const mxPos = W + 180 - ease * (W * (quad ? 0.2 : 0.26) + 180);
    const fade = t > totalDur ? Math.max(0, 1 - (t - totalDur) / 0.5) : 1;
    ctx.globalAlpha = fade;

    // 四人版：射手立绘从下方跃入画面正中（盾卫/魔导分列两侧更靠外）
    let sxPos = W / 2, syPos = H / 2 - 6;
    if (quad) {
      const sEase = 1 - Math.pow(1 - Math.min(1, t / 0.7), 3);
      sxPos = W / 2;
      syPos = H / 2 - 6 + (1 - sEase) * (H * 0.5);
      if (striker.portraitImage && striker.portraitImage.complete && striker.portraitImage.naturalWidth > 0) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const ph = 172, pw = ph;
        ctx.drawImage(striker.portraitImage, sxPos - pw / 2, syPos - ph + 6, pw, ph);
        ctx.restore();
      } else {
        // 立绘未就绪时降级为星形徽记，避免空白
        ctx.fillStyle = "#ffe066";
        ctx.beginPath();
        ctx.arc(sxPos, syPos - 30, 34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    SpriteBankSafePortrait("guardian", gxPos, H / 2 - 6, quad ? 132 : 150);
    SpriteBankSafePortrait("mage", mxPos, H / 2 - 6, quad ? 132 : 150);

    // 名牌 + Cut-in 台词
    ctx.globalAlpha = fade;
    ctx.font = "900 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd24d";
    ctx.fillText("星辉盾卫", gxPos, H / 2 + 92);
    ctx.fillStyle = "#9d7bff";
    ctx.fillText("星织魔导师", mxPos, H / 2 + 92);
    if (quad) {
      ctx.fillStyle = "#ffe066";
      ctx.fillText("星萌射手（好朋友）", sxPos, H / 2 + 92);
    }
    if (t < (quad ? 2.9 : 2.2)) {
      ctx.font = "900 17px sans-serif";
      let line;
      if (quad) {
        // 四人阶段台词：盾卫 → 魔导 → 射手专属 → 主角
        line = t < 0.8
          ? { txt: "「交给我挡住！」", col: "#ffd24d", x: gxPos }
          : t < 1.5
            ? { txt: "「星光满载！」", col: "#c07cff", x: mxPos }
            : t < 2.2
              ? { txt: "「好朋友来助攻！超级星光球！」", col: "#ffe066", x: sxPos }
              : { txt: "「一起回家！」", col: "#7cf2ff", x: W / 2 };
      } else {
        line = t < 0.8
          ? { txt: "「交给我挡住！」", col: "#ffd24d", x: gxPos }
          : t < 1.5
            ? { txt: "「星光满载！」", col: "#c07cff", x: mxPos }
            : { txt: "「一起回家！」", col: "#7cf2ff", x: W / 2 };
      }
      ctx.fillStyle = "rgba(20, 14, 40, 0.75)";
      const tw = ctx.measureText(line.txt).width + 26;
      ctx.fillRect(line.x - tw / 2, H / 2 + 100, tw, 30);
      ctx.fillStyle = line.col;
      ctx.fillText(line.txt, line.x, H / 2 + 121);
    }

    // 中央必杀名横幅（四人版升级为大满贯）
    const bannerW = quad ? 500 : 430;
    const bannerScale = 0.7 + Math.min(1, t / 0.4) * 0.3;
    ctx.save();
    ctx.translate(W / 2, H / 2 + 8);
    ctx.scale(bannerScale, bannerScale);
    ctx.fillStyle = quad ? "rgba(255, 224, 102, 0.94)" : "rgba(255, 214, 92, 0.92)";
    ctx.fillRect(-bannerW / 2, -34, bannerW, 52);
    ctx.strokeStyle = quad ? "#fff6c8" : "#fff2a8";
    ctx.lineWidth = 3;
    ctx.strokeRect(-bannerW / 2, -34, bannerW, 52);
    ctx.fillStyle = "#2b1006";
    ctx.font = `900 ${quad ? 23 : 26}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(quad ? "星穹齐心 · 极光流星大满贯" : "星穹同心 · 极光破晓斩", 0, 2);
    ctx.restore();

    // 斩击瞬间的极光横扫光效（四人版追加暖黄流星条）
    if (t >= 2.5 && t < 2.5 + 0.45) {
      const k = (t - 2.5) / 0.45;
      ctx.fillStyle = `rgba(255, 246, 216, ${Math.sin(k * Math.PI) * 0.75})`;
      ctx.fillRect(0, H / 2 - 42 + k * 12, W, 26);
    }
    ctx.restore();

    // 局部工具：安全绘制伙伴立绘（SpriteBank 缺方法时降级为空，避免整段崩）
    function SpriteBankSafePortrait(id, x, y, size) {
      if (SpriteBank && typeof SpriteBank.drawCompanionPortrait === "function") {
        SpriteBank.drawCompanionPortrait(ctx, id, x, y, size);
      }
    }
  }

  function renderHUD() {
    // === Top-left Hero Panel (matching Demo Screenshots!) ===
    // Portrait frame
    ctx.fillStyle = "#181e38";
    ctx.fillRect(14, 12, 54, 54);
    ctx.strokeStyle = "#8ea4d2";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 12, 54, 54);
    if (SpriteBank.hero.portrait) {
      ctx.drawImage(SpriteBank.hero.portrait, 16, 14, 50, 50);
    }

    // HP Bar
    const hpX = 76, hpY = 16, hpW = 168, hpH = 16;
    ctx.fillStyle = "#14182b";
    ctx.fillRect(hpX, hpY, hpW, hpH);
    ctx.fillStyle = "#e83546";
    ctx.fillRect(hpX + 2, hpY + 2, (hpW - 4) * (hero.hp / hero.maxHp), hpH - 4);
    ctx.fillStyle = "#ff7885";
    ctx.fillRect(hpX + 2, hpY + 2, (hpW - 4) * (hero.hp / hero.maxHp), 4);
    ctx.strokeStyle = "#8ea4d2";
    ctx.lineWidth = 2;
    ctx.strokeRect(hpX, hpY, hpW, hpH);

    // MP / Skill Bar
    const mpY = 36, mpW = 148, mpH = 10;
    ctx.fillStyle = "#14182b";
    ctx.fillRect(hpX, mpY, mpW, mpH);
    const mpFull = hero.mp >= hero.maxMp;
    ctx.fillStyle = mpFull ? (Math.sin(time * 12) > 0 ? "#8cf6ff" : "#35b8ff") : "#2fa4f2";
    ctx.fillRect(hpX + 2, mpY + 2, (mpW - 4) * (hero.mp / hero.maxMp), mpH - 4);
    ctx.strokeStyle = mpFull ? "#bdfaff" : "#6f85b8";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hpX, mpY, mpW, mpH);
    if (mpFull) {
      ctx.fillStyle = "#9cf6ff";
      ctx.font = "900 11px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(isTouchDevice ? "★ 点大招!" : "★ L放大招!", hpX + mpW + 6, mpY + 9);
    }

    // Coins & Blue Gems counter
    ctx.font = "900 14px monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd43b";
    ctx.fillText(`● ${stats.coins}`, hpX, 64);
    ctx.fillStyle = "#5ce1ff";
    ctx.fillText(`◆ ${stats.gems}/3`, hpX + 76, 64);

    // Active Ice Blade Power-up Timer Bar
    if (hero.iceBuff > 0) {
      ctx.fillStyle = "rgba(12, 26, 52, 0.85)";
      ctx.fillRect(14, 74, 210, 18);
      ctx.fillStyle = "#3dd8ff";
      ctx.fillRect(16, 76, 206 * (hero.iceBuff / 12), 14);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`❄ 极寒剑气强化 ${hero.iceBuff.toFixed(1)}s`, 119, 87);
    }

    // Combo Badge (top-right, left of tool buttons)
    if (stats.combo >= 2) {
      ctx.fillStyle = "#ffe866";
      ctx.font = "900 20px sans-serif";
      ctx.textAlign = "right";
      ctx.strokeStyle = "#2b1006";
      ctx.lineWidth = 4;
      const cText = `COMBO x${stats.combo}!`;
      ctx.strokeText(cText, W - 180, 34);
      ctx.fillText(cText, W - 180, 34);
    }

    // Stage Progress mini-bar (top center, any stage with portal)
    if (level.portal) {
      const prog = clamp(hero.x / (level.width - 140), 0, 1);
      const px = W / 2 - 90, py = 16, pw = 180;
      ctx.fillStyle = "rgba(12, 16, 36, 0.72)";
      ctx.fillRect(px, py, pw, 10);
      ctx.fillStyle = "#5ee7ff";
      ctx.fillRect(px + 2, py + 2, (pw - 4) * prog, 6);
      ctx.strokeStyle = "#7a90c2";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, pw, 10);
      ctx.fillStyle = "#dbeaff";
      ctx.font = "700 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${level.name} (${Math.round(prog * 100)}%)`, W / 2, py + 24);
    }

    // Boss HP Bar at Bottom Center (matching Demo Screenshot 1!)
    if (boss && boss.state !== "defeated") {
      const bw = 460, bh = 18;
      const bx = W / 2 - bw / 2, by = H - 36;
      ctx.fillStyle = "#fff";
      ctx.font = "900 16px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#1c0b12";
      ctx.lineWidth = 4;
      const title = boss.phase === 2 ? `${boss.name}【狂暴】` : boss.name;
      ctx.strokeText(title, W / 2, by - 8);
      ctx.fillText(title, W / 2, by - 8);

      ctx.fillStyle = "#1a0e18";
      ctx.fillRect(bx, by, bw, bh);
      // Trailing orange bar
      ctx.fillStyle = "#ffaa33";
      ctx.fillRect(bx + 3, by + 3, (bw - 6) * (boss.displayHp / boss.maxHp), bh - 6);
      // Current red HP bar
      ctx.fillStyle = boss.phase === 2 ? "#ff3b1f" : "#d92332";
      ctx.fillRect(bx + 3, by + 3, (bw - 6) * (boss.hp / boss.maxHp), bh - 6);
      ctx.strokeStyle = "#919bb8";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, by, bw, bh);
    }

    // Stage Banner Toast
    if (bannerTimer > 0) {
      const a = clamp(bannerTimer, 0, 0.6) / 0.6;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(10, 14, 34, 0.82)";
      ctx.fillRect(W / 2 - 260, 88, 520, 64);
      ctx.strokeStyle = "#ffe066";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 260, 88, 520, 64);
      ctx.fillStyle = "#ffe866";
      ctx.font = "900 22px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(bannerText, W / 2, 116);
      ctx.fillStyle = "#d9ecff";
      ctx.font = "700 13px sans-serif";
      ctx.fillText(bannerSub, W / 2, 140);
      ctx.restore();
    }

    // 爸爸守护·满屏爱心特效
    if (godHearts.length) {
      ctx.save();
      for (const h of godHearts) {
        ctx.globalAlpha = clamp(h.life / 1.2, 0, 1);
        ctx.fillStyle = h.color;
        drawHeart(ctx, h.x, h.y, h.size * (0.85 + Math.sin(h.life * 5 + h.phase) * 0.15));
      }
      ctx.restore();
    }
    // 无敌模式常驻角标
    if (godMode) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 77, 109, 0.88)";
      ctx.fillRect(14, 72, 196, 22);
      ctx.strokeStyle = "#ffe066";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(14, 72, 196, 22);
      ctx.fillStyle = "#fff";
      ctx.font = "900 13px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("♥ 爸爸守护 · 攻击 1000%", 22, 87);
      ctx.restore();
    }
  }

  // ===================== INPUT & UI WIRING =====================
  // 失焦 / 切后台：清空按键与触控按下态，避免松手收不到 keyup / touchend 导致角色「卡键自走」
  function releaseAllInputs() {
    keys.left = keys.right = keys.jump = keys.attack = keys.skill = keys.boost = false;
    justPressed.jump = justPressed.attack = justPressed.skill = false;
    justPressed.assistQ = justPressed.assistE = justPressed.trioR = false;
    document.querySelectorAll(".touch-btn.pressed").forEach((b) => b.classList.remove("pressed"));
  }
  window.addEventListener("blur", releaseAllInputs);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseAllInputs();
    else if (RetroAudio.ctx && RetroAudio.ctx.state !== "running") RetroAudio.unlock(); // 回到前台尝试恢复被 iOS 打断的音频
  });

  // 任意真实点按都尝试解锁/恢复音频：覆盖 iOS 音频被来电、Siri、切后台打断（state = interrupted）后任意按钮都能恢复
  document.addEventListener("pointerdown", () => RetroAudio.unlock(), { passive: true });

  // iOS Safari 专属手势拦截：双指捏合缩放 / 长按菜单（user-scalable=no 在 iOS 10+ 会被忽略，靠 touch-action + gesture 事件兜底）
  ["gesturestart", "gesturechange", "gestureend"].forEach((evt) => {
    document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });
  document.addEventListener("contextmenu", (e) => {
    if (e.target && e.target.closest && e.target.closest("#screen-frame")) e.preventDefault();
  });

  // 触屏设备：标题页操作提示换成触控说明（键盘提示在平板上没意义）
  if (isTouchDevice) {
    const hintEl = document.querySelector(".controls-hint");
    if (hintEl) {
      hintEl.innerHTML = "<span>移动: 左下 ◀ ▶</span><span>跳跃: 右下 ▲跳跃（可二段跳）</span><span>挥剑/弹反: ⚔挥剑</span><span>大招: ★大招</span><span>第 4/5 关：Q盾援 · E魔援 · R合体</span>";
    }
  }

  // 宽屏适配：屏幕比 16:9 更宽（如 19.5:9 手机横屏）时，把逻辑视口 W 横向加宽并重设画布分辨率，
  // 画面等比铺满整屏（不留黑边、不拉伸）；竖屏 / 16:9 / 更窄的屏幕保持 960。
  function resizeStageToViewport() {
    const fr = document.getElementById("screen-frame");
    if (!fr) return;
    const r = fr.getBoundingClientRect();
    if (r.height <= 0 || r.width <= 0) return;
    const aspect = r.width / r.height;
    const targetW = aspect > 16 / 9 ? clamp(Math.round(H * aspect), 960, 1600) : 960;
    if (targetW === W && canvas.width === W && canvas.height === H) return;
    W = targetW;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false; // 重设画布尺寸会重置 2D 上下文状态，需重新关闭平滑
  }

  // 竖屏触屏（手机 / iPad 竖持）：不强制横屏 —— 画面 16:9 置顶、操作按钮放下方操作台（CSS body.portrait-deck）；
  // 仅非触屏过窄/过矮窗口、或触屏横屏极端矮屏时，才盖「请横屏」遮罩并自动暂停
  function syncViewportGate() {
    const fr = document.getElementById("screen-frame");
    const gate = document.getElementById("rotate-gate");
    if (!fr || !gate) return;
    resizeStageToViewport();
    const r = fr.getBoundingClientRect();
    const portraitDeck = isTouchDevice && r.height > r.width;
    document.body.classList.toggle("portrait-deck", portraitDeck);
    const tooSmall = !portraitDeck && (r.height < 320 || r.width < 440);
    // 矮屏（横屏小手机 / 桌面矮窗口）：压缩标题、暂停、结算弹窗，保证按钮都在屏内可点
    document.body.classList.toggle("short-frame", r.height < 400 && !portraitDeck);
    if (portraitDeck) return; // 竖屏操作台模式不需要横屏遮罩，也不自动暂停
    const wasOn = document.body.classList.contains("rotate-gate-on");
    if (wasOn === tooSmall) return;
    document.body.classList.toggle("rotate-gate-on", tooSmall);
    if (tooSmall && scene === "playing") togglePause();
  }
  window.addEventListener("resize", syncViewportGate);
  window.addEventListener("orientationchange", () => {
    syncViewportGate();
    setTimeout(syncViewportGate, 150);
    setTimeout(syncViewportGate, 450);
  });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", syncViewportGate);

  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) {
      e.preventDefault();
    }
    RetroAudio.unlock();

    if (scene === "cutscene" && (code === "Space" || code === "Enter")) {
      showTitle();
      return;
    }
    if (scene === "title" && (code === "Enter" || code === "Space")) {
      startLevel(1, false);
      return;
    }
    // 番外剧情对话条：对话期间吞掉玩法按键，空格 / 回车 / F 推进
    if (storyDialog && storyDialog.active && scene === "playing") {
      if (code === "Space" || code === "Enter" || code === "KeyF") {
        e.preventDefault();
        storyDialog.next();
      }
      return;
    }
    if (code === "KeyP" || code === "Escape") {
      if (scene === "playing" || scene === "paused") togglePause();
      return;
    }
    if (code === "KeyH") {
      if (btnPad && !btnPad.classList.contains("hidden")) btnPad.click();
      return;
    }
    if (code === "KeyM") {
      const m = RetroAudio.toggleMute();
      btnMute.textContent = m ? "🔇" : "🔊";
      return;
    }
    if (code === "KeyT") {
      toggleStrikerAssist();
      return;
    }

    if (code === "ArrowLeft" || code === "KeyA") keys.left = true;
    if (code === "ArrowRight" || code === "KeyD") keys.right = true;
    if (code === "ShiftLeft" || code === "ShiftRight") keys.boost = true;
    if (code === "Space" || code === "KeyW" || code === "ArrowUp" || code === "KeyK") {
      if (!keys.jump) justPressed.jump = true;
      keys.jump = true;
    }
    if (code === "KeyJ" || code === "KeyZ") {
      if (!keys.attack) justPressed.attack = true;
      keys.attack = true;
    }
    if (code === "KeyL" || code === "KeyX") {
      if (!keys.skill) justPressed.skill = true;
      keys.skill = true;
    }
    // 星光伙伴援护 & 合体必杀
    if (code === "KeyQ") justPressed.assistQ = true;
    if (code === "KeyE") justPressed.assistE = true;
    if (code === "KeyR") justPressed.trioR = true;
    // 番外好友：星萌射手（F 键呼叫射门 / 加油）
    if (code === "KeyF" && striker) justPressed.strikerF = true;
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "ArrowLeft" || code === "KeyA") keys.left = false;
    if (code === "ArrowRight" || code === "KeyD") keys.right = false;
    if (code === "ShiftLeft" || code === "ShiftRight") keys.boost = false;
    if (code === "Space" || code === "KeyW" || code === "ArrowUp" || code === "KeyK") keys.jump = false;
    if (code === "KeyJ" || code === "KeyZ") keys.attack = false;
    if (code === "KeyL" || code === "KeyX") keys.skill = false;
  });

  // Touch Controls Binding
  document.querySelectorAll(".touch-btn").forEach((btn) => {
    const k = btn.dataset.key;
    const press = (ev) => {
      ev.preventDefault();
      RetroAudio.unlock();
      btn.classList.add("pressed");
      // Q/E/R 援护与合体必杀是单发指令，每次点按都触发（⚽ 射门同）
      if (k === "assistQ" || k === "assistE" || k === "trioR" || k === "strikerF") justPressed[k] = true;
      else if (!keys[k] && (k === "jump" || k === "attack" || k === "skill")) justPressed[k] = true;
      keys[k] = true;
    };
    const release = (ev) => {
      ev.preventDefault();
      btn.classList.remove("pressed");
      keys[k] = false;
    };
    btn.addEventListener("touchstart", press, { passive: false });
    btn.addEventListener("touchend", release, { passive: false });
    btn.addEventListener("touchcancel", release, { passive: false });
    btn.addEventListener("mousedown", press);
    btn.addEventListener("mouseup", release);
    btn.addEventListener("mouseleave", release);
  });

  // ===== 爸爸守护·无敌模式彩蛋：连点左上角头像 5 次开关（方便测试）=====
  function drawHeart(c, x, y, s) {
    const w = s, hgt = s * 0.92;
    c.beginPath();
    c.moveTo(x, y + hgt * 0.35);
    c.bezierCurveTo(x, y - hgt * 0.18, x - w * 0.52, y - hgt * 0.22, x - w * 0.52, y + hgt * 0.12);
    c.bezierCurveTo(x - w * 0.52, y + hgt * 0.48, x - w * 0.12, y + hgt * 0.62, x, y + hgt);
    c.bezierCurveTo(x + w * 0.12, y + hgt * 0.62, x + w * 0.52, y + hgt * 0.48, x + w * 0.52, y + hgt * 0.12);
    c.bezierCurveTo(x + w * 0.52, y - hgt * 0.22, x, y - hgt * 0.18, x, y + hgt * 0.35);
    c.closePath();
    c.fill();
  }

  const gcEl = document.getElementById("gameCanvas");
  let portraitClicks = 0;
  let portraitClickTime = 0;
  gcEl.addEventListener("click", (e) => {
    // 番外剧情对话条：点击画面任意处推进（先于其他点击逻辑）
    if (storyDialog && storyDialog.active && scene === "playing") {
      storyDialog.next();
      return;
    }
    // 画布按 object-fit: contain 全屏显示（16:9 居中，超宽屏左右 / 超高屏上下留边），先把点击点换算回 960x540 逻辑坐标
    const r = gcEl.getBoundingClientRect();
    const scale = Math.min(r.width / W, r.height / H);
    const offX = r.left + (r.width - W * scale) / 2;
    const offY = r.top + (r.height - H * scale) / 2;
    const cx = (e.clientX - offX) / scale;
    const cy = (e.clientY - offY) / scale;
    if (cx < 8 || cx > 78 || cy < 6 || cy > 78) return; // 头像区 (16,14,50,50) 留余量
    const now = performance.now();
    if (now - portraitClickTime > 3000) portraitClicks = 0;
    portraitClickTime = now;
    portraitClicks++;
    if (portraitClicks >= 5) {
      portraitClicks = 0;
      toggleGodMode();
    }
  });

  function toggleGodMode() {
    godMode = !godMode;
      // 跳关快捷入口：爸爸守护开启 或 已全作通关（存档持久化）时显示
      applySaveUI();
    if (godMode) {
      if (hero) {
        hero.hp = hero.maxHp;
        hero.invuln = 0;
        spawnParticles(hero.x + hero.w / 2, hero.y + hero.h / 2, "#ff7bb0", 30, 240);
      }
      bannerText = "爸爸守护";
      bannerSub = "无敌模式 + 攻击力 1000% 已开启，安心测试！再点 5 次头像可关闭";
      bannerTimer = 3.4;
      RetroAudio.unlock();
      RetroAudio.playSFX("powerup");
      godHearts.length = 0;
      const colors = ["#ff4d6d", "#ff5c8a", "#ff86b3", "#ffc2d6", "#ff2e63"];
      for (let i = 0; i < 52; i++) {
        godHearts.push({
          x: 40 + Math.random() * (W - 80),
          y: 40 + Math.random() * (H - 80),
          size: 14 + Math.random() * 30,
          phase: Math.random() * Math.PI * 2,
          speed: 30 + Math.random() * 90,
          sway: 14 + Math.random() * 40,
          life: 2.2 + Math.random() * 1.6,
          color: colors[(Math.random() * colors.length) | 0],
        });
      }
    } else {
      bannerText = "爸爸守护已关闭";
      bannerSub = "无敌模式结束";
      bannerTimer = 2.2;
      RetroAudio.playSFX("hurt");
    }
  }

  // Top utility buttons
  // 🎮 隐藏/显示触控按键（触屏设备才显示；状态记到 localStorage，下次打开保持）
  const btnPad = document.getElementById("btn-pad");
  if (btnPad) {
    if (!isTouchDevice) btnPad.classList.add("hidden");
    let padHidden = false;
    try { padHidden = localStorage.getItem("eightbit_pad_hidden") === "1"; } catch (e) {}
    const applyPadVisibility = () => {
      document.body.classList.toggle("pad-hidden", padHidden);
      btnPad.classList.toggle("active", !padHidden);
      if (padHidden) releaseAllInputs();
    };
    applyPadVisibility();
    btnPad.onclick = () => {
      padHidden = !padHidden;
      applyPadVisibility();
      try { localStorage.setItem("eightbit_pad_hidden", padHidden ? "1" : "0"); } catch (e) {}
    };
  }
  btnBoost.onclick = () => {
    boostToggle = !boostToggle;
    btnBoost.classList.toggle("active", boostToggle);
  };
  btnCrt.onclick = () => {
    const on = elCrt.classList.toggle("crt-on");
    btnCrt.classList.toggle("active", on);
  };
  btnMute.onclick = () => {
    const m = RetroAudio.toggleMute();
    btnMute.textContent = m ? "🔇" : "🔊";
  };
  btnPause.onclick = () => {
    if (scene === "playing" || scene === "paused") togglePause();
  };
  btnSkipCutscene.onclick = () => { RetroAudio.unlock(); showTitle(); };

  // Menu buttons
  document.getElementById("btn-start-l1").onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(1, false); };
  document.getElementById("btn-start-boss").onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(2, false); };
  document.getElementById("btn-start-l2").onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(3, false); };
  document.getElementById("btn-start-l3").onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(5, false); };
  const btnStartL4 = document.getElementById("btn-start-l4");
  if (btnStartL4) btnStartL4.onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(7, false); };
  const btnStartL5 = document.getElementById("btn-start-l5");
  if (btnStartL5) btnStartL5.onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(9, false); };
  const btnStartBoss5 = document.getElementById("btn-start-boss5");
  if (btnStartBoss5) btnStartBoss5.onclick = () => { RetroAudio.unlock(); bossRush = false; startLevel(10, false); };
  const btnBossRush = document.getElementById("btn-boss-rush");
  if (btnBossRush) btnBossRush.onclick = () => { RetroAudio.unlock(); bossRush = true; startLevel(2, true); };
  // 番外好友章入口（全作通关后可见）：直通第 11 关《向阳星草坪》
  const startSP = () => {
    if (!save.clearedAll && !save.strikerUnlocked) return; // 未通关主线的兜底拦截
    RetroAudio.unlock(); bossRush = false; startLevel(11, false);
  };
  const btnStartL11 = document.getElementById("btn-start-l11");
  if (btnStartL11) btnStartL11.onclick = startSP;
  const btnSpLevel = document.getElementById("btn-sp-level");
  if (btnSpLevel) btnSpLevel.onclick = startSP;
  document.getElementById("btn-resume").onclick = () => togglePause();
  document.getElementById("btn-restart-stage").onclick = () => startLevel(level ? level.id : 1, false);
  if (btnToggleStriker) btnToggleStriker.onclick = toggleStrikerAssist;
  document.getElementById("btn-goto-boss").onclick = () => {
    // 普通关→对应首领关；已在首领关则重开当前首领（之前 id 4/6/8/10 会误跳回熔岩巨怪）
    const bossOf = { 1: 2, 2: 2, 3: 4, 4: 4, 5: 6, 6: 6, 7: 8, 8: 8, 9: 10, 10: 10 };
    const id = level ? level.id : 1;
    startLevel(bossOf[id] || 2, true);
  };
  document.getElementById("btn-back-title").onclick = () => showTitle();
  document.getElementById("btn-victory-title").onclick = () => showTitle();

  // OPT-10：调试钩子仅在 ?debug=1 / localhost 下暴露，线上正式链接默认关闭
  if (DEBUG_MODE) {
  window.__gameDebug = () => ({
    scene, godMode,
    level: level ? { id: level.id, theme: level.theme } : null,
    hero: hero ? { x: Math.round(hero.x), y: Math.round(hero.y), hp: hero.hp, dir: hero.dir } : null,
    boss: boss ? { kind: boss.kind, x: Math.round(boss.x), y: Math.round(boss.y), hp: boss.hp, state: boss.state, phase: boss.phase, shieldLayer: boss.shieldLayer, countdownT: +(boss.countdownT || 0).toFixed(2) } : null,
    companions: companions.map((c) => ({ id: c.id, x: Math.round(c.x), y: Math.round(c.y), state: c.state, assistCd: +(c.assistCd || 0).toFixed(1) })),
    chunks: lavaChunks.length,
    frozenPlats: frozenPlats.length,
    dashers: boss && boss.dashers ? boss.dashers.length : 0,
    rainCols: boss && boss.rainCols ? boss.rainCols.length : 0,
    gateOn: document.body.classList.contains("rotate-gate-on"),
    portraitDeck: document.body.classList.contains("portrait-deck"),
    banner: { text: bannerText, sub: bannerSub, timer: +bannerTimer.toFixed(2) },
    view: { w: W, h: H, camX: Math.round(camX) },
    canvasPx: { w: canvas.width, h: canvas.height },
    trio: { charge: Math.round(trioUlt.charge), active: trioUlt.active, timer: +trioUlt.timer.toFixed(2), quad: !!trioUlt.quad },
    striker: striker ? { x: Math.round(striker.x), y: Math.round(striker.y), state: striker.state, balls: striker.balls.length, ballVx: striker.balls.map((b) => Math.round(b.vx)), kickCd: +(striker.kickCooldown || 0).toFixed(2) } : null,
    story: storyDialog ? { active: storyDialog.active, index: storyDialog.index, total: storyDialog.lines.length } : null,
    sp: { bossSpawned: spBossSpawned, sunlight: +spSunlight.toFixed(2), boost: +strikerBoost.ratio.toFixed(2) },
    save: { ...save },
    stats: { ...stats }
  });
  window.__forceTrio = () => { if (companions.length) trioUlt.charge = 100; }; // headless 自测：直接蓄满羁绊槽
  window.__setBossHp = (n) => { if (boss) boss.hp = n; }; // headless 自测：直接设定 Boss 血量
  window.__setHeroPos = (x, y) => { if (hero) { hero.x = x; hero.y = y; hero.vx = 0; hero.vy = 0; } }; // headless 自测：瞬移主角（测传送门流程）
  window.__cutsceneSubLayout = () => layoutCutsceneSubtitle(ctx, W, H, (canvas.clientWidth > 0 ? canvas.clientWidth : W) / W); // headless 自测：过场字幕自适应排版结果
  window.__startLevel = (n) => { startLevel(n, false); }; // headless 自测：直达任意关（含番外 11）
  window.__storyNext = () => { if (storyDialog && storyDialog.active) storyDialog.next(); }; // headless 自测：推进剧情对话
  window.__strikerAssist = () => { if (striker) justPressed.strikerF = true; }; // headless 自测：呼叫好友助战
  window.__spawnSPBoss = () => { if (level && level.spBoss && !boss) hero.x = level.spBoss.triggerX + 10; }; // headless 自测：瞬移触发果冻王
  } // END OPT-10

  // 竖屏操作台：标题 / 暂停 / 结算弹窗打开时隐藏操作台工具栏，避免压住标题 Logo 与对话框（iPad 竖屏实测会重叠）
  const modalOverlays = [titleOverlay, pauseOverlay, victoryOverlay];
  const syncOverlayOpen = () => {
    document.body.classList.toggle("overlay-open", modalOverlays.some((o) => !o.classList.contains("hidden")));
  };
  const overlayObserver = new MutationObserver(syncOverlayOpen);
  modalOverlays.forEach((o) => overlayObserver.observe(o, { attributes: true, attributeFilter: ["class"] }));
  syncOverlayOpen();

  // ===== OPT-04：重置存档（二级确认，防误触）=====
  const btnResetSave = document.getElementById("btn-reset-save");
  if (btnResetSave) {
    let resetArmed = false;
    let resetTimer = 0;
    btnResetSave.onclick = () => {
      if (!resetArmed) {
        resetArmed = true;
        btnResetSave.textContent = "确认清空存档？再点一次";
        btnResetSave.classList.add("danger");
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          resetArmed = false;
          btnResetSave.textContent = "重置存档";
          btnResetSave.classList.remove("danger");
        }, 3000);
        return;
      }
      resetArmed = false;
      clearTimeout(resetTimer);
      save = { unlockedStage: 1, clearedAll: false, bestRanks: {}, strikerUnlocked: false, strikerAssist: true };
      persistSave();
      if (window.StarStrikerModule) window.StarStrikerModule.UnlockStorage.reset(); // 番外解锁标记一并清除
      godMode = false;
      applySaveUI();
      btnResetSave.textContent = "存档已重置";
      btnResetSave.classList.remove("danger");
      RetroAudio.playSFX("powerup");
      setTimeout(() => { btnResetSave.textContent = "重置存档"; }, 1600);
    };
  }

  // Start with Dimension Cutscene!
  syncViewportGate();
  applySaveUI(); // OPT-04：全作通关存档 → 自由选关常驻显示
  btnSkipCutscene.classList.remove("hidden");

  let lastTs = performance.now();
  let lastFrameErrorAt = -1e9;
  function loop(ts) {
    const dt = Math.min(0.035, (ts - lastTs) / 1000);
    lastTs = ts;
    try {
      update(dt);
      render();
    } catch (err) {
      // 单帧异常不能让 requestAnimationFrame 链条断裂，否则整局会表现为“卡死”。
      // 节流日志避免同一 bug 每帧刷屏；回归测试仍会捕获 pageerror/console.error。
      if (ts - lastFrameErrorAt > 3000) {
        console.error("[8-bit] frame error:", err);
        lastFrameErrorAt = ts;
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
