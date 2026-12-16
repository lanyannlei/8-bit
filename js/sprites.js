// 16-Bit Pixel Art Sprite Manager & Procedural Pixel Matrix Baker
(function (global) {
  // ===== roundRect polyfill（Safari 16 / iOS 16 以下不支持 ctx.roundRect）=====
  // 仅补全本游戏用到的签名：roundRect(x, y, w, h, radius | [tl, tr, br, bl])，按规范自动收敛过大圆角
  if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
      const num = (v) => (typeof v === "number" && isFinite(v) ? v : (v && isFinite(v.x) && isFinite(v.y) ? Math.min(v.x, v.y) : 0));
      let list;
      if (radii === undefined || radii === null) list = [0, 0, 0, 0];
      else if (typeof radii === "number" || !Array.isArray(radii)) list = [num(radii)];
      else list = radii.map(num);
      let tl, tr, br, bl;
      if (list.length === 1) tl = tr = br = bl = list[0];
      else if (list.length === 2) { tl = br = list[0]; tr = bl = list[1]; }
      else if (list.length === 3) { tl = list[0]; tr = bl = list[1]; br = list[2]; }
      else { tl = list[0]; tr = list[1]; br = list[2]; bl = list[3]; }
      tl = Math.max(0, tl); tr = Math.max(0, tr); br = Math.max(0, br); bl = Math.max(0, bl);
      const scale = Math.min(1, Math.abs(w) / ((tl + tr) || 1), Math.abs(h) / ((bl + br) || 1),
        Math.abs(w) / ((tl + bl) || 1), Math.abs(h) / ((tr + br) || 1));
      tl *= scale; tr *= scale; br *= scale; bl *= scale;
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      if (tr) this.arcTo(x + w, y, x + w, y + tr, tr);
      this.lineTo(x + w, y + h - br);
      if (br) this.arcTo(x + w, y + h, x + w - br, y + h, br);
      this.lineTo(x + bl, y + h);
      if (bl) this.arcTo(x, y + h, x, y + h - bl, bl);
      this.lineTo(x, y + tl);
      if (tl) this.arcTo(x, y, x + tl, y, tl);
      this.closePath();
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  // Paint an ASCII pixel matrix onto an offscreen canvas with exact crisp pixels
  function bakeMatrix(rows, palette, scale = 2) {
    const h = rows.length;
    const w = rows[0].length;
    const c = makeCanvas(w * scale, h * scale);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const col = palette[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    return c;
  }

  // ===================== PIXEL MATRICES FOR 5 ENEMIES =====================
  const PAL_MUSH = {
    k: "#1d0f18", r: "#d92b3a", R: "#ff5757", d: "#96172a",
    w: "#fff6e5", s: "#f6d7b0", S: "#d4a87c", e: "#111118",
    y: "#ffe666", b: "#5c2e22"
  };

  const MUSH_F1 = [
    "....kkkkkkkk....",
    "..kkRRRRRRrrkk..",
    ".kRRwwRRRrrrwwk.",
    ".kRRwwRRRRrrwwk.",
    "kRRRRRRRRrrddrrk",
    "krrRRRRwwrrddddk",
    "kddrrrrwwrrddddk",
    ".kkkkkkkkkkkkkk.",
    "...kssssssssk...",
    "..ksskesseksSk..",
    "..ksskesseksSk..",
    "..kssssssssSSk..",
    "...kksssssskk...",
    "..kbbkk..kbbk...",
    "..kbbk....kbbk..",
    "..kkkk....kkkk.."
  ];
  const MUSH_F2 = [
    "....kkkkkkkk....",
    "..kkRRRRRRrrkk..",
    ".kRRwwRRRrrrwwk.",
    ".kRRwwRRRRrrwwk.",
    "kRRRRRRRRrrddrrk",
    "krrRRRRwwrrddddk",
    "kddrrrrwwrrddddk",
    ".kkkkkkkkkkkkkk.",
    "...kssssssssk...",
    "..ksskesseksSk..",
    "..ksskesseksSk..",
    "..kssssssssSSk..",
    "...kksssssskk...",
    "...kbbk..kbbk...",
    "...kbbk..kbbk...",
    "...kkkk..kkkk..."
  ];
  const MUSH_CHARGE = [
    "................",
    "....kkkkkkkk....",
    "..kkRRRRRRrrkk..",
    ".kRRwwRRRrrrwwk.",
    "kRRRRRRRRrrddrrk",
    "krrRRyywwyyddddk",
    "kddrrkkyykkddddk",
    ".kkkkkkkkkkkkkk.",
    "..ksskeyyekSSk..",
    "..kssskkkksSSk..",
    "..kssssssssSSk..",
    "..kbbkk..kkbbk..",
    ".kbbbkk..kkbbbk.",
    ".kkkkk....kkkkk.",
    "................",
    "................"
  ];
  const MUSH_SQUISH = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    ".kRRwwRRRRrrwwk.",
    "kRRRRRRRRrrddddk",
    "kddrrrrwwrrddddk",
    ".kkkkkkkkkkkkkk.",
    "..kssskkkksSSk..",
    "..kbbkkkkkkbbk..",
    "..kkkkkkkkkkkk.."
  ];

  const PAL_BEETLE = {
    k: "#0e1522", c: "#1ca8b8", C: "#56e5f0", d: "#11647a",
    w: "#e8ffff", g: "#f5c542", s: "#3c4b66", e: "#ff4f5a", o: "#ff9b3d"
  };
  const BEETLE_F1 = [
    ".....kkkkkk.....",
    "...kkCCCCCCkk...",
    "..kCCwwCCcccck..",
    ".kCCwCCccccccdk.",
    ".kCccccggccccdk.",
    "kCcccggCCggccddk",
    "kccggccccccggddk",
    "kddddddddddddddk",
    ".kkkkkkkkkkkkkk.",
    ".ksskessssssssk.",
    "kssskeessssssssk",
    "ksssssssssssssk.",
    ".kggkk....kggkk.",
    ".kggk......kggk.",
    ".kkkk......kkkk.",
    "................"
  ];
  const BEETLE_F2 = [
    ".....kkkkkk.....",
    "...kkCCCCCCkk...",
    "..kCCwwCCcccck..",
    ".kCCwCCccccccdk.",
    ".kCccccggccccdk.",
    "kCcccggCCggccddk",
    "kccggccccccggddk",
    "kddddddddddddddk",
    ".kkkkkkkkkkkkkk.",
    ".ksskessssssssk.",
    "kssskeessssssssk",
    "ksssssssssssssk.",
    "...kggk..kggk...",
    "...kggk..kggk...",
    "...kkkk..kkkk...",
    "................"
  ];
  const BEETLE_SHELL1 = [
    "................",
    "................",
    "................",
    "....kkkkkkkk....",
    "..kkCCCCCCCCkk..",
    ".kCCwwCCcccccck.",
    "kCCwCCccggccccdk",
    "kCccccggCCggcddk",
    "kcccggccccccgddk",
    "kddddddddddddddk",
    "kddddggggggddddk",
    ".kkkkkkkkkkkkkk.",
    "................",
    "................",
    "................",
    "................"
  ];
  const BEETLE_SHELL2 = [
    "................",
    "................",
    "................",
    "....kkkkkkkk....",
    "..kkccCCCCCCkk..",
    ".kccccwwCCcccck.",
    "kccggccwCCccccdk",
    "kggCCggcccccccdd",
    "kccccggccccggddk",
    "kddddddddddddddk",
    "kddggggddddddggk",
    ".kkkkkkkkkkkkkk.",
    "................",
    "................",
    "................",
    "................"
  ];

  const PAL_SPITTER = {
    k: "#160d1f", p: "#9c32c9", P: "#db66ff", d: "#5c1780",
    w: "#ffffff", g: "#34b856", G: "#68eb7c", s: "#1e6e36",
    r: "#ff3b6b", y: "#ffe054"
  };
  const SPITTER_F1 = [
    "...kkkk..kkkk...",
    "..kPPPPkkPPPPk..",
    ".kPPwwPppPPpppk.",
    "kPPwPppkkpppdddk",
    "kPpppkkwwkkppddk",
    "kpppkrrrrrrkpddk",
    "kddpkrrwwrrkpddk",
    ".kddkrrrrrrkddk.",
    "..kddkkkkkkddk..",
    "...kddddddddk...",
    "....kkGGGGkk....",
    "..kkGGggggGGkk..",
    ".kGGgksggskgGGk.",
    "..kkk.kggk.kkk..",
    "......kggk......",
    ".....kssssk....."
  ];
  const SPITTER_F2 = [
    "..kkkk....kkkk..",
    ".kPPPPk..kPPPPk.",
    "kPPwwPpk.kPPpppk",
    "kPppkkwwkwwkkddk",
    "kppkrrrrrrrrkpdk",
    "kppkrrryyrrrkpdk",
    "kddkrrrrrrrrkddk",
    ".kddkkwwwwkkddk.",
    "..kddddddddddk..",
    "...kkddddddkk...",
    "....kkGGGGkk....",
    "..kkGGggggGGkk..",
    ".kGGgksggskgGGk.",
    "..kkk.kggk.kkk..",
    "......kggk......",
    ".....kssssk....."
  ];

  const PAL_BAT = {
    k: "#120c21", v: "#5a35a6", V: "#9366f5", d: "#331b69",
    e: "#ffe24d", r: "#ff4757", w: "#ffffff"
  };
  const BAT_F1 = [
    "k..............k",
    "kk...k....k...kk",
    "kVk.kVk..kVk.kVk",
    "kVVkkVVkkVVkkVVk",
    "kVVVvVVVVVVvVVVk",
    ".kVVvVekkeVvVVk.",
    ".kdvvVrwwrVvddk.",
    "..kddVVVVVVddk..",
    "...kddvwwvddk...",
    "....kkddddkk....",
    ".....k.kk.k.....",
    "................"
  ];
  const BAT_F2 = [
    "................",
    ".....k....k.....",
    "....kVk..kVk....",
    "...kVVVkkVVVk...",
    "..kVVVVVVVVVVk..",
    ".kVVvVekkeVvVVk.",
    "kVVvvVrwwrVvVVVk",
    "kVVvddVVVVddvVVk",
    "kdd..kdvvdk..ddk",
    "kk....kkkk....kk",
    "k.....k..k.....k",
    "................"
  ];

  const PAL_IMP = {
    k: "#1a0b0e", f: "#ff661a", F: "#ffd447", r: "#d62424",
    d: "#542228", s: "#85383e", e: "#fff066", c: "#433b4a", C: "#7c708a"
  };
  const IMP_F1 = [
    ".....kF..Fk.....",
    "....kfFffFfk....",
    "...kffFFFFffk...",
    "..kffrrrrrrffk..",
    "..kCCCCCCCCCCk..",
    "..kCccccccccCk..",
    "..ksssekkesSSk..",
    "..kssskkkksSSk..",
    ".kddssssssssddk.",
    ".kddkrrrrrrkddk.",
    "..kk.krrrrk.kk..",
    ".....kddddk.....",
    "....kdd..ddk....",
    "....kcc..cck....",
    "...kccc..ccck...",
    "...kkkk..kkkk..."
  ];
  const IMP_F2 = [
    "....kF....Fk....",
    "...kfFfkfkFfk...",
    "...kffFFFFffk...",
    "..kffrrrrrrffk..",
    "..kCCCCCCCCCCk..",
    "..kCccccccccCk..",
    "..ksssekkesSSk..",
    "..kssskkkksSSk..",
    ".kddssssssssddk.",
    "kdddkrrrrrrkdddk",
    ".kkk.krrrrk.kkk.",
    ".....kddddk.....",
    ".....kddddk.....",
    "....kcc..cck....",
    "....kcc..cck....",
    "....kkk..kkk...."
  ];

  // ===================== 第二关：寒冰遗迹 冰系小怪 =====================
  const PAL_ICESLIME = {
    k: "#0b2440", c: "#3fc6ff", C: "#a8f0ff", d: "#1a5f9e",
    w: "#ffffff", e: "#0a1a30", b: "#2a86c8", y: "#e8fbff"
  };
  const ICESLIME_F1 = [
    "................",
    ".....kkkkkk.....",
    "...kkCCCCCCkk...",
    "..kCCwwwwwwCck..",
    ".kCCwwwwwwwwCk..",
    "kCCCCCCCCCCCCdk.",
    "kCCekkCCkkCedk..",
    "kCCekkCCkkCedk..",
    "kCCCCCCCCCCCCdk.",
    "kcCCCCCCCCCCcdk.",
    "kccCCCCCCCCcddk.",
    ".kccccccccccdk..",
    "..kkddddddddk...",
    "...kkkkkkkkk....",
    "................",
    "................"
  ];
  const ICESLIME_F2 = [
    "................",
    "................",
    "....kkkkkkkk....",
    "..kkCCCCCCCCkk..",
    ".kCCwwwwwwwwCk..",
    "kCCCCCCCCCCCCdk.",
    "kCCekkCCkkCedk..",
    "kCCekkCCkkCedk..",
    "kCCCCCCCCCCCCdk.",
    "kbCCCCCCCCCCbdk.",
    "kbbCCCCCCCCbddk.",
    "kkbbbbbbbbbbddk.",
    ".kkkkkkkkkkkk...",
    "................",
    "................",
    "................"
  ];
  const ICESLIME_SQUISH = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "....kkkkkkkk....",
    "..kkCCCCCCCCkk..",
    ".kCCwwwwwwwwCk..",
    "kCCCCCCCCCCCCdk.",
    "kCCekkCCkkCedk..",
    "kkbbbbbbbbbbddk.",
    ".kkkkkkkkkkkk...",
    "................"
  ];

  const PAL_FROSTBAT = {
    k: "#0c1e3c", v: "#2a6bb5", V: "#6fc9f5", d: "#173c6e",
    e: "#eafcff", r: "#9fe6ff", w: "#ffffff", i: "#bfeaff"
  };
  const FROSTBAT_F1 = [
    "k..............k",
    "kk...k....k...kk",
    "kVi.kVi..kVi.kVi",
    "kVVkkVVkkVVkkVVk",
    "kVVVvVVVVVVvVVVk",
    ".kVVvVekkeVvVVk.",
    ".kdvvVrwwrVvddk.",
    "..kddVVVVVVddk..",
    "...kddvwwvddk...",
    "....kkddddkk....",
    ".....k.kk.k.....",
    "................"
  ];
  const FROSTBAT_F2 = [
    "................",
    ".....k....k.....",
    "....kVi..kVi....",
    "...kVVVkkVVVk...",
    "..kVVVVVVVVVVk..",
    ".kVVvVekkeVvVVk.",
    "kVVvvVrwwrVvVVVk",
    "kVVvddVVVVddvVVk",
    "kdd..kdvvdk..ddk",
    "kk....kkkk....kk",
    "k..i...k..k...i.",
    "................"
  ];

  const PAL_ICEGOLEM = {
    k: "#0d2444", f: "#8fd8f5", F: "#eafcff", r: "#2a7cc4",
    d: "#1c4c80", s: "#3c77b5", e: "#0a1a30", c: "#234a75", C: "#4c8fd0"
  };
  const ICEGOLEM_F1 = [
    ".....kF..Fk.....",
    "....kfFffFfk....",
    "...kffFFFFffk...",
    "..kffrrrrrrffk..",
    "..kCCCCCCCCCCk..",
    "..kCccccccccCk..",
    "..ksssekkesSSk..",
    "..kssskkkksSSk..",
    ".kddssssssssddk.",
    ".kddkrrrrrrkddk.",
    "..kk.krrrrk.kk..",
    ".....kddddk.....",
    "....kdd..ddk....",
    "....kcc..cck....",
    "...kccc..ccck...",
    "...kkkk..kkkk..."
  ];
  const ICEGOLEM_F2 = [
    "....kF....Fk....",
    "...kfFfkfkFfk...",
    "...kffFFFFffk...",
    "..kffrrrrrrffk..",
    "..kCCCCCCCCCCk..",
    "..kCccccccccCk..",
    "..ksssekkesSSk..",
    "..kssskkkksSSk..",
    ".kddssssssssddk.",
    "kdddkrrrrrrkdddk",
    ".kkk.krrrrk.kkk.",
    ".....kddddk.....",
    ".....kddddk.....",
    "....kcc..cck....",
    "....kcc..cck....",
    "....kkk..kkk...."
  ];

  // Collectibles & Props Matrices
  const PAL_GEM = { k: "#0b2247", b: "#1da4ff", B: "#73e7ff", w: "#ffffff", d: "#0f5cb8" };
  const GEM_M = [
    "....kkkk....",
    "...kBBBBk...",
    "..kBBwwBBk..",
    ".kBBwBBbbbk.",
    "kBBBBBbbbbbk",
    "kbbBBBBbbbdk",
    ".kbbbbbbddk.",
    "..kbbbbddk..",
    "...kbbddk...",
    "....kddk....",
    ".....kk.....",
    "............"
  ];

  const PAL_POTION = { k: "#26121b", c: "#c98b49", g: "#cbeeff", r: "#e82c42", R: "#ff6b7a", w: "#ffffff", d: "#8c1227" };
  const POTION_M = [
    "....kkkk....",
    "....kcck....",
    "...kkggkk...",
    "....kggk....",
    "...kggggk...",
    "..kgRRRRgk..",
    ".kgRwwRRrgk.",
    ".kgRRRRrrgk.",
    ".kgrrrrrdgk.",
    ".kgrrrrddgk.",
    "..kgddddgk..",
    "...kkkkkk..."
  ];

  const PAL_ICEORB = { k: "#0a2a4a", c: "#34d0ff", C: "#a6f6ff", w: "#ffffff", b: "#1876d4" };
  const ICEORB_M = [
    ".....kk.....",
    "....kCCk....",
    "...kCwwCk...",
    ".kkCCwwCCkk.",
    "kCCCwwwwCCCk",
    "kccCwwwwCcck",
    ".kkccCCcckk.",
    "...kcbcck...",
    "....kbbk....",
    ".....kk....."
  ];

  const PAL_CHEST = { k: "#1f120b", g: "#f5b82e", G: "#fff085", b: "#8a481f", B: "#b8672e", d: "#592b10" };
  const CHEST_CLOSED = [
    "..kkkkkkkkkkkk..",
    ".kGGGGGGGGGGGGk.",
    "kGbbbbbbbbbbbbGk",
    "kGBBBBBBBBBBBBGk",
    "kGbbbbGGGGbbbbGk",
    "kGGGGGGkkGGGGGGk",
    "kGbbbbGkkGbbbbGk",
    "kGbbbbGGGGbbbbGk",
    "kGddddddddddddGk",
    "kGbbbbbbbbbbbbGk",
    "kGGGGGGGGGGGGGGk",
    ".kkkkkkkkkkkkkk."
  ];
  const CHEST_OPEN = [
    ".kkkkkkkkkkkkkk.",
    "kGddddddddddddGk",
    "kGbbbbbbbbbbbbGk",
    "kGGGGGGGGGGGGGGk",
    ".kkkkkkkkkkkkkk.",
    "kGGGGGyyyyGGGGGk",
    "kGbbbGGGGGGbbbGk",
    "kGbbbbGGGGbbbbGk",
    "kGddddddddddddGk",
    "kGbbbbbbbbbbbbGk",
    "kGGGGGGGGGGGGGGk",
    ".kkkkkkkkkkkkkk."
  ];

  // ===================== 第三关：熔核星殿 小怪像素矩阵 =====================
  const PAL_EMBERSLIME = {
    k: "#22090a", d: "#7c1e12", R: "#c93a1e", r: "#ff7a33",
    y: "#ffd24d", w: "#ffe9c9"
  };
  const EMBERSLIME_F1 = [
    "................",
    ".....kkkkkk.....",
    "....kRRRRRRk....",
    "...kRRRyyRRRk...",
    "..kRRRRyyRRRRk..",
    "..kRRRRRRRRRRk..",
    ".kRRwRRRRRRwRRk.",
    ".kRRwRRRRRRwRRk.",
    ".kRRRRRRRRRRRRk.",
    ".kRrRRRRRRRRrRk.",
    "kkRRrRRRRRRrRRkk",
    "kRRRRRRRRRRRRRRk",
    ".kRRRRRRRRRRRRk.",
    "..kkRRRRRRRRkk..",
    "...kkkkkkkkkk...",
    "................"
  ];
  const EMBERSLIME_F2 = [
    "................",
    "................",
    "....kkkkkkkk....",
    "...kRRRRRRRRk...",
    "..kRRRyyRRRRRk..",
    "..kRRRyyRRRRRk..",
    ".kRRRRRRRRRRRRk.",
    ".kRRwRRRRRRwRRk.",
    ".kRRRRRRRRRRRRk.",
    "kkRRrRRRRRRrRRkk",
    "kRRRRRRRRRRRRRRk",
    ".kRRRRRRRRRRRRk.",
    "..kkRRRRRRRRkk..",
    "...kkkkkkkkkk...",
    "................",
    "................"
  ];
  const EMBERSLIME_SQUISH = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    ".kRRRRRRRRRRRRk.",
    "kRRRyyRRRRyyRRRk",
    "kRRRyyRRRRyyRRRk",
    "kRRRRRRRRRRRRRRk",
    "kRrRRRRRRRRRRrRk",
    "kRRRRRRRRRRRRRRk",
    "kkkkkkkkkkkkkkkk",
    "................",
    "................",
    "................"
  ];

  const PAL_FIREWISP = {
    k: "#2a0c08", R: "#e8481c", r: "#ff8a2c", y: "#ffd24d", w: "#fff3cf"
  };
  const FIREWISP_F1 = [
    "....k......k....",
    "...kkk....kkk...",
    "..kkRkkkkkkRkk..",
    ".kkRRRRRRRRRRkk.",
    ".kRRRwRRRRwRRRk.",
    "kRRRRwRRRRwRRRRk",
    "kRRRRRRRRRRRRRRk",
    "kRrRRRRRRRRRRrRk",
    "kRrRRRRyyRRRRrRk",
    "kkRRRRyyyyRRRRkk",
    ".kRRRRyyyyRRRRk.",
    "..kkRRRRRRRRkk..",
    "...kkRRRRRRkk...",
    ".....kkkkkk.....",
    "................",
    "................"
  ];
  const FIREWISP_F2 = [
    "................",
    "....k......k....",
    "...kkk....kkk...",
    "..kkRkkkkkkRkk..",
    ".kkRRRRRRRRRRkk.",
    ".kRRRwRRRRwRRRk.",
    "kRRRRwRRRRwRRRRk",
    "kRRRRRRRRRRRRRRk",
    "kRrRRRRRRRRRRrRk",
    "kkRRRRyyyyRRRRkk",
    ".kRRRRyyyyRRRRk.",
    "..kkRRRRRRRRkk..",
    "...kkRRRRRRkk...",
    ".....kkkkkk.....",
    "................",
    "................"
  ];

  const PAL_SHIELD = {
    k: "#120a1c", G: "#4a3a68", g: "#6e5796", s: "#2c2140",
    S: "#8c76b8", d: "#241a36", y: "#ffcf5c", w: "#d9cff2"
  };
  const SHIELDGOLEM_F1 = [
    ".....kkkkkk.....",
    "....kGGGGGGk....",
    "....kgssssgk....",
    "....kgsyysgk....",
    "..kkkgssssgkkk..",
    ".kSSkGGGGGGGkkkk",
    "kSSSkGGGGGGGGkkk",
    "kSwwkGgGGGGgGkkk",
    "kSwwkGGgddgGGkkk",
    "kSwwkGGgddgGGkkk",
    "kSSSkGGGGGGGGkkk",
    ".kSSkkGGGGGGkkk.",
    "..kkkkkddddkkkk.",
    "......kdkkdk....",
    "......kkkkkk....",
    "................"
  ];
  const SHIELDGOLEM_F2 = [
    "................",
    ".....kkkkkk.....",
    "....kGGGGGGk....",
    "....kgssssgk....",
    "....kgsyysgk....",
    "..kkkgssssgkkk..",
    ".kSSkGGGGGGGkkkk",
    "kSSSkGGGGGGGGkkk",
    "kSwwkGgGGGGgGkkk",
    "kSwwkGGgddgGGkkk",
    "kSSSkGGGGGGGGkkk",
    ".kkkkkGGGGGGkkkk",
    "......kddddkkk..",
    "......kdkkdk....",
    "......kkkkkk....",
    "................"
  ];
  const SHIELDGOLEM_BLOCK = [
    "..kkkkkkkkkk....",
    ".kSSSSSSSSSSk...",
    "kSwwwwwwwwwwSk..",
    "kSwwwwwwwwwwSk..",
    "kSwwwwwwwwwwSk..",
    "kSwwkkkkkkwwSk..",
    "kSwwkGGGGGwwSk..",
    "kSwwkGsssswwSk..",
    "kSwwkGsyyswwSk..",
    "kSwwkGsssswwSk..",
    "kSwwkGGGGGwwSk..",
    ".kSwwkkkkkwwSk..",
    "..kkkkkkkkkkkk..",
    ".....kGGGGk.....",
    ".....kkkkkk.....",
    "................"
  ];

  class SpriteBank {
    constructor() {
      this.hero = {};
      this.companions = {};
      this.cutscene = null;
      this.loadedCount = 0;
      this.totalToLoad = 13;
      this.ready = false;

      // OPT-10：精灵矩阵按需烘焙——首帧只生成主角图片与即时绘制件，小怪/物品矩阵推迟到首次访问或空闲时段
      this._enemyBank = null;
      this._itemsBank = null;

      this._loadImages();

      // 标题页空闲时预热，游玩中零等待（requestIdleCallback 兜底 setTimeout）
      const warmBanks = () => { try { void this.enemies; void this.items; } catch (e) {} };
      if (window.requestIdleCallback) window.requestIdleCallback(warmBanks, { timeout: 4000 });
      else setTimeout(warmBanks, 1500);
    }

    get enemies() {
      if (!this._enemyBank) this._enemyBank = this._bakeEnemies();
      return this._enemyBank;
    }
    get items() {
      if (!this._itemsBank) this._itemsBank = this._bakeItems();
      return this._itemsBank;
    }

    _bakeEnemies() {
      return {
        mushroom: [
          bakeMatrix(MUSH_F1, PAL_MUSH, 2),
          bakeMatrix(MUSH_F2, PAL_MUSH, 2),
          bakeMatrix(MUSH_CHARGE, PAL_MUSH, 2),
          bakeMatrix(MUSH_SQUISH, PAL_MUSH, 2)
        ],
        beetle: [
          bakeMatrix(BEETLE_F1, PAL_BEETLE, 2),
          bakeMatrix(BEETLE_F2, PAL_BEETLE, 2),
          bakeMatrix(BEETLE_SHELL1, PAL_BEETLE, 2),
          bakeMatrix(BEETLE_SHELL2, PAL_BEETLE, 2)
        ],
        spitter: [
          bakeMatrix(SPITTER_F1, PAL_SPITTER, 2),
          bakeMatrix(SPITTER_F2, PAL_SPITTER, 2)
        ],
        bat: [
          bakeMatrix(BAT_F1, PAL_BAT, 2),
          bakeMatrix(BAT_F2, PAL_BAT, 2)
        ],
        imp: [
          bakeMatrix(IMP_F1, PAL_IMP, 2),
          bakeMatrix(IMP_F2, PAL_IMP, 2)
        ],
        iceslime: [
          bakeMatrix(ICESLIME_F1, PAL_ICESLIME, 2),
          bakeMatrix(ICESLIME_F2, PAL_ICESLIME, 2),
          bakeMatrix(ICESLIME_SQUISH, PAL_ICESLIME, 2)
        ],
        frostbat: [
          bakeMatrix(FROSTBAT_F1, PAL_FROSTBAT, 2),
          bakeMatrix(FROSTBAT_F2, PAL_FROSTBAT, 2)
        ],
        icegolem: [
          bakeMatrix(ICEGOLEM_F1, PAL_ICEGOLEM, 2),
          bakeMatrix(ICEGOLEM_F2, PAL_ICEGOLEM, 2)
        ],
        emberslime: [
          bakeMatrix(EMBERSLIME_F1, PAL_EMBERSLIME, 2),
          bakeMatrix(EMBERSLIME_F2, PAL_EMBERSLIME, 2),
          bakeMatrix(EMBERSLIME_SQUISH, PAL_EMBERSLIME, 2)
        ],
        firewisp: [
          bakeMatrix(FIREWISP_F1, PAL_FIREWISP, 2),
          bakeMatrix(FIREWISP_F2, PAL_FIREWISP, 2)
        ],
        shieldgolem: [
          bakeMatrix(SHIELDGOLEM_F1, PAL_SHIELD, 2),
          bakeMatrix(SHIELDGOLEM_F2, PAL_SHIELD, 2),
          bakeMatrix(SHIELDGOLEM_BLOCK, PAL_SHIELD, 2)
        ]
      };
    }

    _bakeItems() {
      return {
        gem: bakeMatrix(GEM_M, PAL_GEM, 2),
        potion: bakeMatrix(POTION_M, PAL_POTION, 2),
        iceOrb: bakeMatrix(ICEORB_M, PAL_ICEORB, 3),
        chestClosed: bakeMatrix(CHEST_CLOSED, PAL_CHEST, 3),
        chestOpen: bakeMatrix(CHEST_OPEN, { ...PAL_CHEST, y: "#ffe97a" }, 3)
      };
    }

    _loadImages() {
      // 素材全部由 index.html 里的 <img> 静态预载（发布/打包链路只认 HTML 里的 src），
      // 这里直接复用那些 DOM 图片元素给 canvas 绘制；仅当预载节点缺失时才回退到 new Image()。
      const heroFiles = {
        portrait: ["asset-hero-portrait", "assets/hero/hero_portrait.png"],
        idle: ["asset-hero-idle", "assets/hero/hero_idle.png"],
        run1: ["asset-hero-run1", "assets/hero/hero_run_1.png"],
        run2: ["asset-hero-run2", "assets/hero/hero_run_2.png"],
        jump: ["asset-hero-jump", "assets/hero/hero_jump.png"],
        attack: ["asset-hero-attack", "assets/hero/hero_attack.png"],
        hurt: ["asset-hero-hurt", "assets/hero/hero_hurt.png"],
        victory: ["asset-hero-victory", "assets/hero/hero_victory.png"]
      };

      const done = () => {
        this.loadedCount++;
        if (this.loadedCount >= this.totalToLoad) this.ready = true;
      };

      const bind = (el, assign) => {
        if (el.complete && el.naturalWidth > 0) { assign(el); done(); return; }
        el.addEventListener("load", () => { assign(el); done(); }, { once: true });
        el.addEventListener("error", () => done(), { once: true });
      };

      Object.keys(heroFiles).forEach((key) => {
        const [elId, src] = heroFiles[key];
        const el = document.getElementById(elId);
        if (el) {
          bind(el, (img) => { this.hero[key] = img; });
        } else {
          const img = new Image();
          img.onload = () => { this.hero[key] = img; done(); };
          img.onerror = () => { done(); };
          img.src = src;
        }
      });

      const cutEl = document.getElementById("asset-cutscene");
      if (cutEl) {
        bind(cutEl, (img) => { this.cutscene = img; });
      } else {
        const cut = new Image();
        cut.onload = () => { this.cutscene = cut; done(); };
        cut.onerror = () => { done(); };
        cut.src = "assets/cutscene.jpg";
      }

      // 星光伙伴真实像素素材（第五关资源包）：6×1 精灵条 + 512 立绘
      const compFiles = {
        guardianStrip: ["asset-guardian-strip", "assets/heroes/guardian/guardian_strip_128px.png"],
        guardianPortrait: ["asset-guardian-portrait", "assets/heroes/guardian/guardian_portrait_512.png"],
        mageStrip: ["asset-mage-strip", "assets/heroes/mage/mage_strip_128px.png"],
        magePortrait: ["asset-mage-portrait", "assets/heroes/mage/mage_portrait_512.png"]
      };
      Object.keys(compFiles).forEach((key) => {
        const [elId, src] = compFiles[key];
        const el = document.getElementById(elId);
        if (el) {
          bind(el, (img) => { this.companions[key] = img; });
        } else {
          const img = new Image();
          img.onload = () => { this.companions[key] = img; done(); };
          img.onerror = () => { done(); };
          img.src = src;
        }
      });
    }

    // Draw rich 16-bit tiled grass / volcano terrain block
    drawPlatform(ctx, p, theme, time) {
      const x = Math.round(p.x), y = Math.round(p.y), w = Math.round(p.w), h = Math.round(p.h);
      if (theme === "boss") {
        // Volcanic dark basalt platform with glowing ember seams
        ctx.fillStyle = "#191220";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#2b2038";
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        // Stone blocks pattern
        const tw = 32;
        for (let tx = x; tx < x + w; tx += tw) {
          const bw = Math.min(tw, x + w - tx);
          ctx.fillStyle = "#3c2d4d";
          ctx.fillRect(tx + 2, y + 2, bw - 4, 8);
          ctx.fillStyle = "#5a4370";
          ctx.fillRect(tx + 3, y + 2, bw - 6, 3);
          ctx.fillStyle = "#150e1c";
          ctx.fillRect(tx + bw - 2, y + 2, 2, h - 4);
          if (h > 28) {
            for (let ty = y + 18; ty < y + h - 8; ty += 20) {
              ctx.fillStyle = "#22182e";
              ctx.fillRect(tx + 4, ty, Math.max(4, bw - 8), 14);
              if (((tx / 32 + ty) % 3) === 0) {
                ctx.fillStyle = "rgba(255, 110, 30, 0.35)";
                ctx.fillRect(tx + 8, ty + 6, Math.min(10, bw - 12), 2);
              }
            }
          }
        }
        // Top molten rim highlight
        ctx.fillStyle = "#ff6a2b";
        ctx.fillRect(x, y, w, 2);
        return;
      }

      if (theme === "boss2") {
        // Frozen throne arena: dark glacier stone with glowing cyan seams
        ctx.fillStyle = "#0c1830";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#1a3054";
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        const tw = 32;
        for (let tx = x; tx < x + w; tx += tw) {
          const bw = Math.min(tw, x + w - tx);
          ctx.fillStyle = "#27456f";
          ctx.fillRect(tx + 2, y + 2, bw - 4, 8);
          ctx.fillStyle = "#3f6c9e";
          ctx.fillRect(tx + 3, y + 2, bw - 6, 3);
          ctx.fillStyle = "#0a1428";
          ctx.fillRect(tx + bw - 2, y + 2, 2, h - 4);
          if (h > 28) {
            for (let ty = y + 18; ty < y + h - 8; ty += 20) {
              ctx.fillStyle = "#16294a";
              ctx.fillRect(tx + 4, ty, Math.max(4, bw - 8), 14);
              if (((tx / 32 + ty) % 3) === 0) {
                ctx.fillStyle = "rgba(110, 210, 255, 0.35)";
                ctx.fillRect(tx + 8, ty + 6, Math.min(10, bw - 12), 2);
              }
            }
          }
        }
        ctx.fillStyle = "#aef4ff";
        ctx.fillRect(x, y, w, 2);
        return;
      }

      if (theme === "ice") {
        // Frozen glacier soil with slippery blue ice cap + snow dust
        ctx.fillStyle = "#0e2440";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#1d4272";
        ctx.fillRect(x + 2, y + 8, w - 4, Math.max(4, h - 10));

        const tile = 32;
        for (let tx = x; tx < x + w; tx += tile) {
          const bw = Math.min(tile, x + w - tx);
          for (let ty = y + 12; ty < y + h - 4; ty += 20) {
            const bh = Math.min(16, y + h - 4 - ty);
            const odd = (((tx - x) / tile + (ty - y) / 20) | 0) % 2 === 0;
            ctx.fillStyle = odd ? "#2b5580" : "#1d4272";
            ctx.fillRect(tx + 4, ty + 2, Math.max(4, bw - 8), Math.max(4, bh - 4));
            ctx.fillStyle = odd ? "#3c6c9e" : "#2b5580";
            ctx.fillRect(tx + 5, ty + 2, Math.max(2, bw - 12), 3);
          }
        }

        // Slippery pale-blue ice cap with sparkle pixels
        ctx.fillStyle = "#3c86c4";
        ctx.fillRect(x, y + 6, w, 8);
        ctx.fillStyle = "#8fd8f5";
        ctx.fillRect(x, y + 2, w, 8);
        ctx.fillStyle = "#e8faff";
        ctx.fillRect(x + 2, y, w - 4, 4);
        for (let gx = x + 6; gx < x + w - 8; gx += 18) {
          if (((gx / 18) | 0) % 3 === 0) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(gx, y - 2, 3, 3);
          }
          ctx.fillStyle = "#bfeaff";
          ctx.fillRect(gx + 3, y + 3, 6, 2);
        }
        return;
      }

      if (theme === "spire" || theme === "boss4") {
        // 星穹石台：深空靛蓝 + 霓虹星青缝 + 辉金棱线
        ctx.fillStyle = "#10122e";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#1b2050";
        ctx.fillRect(x + 2, y + 8, w - 4, Math.max(4, h - 10));
        const tw = 32;
        for (let tx = x; tx < x + w; tx += tw) {
          const bw = Math.min(tw, x + w - tx);
          for (let ty = y + 12; ty < y + h - 4; ty += 20) {
            const bh = Math.min(16, y + h - 4 - ty);
            const odd = (((tx - x) / tw + (ty - y) / 20) | 0) % 2 === 0;
            ctx.fillStyle = odd ? "#252b62" : "#1b2050";
            ctx.fillRect(tx + 4, ty + 2, Math.max(4, bw - 8), Math.max(4, bh - 4));
            ctx.fillStyle = odd ? "#31397c" : "#252b62";
            ctx.fillRect(tx + 5, ty + 2, Math.max(2, bw - 12), 3);
            if (((tx / 32 + ty) % 3) === 0) {
              ctx.fillStyle = "rgba(124, 242, 255, 0.4)";
              ctx.fillRect(tx + 8, ty + 6, Math.min(10, bw - 12), 2);
            }
          }
        }
        // 星青顶沿 + 辉金棱线
        ctx.fillStyle = "#2f6f8f";
        ctx.fillRect(x, y + 4, w, 6);
        ctx.fillStyle = "#7cf2ff";
        ctx.fillRect(x, y, w, 3);
        ctx.fillStyle = "#ffe866";
        for (let gx = x + 10; gx < x + w - 8; gx += 46) {
          ctx.fillRect(gx, y + 6, 3, 3);
        }
        return;
      }

      if (theme === "citadel" || theme === "boss3") {
        // 黑曜石平台：紫黑曜岩 + 熔岩缝隙 + 星晶碎光
        ctx.fillStyle = "#170b20";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#2b1640";
        ctx.fillRect(x + 2, y + 8, w - 4, Math.max(4, h - 10));
        const tw = 32;
        for (let tx = x; tx < x + w; tx += tw) {
          const bw = Math.min(tw, x + w - tx);
          for (let ty = y + 12; ty < y + h - 4; ty += 20) {
            const bh = Math.min(16, y + h - 4 - ty);
            const odd = (((tx - x) / tw + (ty - y) / 20) | 0) % 2 === 0;
            ctx.fillStyle = odd ? "#3a2154" : "#2b1640";
            ctx.fillRect(tx + 4, ty + 2, Math.max(4, bw - 8), Math.max(4, bh - 4));
            ctx.fillStyle = odd ? "#4c2c6e" : "#3a2154";
            ctx.fillRect(tx + 5, ty + 2, Math.max(2, bw - 12), 3);
          }
        }
        // 熔岩缝隙发光
        for (let gx = x + 10; gx < x + w - 12; gx += 26) {
          if (((gx / 26) | 0) % 3 === 1) {
            ctx.fillStyle = "rgba(255, 110, 30, 0.55)";
            ctx.fillRect(gx, y + h - 12, 12, 3);
          }
        }
        // 顶部黑曜石棱面 + 星晶碎光
        ctx.fillStyle = "#43286b";
        ctx.fillRect(x, y + 2, w, 8);
        ctx.fillStyle = "#6e44a8";
        ctx.fillRect(x + 2, y, w - 4, 4);
        for (let gx = x + 8; gx < x + w - 8; gx += 22) {
          if (((gx / 22) | 0) % 4 === 0) {
            ctx.fillStyle = "#9fd8ff";
            ctx.fillRect(gx, y - 2, 3, 3);
          }
        }
        return;
      }

      // Forest 16-bit soil & grass tile
      ctx.fillStyle = "#261510";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#5c3420";
      ctx.fillRect(x + 2, y + 8, w - 4, Math.max(4, h - 10));

      // Pebble & brick rock texture inside dirt
      const tile = 32;
      for (let tx = x; tx < x + w; tx += tile) {
        const bw = Math.min(tile, x + w - tx);
        for (let ty = y + 12; ty < y + h - 4; ty += 20) {
          const bh = Math.min(16, y + h - 4 - ty);
          const odd = (((tx - x) / tile + (ty - y) / 20) | 0) % 2 === 0;
          ctx.fillStyle = odd ? "#734229" : "#4d2a19";
          ctx.fillRect(tx + 4, ty + 2, Math.max(4, bw - 8), Math.max(4, bh - 4));
          ctx.fillStyle = odd ? "#8c5334" : "#613621";
          ctx.fillRect(tx + 5, ty + 2, Math.max(2, bw - 12), 3);
        }
      }

      // Lush 3-tone pixel grass cap with overhanging tufts
      ctx.fillStyle = "#1c5e2d";
      ctx.fillRect(x, y + 6, w, 8);
      ctx.fillStyle = "#3ba844";
      ctx.fillRect(x, y + 2, w, 8);
      ctx.fillStyle = "#7ee85a";
      ctx.fillRect(x + 2, y, w - 4, 4);

      for (let gx = x + 4; gx < x + w - 8; gx += 16) {
        ctx.fillStyle = "#3ba844";
        ctx.fillRect(gx, y + 9, 8, 5);
        ctx.fillStyle = "#1c5e2d";
        ctx.fillRect(gx + 2, y + 12, 4, 4);
        if (((gx / 16) | 0) % 3 === 0) {
          // Tiny grass blade on top
          ctx.fillStyle = "#9eff6b";
          ctx.fillRect(gx + 2, y - 3, 2, 3);
          ctx.fillRect(gx + 5, y - 2, 2, 2);
        }
      }
    }

    // Draw interactive blocks: 'q' (Question), 'brick' (Breakable), 'crumble' (Fragile bridge)
    drawBlock(ctx, b, time, theme) {
      if (b.broken) return;
      const icy = theme === "ice" || theme === "boss2";
      const shakeX = b.shakeTimer > 0 ? Math.sin(time * 65) * 3 : 0;
      const x = Math.round(b.x + shakeX);
      const y = Math.round(b.y + (b.bumpY || 0));
      const w = b.w, h = b.h;

      if (b.kind === "q") {
        if (b.used) {
          ctx.fillStyle = icy ? "#183054" : "#2b2838";
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = icy ? "#3c6c9e" : "#59546e";
          ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
          ctx.fillStyle = icy ? "#27456f" : "#3c384d";
          ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
          return;
        }
        const pulse = Math.sin(time * 6) > 0;
        ctx.fillStyle = icy ? "#123a66" : "#4d2306";
        ctx.fillRect(x, y, w, h);
        if (icy) {
          ctx.fillStyle = pulse ? "#bfeaff" : "#7fc4e8";
        } else {
          ctx.fillStyle = pulse ? "#ffcf40" : "#f0a518";
        }
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = icy ? "#eafcff" : "#fff5b8";
        ctx.fillRect(x + 3, y + 3, w - 6, 4);
        ctx.fillRect(x + 3, y + 3, 4, h - 6);
        // Corner rivets
        ctx.fillStyle = icy ? "#2b5580" : "#7a3b08";
        ctx.fillRect(x + 5, y + 5, 3, 3);
        ctx.fillRect(x + w - 8, y + 5, 3, 3);
        ctx.fillRect(x + 5, y + h - 8, 3, 3);
        ctx.fillRect(x + w - 8, y + h - 8, 3, 3);
        // Pixel '?'
        ctx.font = "900 20px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = icy ? "#123a66" : "#6e2c00";
        ctx.fillText("?", x + w / 2 + 1, y + h / 2 + 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillText("?", x + w / 2, y + h / 2 + 1);
      } else if (b.kind === "brick") {
        ctx.fillStyle = icy ? "#0e2440" : "#36180d";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = icy ? "#3c77b5" : "#b85d32";
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = icy ? "#8fd8f5" : "#db7d48";
        ctx.fillRect(x + 2, y + 2, w - 4, 4);
        // Brick mortar lines
        ctx.fillStyle = icy ? "#1d4272" : "#472011";
        ctx.fillRect(x + 2, y + Math.floor(h / 2), w - 4, 2);
        ctx.fillRect(x + Math.floor(w / 2), y + 2, 2, Math.floor(h / 2));
        ctx.fillRect(x + Math.floor(w / 4), y + Math.floor(h / 2), 2, Math.floor(h / 2) - 2);
        ctx.fillRect(x + Math.floor(w * 3 / 4), y + Math.floor(h / 2), 2, Math.floor(h / 2) - 2);
      } else if (b.kind === "hot") {
        // 过热塌陷砖：裂纹发光灼热石砖（踩踏后红热抖动）
        const heat = b.shakeTimer > 0 ? 1 : 0.55 + 0.45 * Math.sin(time * 7 + x * 0.05);
        ctx.fillStyle = "#2b1010";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "#5c2412";
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = `rgba(255, ${Math.round(90 + heat * 110)}, 30, ${0.5 + heat * 0.5})`;
        ctx.fillRect(x + 3, y + 2, w - 6, 4);
        // 发热裂纹
        ctx.strokeStyle = b.shakeTimer > 0 ? "#ffe28a" : "#ff7a26";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.28, y + 2);
        ctx.lineTo(x + w * 0.44, y + h * 0.55);
        ctx.lineTo(x + w * 0.26, y + h - 2);
        ctx.moveTo(x + w * 0.7, y + 2);
        ctx.lineTo(x + w * 0.58, y + h * 0.6);
        ctx.lineTo(x + w * 0.76, y + h - 2);
        ctx.stroke();
        // 热浪火星
        if (Math.random() < heat * 0.18) {
          ctx.fillStyle = "#ffd24d";
          ctx.fillRect(x + 6 + Math.random() * (w - 12), y - 3 - Math.random() * 8, 3, 3);
        }
      } else if (b.kind === "starcore") {
        // 第四关：不稳星核块（冰蓝剑/剑气可劈碎）
        const glow = 0.5 + 0.5 * Math.sin(time * 5 + x * 0.05);
        ctx.fillStyle = "#1b1440";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = `rgba(120, 90, 220, ${0.6 + glow * 0.4})`;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = "#c7b3ff";
        ctx.fillRect(x + 2, y + 2, w - 4, 3);
        // 星核裂纹
        ctx.strokeStyle = "#8f76e8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.3, y + 3);
        ctx.lineTo(x + w * 0.5, y + h * 0.6);
        ctx.lineTo(x + w * 0.35, y + h - 3);
        ctx.moveTo(x + w * 0.72, y + 3);
        ctx.lineTo(x + w * 0.58, y + h * 0.55);
        ctx.stroke();
        if (Math.sin(time * 3 + x * 0.03) > 0.5) {
          ctx.fillStyle = "#e2d4ff";
          ctx.font = "900 10px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⚔劈碎!", x + w / 2, y - 6);
        }
      } else if (b.kind === "crumble") {
        ctx.fillStyle = icy ? "#0e2440" : "#2b1c15";
        ctx.fillRect(x, y, w, h);
        if (icy) {
          ctx.fillStyle = b.shakeTimer > 0 ? "#bfeaff" : "#3c77b5";
        } else {
          ctx.fillStyle = b.shakeTimer > 0 ? "#c46b47" : "#8c5c3e";
        }
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = icy ? "#8fd8f5" : "#ba835c";
        ctx.fillRect(x + 3, y + 2, w - 6, 4);
        // Cracks
        ctx.strokeStyle = icy ? "#0a1a30" : "#24140d";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.3, y + 2);
        ctx.lineTo(x + w * 0.42, y + h * 0.55);
        ctx.lineTo(x + w * 0.25, y + h - 2);
        ctx.moveTo(x + w * 0.72, y + 2);
        ctx.lineTo(x + w * 0.62, y + h * 0.65);
        ctx.stroke();
      }
    }

    // Draw Bouncy Red Mushroom Pad
    drawBounceMushroom(ctx, m) {
      const sq = m.squish > 0 ? Math.sin(m.squish * Math.PI * 3) * 7 : 0;
      const x = Math.round(m.x), y = Math.round(m.y + sq), w = m.w, h = m.h - sq;
      // Stem
      ctx.fillStyle = "#291712";
      ctx.fillRect(x + w * 0.28, y + h * 0.45, w * 0.44, h * 0.55);
      ctx.fillStyle = "#f5dfc0";
      ctx.fillRect(x + w * 0.32, y + h * 0.48, w * 0.36, h * 0.48);
      // Cap
      ctx.fillStyle = "#291016";
      ctx.beginPath();
      ctx.roundRect(x - 2, y, w + 4, h * 0.56, [16, 16, 6, 6]);
      ctx.fill();
      ctx.fillStyle = "#e62e3d";
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 3, w - 2, h * 0.46, [14, 14, 4, 4]);
      ctx.fill();
      ctx.fillStyle = "#ff6b6b";
      ctx.fillRect(x + 8, y + 5, w - 16, 4);
      // White dots
      ctx.fillStyle = "#fff8eb";
      ctx.fillRect(x + 8, y + 10, 7, 6);
      ctx.fillRect(x + w * 0.44, y + 7, 8, 7);
      ctx.fillRect(x + w - 15, y + 11, 7, 6);
    }

    // Draw Multi-part 16-bit Lava Golem Boss
    drawLavaGolem(ctx, boss, time) {
      const bx = Math.round(boss.x);
      const by = Math.round(boss.y + Math.sin(time * 3.2) * 5);
      const flash = boss.hitFlash > 0 && Math.floor(boss.hitFlash * 30) % 2 === 0;
      const p2 = boss.phase === 2;
      const pulse = 0.5 + 0.5 * Math.sin(time * (p2 ? 9 : 4.5));

      ctx.save();
      // Ambient magma glow behind boss
      const rad = ctx.createRadialGradient(bx, by + 40, 20, bx, by + 40, 175);
      rad.addColorStop(0, p2 ? "rgba(255, 80, 15, 0.55)" : "rgba(255, 115, 25, 0.35)");
      rad.addColorStop(1, "rgba(255, 60, 0, 0)");
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(bx, by + 40, 175, 0, Math.PI * 2);
      ctx.fill();

      // Torso base emerging from lava
      const rockDark = flash ? "#ffffff" : "#1c1218";
      const rockMid = flash ? "#e8f6ff" : "#38242b";
      const rockLight = flash ? "#ffffff" : "#543740";
      const lavaCol = flash ? "#8ef2ff" : (p2 ? "#ff4e14" : "#ff841a");
      const lavaHot = flash ? "#ffffff" : "#ffef6e";

      // Main chest & shoulders (chunky pixel silhouette)
      ctx.fillStyle = rockDark;
      ctx.fillRect(bx - 84, by - 28, 168, 148);
      ctx.fillRect(bx - 102, by - 12, 204, 72);
      ctx.fillStyle = rockMid;
      ctx.fillRect(bx - 78, by - 22, 156, 138);
      ctx.fillRect(bx - 96, by - 6, 192, 60);

      // Shoulder spikes
      const spikes = [-94, -74, 62, 82];
      spikes.forEach((sx) => {
        ctx.fillStyle = rockDark;
        ctx.fillRect(bx + sx, by - 36, 14, 24);
        ctx.fillStyle = rockLight;
        ctx.fillRect(bx + sx + 3, by - 32, 8, 16);
      });

      // Glowing magma fissures across torso
      ctx.fillStyle = lavaCol;
      ctx.fillRect(bx - 62, by - 4, 124, 6);
      ctx.fillRect(bx - 48, by + 32, 96, 6);
      ctx.fillRect(bx - 36, by + 68, 72, 6);
      ctx.fillRect(bx - 32, by - 14, 6, 112);
      ctx.fillRect(bx + 26, by - 14, 6, 112);
      ctx.fillStyle = lavaHot;
      ctx.fillRect(bx - 56, by - 2, 112, 2);
      ctx.fillRect(bx - 42, by + 34, 84, 2);

      // Chest Core (glows fiercely when charging fireball!)
      const coreScale = boss.state === "fireball_telegraph" ? 1.55 + Math.sin(time * 30) * 0.2 : 1 + pulse * 0.14;
      const cr = 18 * coreScale;
      ctx.fillStyle = boss.state === "fireball_telegraph" ? "#fff685" : lavaCol;
      ctx.beginPath();
      ctx.arc(bx, by + 20, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(bx, by + 20, cr * 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Crown of dancing pixel flames behind head
      for (let i = -3; i <= 3; i++) {
        const fh = 24 + Math.sin(time * 14 + i * 1.4) * 10 + (p2 ? 10 : 0);
        ctx.fillStyle = i % 2 === 0 ? "#ff6214" : "#ffbb24";
        ctx.fillRect(bx + i * 12 - 5, by - 96 - fh, 11, fh + 14);
        ctx.fillStyle = "#fff282";
        ctx.fillRect(bx + i * 12 - 2, by - 88 - fh * 0.6, 5, fh * 0.6);
      }

      // Horned Head
      ctx.fillStyle = rockDark;
      ctx.fillRect(bx - 42, by - 98, 84, 72);
      ctx.fillStyle = rockMid;
      ctx.fillRect(bx - 36, by - 92, 72, 60);

      // Curved Pixel Horns
      ctx.fillStyle = rockDark;
      ctx.fillRect(bx - 64, by - 116, 26, 20);
      ctx.fillRect(bx - 72, by - 134, 18, 24);
      ctx.fillRect(bx + 38, by - 116, 26, 20);
      ctx.fillRect(bx + 54, by - 134, 18, 24);
      ctx.fillStyle = lavaCol;
      ctx.fillRect(bx - 68, by - 130, 8, 12);
      ctx.fillRect(bx + 60, by - 130, 8, 12);

      // Eyes & Jaw
      if (boss.stunTimer > 0) {
        // Stunned X eyes + orbiting golden stars
        ctx.strokeStyle = "#7cf2ff";
        ctx.lineWidth = 4;
        [-16, 16].forEach((ex) => {
          ctx.beginPath();
          ctx.moveTo(bx + ex - 6, by - 74); ctx.lineTo(bx + ex + 6, by - 62);
          ctx.moveTo(bx + ex + 6, by - 74); ctx.lineTo(bx + ex - 6, by - 62);
          ctx.stroke();
        });
        for (let s = 0; s < 3; s++) {
          const ang = time * 6 + s * (Math.PI * 2 / 3);
          const sx = bx + Math.cos(ang) * 42;
          const sy = by - 116 + Math.sin(ang) * 10;
          ctx.fillStyle = "#ffe854";
          ctx.fillRect(sx - 4, sy - 4, 8, 8);
          ctx.fillStyle = "#fff";
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
        }
      } else {
        ctx.fillStyle = p2 ? "#fff47a" : "#ffbb24";
        ctx.fillRect(bx - 26, by - 74, 16, 12);
        ctx.fillRect(bx + 10, by - 74, 16, 12);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx - 20, by - 71, 6, 6);
        ctx.fillRect(bx + 14, by - 71, 6, 6);
      }

      // Fiery jagged mouth
      const mouthH = boss.state === "roar" || boss.state === "fireball_telegraph" ? 22 : 14;
      ctx.fillStyle = lavaHot;
      ctx.fillRect(bx - 26, by - 50, 52, mouthH);
      ctx.fillStyle = rockDark;
      for (let t = -20; t <= 16; t += 12) {
        ctx.fillRect(bx + t, by - 50, 6, 6);
        ctx.fillRect(bx + t + 4, by - 50 + mouthH - 5, 6, 5);
      }

      // Back Right Arm (visual support on the right cave side)
      ctx.fillStyle = rockDark;
      ctx.fillRect(bx + 76, by + 18, 52, 86);
      ctx.fillStyle = rockMid;
      ctx.fillRect(bx + 82, by + 24, 40, 74);
      ctx.fillStyle = lavaCol;
      ctx.fillRect(bx + 90, by + 40, 24, 6);
      ctx.fillRect(bx + 90, by + 66, 24, 6);

      // Articulated Slam Fist (left side facing player - interactive hitbox!)
      const fx = Math.round(boss.fist.x);
      const fy = Math.round(boss.fist.y);
      const fw = boss.fist.w;
      const fh = boss.fist.h;
      const fistFlash = boss.fist.flash > 0 && Math.floor(boss.fist.flash * 30) % 2 === 0;
      ctx.fillStyle = fistFlash ? "#ffffff" : "#1c1218";
      ctx.fillRect(fx - 4, fy - 4, fw + 8, fh + 8);
      ctx.fillStyle = fistFlash ? "#9cf3ff" : "#3e2730";
      ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = fistFlash ? "#ffffff" : (boss.fist.vulnerable ? "#56d4ff" : lavaCol);
      ctx.fillRect(fx + 8, fy + 10, fw - 16, 6);
      ctx.fillRect(fx + 14, fy + 26, fw - 28, 6);
      ctx.fillRect(fx + 10, fy + fh - 16, fw - 20, 8);
      // Knuckles
      ctx.fillStyle = fistFlash ? "#ffffff" : rockLight;
      for (let k = 0; k < 4; k++) {
        ctx.fillRect(fx + 6 + k * 17, fy + fh - 12, 12, 10);
      }
      // Vulnerable indicator when fist is stuck on ground
      if (boss.fist.vulnerable) {
        const bounce = Math.sin(time * 12) * 4;
        ctx.fillStyle = "#7cf2ff";
        ctx.font = "900 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("▼ 猛砍弱点!", fx + fw / 2, fy - 14 + bounce);
      }

      ctx.restore();
    }

    // Draw hanging icicle trap (第二关：寒冰遗迹)
    drawIcicle(ctx, ic, time) {
      if (ic.state === "broken") return;
      const wob = ic.state === "shake" ? Math.sin(time * 55) * 3.5 : 0;
      const x = Math.round(ic.x + wob);
      const y = Math.round(ic.y + (ic.state === "fall" ? 0 : Math.sin(time * 2.2 + ic.x) * 1.2));
      const h = ic.h || 46;

      // Ice shelf anchor
      ctx.fillStyle = "#1d4272";
      ctx.fillRect(x - 12, y - 10, 48, 14);
      ctx.fillStyle = "#8fd8f5";
      ctx.fillRect(x - 10, y - 8, 44, 10);
      ctx.fillStyle = "#e8faff";
      ctx.fillRect(x - 8, y - 8, 40, 4);

      // Spike body
      ctx.fillStyle = "#bfeaff";
      ctx.beginPath();
      ctx.moveTo(x, y + 2);
      ctx.lineTo(x + 24, y + 2);
      ctx.lineTo(x + 12, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#eafcff";
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 4);
      ctx.lineTo(x + 13, y + 4);
      ctx.lineTo(x + 10, y + h - 12);
      ctx.closePath();
      ctx.fill();

      // Falling motion streaks
      if (ic.state === "fall") {
        ctx.fillStyle = "rgba(190, 234, 255, 0.5)";
        ctx.fillRect(x + 2, y - 22, 3, 16);
        ctx.fillRect(x + 12, y - 30, 3, 22);
        ctx.fillRect(x + 20, y - 18, 3, 12);
      }
    }

    // Draw Multi-part 16-bit Frost Dragon (冰封王座 · 霜寒领主 —— 冰霜巨龙形态)
    drawFrostWarden(ctx, boss, time) {
      const bx = Math.round(boss.x);
      const by = Math.round(boss.y + Math.sin(time * 3.0) * 5);
      const flash = boss.hitFlash > 0 && Math.floor(boss.hitFlash * 30) % 2 === 0;
      const p2 = boss.phase === 2;
      const pulse = 0.5 + 0.5 * Math.sin(time * (p2 ? 9 : 4.5));
      const charging = boss.state === "fireball_telegraph" || boss.state === "ring_telegraph";

      ctx.save();
      // Cold aurora glow behind boss
      const rad = ctx.createRadialGradient(bx, by + 20, 20, bx, by + 20, 185);
      rad.addColorStop(0, p2 ? "rgba(110, 220, 255, 0.5)" : "rgba(90, 180, 255, 0.32)");
      rad.addColorStop(1, "rgba(60, 140, 255, 0)");
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(bx, by + 20, 185, 0, Math.PI * 2);
      ctx.fill();

      const dark = flash ? "#ffffff" : "#101c34";
      const mid = flash ? "#e8f6ff" : "#24406b";
      const light = flash ? "#ffffff" : "#3c6396";
      const iceCol = flash ? "#8ef2ff" : (p2 ? "#aef4ff" : "#6fe0ff");
      const iceHot = flash ? "#ffffff" : "#eafcff";
      const membrane = flash ? "#e8f6ff" : (p2 ? "#49b0e8" : "#2a6bb5");

      // ===== 冰棘长尾（向右横扫） =====
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(bx + 55, by + 55);
      ctx.lineTo(bx + 178, by + 122);
      ctx.lineTo(bx + 192, by + 96);
      ctx.lineTo(bx + 70, by + 35);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.moveTo(bx + 62, by + 52);
      ctx.lineTo(bx + 170, by + 113);
      ctx.lineTo(bx + 178, by + 101);
      ctx.lineTo(bx + 70, by + 43);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const t = 0.35 + i * 0.25;
        const sx = bx + 62 + t * 112, sy = by + 50 + t * 62;
        ctx.fillStyle = iceCol;
        ctx.beginPath();
        ctx.moveTo(sx - 7, sy - 7);
        ctx.lineTo(sx + 7, sy + 7);
        ctx.lineTo(sx - 16, sy + 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = iceCol;
      ctx.beginPath();
      ctx.moveTo(bx + 180, by + 110);
      ctx.lineTo(bx + 212, by + 130);
      ctx.lineTo(bx + 198, by + 96);
      ctx.closePath();
      ctx.fill();

      // ===== 双翼（拍翼动画，二阶段翼膜发亮） =====
      const flap = Math.sin(time * (p2 ? 3.6 : 2.2)) * 18;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(bx + 20, by - 30);
      ctx.lineTo(bx + 128, by - 138 - flap);
      ctx.lineTo(bx + 158, by - 46 - flap * 0.5);
      ctx.lineTo(bx + 60, by + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = membrane;
      ctx.beginPath();
      ctx.moveTo(bx + 30, by - 28);
      ctx.lineTo(bx + 122, by - 126 - flap);
      ctx.lineTo(bx + 148, by - 52 - flap * 0.5);
      ctx.lineTo(bx + 58, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = light;
      ctx.lineWidth = 5;
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.moveTo(bx + 34, by - 26);
        ctx.lineTo(bx + 60 + b * 34, by - 110 - flap + b * 26);
        ctx.stroke();
      }
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(bx - 30, by - 20);
      ctx.lineTo(bx - 112, by - 122 - flap);
      ctx.lineTo(bx - 132, by - 30 - flap * 0.5);
      ctx.lineTo(bx - 62, by + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = membrane;
      ctx.beginPath();
      ctx.moveTo(bx - 36, by - 18);
      ctx.lineTo(bx - 104, by - 110 - flap);
      ctx.lineTo(bx - 120, by - 38 - flap * 0.5);
      ctx.lineTo(bx - 60, by + 8);
      ctx.closePath();
      ctx.fill();
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.moveTo(bx - 40, by - 16);
        ctx.lineTo(bx - 66 - b * 22, by - 96 - flap + b * 24);
        ctx.stroke();
      }

      // ===== 躯干：龙鳞胸甲 + 冰晶胸徽 =====
      ctx.fillStyle = dark;
      ctx.fillRect(bx - 66, by - 42, 132, 138);
      ctx.fillRect(bx - 52, by - 58, 104, 30);
      ctx.fillStyle = mid;
      ctx.fillRect(bx - 58, by - 36, 116, 126);
      const bellyCol = flash ? "#ffffff" : (p2 ? "#7fb8dd" : "#5c8fc0");
      for (let r = 0; r < 5; r++) {
        ctx.fillStyle = bellyCol;
        ctx.fillRect(bx - 38, by - 14 + r * 24, 76, 15);
        ctx.fillStyle = "#a9d4ef";
        ctx.fillRect(bx - 34, by - 12 + r * 24, 68, 3);
      }
      const coreScale = charging ? 1.4 + Math.sin(time * 30) * 0.18 : 1 + pulse * 0.12;
      ctx.fillStyle = charging ? "#ffffff" : iceCol;
      ctx.save();
      ctx.translate(bx, by + 32);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-11 * coreScale, -11 * coreScale, 22 * coreScale, 22 * coreScale);
      ctx.restore();
      // 背脊冰刺
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.moveTo(bx + i * 24 - 9, by - 52);
        ctx.lineTo(bx + i * 24 + 9, by - 52);
        ctx.lineTo(bx + i * 24, by - 78);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = iceCol;
        ctx.beginPath();
        ctx.moveTo(bx + i * 24 - 4, by - 52);
        ctx.lineTo(bx + i * 24 + 4, by - 52);
        ctx.lineTo(bx + i * 24, by - 70);
        ctx.closePath();
        ctx.fill();
      }

      // ===== 后腿利爪 =====
      ctx.fillStyle = dark;
      ctx.fillRect(bx - 58, by + 82, 34, 34);
      ctx.fillRect(bx + 26, by + 82, 34, 34);
      ctx.fillStyle = light;
      for (let c = 0; c < 3; c++) {
        ctx.fillRect(bx - 58 + c * 11, by + 110, 8, 10);
        ctx.fillRect(bx + 26 + c * 11, by + 110, 8, 10);
      }

      // ===== 龙颈（可伸缩，连接龙头攻击判定框） =====
      const fx = Math.round(boss.fist.x);
      const fy = Math.round(boss.fist.y);
      const fw = boss.fist.w;
      const fh = boss.fist.h;
      const hx = fx + fw / 2, hy = fy + fh / 2;
      const nx0 = bx - 34, ny0 = by - 24;
      const segs = 7;
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const sx = nx0 + (hx - nx0) * t;
        const sy = ny0 + (hy - ny0) * t - Math.sin(t * Math.PI) * 26;
        const seg = 40 - t * 12;
        ctx.fillStyle = i % 2 ? mid : "#1c3457";
        ctx.fillRect(sx - seg / 2, sy - seg / 2, seg, seg);
        if (i > 0 && i < segs - 1) {
          ctx.fillStyle = iceCol;
          ctx.beginPath();
          ctx.moveTo(sx - 7, sy - seg / 2 - 2);
          ctx.lineTo(sx + 7, sy - seg / 2 - 2);
          ctx.lineTo(sx, sy - seg / 2 - 15);
          ctx.closePath();
          ctx.fill();
        }
      }

      // ===== 龙头（交互弱点判定框，吻部朝左） =====
      const fistFlash = boss.fist.flash > 0 && Math.floor(boss.fist.flash * 30) % 2 === 0;
      const headDark = fistFlash ? "#ffffff" : "#101c34";
      const headMid = fistFlash ? "#9cf3ff" : "#27456f";
      ctx.fillStyle = headDark;
      ctx.fillRect(fx + 12, fy - 2, 58, 54);
      ctx.fillStyle = headMid;
      ctx.fillRect(fx + 18, fy + 4, 46, 42);
      ctx.fillStyle = headDark;
      ctx.fillRect(fx - 12, fy + 12, 36, 26);
      ctx.fillStyle = headMid;
      ctx.fillRect(fx - 8, fy + 16, 30, 18);
      ctx.fillStyle = "#0a1a30";
      ctx.fillRect(fx - 7, fy + 20, 5, 5);
      const jawOpen = (boss.state === "roar" || charging) ? 14 : 6;
      ctx.fillStyle = headDark;
      ctx.fillRect(fx - 6, fy + 42 + jawOpen * 0.4, 40, 13);
      ctx.fillStyle = "#eafcff";
      for (let t = 0; t < 4; t++) {
        ctx.fillRect(fx - 6 + t * 10, fy + 38 + jawOpen * 0.4, 5, 8);
      }
      if (boss.stunTimer > 0) {
        ctx.strokeStyle = "#ffe854";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(fx + 28, fy + 12); ctx.lineTo(fx + 42, fy + 26);
        ctx.moveTo(fx + 42, fy + 12); ctx.lineTo(fx + 28, fy + 26);
        ctx.stroke();
        for (let s = 0; s < 3; s++) {
          const ang = time * 6 + s * (Math.PI * 2 / 3);
          const sx = hx + Math.cos(ang) * 48;
          const sy = hy - 42 + Math.sin(ang) * 12;
          ctx.fillStyle = "#ffe854";
          ctx.fillRect(sx - 5, sy - 5, 10, 10);
          ctx.fillStyle = "#fff";
          ctx.fillRect(sx - 2, sy - 2, 5, 5);
        }
      } else {
        ctx.fillStyle = charging ? "#ffffff" : (p2 ? "#ff5c6c" : "#aef4ff");
        ctx.fillRect(fx + 28, fy + 12, 16, 11);
        ctx.fillStyle = "#0a1a30";
        ctx.fillRect(fx + 30, fy + 15, 6, 6);
        ctx.fillStyle = headDark;
        ctx.fillRect(fx + 24, fy + 6, 22, 6);
      }
      // 后掠双角 + 冰晶冠
      ctx.fillStyle = headDark;
      ctx.fillRect(fx + 46, fy - 12, 14, 18);
      ctx.fillRect(fx + 58, fy - 24, 12, 18);
      ctx.fillStyle = fistFlash ? "#ffffff" : (boss.fist.vulnerable ? "#ffe854" : iceCol);
      ctx.fillRect(fx + 50, fy - 20, 6, 12);
      ctx.fillRect(fx + 61, fy - 30, 6, 12);
      for (let i = -1; i <= 1; i++) {
        ctx.fillStyle = fistFlash ? "#ffffff" : iceHot;
        ctx.beginPath();
        ctx.moveTo(fx + 34 + i * 13 - 5, fy + 2);
        ctx.lineTo(fx + 34 + i * 13 + 5, fy + 2);
        ctx.lineTo(fx + 34 + i * 13, fy - 12 - (i === 0 ? 8 : 0));
        ctx.closePath();
        ctx.fill();
      }

      // 蓄力时龙口聚气光效
      if (charging) {
        const g = ctx.createRadialGradient(fx + 4, fy + 30, 2, fx + 4, fy + 30, 42);
        g.addColorStop(0, "rgba(190, 240, 255, 0.85)");
        g.addColorStop(1, "rgba(120, 210, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx + 4, fy + 30, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      if (boss.fist.vulnerable) {
        const bounce = Math.sin(time * 12) * 4;
        ctx.fillStyle = "#7cf2ff";
        ctx.font = "900 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("▼ 猛砍龙头!", hx, fy - 26 + bounce);
      }

      ctx.restore();
    }

    // Draw Multi-part 16-bit 星核炎魔 · 烬渊 (Emberlord Core)
    drawEmberlord(ctx, boss, time) {
      const bx = Math.round(boss.x);
      const by = Math.round(boss.y + Math.sin(time * 2.6) * 6);
      const flash = boss.hitFlash > 0 && Math.floor(boss.hitFlash * 30) % 2 === 0;
      const p2 = boss.phase === 2;
      const stunned = boss.stunTimer > 0;
      const charging = boss.state === "orb_telegraph";
      const rushing = boss.state === "rush";
      const pulse = 0.5 + 0.5 * Math.sin(time * (p2 ? 9 : 5));

      ctx.save();
      // 熔核热浪光晕
      const rad = ctx.createRadialGradient(bx, by + 40, 20, bx, by + 40, 195);
      rad.addColorStop(0, p2 ? "rgba(255, 120, 40, 0.42)" : "rgba(255, 90, 30, 0.3)");
      rad.addColorStop(1, "rgba(255, 60, 10, 0)");
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(bx, by + 40, 195, 0, Math.PI * 2);
      ctx.fill();

      // 星核冲撞：整身化作旋转火轮
      if (rushing) {
        ctx.translate(bx, by + 90);
        ctx.rotate(time * 15);
        ctx.translate(-bx, -(by + 90));
      }

      const obs = flash ? "#ffffff" : "#241428";
      const obs2 = flash ? "#ffe8e8" : "#3c2444";
      const magma = flash ? "#fff2c9" : (p2 ? "#ff9d2e" : "#ff6a1a");
      const core = stunned ? "#ffffff" : (p2 ? "#9fe8ff" : "#ffd24d");

      // 悬浮腿（无步行，星核驱动漂浮）
      for (const off of [-40, 24]) {
        ctx.fillStyle = obs;
        ctx.fillRect(bx + off, by + 128, 42, 50);
        ctx.fillStyle = obs2;
        ctx.fillRect(bx + off + 6, by + 134, 30, 38);
        ctx.fillStyle = magma;
        ctx.fillRect(bx + off + 12, by + 150, 6, 22);
        ctx.fillRect(bx + off + 26, by + 142, 5, 16);
      }

      // 躯干：黑曜石盔甲 + 熔岩裂纹
      ctx.fillStyle = obs;
      ctx.fillRect(bx - 62, by + 42, 142, 100);
      ctx.fillStyle = obs2;
      ctx.fillRect(bx - 52, by + 52, 122, 80);
      ctx.fillStyle = magma;
      ctx.fillRect(bx - 46, by + 60, 8, 46);
      ctx.fillRect(bx + 42, by + 56, 7, 40);
      ctx.fillRect(bx - 20, by + 124, 36, 6);

      // 胸口星核（蓝金发光）
      const coreR = 26 + pulse * (charging ? 12 : 6);
      const cg = ctx.createRadialGradient(bx + 8, by + 82, 3, bx + 8, by + 82, coreR);
      cg.addColorStop(0, "#ffffff");
      cg.addColorStop(0.35, core);
      cg.addColorStop(1, "rgba(120, 200, 255, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(bx + 8, by + 82, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(bx + 8, by + 82);
      ctx.rotate(Math.PI / 4 + time * 1.2);
      ctx.fillStyle = core;
      ctx.fillRect(-11, -11, 22, 22);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
      if (charging) {
        // 蓄力：能量向星核汇聚
        for (let i = 0; i < 6; i++) {
          const a = time * 6 + i * (Math.PI / 3);
          ctx.fillStyle = "#ffd24d";
          ctx.fillRect(bx + 8 + Math.cos(a) * 46, by + 82 + Math.sin(a) * 46, 5, 5);
        }
      }

      // 头盔 + 双角
      ctx.fillStyle = obs;
      ctx.fillRect(bx - 34, by + 2, 84, 46);
      ctx.fillStyle = obs2;
      ctx.fillRect(bx - 26, by + 10, 68, 30);
      ctx.beginPath();
      ctx.moveTo(bx - 30, by + 8);
      ctx.lineTo(bx - 54, by - 30);
      ctx.lineTo(bx - 12, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(bx + 46, by + 8);
      ctx.lineTo(bx + 70, by - 30);
      ctx.lineTo(bx + 28, by + 2);
      ctx.closePath();
      ctx.fill();
      // 眼睛（二阶段变红 / 眩晕 X 眼）
      if (stunned) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        for (const ex of [bx - 10, bx + 30]) {
          ctx.beginPath();
          ctx.moveTo(ex - 6, by + 18);
          ctx.lineTo(ex + 6, by + 30);
          ctx.moveTo(ex + 6, by + 18);
          ctx.lineTo(ex - 6, by + 30);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = p2 ? "#ff4d3c" : "#ffd24d";
        ctx.fillRect(bx - 12, by + 20, 14, 8);
        ctx.fillRect(bx + 22, by + 20, 14, 8);
        ctx.fillStyle = "#fff8d9";
        ctx.fillRect(bx - 8, by + 21, 5, 5);
        ctx.fillRect(bx + 26, by + 21, 5, 5);
      }

      // 左臂（固定重拳）
      ctx.fillStyle = obs;
      ctx.fillRect(bx - 100, by + 62, 44, 52);
      ctx.fillStyle = obs2;
      ctx.fillRect(bx - 94, by + 68, 32, 40);

      // 右臂：岩石前臂连到 boss.fist（熔岩重拳）
      const fx = boss.fist.x + boss.fist.w / 2;
      const fy = boss.fist.y + boss.fist.h / 2;
      ctx.strokeStyle = obs;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(bx + 66, by + 66);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.strokeStyle = obs2;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(bx + 66, by + 66);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      const fistHot = boss.fist.vulnerable || stunned;
      ctx.fillStyle = boss.fist.flash > 0 ? "#ffffff" : obs;
      ctx.fillRect(boss.fist.x, boss.fist.y, boss.fist.w, boss.fist.h);
      ctx.fillStyle = obs2;
      ctx.fillRect(boss.fist.x + 7, boss.fist.y + 8, boss.fist.w - 14, boss.fist.h - 16);
      ctx.fillStyle = fistHot ? "#ffe28a" : magma;
      ctx.fillRect(boss.fist.x + 12, boss.fist.y + 16, 8, 22);
      if (boss.fist.vulnerable) {
        ctx.fillStyle = "#ffd24d";
        ctx.font = "900 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("▼ 猛砍熔核重拳!", fx, boss.fist.y - 12 + Math.sin(time * 12) * 4);
      }

      // 眩晕转星
      if (stunned) {
        for (let i = 0; i < 3; i++) {
          const a = time * 5 + i * 2.1;
          ctx.fillStyle = "#ffe866";
          ctx.font = "900 16px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("★", bx + 8 + Math.cos(a) * 52, by - 32 + Math.sin(a) * 10);
        }
      }

      ctx.restore();
    }

    // ===================== Boss4：星穹织梦者 · 零号星核 =====================
    // 悬浮星核 + 4 星环（二阶段碎 2 环）；视觉 112×112 / 核心弱点 56×56
    drawAstralweaver(ctx, boss, time) {
      const cx = boss.x, cy = boss.y;
      const stunned = boss.stunTimer > 0;
      const flash = boss.hitFlash > 0;
      ctx.save();
      ctx.translate(cx, cy);

      // 背景星云光晕
      const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 110);
      halo.addColorStop(0, flash ? "rgba(255,255,255,0.85)" : "rgba(124,242,255,0.4)");
      halo.addColorStop(0.55, "rgba(124,120,255,0.22)");
      halo.addColorStop(1, "rgba(124,120,255,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 110, 0, Math.PI * 2);
      ctx.fill();

      // 星环（按 rings 数量存活；不同倾角公转）
      for (let i = 0; i < 4; i++) {
        if (i >= boss.rings) continue;
        const ang = time * (0.9 + i * 0.35) + i * 1.7;
        const rx = 78 - i * 8, ry = 22 + i * 5;
        ctx.save();
        ctx.rotate(Math.sin(ang * 0.5) * 0.35 + i * 0.5);
        ctx.strokeStyle = i % 2 === 0 ? "rgba(124,242,255,0.9)" : "rgba(255,232,102,0.9)";
        ctx.lineWidth = 5 - i * 0.7;
        ctx.shadowColor = i % 2 === 0 ? "#7cf2ff" : "#ffe866";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        // 环上星点
        for (let s = 0; s < 6; s++) {
          const sa = ang + (s / 6) * Math.PI * 2;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(Math.cos(sa) * rx - 3, Math.sin(sa) * ry - 3, 6, 6);
        }
        ctx.restore();
      }

      // 本体星核（112 视觉 / 56 受击）—— OPT-07：受击闪白走白剪影层，iOS<18 同样生效
      const pulse = 1 + Math.sin(time * 3.2) * 0.05;
      const drawWeaverCore = (g) => {
        g.save();
        g.scale(pulse, pulse);
        // 四芒星躯体
        const grad = g.createRadialGradient(0, -8, 6, 0, 0, 58);
        grad.addColorStop(0, "#fff6d8");
        grad.addColorStop(0.45, "#7cd8ff");
        grad.addColorStop(1, "#2b2352");
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(0, -56);
        g.lineTo(16, -16);
        g.lineTo(56, 0);
        g.lineTo(16, 16);
        g.lineTo(0, 56);
        g.lineTo(-16, 16);
        g.lineTo(-56, 0);
        g.lineTo(-16, -16);
        g.closePath();
        g.fill();
        g.strokeStyle = "#b9f6ff";
        g.lineWidth = 3;
        g.stroke();
        // 核心弱点（受击 56×56）
        const coreHot = stunned || boss.fist.vulnerable;
        const cg = g.createRadialGradient(0, 0, 2, 0, 0, 28);
        cg.addColorStop(0, flash ? "#ffffff" : coreHot ? "#ffe28a" : "#eafcff");
        cg.addColorStop(1, coreHot ? "rgba(255,180,60,0.2)" : "rgba(124,242,255,0.15)");
        g.fillStyle = cg;
        g.beginPath();
        g.arc(0, 0, 28, 0, Math.PI * 2);
        g.fill();
        // 核心瞳孔
        g.fillStyle = "#10122e";
        g.beginPath();
        g.arc(Math.sin(time * 1.4) * 6, Math.cos(time * 1.1) * 4, 9, 0, Math.PI * 2);
        g.fill();
        g.restore();
      };
      if (flash) global.SpriteBank.drawWhitened(ctx, cx, cy, 170, 170, drawWeaverCore);
      else drawWeaverCore(ctx);

      // 超新星护盾层
      for (let i = 0; i < boss.shieldLayer; i++) {
        ctx.strokeStyle = `rgba(255, 157, 46, ${0.65 - i * 0.15})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 66 + i * 9 + Math.sin(time * 4 + i) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 眩晕转星 + 弱点提示
      if (stunned) {
        for (let i = 0; i < 3; i++) {
          const a = time * 5 + i * 2.1;
          ctx.fillStyle = "#ffe866";
          ctx.font = "900 18px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("★", Math.cos(a) * 74, -46 + Math.sin(a) * 12);
        }
        ctx.fillStyle = "#ffd24d";
        ctx.font = "900 13px sans-serif";
        ctx.fillText("▼ 全力输出!", 0, -84 + Math.sin(time * 12) * 4);
      }

      // 二阶段 Glitch 裂纹
      if (boss.state === "shift") {
        ctx.strokeStyle = "rgba(192,124,255,0.9)";
        ctx.lineWidth = 3;
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * 90, Math.sin(a) * 90);
          ctx.stroke();
        }
      }

      // 终局蓄力：星尘汇聚
      if (boss.state === "charge") {
        for (let i = 0; i < 10; i++) {
          const a = time * 3 + i * 0.63;
          const r = 100 - ((time * 60 + i * 13) % 80);
          ctx.fillStyle = "#ffe866";
          ctx.fillRect(Math.cos(a) * r - 2, Math.sin(a) * r - 2, 5, 5);
        }
      }

      // 净化演出：光柱 + 传送门
      if (boss.state === "defeated") {
        const g2 = ctx.createLinearGradient(0, -220, 0, 220);
        g2.addColorStop(0, "rgba(255,246,216,0)");
        g2.addColorStop(0.5, "rgba(255,246,216,0.9)");
        g2.addColorStop(1, "rgba(255,246,216,0)");
        ctx.fillStyle = g2;
        ctx.fillRect(-46, -220, 92, 440);
        ctx.strokeStyle = "#fff6d8";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(0, 120, 74 + Math.sin(time * 4) * 6, 26, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // ===================== 归途最终 Boss：像素主宰 · 虚空星皇 =====================
    drawVoidEmperor(ctx, boss, time) {
      const cx = boss.x, cy = boss.y;
      const stunned = boss.stunTimer > 0;
      const flash = boss.hitFlash > 0;
      const phase = boss.phase || 1;
      ctx.save();
      ctx.translate(cx, cy);

      // 虚空光晕（三阶段转橙红）
      const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 128);
      halo.addColorStop(0, flash ? "rgba(255,255,255,0.85)" : phase >= 3 ? "rgba(255,89,36,0.32)" : "rgba(157,123,255,0.35)");
      halo.addColorStop(0.55, phase >= 3 ? "rgba(255,89,36,0.14)" : "rgba(80,60,160,0.18)");
      halo.addColorStop(1, "rgba(60,40,120,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 128, 0, Math.PI * 2);
      ctx.fill();

      // 环绕像素卫星（虚空代码块）
      for (let i = 0; i < 8; i++) {
        const a = time * 1.2 + (i / 8) * Math.PI * 2;
        const r = 92 + Math.sin(time * 2 + i) * 10;
        ctx.fillStyle = i % 2 ? "rgba(192,124,255,0.8)" : "rgba(124,242,255,0.7)";
        ctx.fillRect(Math.cos(a) * r - 5, Math.sin(a) * r * 0.55 - 5, 10, 10);
      }

      // 本体：像素帝皇躯干（130×150 受击区）—— OPT-07：受击闪白走白剪影层，iOS<18 同样生效
      const pulse = 1 + Math.sin(time * 2.6) * 0.03;
      const drawEmperorBody = (c2) => {
        c2.save();
        c2.scale(pulse, pulse);
      // 披风/躯干（像素阶梯轮廓）
      const bodyG = c2.createLinearGradient(0, -75, 0, 75);
      bodyG.addColorStop(0, phase >= 3 ? "#5c2340" : "#2c2458");
      bodyG.addColorStop(0.55, phase >= 3 ? "#3b1230" : "#1c1840");
      bodyG.addColorStop(1, "#120e28");
      c2.fillStyle = bodyG;
      // 梯形披风
      c2.beginPath();
      c2.moveTo(-34, -70);
      c2.lineTo(34, -70);
      c2.lineTo(58, 75);
      c2.lineTo(-58, 75);
      c2.closePath();
      c2.fill();
      c2.strokeStyle = "#6f5cff";
      c2.lineWidth = 3;
      c2.stroke();
      // 肩甲（像素方块）
      c2.fillStyle = "#3a2f78";
      c2.fillRect(-56, -62, 30, 24);
      c2.fillRect(26, -62, 30, 24);
      c2.fillStyle = "#8a76c8";
      c2.fillRect(-56, -62, 30, 6);
      c2.fillRect(26, -62, 30, 6);
      // 头部 + 皇冠
      c2.fillStyle = "#241d4e";
      c2.fillRect(-26, -108, 52, 42);
      c2.fillStyle = "#ffd24d";
      // 五尖像素皇冠
      c2.fillRect(-30, -118, 60, 12);
      for (let i = 0; i < 5; i++) {
        c2.fillRect(-30 + i * 15, -132 + (i === 2 ? -8 : 0), 10, 16 + (i === 2 ? 8 : 0));
      }
      c2.fillStyle = "#ffe866";
      c2.fillRect(-6, -128, 12, 12); // 冠心宝石
      // 面部：虚空双瞳（像素眼）
      const eyeGlow = phase >= 3 ? "#ff5924" : "#c07cff";
      c2.fillStyle = eyeGlow;
      c2.shadowColor = eyeGlow;
      c2.shadowBlur = 12;
      c2.fillRect(-18, -92, 12, 8);
      c2.fillRect(6, -92, 12, 8);
      c2.shadowBlur = 0;
      // 胸口虚空核心（像素方核）
      const coreHot = stunned || boss.fist.vulnerable;
      const cg = c2.createRadialGradient(0, -18, 2, 0, -18, 30);
      cg.addColorStop(0, flash ? "#ffffff" : coreHot ? "#ffe28a" : phase >= 3 ? "#ff8a4d" : "#b98aff");
      cg.addColorStop(1, "rgba(120,80,220,0.12)");
      c2.fillStyle = cg;
      c2.fillRect(-26, -44, 52, 52);
      c2.strokeStyle = coreHot ? "#ffe866" : "#9d7bff";
      c2.lineWidth = 3;
      c2.strokeRect(-26, -44, 52, 52);
      // 像素噪点纹理（虚空代码感）
      for (let i = 0; i < 10; i++) {
        const nx = -50 + ((i * 37 + Math.floor(time * 6) * 13) % 100);
        const ny = -60 + ((i * 53) % 120);
        c2.fillStyle = i % 3 === 0 ? "rgba(192,124,255,0.5)" : "rgba(124,242,255,0.35)";
        c2.fillRect(nx, ny, 6, 4);
      }
      c2.restore();
      };
      if (flash) global.SpriteBank.drawWhitened(ctx, cx, cy, 220, 250, drawEmperorBody);
      else drawEmperorBody(ctx);

      // 虚空代码护盾层（紫色像素环）
      for (let i = 0; i < (boss.shieldLayer || 0); i++) {
        ctx.strokeStyle = `rgba(192, 124, 255, ${0.7 - i * 0.16})`;
        ctx.lineWidth = 5;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = time * 60 * (i % 2 ? -1 : 1);
        ctx.beginPath();
        ctx.arc(0, -10, 82 + i * 11 + Math.sin(time * 4 + i) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 眩晕转星
      if (stunned) {
        for (let i = 0; i < 3; i++) {
          const a = time * 5 + i * 2.1;
          ctx.fillStyle = "#ffe866";
          ctx.font = "900 18px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("★", Math.cos(a) * 80, -128 + Math.sin(a) * 12);
        }
      }

      // 净化演出：归途光柱
      if (boss.state === "defeated") {
        const g2 = ctx.createLinearGradient(0, -240, 0, 240);
        g2.addColorStop(0, "rgba(255,246,216,0)");
        g2.addColorStop(0.5, "rgba(255,246,216,0.9)");
        g2.addColorStop(1, "rgba(255,246,216,0)");
        ctx.fillStyle = g2;
        ctx.fillRect(-50, -240, 100, 480);
      }

      ctx.restore();
    }

    // ===================== 星光伙伴：星辉盾卫（真实像素精灵条优先）=====================
    drawGuardian(ctx, comp, time) {
      const st = comp.state || "idle";
      const ph = comp.bobPhase || 0;
      const bob = st === "run" ? Math.abs(Math.sin(ph)) * -3 : st === "ultimate" ? Math.sin(ph * 1.3) * -5 : Math.sin(ph * 0.8) * 1.6;
      // 真实素材：6×1 精灵条（idle/run/jump/skill/attack/ultimate），脚底居中
      const img = this.companions && this.companions.guardianStrip;
      if (img) {
        const idx = { idle: 0, run: 1, jump: 2, skill: 3, attack: 4, ultimate: 5 }[st] || 0;
        const S = 100;
        ctx.save();
        ctx.translate(Math.round(comp.x), Math.round(comp.y + bob));
        ctx.scale(comp.facing || 1, 1);
        if (st === "ultimate") {
          const g = ctx.createRadialGradient(0, -46, 6, 0, -46, 80);
          g.addColorStop(0, "rgba(255,214,92,0.5)");
          g.addColorStop(1, "rgba(255,214,92,0)");
          ctx.fillStyle = g;
          ctx.fillRect(-80, -116, 160, 136);
        }
        if (st === "skill") {
          ctx.strokeStyle = `rgba(255, 214, 92, ${0.55 + Math.sin(time * 10) * 0.25})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, -44, 56, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, idx * 128, 0, 128, 128, -S / 2, -S, S, S);
        ctx.restore();
        return;
      }
      const swing = st === "run" ? Math.sin(ph) * 5 : 0;
      ctx.save();
      ctx.translate(Math.round(comp.x), Math.round(comp.y + bob));
      ctx.scale(comp.facing || 1, 1);
      const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

      // 合体必杀：金色星力气场
      if (st === "ultimate") {
        const g = ctx.createRadialGradient(0, -32, 6, 0, -32, 72);
        g.addColorStop(0, "rgba(255,214,92,0.5)");
        g.addColorStop(1, "rgba(255,214,92,0)");
        ctx.fillStyle = g;
        ctx.fillRect(-72, -104, 144, 124);
      }

      // 腿 + 靴
      const tuck = st === "jump" ? -4 : 0;
      R(-11, -14 + tuck, 9, 14 - tuck, "#2b303c");
      R(2, -14 + tuck, 9, 14 - tuck, "#2b303c");
      R(-12 + swing, -5 + tuck, 11, 5, "#171b24");
      R(1 - swing, -5 + tuck, 11, 5, "#171b24");

      // 金辉星辰重盾（左手·屏左侧），星辉绝对壁垒时前举发光
      const shieldUp = st === "skill";
      const sx = shieldUp ? -25 : -20, sy = shieldUp ? -46 : -36;
      if (shieldUp) {
        ctx.strokeStyle = `rgba(255, 214, 92, ${0.55 + Math.sin(time * 10) * 0.25})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sx + 8, sy + 16, 31, 0, Math.PI * 2);
        ctx.stroke();
      }
      R(sx, sy, 15, 28, "#e8b23a");
      R(sx - 1, sy - 2, 17, 4, "#ffd97a");
      R(sx + 2, sy + 22, 11, 4, "#b8842a");
      R(sx + 5, sy + 10, 6, 6, "#fff3c4"); // 盾面星徽

      // 躯干：炭黑连帽夹克 + 灰内领 + 金星胸章
      R(-13, -36, 26, 24, "#363d49");
      R(-13, -36, 26, 3, "#46505f");
      R(-5, -36, 10, 5, "#6b7280");
      R(5, -30, 4, 4, "#ffd24d");
      R(6, -31, 2, 6, "#ffd24d");
      R(3, -29, 8, 2, "#ffd24d");

      // 右臂 + 星陨战锤
      if (st === "attack") {
        // 挥锤金弧
        ctx.strokeStyle = "rgba(255, 214, 92, 0.85)";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(10, -34, 30, -Math.PI * 0.95, -Math.PI * 0.08);
        ctx.stroke();
        R(12, -26, 4, 15, "#7a5230");
        R(19, -37, 17, 12, "#f0c04a");
        R(21, -35, 13, 8, "#ffe1a0");
      } else if (st === "ultimate") {
        R(11, -58, 4, 26, "#7a5230");
        R(8, -69, 17, 12, "#f0c04a");
        R(10, -67, 13, 8, "#ffe1a0");
      } else {
        R(11, -52, 4, 26, "#7a5230");
        R(8, -63, 17, 12, "#f0c04a");
        R(10, -61, 13, 8, "#ffe1a0");
      }

      // 头部：黑针织帽（棕色小皮标）+ 银框矩形眼镜
      R(-9, -54, 18, 18, "#f2c9a0");
      R(-10, -62, 20, 10, "#23262d");
      R(-10, -53, 20, 4, "#23262d");
      R(6, -60, 4, 5, "#8a5a2b");
      R(-8, -49, 7, 6, "#c9d3e0");
      R(1, -49, 7, 6, "#c9d3e0");
      R(-1, -47, 2, 2, "#c9d3e0");
      R(-7, -48, 5, 4, "#2c3644");
      R(2, -48, 5, 4, "#2c3644");

      ctx.restore();
    }

    // ===================== 星光伙伴：星织魔导师（真实像素精灵条优先）=====================
    drawMage(ctx, comp, time) {
      const st = comp.state || "idle";
      const ph = comp.bobPhase || 0;
      const bob = st === "run" ? Math.abs(Math.sin(ph)) * -3 : st === "ultimate" ? Math.sin(ph * 1.3) * -5 : Math.sin(ph * 0.8) * 1.6;
      // 真实素材：6×1 精灵条（idle/run/jump/skill/attack/ultimate），脚底居中
      const img = this.companions && this.companions.mageStrip;
      if (img) {
        const idx = { idle: 0, run: 1, jump: 2, skill: 3, attack: 4, ultimate: 5 }[st] || 0;
        const S = 96;
        ctx.save();
        ctx.translate(Math.round(comp.x), Math.round(comp.y + bob));
        ctx.scale(comp.facing || 1, 1);
        if (st === "ultimate") {
          const g = ctx.createRadialGradient(0, -44, 6, 0, -44, 80);
          g.addColorStop(0, "rgba(124,242,255,0.5)");
          g.addColorStop(1, "rgba(124,242,255,0)");
          ctx.fillStyle = g;
          ctx.fillRect(-80, -114, 160, 134);
        }
        if (st === "skill") {
          ctx.strokeStyle = `rgba(255, 143, 202, ${0.5 + Math.sin(time * 12) * 0.3})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(0, -4, 42 + Math.sin(time * 12) * 4, 14, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, idx * 128, 0, 128, 128, -S / 2, -S, S, S);
        ctx.restore();
        return;
      }
      const swing = st === "run" ? Math.sin(ph) * 5 : 0;
      ctx.save();
      ctx.translate(Math.round(comp.x), Math.round(comp.y + bob));
      ctx.scale(comp.facing || 1, 1);
      const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

      // 合体必杀：青金共鸣光环
      if (st === "ultimate") {
        const g = ctx.createRadialGradient(0, -34, 6, 0, -34, 74);
        g.addColorStop(0, "rgba(124,242,255,0.5)");
        g.addColorStop(1, "rgba(124,242,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(-74, -108, 148, 128);
      }

      // 星尘治愈环
      if (st === "skill") {
        ctx.strokeStyle = `rgba(255, 143, 202, ${0.5 + Math.sin(time * 12) * 0.3})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, -4, 30 + Math.sin(time * 12) * 4, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 腿 + 靴
      const tuck = st === "jump" ? -4 : 0;
      R(-9, -13 + tuck, 7, 13 - tuck, "#2e2a38");
      R(2, -13 + tuck, 7, 13 - tuck, "#2e2a38");
      R(-10 + swing, -5 + tuck, 9, 5, "#191522");
      R(1 - swing, -5 + tuck, 9, 5, "#191522");

      // 黑白横条纹针织衫 + 白 V 领
      R(-11, -34, 22, 22, "#f2efe8");
      for (let i = 0; i < 4; i++) R(-11, -32 + i * 5, 22, 3, "#26242c");
      R(-4, -34, 8, 7, "#f2c9a0");
      R(-2, -34, 4, 4, "#f2c9a0");

      // 紫金新月星轨法杖（右手）+ 青色发光星晶
      const castX = st === "attack" ? 17 : 12;
      R(castX, -52, 4, 40, "#7b4fd6");
      R(castX - 1, -32, 6, 4, "#f0c04a");
      ctx.fillStyle = "#f0c04a";
      ctx.beginPath();
      ctx.arc(castX + 2, -58, 9, Math.PI * 0.3, Math.PI * 1.7);
      ctx.arc(castX + 5, -58, 7, Math.PI * 1.7, Math.PI * 0.3, true);
      ctx.closePath();
      ctx.fill();
      if (st === "attack") {
        ctx.shadowColor = "#7cf2ff";
        ctx.shadowBlur = 14;
      }
      R(castX - 1, -69, 7, 7, "#7cf2ff");
      R(castX, -67, 5, 3, "#e8fdff");
      ctx.shadowBlur = 0;

      // 头部：低马尾深色发 + 细黑几何框眼镜
      R(-8, -50, 16, 16, "#f2c9a0");
      R(-9, -57, 18, 9, "#2b2230");
      R(-9, -50, 3, 13, "#2b2230");
      R(6, -50, 3, 13, "#2b2230");
      R(7, -48, 5, 17, "#2b2230"); // 低马尾
      R(8, -33, 4, 5, "#2b2230");
      R(-7, -45, 6, 5, "#1a1622");
      R(1, -45, 6, 5, "#1a1622");
      R(-1, -43, 2, 1, "#1a1622");
      R(-6, -44, 4, 3, "#f2c9a0");
      R(2, -44, 4, 3, "#f2c9a0");

      ctx.restore();
    }

    // ===================== 伙伴特写立绘（合体必杀 Cut-in，真实立绘优先）=====================
    drawCompanionPortrait(ctx, kind, cx, cy, size) {
      const s = size / 48;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      // 立绘面板
      ctx.fillStyle = kind === "guardian" ? "rgba(58, 42, 12, 0.92)" : "rgba(42, 30, 72, 0.92)";
      ctx.fillRect(-34, -46, 68, 92);
      ctx.strokeStyle = kind === "guardian" ? "#ffd24d" : "#9d7bff";
      ctx.lineWidth = 3;
      ctx.strokeRect(-34, -46, 68, 92);
      const pImg = kind === "guardian"
        ? this.companions && this.companions.guardianPortrait
        : this.companions && this.companions.magePortrait;
      if (pImg) {
        // 512 立绘裁进面板（等比铺满，裁两侧）
        ctx.save();
        ctx.beginPath();
        ctx.rect(-32, -44, 64, 88);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(pImg, -44, -44, 88, 88);
        ctx.restore();
        ctx.restore();
        return;
      }
      const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
      if (kind === "guardian") {
        // 肩 + 炭黑夹克 + 金星章
        R(-30, 16, 60, 30, "#363d49");
        R(-8, 16, 16, 8, "#6b7280");
        R(10, 24, 8, 8, "#ffd24d");
        // 头 + 针织帽 + 眼镜
        R(-18, -22, 36, 38, "#f2c9a0");
        R(-20, -34, 40, 16, "#23262d");
        R(-20, -19, 40, 6, "#23262d");
        R(12, -30, 8, 10, "#8a5a2b");
        R(-15, -10, 13, 11, "#c9d3e0");
        R(2, -10, 13, 11, "#c9d3e0");
        R(-2, -7, 4, 4, "#c9d3e0");
        R(-13, -8, 9, 7, "#2c3644");
        R(4, -8, 9, 7, "#2c3644");
      } else {
        // 肩 + 条纹针织衫 + V 领
        R(-30, 16, 60, 30, "#f2efe8");
        for (let i = 0; i < 3; i++) R(-30, 22 + i * 9, 60, 5, "#26242c");
        R(-8, 16, 16, 9, "#f2c9a0");
        // 头 + 低马尾 + 细黑眼镜
        R(-18, -22, 36, 38, "#f2c9a0");
        R(-20, -34, 40, 15, "#2b2230");
        R(-20, -22, 6, 22, "#2b2230");
        R(14, -22, 6, 22, "#2b2230");
        R(16, -8, 10, 30, "#2b2230");
        R(-15, -10, 12, 10, "#1a1622");
        R(3, -10, 12, 10, "#1a1622");
        R(-2, -7, 4, 3, "#1a1622");
        R(-13, -8, 8, 6, "#f2c9a0");
        R(5, -8, 8, 6, "#f2c9a0");
      }
      ctx.restore();
    }
  }

  global.SpriteBank = new SpriteBank();

  // ===== OPT-07：白剪影 / 着色缓存（替代 ctx.filter，iOS < 18 也能受击闪白）=====
  function makeTintedCopy(src, color) {
    const c = document.createElement("canvas");
    c.width = src.naturalWidth || src.width;
    c.height = src.naturalHeight || src.height;
    const cc = c.getContext("2d");
    cc.drawImage(src, 0, 0);
    cc.globalCompositeOperation = "source-in";
    cc.fillStyle = color;
    cc.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function tintOf(src, color) {
    const key = "__tint_" + color;
    if (!src[key]) src[key] = makeTintedCopy(src, color);
    return src[key];
  }
  let _flashLayer = null;
  // 把 drawBody 的绘制结果取成纯白剪影并回贴（保留相机/局部变换）
  function drawWhitened(ctx, cx0, cy0, w, h, drawBody) {
    const mt = ctx.getTransform();
    const lw = Math.ceil(w) + 48, lh = Math.ceil(h) + 48;
    if (!_flashLayer || _flashLayer.width < lw || _flashLayer.height < lh) {
      _flashLayer = document.createElement("canvas");
      _flashLayer.width = lw;
      _flashLayer.height = lh;
    }
    const lc = _flashLayer.getContext("2d");
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, lw, lh);
    lc.translate(lw / 2, lh / 2);
    lc.transform(mt.a, mt.b, mt.c, mt.d, mt.e, mt.f);
    lc.translate(-cx0, -cy0);
    drawBody(lc);
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = "source-in";
    lc.fillStyle = "#ffffff";
    lc.fillRect(0, 0, lw, lh);
    lc.globalCompositeOperation = "source-over";
    const sx = mt.a * cx0 + mt.c * cy0 + mt.e;
    const sy = mt.b * cx0 + mt.d * cy0 + mt.f;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(_flashLayer, 0, 0, lw, lh, sx - lw / 2, sy - lh / 2, lw, lh);
    ctx.restore();
  }
  global.SpriteBank.whiteOf = (src) => { if (!src.__white) src.__white = makeTintedCopy(src, "#ffffff"); return src.__white; };
  global.SpriteBank.tintOf = tintOf;
  global.SpriteBank.drawWhitened = drawWhitened;

})(window);
