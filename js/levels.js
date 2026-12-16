// Carefully Balanced Level 1 (星夜翠林) & Boss Arena (烈焰山口)
// Every gap & vertical step is mathematically verified against jump height (~150px single, ~245px double)
(function (global) {
  const GROUND_Y = 448;

  function makeCoinArc(cx, peakY, count, spreadX, curveH) {
    const res = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      res.push({
        x: Math.round(cx + t * spreadX),
        y: Math.round(peakY + t * t * curveH),
        kind: "coin"
      });
    }
    return res;
  }

  function makeCoinRow(startX, y, count, gap = 34) {
    const res = [];
    for (let i = 0; i < count; i++) {
      res.push({ x: startX + i * gap, y, kind: "coin" });
    }
    return res;
  }

  function buildLevel1() {
    const platforms = [
      // === Zone 1: 林间苏醒 (0 - 1350) ===
      { x: 0, y: GROUND_Y, w: 920, h: 120 },
      { x: 420, y: 344, w: 150, h: 24 },
      { x: 1030, y: GROUND_Y, w: 420, h: 120 },

      // === Zone 2: 浮空跃迁 & 弹跳云端赛道 (1450 - 2750) ===
      { x: 1560, y: 382, w: 150, h: 26 },
      { x: 1810, y: 332, w: 160, h: 26 },
      // High Cloud Bonus Track reachable from Bounce Mushroom at x=1910!
      { x: 2040, y: 196, w: 420, h: 24 },
      // Lower main path beneath Sky Track
      { x: 2050, y: GROUND_Y, w: 680, h: 120 },

      // === Zone 3: 砖块秘境 & 龟壳保龄球道 (2730 - 4120) ===
      // Wide flat bowling lane for kicking Beetle shells through a line of enemies!
      { x: 2840, y: GROUND_Y, w: 780, h: 120 },
      // Upper Secret Brick Sanctuary
      { x: 3040, y: 308, w: 170, h: 24 },
      { x: 3320, y: 248, w: 230, h: 24 },
      // Moving platform gap + solid landing
      { x: 3940, y: GROUND_Y, w: 360, h: 120 },

      // === Zone 4: 火山前哨 & 传送门 (4300 - 5480) ===
      { x: 4410, y: 384, w: 150, h: 26 },
      { x: 4650, y: 326, w: 160, h: 26 },
      { x: 4880, y: GROUND_Y, w: 620, h: 120 }
    ];

    // Moving grass islands
    const movingPlatforms = [
      { x: 3650, y: 374, w: 132, h: 24, minX: 3645, maxX: 3805, speed: 78, dir: 1 }
    ];

    // Interactive Mario-style blocks: q (Question), brick (Breakable), crumble (Fragile bridge)
    const blocks = [
      // Zone 1 introductory ? + bricks
      { x: 280, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 318, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },
      { x: 356, y: 332, w: 38, h: 38, kind: "brick" },
      // Power-up ? block on high ledge
      { x: 476, y: 234, w: 38, h: 38, kind: "q", reward: "iceOrb" },

      // Zone 1->2 crumble bridge shortcut over gap (optional high route)
      { x: 936, y: 386, w: 42, h: 22, kind: "crumble" },
      { x: 980, y: 386, w: 42, h: 22, kind: "crumble" },

      // Zone 2 lower path ? blocks
      { x: 2220, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 2258, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      { x: 2296, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 2334, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },

      // Zone 3 crumble bridge + upper secret bricks
      { x: 2746, y: 400, w: 42, h: 22, kind: "crumble" },
      { x: 2790, y: 400, w: 42, h: 22, kind: "crumble" },
      { x: 3110, y: 196, w: 38, h: 38, kind: "q", reward: "iceOrb" },
      { x: 3420, y: 142, w: 38, h: 38, kind: "q", reward: "coinBurst" },

      // Zone 4 pre-boss supply ? blocks
      { x: 4040, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      { x: 4078, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 4990, y: 332, w: 38, h: 38, kind: "q", reward: "iceOrb" }
    ];

    // Bouncy Red Mushrooms
    const bouncePads = [
      { x: 1900, y: 298, w: 54, h: 34, power: -760 }, // Launches straight up to Sky Bonus Track!
      { x: 2945, y: 414, w: 54, h: 34, power: -680 }, // Launches onto Upper Secret Sanctuary
      { x: 4220, y: 414, w: 54, h: 34, power: -690 }  // Launches into Zone 4 stepped islands
    ];

    // Golden Treasure Chests (slash to burst open with 999 crit + loot!)
    const chests = [
      { x: 760, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "potion" },
      { x: 2480, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "iceOrb" },
      { x: 3480, y: 248 - 36, w: 42, h: 36, opened: false, reward: "gem" }, // Secret upper chest!
      { x: 5140, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "potion" }
    ];

    // Campfire Checkpoints
    const checkpoints = [
      { x: 2095, y: GROUND_Y, lit: false, label: "林间营地" },
      { x: 3985, y: GROUND_Y, lit: false, label: "山口前哨" }
    ];

    // 5 Distinct Enemy Types placed to create memorable Mario/Adventure-Island set-pieces!
    const enemies = [
      // Zone 1: First charging mushroom + first kickable Beetle!
      { type: "mushroom", x: 560, y: GROUND_Y - 32, minX: 430, maxX: 880 },
      { type: "beetle",   x: 1120, y: GROUND_Y - 32, minX: 1045, maxX: 1420 },
      { type: "mushroom", x: 1320, y: GROUND_Y - 32, minX: 1060, maxX: 1420 },

      // Zone 2: Bat guarding floating gap + Spitter & Mushroom squad below Sky Track
      { type: "bat",      x: 1730, y: 265, minX: 1620, maxX: 1890 },
      { type: "mushroom", x: 2200, y: GROUND_Y - 32, minX: 2070, maxX: 2460 },
      { type: "spitter",  x: 2610, y: GROUND_Y - 36, minX: 2590, maxX: 2630 },
      { type: "bat",      x: 2340, y: 140, minX: 2100, maxX: 2480 },

      // Zone 3: Classic Beetle Bowling Alley! Kick the Beetle at x=2900 to bowl 3 enemies at once!
      { type: "beetle",   x: 2910, y: GROUND_Y - 32, minX: 2860, maxX: 3580 },
      { type: "mushroom", x: 3120, y: GROUND_Y - 32, minX: 2900, maxX: 3580 },
      { type: "mushroom", x: 3250, y: GROUND_Y - 32, minX: 2900, maxX: 3580 },
      { type: "mushroom", x: 3380, y: GROUND_Y - 32, minX: 2900, maxX: 3580 },
      { type: "spitter",  x: 3540, y: GROUND_Y - 36, minX: 3520, maxX: 3560 },
      // Guard on upper secret sanctuary
      { type: "spitter",  x: 3385, y: 248 - 36, minX: 3365, maxX: 3405 },
      // Bat over moving platform gap
      { type: "bat",      x: 3760, y: 255, minX: 3630, maxX: 3910 },

      // Zone 4: Volcanic Outpost Elites (Imps + Bat + Beetle combo!)
      { type: "imp",      x: 4130, y: GROUND_Y - 36, minX: 4000, maxX: 4270 },
      { type: "bat",      x: 4580, y: 245, minX: 4440, maxX: 4780 },
      { type: "beetle",   x: 4950, y: GROUND_Y - 32, minX: 4900, maxX: 5280 },
      { type: "imp",      x: 5210, y: GROUND_Y - 36, minX: 4920, maxX: 5300 }
    ];

    // Collectibles: Coin arcs guiding every jump + 3 Hidden Blue Gems!
    const collectibles = [
      ...makeCoinRow(170, 405, 4, 34),
      ...makeCoinArc(495, 290, 5, 65, 24),
      ...makeCoinArc(975, 315, 5, 70, 40),
      ...makeCoinArc(1505, 305, 4, 65, 32),
      ...makeCoinArc(1745, 255, 5, 75, 35),
      // Sky Bonus Track jackpot + Blue Gem #1!
      ...makeCoinRow(2080, 152, 8, 36),
      { x: 2410, y: 146, kind: "gem" }, // Gem #1 (Sky Track)
      // Lower Zone 2 coins
      ...makeCoinRow(2160, 405, 5, 34),
      // Zone 3 Bowling Alley coins
      ...makeCoinRow(3040, 405, 6, 40),
      ...makeCoinArc(3250, 200, 4, 55, 22),
      // Moving platform arc
      ...makeCoinArc(3745, 290, 5, 78, 35),
      // Zone 4 stepped islands + Blue Gem #2 (Gem #3 is in the secret upper chest!)
      ...makeCoinArc(4485, 310, 4, 60, 26),
      ...makeCoinArc(4730, 255, 5, 72, 28),
      { x: 4730, y: 215, kind: "gem" }, // Gem #2 (High Volcanic Step)
      ...makeCoinRow(4980, 405, 4, 36)
    ];

    // Background trees & scenic details
    const trees = [90, 310, 660, 860, 1210, 2140, 2380, 2660, 2990, 3290, 3550, 4050];

    return {
      id: 1,
      name: "第一关：星夜翠林",
      theme: "forest",
      width: 5500,
      height: 540,
      spawn: { x: 76, y: GROUND_Y - 72 },
      portal: { x: 5365, y: GROUND_Y - 88, w: 66, h: 88 },
      platforms,
      movingPlatforms,
      blocks,
      bouncePads,
      chests,
      checkpoints,
      enemies,
      collectibles,
      trees
    };
  }

  function buildBossLevel() {
    return {
      id: 2,
      name: "首领关：烈焰山口 · 熔岩巨怪",
      theme: "boss",
      width: 960,
      height: 540,
      spawn: { x: 110, y: GROUND_Y - 72 },
      platforms: [
        // Wide basalt battleground on left & center (Boss rises from lava pool on right)
        { x: 0, y: GROUND_Y, w: 710, h: 120 },
        // Tactical floating basalt ledges to dodge fire waves & jump-slash Boss head!
        { x: 120, y: 334, w: 136, h: 22 },
        { x: 355, y: 288, w: 146, h: 22 }
      ],
      movingPlatforms: [],
      blocks: [],
      bouncePads: [
        { x: 52, y: GROUND_Y - 34, w: 50, h: 34, power: -640 } // Quick spring to upper ledge!
      ],
      chests: [],
      checkpoints: [],
      enemies: [],
      collectibles: [],
      trees: []
    };
  }

  // ===================== 第二关：寒冰遗迹 (Stage 3) =====================
  function buildLevel2() {
    const platforms = [
      // === Zone 1: 冰原入口 (0 - 1300) ===
      { x: 0, y: GROUND_Y, w: 780, h: 120 },
      { x: 420, y: 340, w: 150, h: 24, ice: true },
      { x: 900, y: GROUND_Y, w: 340, h: 120, ice: true },   // 第一段冰面滑行!

      // === Zone 2: 冰封回廊 (1340 - 2580) ===
      { x: 1340, y: GROUND_Y, w: 520, h: 120, ice: true },  // 超长冰面滑道
      { x: 1560, y: 330, w: 140, h: 24, ice: true },
      { x: 1760, y: 268, w: 150, h: 24, ice: true },
      { x: 1980, y: GROUND_Y, w: 300, h: 120 },
      { x: 2360, y: GROUND_Y, w: 220, h: 120, ice: true },

      // === Zone 3: 寒晶洞窟 (2620 - 4080) ===
      { x: 2620, y: GROUND_Y, w: 360, h: 120 },
      { x: 3420, y: 320, w: 160, h: 24, ice: true },
      { x: 3660, y: GROUND_Y, w: 420, h: 120, ice: true },

      // === Zone 4: 王座前哨 (4100 - 5400) ===
      { x: 4100, y: GROUND_Y, w: 340, h: 120 },
      { x: 4560, y: 384, w: 150, h: 26, ice: true },
      { x: 4780, y: 320, w: 160, h: 26, ice: true },
      { x: 4960, y: GROUND_Y, w: 440, h: 120 }
    ];

    // Drifting frozen platforms (also slippery!)
    const movingPlatforms = [
      { x: 3100, y: 370, w: 130, h: 24, ice: true, minX: 3085, maxX: 3320, speed: 72, dir: 1 }
    ];

    const blocks = [
      // Zone 1 intro blocks
      { x: 300, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 338, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },
      { x: 376, y: 332, w: 38, h: 38, kind: "brick" },
      // Zone 1->2 冰桥捷径（踩上去会坍塌!）
      { x: 1258, y: 388, w: 42, h: 22, kind: "crumble" },
      { x: 1302, y: 388, w: 42, h: 22, kind: "crumble" },
      // Zone 2 高处强化砖
      { x: 1630, y: 236, w: 38, h: 38, kind: "q", reward: "iceOrb" },
      // Zone 2 下层补给
      { x: 2100, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 2138, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      { x: 2176, y: 332, w: 38, h: 38, kind: "brick" },
      // Zone 3 问号砖
      { x: 3820, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },
      // Zone 4 决战前补给
      { x: 4380, y: 332, w: 38, h: 38, kind: "q", reward: "iceOrb" },
      { x: 5120, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 5158, y: 332, w: 38, h: 38, kind: "q", reward: "potion" }
    ];

    const bouncePads = [
      { x: 1450, y: 414, w: 54, h: 34, power: -700 },
      { x: 2870, y: 414, w: 54, h: 34, power: -720 },
      { x: 4260, y: 414, w: 54, h: 34, power: -700 }
    ];

    const chests = [
      { x: 640, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "potion" },
      { x: 2460, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "iceOrb" },
      { x: 4870, y: 320 - 36, w: 42, h: 36, opened: false, reward: "gem" }, // 高台密箱（蓝宝石 #3）
      { x: 5180, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "potion" }
    ];

    const checkpoints = [
      { x: 2020, y: GROUND_Y, lit: false, label: "冰原营地" },
      { x: 3720, y: GROUND_Y, lit: false, label: "寒晶哨站" }
    ];

    // 悬挂冰锥机关：主角从下方经过时抖动坠落
    const icicles = [
      { x: 560, y: 300 }, { x: 1150, y: 320 }, { x: 1500, y: 290 },
      { x: 1660, y: 356 }, { x: 1815, y: 292 }, { x: 2230, y: 310 },
      { x: 2450, y: 300 }, { x: 2820, y: 320 }, { x: 3500, y: 300 },
      { x: 3760, y: 310 }, { x: 3900, y: 330 }, { x: 4200, y: 300 },
      { x: 4620, y: 320 }, { x: 5080, y: 300 }, { x: 5240, y: 320 }
    ];

    // 冰系小怪 + 寒霜蝙蝠 + 冰铠雪人
    const enemies = [
      { type: "iceslime", x: 520, y: GROUND_Y - 34, minX: 380, maxX: 760 },
      { type: "frostbat", x: 860, y: 265, minX: 700, maxX: 1000 },
      { type: "iceslime", x: 1120, y: GROUND_Y - 34, minX: 920, maxX: 1230 },
      { type: "icegolem", x: 1420, y: GROUND_Y - 38, minX: 1350, maxX: 1850 },
      { type: "frostbat", x: 1680, y: 210, minX: 1520, maxX: 1900 },
      { type: "iceslime", x: 2120, y: GROUND_Y - 34, minX: 1990, maxX: 2270 },
      { type: "icegolem", x: 2420, y: GROUND_Y - 38, minX: 2370, maxX: 2570 },
      { type: "frostbat", x: 3220, y: 250, minX: 3020, maxX: 3400 },
      { type: "iceslime", x: 3760, y: GROUND_Y - 34, minX: 3670, maxX: 3980 },
      { type: "icegolem", x: 4180, y: GROUND_Y - 38, minX: 4110, maxX: 4430 },
      { type: "iceslime", x: 5040, y: GROUND_Y - 34, minX: 4970, maxX: 5240 },
      { type: "frostbat", x: 5180, y: 240, minX: 5000, maxX: 5380 }
    ];

    const collectibles = [
      ...makeCoinRow(170, 405, 4, 34),
      ...makeCoinArc(495, 288, 5, 65, 26),
      ...makeCoinArc(820, 350, 5, 70, 34),
      ...makeCoinRow(1360, 405, 5, 36),          // 冰面滑道金币线
      ...makeCoinArc(1620, 260, 5, 72, 30),
      { x: 1835, y: 226, kind: "gem" },          // 蓝宝石 #1（冰封高台）
      ...makeCoinRow(2020, 405, 4, 34),
      ...makeCoinArc(2330, 300, 4, 58, 26),
      ...makeCoinArc(3120, 300, 5, 78, 32),      // 浮冰平台弧线
      ...makeCoinRow(3440, 280, 4, 36),
      ...makeCoinArc(3820, 300, 5, 70, 30),
      ...makeCoinRow(4130, 405, 4, 36),
      ...makeCoinArc(4590, 316, 4, 58, 24),
      ...makeCoinArc(4820, 252, 5, 70, 28),
      { x: 4820, y: 212, kind: "gem" },          // 蓝宝石 #2（王座高阶）
      ...makeCoinRow(5040, 405, 5, 34)           // 蓝宝石 #3 在高台密箱里!
    ];

    const trees = [120, 340, 660, 950, 1210, 2140, 2420, 2700, 3050, 3350, 3620, 4210, 4500, 5180];

    return {
      id: 3,
      name: "第二关：寒冰遗迹",
      theme: "ice",
      width: 5400,
      height: 540,
      spawn: { x: 76, y: GROUND_Y - 72 },
      portal: { x: 5270, y: GROUND_Y - 88, w: 66, h: 88 },
      platforms,
      movingPlatforms,
      blocks,
      bouncePads,
      chests,
      checkpoints,
      icicles,
      enemies,
      collectibles,
      trees
    };
  }

  // ===================== 新首领：冰封王座 · 霜寒领主 (Stage 4) =====================
  function buildBoss2Level() {
    return {
      id: 4,
      name: "首领关：冰封王座 · 霜寒领主",
      theme: "boss2",
      width: 960,
      height: 540,
      spawn: { x: 110, y: GROUND_Y - 72 },
      platforms: [
        { x: 0, y: GROUND_Y, w: 710, h: 120 },
        // 滑溜的浮冰战术台（踩上去会打滑!）
        { x: 120, y: 334, w: 136, h: 22, ice: true },
        { x: 355, y: 288, w: 146, h: 22, ice: true }
      ],
      movingPlatforms: [],
      blocks: [],
      bouncePads: [
        { x: 52, y: GROUND_Y - 34, w: 50, h: 34, power: -640 }
      ],
      chests: [],
      checkpoints: [],
      enemies: [],
      collectibles: [],
      trees: []
    };
  }

  // ===================== 第三关：熔核星殿 (Stage 5) =====================
  function buildLevel3() {
    const platforms = [
      // === Zone 1: 黑曜长廊 (0 - 1360) ===
      { x: 0, y: GROUND_Y, w: 860, h: 120 },
      { x: 150, y: 252, w: 170, h: 22 },          // 起点上方隐蔽平台（星果+金币串）
      { x: 420, y: 344, w: 150, h: 24 },
      { x: 1040, y: GROUND_Y, w: 320, h: 120 },

      // === Zone 2: 热流悬塔 (1360 - 2620) ===
      { x: 1360, y: GROUND_Y, w: 340, h: 120 },
      { x: 1480, y: 330, w: 130, h: 22 },
      { x: 1700, y: 258, w: 140, h: 22 },
      { x: 1520, y: 186, w: 130, h: 22 },         // 顶层支路（蓝宝石 #1）
      { x: 1850, y: 300, w: 150, h: 22 },
      { x: 2100, y: 258, w: 140, h: 22 },         // 高台宝箱（冰霜护盾）
      { x: 2260, y: GROUND_Y, w: 360, h: 120 },

      // === Zone 3: 熔潮奔逃 (2620 - 4100) ===
      { x: 2620, y: GROUND_Y, w: 320, h: 120 },
      { x: 3080, y: GROUND_Y, w: 200, h: 120 },
      { x: 3430, y: GROUND_Y, w: 200, h: 120 },
      { x: 3480, y: 330, w: 150, h: 22 },         // 蓝宝石 #2 高台
      { x: 3810, y: GROUND_Y, w: 290, h: 120 },

      // === Zone 4: 星核王座前廊 (4100 - 5200) ===
      { x: 4130, y: GROUND_Y, w: 480, h: 120 },
      { x: 4700, y: 384, w: 150, h: 26 },
      { x: 4930, y: 320, w: 160, h: 26 },         // 蓝宝石 #3 高阶
      { x: 5120, y: GROUND_Y, w: 80, h: 120 }
    ];

    const blocks = [
      // Zone 1 入门砖
      { x: 280, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 318, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },
      { x: 356, y: 332, w: 38, h: 38, kind: "brick" },
      // 过热塌陷砖教学（踩踏 0.6s 后坠落!）
      { x: 610, y: 390, w: 42, h: 22, kind: "hot" },
      { x: 654, y: 390, w: 42, h: 22, kind: "hot" },
      // 跨岩浆捷径塌陷砖
      { x: 890, y: 392, w: 42, h: 22, kind: "hot" },
      { x: 934, y: 392, w: 42, h: 22, kind: "hot" },
      { x: 1250, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      // Zone 2 高处强化
      { x: 1760, y: 168, w: 38, h: 38, kind: "q", reward: "iceOrb" },
      { x: 2320, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },
      // Zone 3 熔潮奔逃塌陷链
      { x: 2970, y: 388, w: 42, h: 22, kind: "hot" },
      { x: 3014, y: 388, w: 42, h: 22, kind: "hot" },
      { x: 3320, y: 388, w: 42, h: 22, kind: "hot" },
      { x: 3364, y: 388, w: 42, h: 22, kind: "hot" },
      { x: 3680, y: 388, w: 42, h: 22, kind: "hot" },
      { x: 3724, y: 388, w: 42, h: 22, kind: "hot" },
      // Zone 4 决战前补给
      { x: 4380, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      { x: 5000, y: 214, w: 38, h: 38, kind: "q", reward: "coinBurst" }
    ];

    // 冰剑凝浆：岩浆柱 / 悬空熔岩球（挥砍瞬间冷却成可踩踏黑曜石冰台）
    const lavaVents = [
      { x: 700, y: 372, w: 28, h: 76, shape: "column" },  // 教学位（安全）
      { x: 1660, y: 318, w: 32, h: 32, shape: "ball" },
      { x: 1965, y: 268, w: 32, h: 32, shape: "ball" },
      { x: 2210, y: 372, w: 28, h: 76, shape: "column" },
      { x: 3120, y: 356, w: 32, h: 32, shape: "ball" },
      { x: 3560, y: 324, w: 32, h: 32, shape: "ball" },
      { x: 3930, y: 356, w: 32, h: 32, shape: "ball" }
    ];

    // 间歇热气流：周期喷发的上升气柱
    const updrafts = [
      { x: 1560, top: 170, bottom: GROUND_Y, period: 2.5, phase: 0 },
      { x: 3260, top: 220, bottom: GROUND_Y, period: 2.5, phase: 0.8 },
      { x: 4560, top: 250, bottom: GROUND_Y, period: 2.5, phase: 1.5 }
    ];

    // 星火弹反机关：火球发射口 + 晶石开关 + 封锁门
    const turrets = [
      { x: 1330, y: 396, dir: -1, period: 2.4 },   // Zone1 教学
      { x: 4075, y: 396, dir: -1, period: 2.2 }    // Zone3 末端
    ];
    const switches = [
      { x: 1120, y: 392, w: 36, h: 36, gate: 0 },
      { x: 3865, y: 392, w: 36, h: 36, gate: 1 }
    ];
    const gates = [
      { x: 1218, y: 316, w: 26, h: 132 },
      { x: 3960, y: 316, w: 26, h: 132 }
    ];

    const chests = [
      { x: 225, y: 252 - 36, w: 42, h: 36, opened: false, reward: "potion" },   // 隐蔽平台星果
      { x: 2145, y: 258 - 36, w: 42, h: 36, opened: false, reward: "iceOrb" },  // 顶层支路冰霜护盾
      { x: 4420, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "potion" }
    ];

    const checkpoints = [
      { x: 2400, y: GROUND_Y, lit: false, label: "星殿前庭" },
      { x: 4180, y: GROUND_Y, lit: false, label: "熔潮安全门" }
    ];

    // 第三关专属小怪：余烬史莱姆 / 赤炎浮灵 / 黑曜盾卫
    const enemies = [
      { type: "emberslime", x: 520, y: GROUND_Y - 34, minX: 400, maxX: 820 },
      { type: "firewisp", x: 900, y: 300, minX: 820, maxX: 1010 },
      { type: "shieldgolem", x: 1120, y: GROUND_Y - 42, minX: 1050, maxX: 1195 },
      { type: "emberslime", x: 1450, y: GROUND_Y - 34, minX: 1370, maxX: 1660 },
      { type: "firewisp", x: 1780, y: 210, minX: 1650, maxX: 1950 },
      { type: "firewisp", x: 2180, y: 200, minX: 2050, maxX: 2320 },
      { type: "shieldgolem", x: 2380, y: GROUND_Y - 42, minX: 2280, maxX: 2580 },
      { type: "emberslime", x: 2760, y: GROUND_Y - 34, minX: 2650, maxX: 2920 },
      { type: "emberslime", x: 3160, y: GROUND_Y - 34, minX: 3090, maxX: 3270 },
      { type: "firewisp", x: 3400, y: 280, minX: 3280, maxX: 3560 },
      { type: "shieldgolem", x: 3880, y: GROUND_Y - 42, minX: 3820, maxX: 3935 },
      { type: "emberslime", x: 4300, y: GROUND_Y - 34, minX: 4160, maxX: 4560 },
      { type: "firewisp", x: 4560, y: 260, minX: 4420, maxX: 4700 },
      { type: "shieldgolem", x: 4480, y: GROUND_Y - 42, minX: 4150, maxX: 4590 }
    ];

    const collectibles = [
      ...makeCoinRow(185, 212, 5, 34),            // 隐蔽平台金币串
      ...makeCoinArc(495, 300, 5, 66, 26),
      ...makeCoinArc(975, 330, 5, 72, 40),        // 跨岩浆弧线
      ...makeCoinRow(1380, 405, 4, 34),
      ...makeCoinArc(1560, 280, 5, 76, 34),       // 热气流上升金币线
      { x: 1565, y: 150, kind: "gem" },           // 蓝宝石 #1（悬塔顶层）
      ...makeCoinArc(1880, 250, 4, 60, 24),
      ...makeCoinRow(2300, 405, 4, 34),
      ...makeCoinArc(3120, 300, 5, 78, 32),       // 熔潮奔逃引导线
      { x: 3555, y: 292, kind: "gem" },           // 蓝宝石 #2（熔潮高台）
      ...makeCoinArc(3880, 330, 4, 62, 28),
      ...makeCoinRow(4200, 405, 5, 36),
      ...makeCoinArc(4760, 320, 4, 60, 26),
      ...makeCoinArc(4990, 262, 5, 70, 28),
      { x: 5010, y: 282, kind: "gem" }            // 蓝宝石 #3（王座高阶）
    ];

    return {
      id: 5,
      name: "第三关：熔核星殿",
      theme: "citadel",
      width: 5200,
      height: 540,
      spawn: { x: 76, y: GROUND_Y - 72 },
      portal: { x: 5125, y: GROUND_Y - 88, w: 66, h: 88 },
      platforms,
      movingPlatforms: [],
      blocks,
      bouncePads: [],
      chests,
      checkpoints,
      lavaVents,
      updrafts,
      turrets,
      switches,
      gates,
      surge: { triggerX: 2750, endX: 4050, speed: 110 },
      enemies,
      collectibles,
      trees: []
    };
  }

  // ===================== 新首领：星核王座 · 星核炎魔 (Stage 6) =====================
  function buildBoss3Level() {
    return {
      id: 6,
      name: "首领关：星核王座 · 星核炎魔",
      theme: "boss3",
      width: 960,
      height: 540,
      spawn: { x: 220, y: GROUND_Y - 72 },
      lavaBounce: true,
      platforms: [
        // 中央主战台
        { x: 160, y: GROUND_Y, w: 640, h: 120 },
        // 左右浮空副台（比主台高 105px，二段跳轻松落脚）
        { x: 24, y: 343, w: 136, h: 22 },
        { x: 800, y: 343, w: 136, h: 22 }
      ],
      // 两侧常驻安全热气流（掉下主台借风回场）
      updrafts: [
        { x: 62, top: 250, bottom: 490, period: 0, phase: 0 },
        { x: 898, top: 250, bottom: 490, period: 0, phase: 0 }
      ],
      movingPlatforms: [],
      blocks: [],
      bouncePads: [],
      chests: [],
      checkpoints: [],
      enemies: [],
      collectibles: [],
      trees: []
    };
  }

  // ===================== 第四关：星穹终焉塔 (Stage 7) =====================
  // 三新机制：低重力星域 / 相位星砖(A/B) / 星链弹反阵；三新怪：星界浮游炮 / 相位骑士 / 虚空棱镜
  function buildLevel4() {
    const platforms = [
      // === 第 1 段：星门浮桥（低重力星域 0-1500）===
      { x: 0, y: GROUND_Y, w: 520, h: 120 },
      { x: 640, y: GROUND_Y, w: 420, h: 120 },
      { x: 1160, y: GROUND_Y, w: 340, h: 120 },
      { x: 300, y: 250, w: 170, h: 24 },            // 隐藏云台：星果 + 巨型星币

      // === 第 2 段：相位回廊（1500-3300）===
      { x: 1560, y: GROUND_Y, w: 300, h: 120 },
      { x: 1700, y: 330, w: 140, h: 22 },
      { x: 1900, y: 392, w: 130, h: 22 },
      { x: 2100, y: 330, w: 140, h: 22 },
      { x: 2300, y: GROUND_Y, w: 320, h: 120 },     // 存档点 1：相位回廊
      { x: 2400, y: 262, w: 150, h: 22 },           // 支路暗格：星光护盾宝箱 + 蓝宝石
      { x: 2700, y: GROUND_Y, w: 700, h: 120 },

      // === 第 3 段：星轨极速（3300-5000）===
      { x: 3160, y: GROUND_Y, w: 260, h: 120 },
      { x: 3420, y: 400, w: 160, h: 22, hidden: true }, // 隐藏星桥（星链弹反阵 2 激活）
      { x: 4360, y: GROUND_Y, w: 340, h: 120 },
      { x: 4820, y: GROUND_Y, w: 340, h: 120 },     // 存档点 2：星穹圣殿大门（补满血量）

      // === 第 4 段：圣殿前厅（5000-6200）===
      { x: 5000, y: GROUND_Y, w: 420, h: 120 },
      { x: 5300, y: 384, w: 150, h: 26 },
      { x: 5520, y: 320, w: 150, h: 26 },
      { x: 5700, y: GROUND_Y, w: 500, h: 120 }
    ];

    // 星光滑轨（高速移动平台，Zone 3）
    const movingPlatforms = [
      { x: 3620, y: 392, w: 130, h: 22, minX: 3560, maxX: 3760, speed: 130, dir: 1 },
      { x: 3900, y: 336, w: 130, h: 22, minX: 3840, maxX: 4020, speed: 150, dir: -1 },
      { x: 4160, y: 392, w: 130, h: 22, minX: 4100, maxX: 4300, speed: 140, dir: 1 }
    ];

    // 相位星砖：A 组青色 / B 组金色，每 2.2s 交替显隐（game.js 判定）
    const phaseBlocks = [
      // Zone1 教学组
      { x: 540, y: 392, w: 42, h: 22, group: "A" },
      { x: 584, y: 392, w: 42, h: 22, group: "B" },
      { x: 1080, y: 386, w: 42, h: 22, group: "A" },
      { x: 1124, y: 386, w: 42, h: 22, group: "B" },
      // Zone2 交错阵
      { x: 1780, y: 392, w: 42, h: 22, group: "A" },
      { x: 1824, y: 340, w: 42, h: 22, group: "B" },
      { x: 1960, y: 300, w: 42, h: 22, group: "A" },
      { x: 2040, y: 300, w: 42, h: 22, group: "B" },
      { x: 2560, y: 392, w: 42, h: 22, group: "A" },
      { x: 2604, y: 340, w: 42, h: 22, group: "B" },
      // Zone3 星轨
      { x: 3440, y: 320, w: 42, h: 22, group: "A" },
      { x: 3484, y: 320, w: 42, h: 22, group: "B" },
      { x: 3820, y: 268, w: 42, h: 22, group: "A" },
      { x: 3864, y: 268, w: 42, h: 22, group: "B" }
    ];

    // 星链弹反阵：弹反星弹穿过中继晶石 → 连携闪电清障/激活星桥
    const starRelays = [
      { x: 1980, y: 244, w: 36, h: 36 },   // 中继晶石 1：劈碎星核块 + 开晶门
      { x: 2840, y: 236, w: 36, h: 36 }    // 中继晶石 2：激活隐藏星桥
    ];

    // 不稳星核块（冰蓝剑/剑气可劈碎）
    const blocks = [
      { x: 2960, y: 426, w: 42, h: 22, kind: "starcore" },
      { x: 2960, y: 404, w: 42, h: 22, kind: "starcore" },
      { x: 2960, y: 382, w: 42, h: 22, kind: "starcore" },
      { x: 3320, y: 388, w: 42, h: 22, kind: "starcore" },
      { x: 4260, y: 388, w: 42, h: 22, kind: "starcore" },
      { x: 4302, y: 388, w: 42, h: 22, kind: "starcore" },
      { x: 820, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      { x: 858, y: 332, w: 38, h: 38, kind: "brick" },
      { x: 3060, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" }
    ];

    // 虚空激光（Zone 3 周期扫射：先红线预警再爆发短光束）
    const voidLasers = [
      { x: 3700, y: 120, axis: "v", len: 330, period: 3.2, phase: 0 },
      { x: 4060, y: 210, axis: "h", len: 300, period: 3.6, phase: 1.1 },
      { x: 4520, y: 120, axis: "v", len: 330, period: 3.0, phase: 0.5 }
    ];

    const enemies = [
      // 星界浮游炮（弹反星弹一击必杀 / 触发星链机关）
      { type: "starturret", x: 700, y: 300, minX: 700, maxX: 700 },
      { type: "starturret", x: 1300, y: 280, minX: 1300, maxX: 1300 },
      { type: "starturret", x: 2200, y: 260, minX: 2200, maxX: 2200 },
      { type: "starturret", x: 3760, y: 220, minX: 3760, maxX: 3760 },
      { type: "starturret", x: 4500, y: 240, minX: 4500, maxX: 4500 },
      { type: "starturret", x: 5350, y: 220, minX: 5350, maxX: 5350 },
      // 相位骑士（现身前 0.35s 蓝光残影，挥剑打断反杀）
      { type: "phaseknight", x: 1250, y: 402, minX: 1180, maxX: 1460 },
      { type: "phaseknight", x: 2760, y: 402, minX: 2700, maxX: 3100 },
      { type: "phaseknight", x: 4460, y: 402, minX: 4380, maxX: 4660 },
      { type: "phaseknight", x: 5800, y: 402, minX: 5720, maxX: 6020 },
      // 虚空棱镜（红线蓄力激光，近身 2 刀击碎）
      { type: "voidprism", x: 1850, y: 240, minX: 1850, maxX: 1850 },
      { type: "voidprism", x: 3900, y: 196, minX: 3900, maxX: 3900 },
      { type: "voidprism", x: 5150, y: 210, minX: 5150, maxX: 5150 }
    ];

    const chests = [
      { x: 2432, y: 224, opened: false, reward: "iceOrb" } // 支路暗格：星光护盾
    ];

    const checkpoints = [
      { x: 2360, y: GROUND_Y, lit: false, label: "相位回廊" },
      { x: 4880, y: GROUND_Y, lit: false, label: "星穹圣殿大门", fullHeal: true }
    ];

    const collectibles = [
      // Zone 1：低重力漫步 + 隐藏云台
      ...makeCoinArc(260, 380, 5, 90, 42),
      ...makeCoinArc(880, 300, 5, 80, 36),
      { x: 385, y: 208, kind: "potion" },              // 隐藏云台星果
      { x: 320, y: 205, kind: "gem" },                 // 蓝宝石 #1（隐藏云台）
      ...makeCoinRow(1220, 405, 4, 36),
      // Zone 2：相位回廊
      ...makeCoinArc(1760, 280, 5, 84, 40),
      { x: 2462, y: 222, kind: "gem" },                // 蓝宝石 #2（支路暗格）
      ...makeCoinArc(2560, 300, 5, 90, 42),
      ...makeCoinArc(2880, 320, 4, 70, 30),
      // Zone 3：星轨极速
      ...makeCoinArc(3560, 330, 5, 80, 36),
      ...makeCoinArc(3980, 280, 5, 84, 38),
      ...makeCoinArc(4420, 340, 4, 70, 30),
      // Zone 4：圣殿前厅
      { x: 5345, y: 338, kind: "gem" },                // 蓝宝石 #3（圣殿高阶）
      ...makeCoinArc(5160, 330, 5, 90, 42),
      ...makeCoinArc(5560, 270, 5, 84, 38),
      ...makeCoinRow(5820, 405, 5, 36)
    ];

    return {
      id: 7,
      name: "第四关：星穹终焉塔",
      theme: "spire",
      width: 6200,
      height: 540,
      spawn: { x: 76, y: GROUND_Y - 72 },
      portal: { x: 6080, y: GROUND_Y - 88, w: 66, h: 88 },
      platforms,
      movingPlatforms,
      blocks,
      phaseBlocks,
      starRelays,
      voidLasers,
      lowGravZones: [{ x1: 0, x2: 1500 }],
      gates: [{ x: 2860, y: 288, w: 22, h: 160 }],
      bouncePads: [],
      chests,
      checkpoints,
      enemies,
      collectibles,
      trees: []
    };
  }

  // ===================== 终焉首领关：星穹织梦者 · 零号星核 (Stage 8) =====================
  function buildBoss4Level() {
    return {
      id: 8,
      name: "终焉首领关：星穹织梦者 · 零号星核",
      theme: "boss4",
      width: 960,
      height: 540,
      spawn: { x: 420, y: 376 },
      starNet: true, // 底部星光反弹网：扣血 + vy=-560 + 1.5s 无敌
      platforms: [
        // 中央星盘主台（宽 420）
        { x: 270, y: GROUND_Y, w: 420, h: 120 }
      ],
      // 双子公转副台（缓慢横向公转 + 上下浮动）
      movingPlatforms: [
        { x: 40, y: 343, w: 150, h: 22, minX: 16, maxX: 96, speed: 26, dir: 1, bobAmp: 18, bobSpeed: 0.7 },
        { x: 774, y: 343, w: 150, h: 22, minX: 764, maxX: 844, speed: 26, dir: -1, bobAmp: 18, bobSpeed: 0.85 }
      ],
      blocks: [],
      bouncePads: [],
      chests: [],
      checkpoints: [],
      enemies: [],
      collectibles: [],
      trees: []
    };
  }

  // ===================== 真·终章：星海原核 · 归途之战 (Stage 9) =====================
  function buildLevel5() {
    const platforms = [
      // === 第 1 段：星轨断层（0-1100）虚空火球绝境，伙伴流星救场 ===
      { x: 0, y: GROUND_Y, w: 460, h: 120 },
      { x: 580, y: GROUND_Y, w: 300, h: 120 },
      { x: 260, y: 320, w: 150, h: 22 },              // 暖金流星残骸云台
      { x: 1000, y: GROUND_Y, w: 360, h: 120 },

      // === 第 2 段：同心回廊（1100-2300）连携热身：挡激光 / 破锁 / 治愈 ===
      { x: 1420, y: GROUND_Y, w: 320, h: 120 },
      { x: 1560, y: 330, w: 140, h: 22 },
      { x: 1780, y: 388, w: 130, h: 22 },
      { x: 1980, y: 330, w: 140, h: 22 },
      { x: 2160, y: GROUND_Y, w: 420, h: 120 },       // 存档点：同心回廊终端（羁绊预充 50%）
      { x: 2280, y: 262, w: 150, h: 22 },              // 支路高台：星果 + 蓝宝石

      // === 第 3 段：原核星坛前庭（2300-3200）终局热身 ===
      { x: 2680, y: GROUND_Y, w: 300, h: 120 },
      { x: 2860, y: 340, w: 150, h: 22 },
      { x: 3060, y: GROUND_Y, w: 380, h: 120 }
    ];

    // 星光滑轨（中段移动平台）
    const movingPlatforms = [
      { x: 900, y: 386, w: 130, h: 22, minX: 880, maxX: 1010, speed: 120, dir: 1 },
      { x: 2560, y: 360, w: 130, h: 22, minX: 2540, maxX: 2680, speed: 130, dir: -1 }
    ];

    // 相位星砖（同心回廊热身）
    const phaseBlocks = [
      { x: 1240, y: 392, w: 42, h: 22, group: "A" },
      { x: 1284, y: 340, w: 42, h: 22, group: "B" },
      { x: 1660, y: 300, w: 42, h: 22, group: "A" },
      { x: 1704, y: 300, w: 42, h: 22, group: "B" },
      { x: 2900, y: 288, w: 42, h: 22, group: "A" },
      { x: 2944, y: 288, w: 42, h: 22, group: "B" }
    ];

    // 虚空激光（盾卫壁垒教学）
    const voidLasers = [
      { x: 1500, y: 130, axis: "v", len: 310, period: 3.2, phase: 0 },
      { x: 2060, y: 200, axis: "h", len: 280, period: 3.6, phase: 1.2 },
      { x: 2760, y: 130, axis: "v", len: 310, period: 3.0, phase: 0.6 }
    ];

    // 不稳星核块
    const blocks = [
      { x: 2380, y: 426, w: 42, h: 22, kind: "starcore" },
      { x: 2380, y: 404, w: 42, h: 22, kind: "starcore" },
      { x: 700, y: 332, w: 38, h: 38, kind: "q", reward: "coinBurst" },
      { x: 3140, y: 332, w: 38, h: 38, kind: "q", reward: "potion" }
    ];

    const enemies = [
      // 星界浮游炮（魔导破高空锁教学）
      { type: "starturret", x: 640, y: 280, minX: 640, maxX: 640 },
      { type: "starturret", x: 1500, y: 250, minX: 1500, maxX: 1500 },
      { type: "starturret", x: 2420, y: 240, minX: 2420, maxX: 2420 },
      { type: "starturret", x: 3120, y: 230, minX: 3120, maxX: 3120 },
      // 相位骑士
      { type: "phaseknight", x: 800, y: 402, minX: 700, maxX: 950 },
      { type: "phaseknight", x: 1900, y: 402, minX: 1800, maxX: 2100 },
      { type: "phaseknight", x: 2900, y: 402, minX: 2820, maxX: 3040 },
      // 虚空棱镜
      { type: "voidprism", x: 1620, y: 210, minX: 1620, maxX: 1620 },
      { type: "voidprism", x: 2980, y: 200, minX: 2980, maxX: 2980 }
    ];

    const chests = [
      { x: 2312, y: 224, opened: false, reward: "iceOrb" }
    ];

    const checkpoints = [
      { x: 2220, y: GROUND_Y, lit: false, label: "同心回廊终端", fullHeal: true, bondPrecharge: true }
    ];

    const collectibles = [
      ...makeCoinArc(220, 380, 5, 90, 42),
      ...makeCoinArc(620, 300, 4, 80, 36),
      { x: 330, y: 276, kind: "gem" },                 // 蓝宝石 #1（流星云台）
      ...makeCoinRow(1060, 405, 4, 36),
      ...makeCoinArc(1520, 280, 5, 84, 40),
      { x: 2332, y: 220, kind: "gem" },                // 蓝宝石 #2（支路高台）
      ...makeCoinArc(2260, 300, 5, 90, 42),
      ...makeCoinArc(2740, 320, 4, 70, 30),
      { x: 2905, y: 296, kind: "gem" },                // 蓝宝石 #3（相位砖上）
      ...makeCoinArc(3120, 330, 5, 84, 38)
    ];

    return {
      id: 9,
      name: "真·终章：星海原核 · 归途之战",
      theme: "spire",
      width: 3400,
      height: 540,
      spawn: { x: 76, y: GROUND_Y - 72 },
      portal: { x: 3280, y: GROUND_Y - 88, w: 66, h: 88 },
      platforms,
      movingPlatforms,
      blocks,
      phaseBlocks,
      starRelays: [],
      voidLasers,
      lowGravZones: [{ x1: 0, x2: 1100 }],
      gates: [],
      bouncePads: [],
      chests,
      checkpoints,
      enemies,
      collectibles,
      trees: []
    };
  }

  // ===================== 归途最终决战：像素主宰 · 虚空星皇 (Stage 10) =====================
  function buildBoss5Level() {
    return {
      id: 10,
      name: "归途最终决战：像素主宰 · 虚空星皇",
      theme: "boss4",
      width: 960,
      height: 540,
      spawn: { x: 450, y: 376 },
      starNet: true, // 底部星光弹跳流：防坠死（扣血弹回 + 无敌）
      platforms: [
        // 中央原核主台（宽 540）
        { x: 210, y: GROUND_Y, w: 540, h: 120 }
      ],
      // 左右对称浮空副台
      movingPlatforms: [
        { x: 30, y: 340, w: 150, h: 22, minX: 10, maxX: 70, speed: 24, dir: 1, bobAmp: 18, bobSpeed: 0.7 },
        { x: 780, y: 340, w: 150, h: 22, minX: 780, maxX: 850, speed: 24, dir: -1, bobAmp: 18, bobSpeed: 0.85 }
      ],
      blocks: [],
      bouncePads: [],
      chests: [],
      checkpoints: [],
      enemies: [],
      collectibles: [],
      trees: []
    };
  }

  // ===================== 番外SP：第 11 关《向阳星草坪》· 好朋友的发光足球 =====================
  // 白昼草坪 + 彩虹弹簧云画风：射门开墙 → 彩虹塌陷长坡 → 贪吃星云果冻王竞技场（纯欢乐难度）
  function buildLevel11() {
    const platforms = [
      // === Zone 1: 星门草坪 · 追球段 (0 - 920) ===
      { x: 0, y: GROUND_Y, w: 920, h: 120 },
      { x: 380, y: 340, w: 150, h: 24 },
      // === Zone 2: 球门机关墙后的草坪 (960 - 1540) ===
      { x: 960, y: GROUND_Y, w: 580, h: 120 },
      { x: 1160, y: 336, w: 130, h: 22 },
      // === Zone 3: 彩虹加速长坡（塌陷砖桥，配合向阳星光加油冲刺） (1540 - 1900) ===
      // === Zone 4: 果冻王竞技场（无坠坑纯欢乐场） (1900 - 2400) ===
      { x: 1900, y: GROUND_Y, w: 500, h: 120 },
      { x: 2040, y: 330, w: 120, h: 24 },
      { x: 2300, y: 330, w: 100, h: 24 }
    ];

    const movingPlatforms = [];

    const blocks = [
      { x: 250, y: 332, w: 38, h: 38, kind: "q", reward: "potion" },
      // 彩虹塌陷砖桥（向阳星光加油 +18% 移速可轻松冲过）
      { x: 1560, y: 386, w: 42, h: 22, kind: "crumble" },
      { x: 1622, y: 372, w: 42, h: 22, kind: "crumble" },
      { x: 1684, y: 358, w: 42, h: 22, kind: "crumble" },
      { x: 1746, y: 344, w: 42, h: 22, kind: "crumble" },
      { x: 1808, y: 330, w: 42, h: 22, kind: "crumble" }
    ];

    const bouncePads = [
      { x: 480, y: GROUND_Y - 34, w: 54, h: 34, power: -700 },  // 弹上高台看球门靶
      { x: 1980, y: GROUND_Y - 34, w: 54, h: 34, power: -660 }  // 竞技场侧翼跳板
    ];

    const chests = [
      { x: 1440, y: GROUND_Y - 36, w: 42, h: 36, opened: false, reward: "gem" }
    ];

    // 球门机关：像素球门靶（soccer: true → 星萌射手弹跳足球命中开门；近战/20s 保底也可开，防卡关）
    const switches = [
      { x: 760, y: 296, w: 42, h: 42, gate: 0, soccer: true }
    ];
    const gates = [
      { x: 936, y: GROUND_Y - 148, w: 34, h: 148 } // 球门机关墙（挡住去路）
    ];

    const checkpoints = [
      { x: 985, y: GROUND_Y, lit: false, label: "向阳营地", bondPrecharge: true }
    ];

    // 低危杂兵：蝙蝠巡逻 + 赤炎浮灵（演示足球半空顶回火球弹幕）
    const enemies = [
      { type: "bat",      x: 620, y: 250, minX: 540, maxX: 880 },
      { type: "bat",      x: 1230, y: 240, minX: 1130, maxX: 1460 },
      { type: "firewisp", x: 1330, y: 286, minX: 1240, maxX: 1500 },
      { type: "firewisp", x: 1740, y: 250, minX: 1600, maxX: 1880 }
    ];

    const collectibles = [
      ...makeCoinRow(150, 405, 4, 34),
      ...makeCoinArc(455, 265, 5, 62, 26),
      // 彩虹长坡上空的幸运金币（加油冲刺时可顺路收）
      ...makeCoinRow(1568, 330, 4, 46),
      { x: 2100, y: 276, kind: "gem" }, // Gem：竞技场高台
      ...makeCoinRow(2210, 405, 4, 36)
    ];

    const trees = [90, 310, 560, 700, 1010, 1250, 1620, 1970, 2260];

    return {
      id: 11,
      name: "番外SP：向阳星草坪 · 好朋友的发光足球",
      theme: "forest",
      meadow: true, // 白昼草坪日光滤镜（渲染层叠加暖阳色调）
      width: 2400,
      height: 540,
      spawn: { x: 76, y: GROUND_Y - 72 },
      // 无 portal：本关内置果冻王 Boss（触发式），通关即番外结算
      platforms,
      movingPlatforms,
      blocks,
      bouncePads,
      chests,
      checkpoints,
      switches,
      gates,
      enemies,
      collectibles,
      trees,
      spBoss: {
        triggerX: 1950, // 越过此线 → 贪吃星云果冻王登场
        bossSpawn: { x: 2140, y: 330, minX: 1900, maxX: 2350, hp: 1600 }
      }
    };
  }

  global.GameLevels = {
    GROUND_Y,
    buildLevel1,
    buildBossLevel,
    buildLevel2,
    buildBoss2Level,
    buildLevel3,
    buildBoss3Level,
    buildLevel4,
    buildBoss4Level,
    buildLevel5,
    buildBoss5Level,
    buildLevel11
  };
})(window);
