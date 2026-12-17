/**
 * 《沁沁的游戏世界冒险》v3.1+ 好友伙伴核心模块：星萌射手 (Star-Striker)
 * --------------------------------------------------------------------------
 * 架构对齐：纯原生 JS (IIFE)，零构建、零外部依赖，直接挂载 window.StarStrikerModule
 * 包含：
 *   1. UnlockStorage       - localStorage 解锁状态读写（eightbit_striker_unlocked）
 *   2. StarSoccerProjectile- 3连弹跳星光足球 + 自动顶回可弹反弹幕 + 击中球门靶开关
 *   3. StarStrikerCompanion- 6动作脚底对齐精灵渲染 + 自动跟随 + F键射门/加油 + 4人合体技动作
 *   4. JellyKingBoss       - 第11关番外趣味Boss《贪吃星云果冻王》（足球破防2.5s彩虹眩晕）
 *   5. StoryDialogOverlay  - 横屏/竖屏自适应像素对话条（支持立绘与点击跳过）
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'eightbit_striker_unlocked';

  const FRAME_INDEX = {
    idle: 0,
    run: 1,
    jump: 2,
    skill: 3,
    attack: 4,
    ultimate: 5
  };

  /* -------------------- 1. 本地解锁存储 -------------------- */
  const UnlockStorage = {
    isUnlocked: function () {
      try {
        return global.localStorage && global.localStorage.getItem(STORAGE_KEY) === '1';
      } catch (_) {
        return false;
      }
    },
    unlock: function () {
      try {
        if (global.localStorage) global.localStorage.setItem(STORAGE_KEY, '1');
      } catch (_) {}
      return true;
    },
    reset: function () {
      try {
        if (global.localStorage) global.localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
    }
  };

  /* -------------------- 2. 弹跳星光足球弹幕 -------------------- */
  class StarSoccerProjectile {
    constructor(opts) {
      const o = opts || {};
      this.x = o.x || 0;
      this.y = o.y || 0;
      this.vx = (o.facing || 1) * (o.speed || 430);
      this.vy = o.vy !== undefined ? o.vy : -190;
      this.radius = o.radius || 11;
      this.damage = o.damage || 140;
      this.bouncesLeft = o.maxBounces !== undefined ? o.maxBounces : 3;
      this.gravity = 920;
      this.life = 2.8;
      this.rot = 0;
      this.alive = true;
      this.trail = [];
      this.hitCooldown = 0;
    }

    update(dt, env) {
      if (!this.alive) return;
      this.life -= dt;
      if (this.hitCooldown > 0) this.hitCooldown -= dt;
      if (this.life <= 0) {
        this.alive = false;
        return;
      }

      this.trail.push({ x: this.x, y: this.y, a: 0.85 });
      if (this.trail.length > 8) this.trail.shift();
      for (let i = 0; i < this.trail.length; i++) {
        this.trail[i].a *= 0.84;
      }

      this.vy += this.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.rot += (this.vx >= 0 ? 1 : -1) * dt * 15;

      // 地面/平台弹跳
      const groundY = (env && typeof env.groundY === 'number') ? env.groundY : 440;
      if (this.y + this.radius >= groundY) {
        this.y = groundY - this.radius;
        this.vy = -Math.max(270, Math.abs(this.vy) * 0.8);
        this.bouncesLeft -= 1;
        if (env && env.onBounce) env.onBounce(this.x, this.y);
        if (this.bouncesLeft < 0) this.alive = false;
      }

      // 球门机关靶检测（第 11 关专用机关）
      if (env && Array.isArray(env.goalTargets)) {
        for (let i = 0; i < env.goalTargets.length; i++) {
          const g = env.goalTargets[i];
          if (!g || g.triggered) continue;
          const cx = g.x + (g.w || 36) * 0.5;
          const cy = g.y + (g.h || 36) * 0.5;
          const dx = cx - this.x;
          const dy = cy - this.y;
          if (dx * dx + dy * dy <= 34 * 34) {
            g.triggered = true;
            this.vx = -this.vx * 0.7;
            this.vy = -240;
            if (env.onGoalTrigger) env.onGoalTrigger(g);
          }
        }
      }

      // 敌方弹幕自动顶回弹反（v3.1 reflectable 弹幕联动）
      if (env && Array.isArray(env.enemyProjectiles)) {
        for (let i = 0; i < env.enemyProjectiles.length; i++) {
          const p = env.enemyProjectiles[i];
          if (!p || !p.reflectable || p.reflected) continue;
          const dx = p.x - this.x;
          const dy = p.y - this.y;
          if (dx * dx + dy * dy <= 34 * 34) {
            p.vx = -(p.vx || 220) * 1.55;
            p.vy = -(p.vy || 0) * 0.6;
            p.reflected = true;
            if (env.onReflect) env.onReflect(p);
          }
        }
      }

      // 命中敌人 / Boss
      if (this.hitCooldown <= 0 && env && Array.isArray(env.targets)) {
        for (let i = 0; i < env.targets.length; i++) {
          const t = env.targets[i];
          if (!t || t.hp <= 0) continue;
          const tx = t.x + (t.w ? t.w * 0.5 : 0);
          const ty = t.y + (t.h ? t.h * 0.5 : -24);
          const hitR = Math.max(36, (t.w || 48) * 0.55);
          const dx = tx - this.x;
          const dy = ty - this.y;
          if (dx * dx + dy * dy <= hitR * hitR) {
            this.hitCooldown = 0.16;
            if (env.onHitTarget) env.onHitTarget(t, this.damage, 'soccer');
            this.vx = -this.vx * 0.85;
            this.vy = -310;
            this.bouncesLeft -= 1;
            if (this.bouncesLeft < 0) this.alive = false;
            break;
          }
        }
      }
    }

    draw(ctx, camX) {
      if (!this.alive) return;
      const ox = camX || 0;

      // 向阳黄 + 豆绿薄荷星光彗尾
      for (let i = 0; i < this.trail.length; i++) {
        const pt = this.trail[i];
        ctx.save();
        ctx.globalAlpha = pt.a * 0.65;
        ctx.fillStyle = i % 2 === 0 ? '#FFE066' : '#A8D5BA';
        const r = Math.max(3, this.radius * ((i + 1) / this.trail.length) * 0.82);
        ctx.beginPath();
        ctx.arc(Math.round(pt.x - ox), Math.round(pt.y), r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(Math.round(this.x - ox), Math.round(this.y));
      ctx.rotate(this.rot);

      // 外发光圈
      ctx.fillStyle = 'rgba(255, 224, 102, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 4, 0, Math.PI * 2);
      ctx.fill();

      // 像素感黑白足球
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#222831';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#222831';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.fillRect(-10, -2, 3, 4);
      ctx.fillRect(7, -2, 3, 4);
      ctx.fillRect(-2, -10, 4, 3);
      ctx.fillRect(-2, 7, 4, 3);
      ctx.restore();
    }
  }

  /* -------------------- 3. 星萌射手伙伴类 -------------------- */
  class StarStrikerCompanion {
    constructor(options) {
      const o = options || {};
      this.id = 'star_striker';
      this.name = '星萌射手';
      this.relation = '沁沁的好朋友';
      this.spriteImage = o.spriteImage || null;
      this.portraitImage = o.portraitImage || null;
      this.layout = o.layout || 'strip6x1'; // 推荐直接使用 6x1 脚底对齐精灵条
      this.displaySize = o.displaySize || 90; // 与主角/伙伴同量级（主角约 72px 高，伙伴 100 帧）

      this.x = o.x || 120;
      this.y = o.y || 400;
      this.facing = 1;
      this.state = 'idle';
      this.stateTimer = 0;
      this.bobPhase = 0;

      this.kickCooldown = 0;
      this.cheerCooldown = 0;
      this.cheerAuraTimer = 0;
      this.balls = [];
    }

    setState(nextState, duration) {
      this.state = nextState;
      this.stateTimer = duration || 0.65;
    }

    /**
     * 按 F 键 / 触屏 ⚽ 按钮：有目标或球门靶优先射门，否则发动向阳星光加油
     */
    triggerAssist(env) {
      const hasTarget = env && Array.isArray(env.targets) && env.targets.some(t => t && t.hp > 0);
      const hasGoal = env && Array.isArray(env.goalTargets) && env.goalTargets.some(g => g && !g.triggered);
      if (this.kickCooldown <= 0 && (hasTarget || hasGoal)) {
        return this.castStarKick(env);
      }
      if (this.cheerCooldown <= 0) {
        return this.castStarCheer(env);
      }
      if (this.kickCooldown <= 0) {
        return this.castStarKick(env);
      }
      return false;
    }

    castStarKick(env) {
      if (this.kickCooldown > 0) return false;
      this.kickCooldown = 2.4;
      this.setState('attack', 0.55);
      if (env && env.hero) {
        // 主引擎用 hero.dir 表示朝向（+1 右 / -1 左）；facing 仅作外部兼容别名
        const h = env.hero;
        this.facing = (typeof h.dir === 'number' ? h.dir : (h.facing || 1)) || 1;
      }
      const ball = new StarSoccerProjectile({
        x: this.x + this.facing * 20,
        y: this.y - 20,
        facing: this.facing,
        speed: 430,
        damage: 140,
        maxBounces: 3
      });
      this.balls.push(ball);
      if (env && env.onSfx) env.onSfx('kickShell');
      return true;
    }

    castStarCheer(env) {
      if (this.cheerCooldown > 0) return false;
      this.cheerCooldown = 4.8;
      this.cheerAuraTimer = 1.6;
      this.setState('skill', 0.95);
      if (env && env.onSpeedBoost) env.onSpeedBoost(1.18, 3.5);
      if (env && env.onBondGain) env.onBondGain(16);
      if (env && env.onSpawnBonusCoins) env.onSpawnBonusCoins(this.x, this.y - 28, 3);
      if (env && env.onSfx) env.onSfx('powerup');
      return true;
    }

    triggerUltimatePose(duration) {
      this.setState('ultimate', duration || 1.8);
    }

    update(dt, env) {
      this.bobPhase += dt * 7.5;
      if (this.kickCooldown > 0) this.kickCooldown = Math.max(0, this.kickCooldown - dt);
      if (this.cheerCooldown > 0) this.cheerCooldown = Math.max(0, this.cheerCooldown - dt);
      if (this.cheerAuraTimer > 0) this.cheerAuraTimer = Math.max(0, this.cheerAuraTimer - dt);

      if (this.stateTimer > 0) {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this.state = 'idle';
      }

      // 跟随沁沁：站到主角身后 52px，脚底与主角同一地面
      // 注意：主引擎的朝向字段是 hero.dir（+1 右 / -1 左），不存在 hero.facing
      // 位移跟随不再被射门/加油动画状态暂停；被甩开过远直接归位，保证任何情况下都不会掉队后停跟
      const hero = env && env.hero;
      if (hero) {
        const face = (typeof hero.dir === 'number' ? hero.dir : (hero.facing || 1)) || 1;
        const heroCX = hero.x + (hero.w || 36) * 0.5;
        const targetX = heroCX - face * 52;
        const targetY = hero.y + (hero.h || 64); // hero.y 是顶部；射手 y 是脚底
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.abs(dx);
        const heroSpeed = Math.abs(hero.vx || 0);
        // 近距普通跟随 / 中距快速追赶：速度始终高于主角当前速度（疾跑上限 345）
        const nearSpeed = Math.max(520, heroSpeed + 220);
        const farSpeed = Math.max(900, heroSpeed + 420);

        if (dist > 560) {
          this.x = targetX; // 远距离（复活/传送/被甩开）直接瞬移归位
        } else if (dist > 4) {
          const speed = dist > 200 ? farSpeed : nearSpeed;
          this.x += Math.sign(dx) * Math.min(dist, speed * dt);
        }
        if (Math.abs(dy) > 480) {
          this.y = targetY;
        } else {
          this.y += dy * Math.min(1, dt * 12);
        }

        // 仅在动作演出期间保留姿势（射门/加油/合体），位移仍照常跟随；演出结束立即恢复跑跳状态
        const actionLocked = this.stateTimer > 0 && (this.state === 'skill' || this.state === 'attack' || this.state === 'ultimate');
        if (!actionLocked) {
          if (dist > 6) {
            this.facing = dx >= 0 ? 1 : -1;
            this.state = Math.abs(dy) > 24 ? 'jump' : 'run';
          } else {
            this.facing = face;
            this.state = Math.abs(dy) > 24 ? 'jump' : 'idle';
          }
        }
      }

      for (let i = this.balls.length - 1; i >= 0; i--) {
        this.balls[i].update(dt, env);
        if (!this.balls[i].alive) this.balls.splice(i, 1);
      }
    }

    draw(ctx, camX) {
      const ox = camX || 0;
      const drawX = Math.round(this.x - ox);
      const bobY = this.state === 'run'
        ? -Math.abs(Math.sin(this.bobPhase * 1.4)) * 4
        : (this.state === 'idle' ? Math.sin(this.bobPhase * 0.7) * 1.5
          : (this.state === 'ultimate' ? -10 + Math.sin(this.bobPhase * 2) * 4 : 0));
      const drawY = Math.round(this.y + bobY);

      // 加油光环
      if (this.cheerAuraTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.cheerAuraTimer);
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(drawX, Math.round(this.y - 4), 30, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#A8D5BA';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(drawX, Math.round(this.y - 4), 38, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 精灵帧渲染（水平居中 + 脚底对齐）
      if (this.spriteImage && this.spriteImage.complete && this.spriteImage.naturalWidth > 0) {
        const idx = FRAME_INDEX[this.state] !== undefined ? FRAME_INDEX[this.state] : 0;
        let sx, sy, sw, sh;
        if (this.layout === 'grid3x2') {
          sw = this.spriteImage.naturalWidth / 3;
          sh = this.spriteImage.naturalHeight / 2;
          sx = (idx % 3) * sw;
          sy = Math.floor(idx / 3) * sh;
        } else {
          sw = this.spriteImage.naturalWidth / 6;
          sh = this.spriteImage.naturalHeight;
          sx = idx * sw;
          sy = 0;
        }

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(drawX, drawY);
        ctx.scale(this.facing, 1);
        const size = this.displaySize;
        // 精灵条帧 128px，角色脚底在 y=122，底部留 6px 透明边；下移补偿使脚底精确落在地面锚点
        const footInset = this.layout === 'strip6x1' ? size * (6 / 128) : 0;
        ctx.drawImage(this.spriteImage, sx, sy, sw, sh, -size * 0.5, -size + footInset, size, size);
        ctx.restore();
      }

      for (let i = 0; i < this.balls.length; i++) {
        this.balls[i].draw(ctx, ox);
      }
    }
  }

  /* -------------------- 4. 番外趣味 Boss：贪吃星云果冻王 -------------------- */
  class JellyKingBoss {
    constructor(opts) {
      const o = opts || {};
      this.id = 'jelly_king';
      this.name = '贪吃星云果冻王';
      this.x = o.x || 680;
      this.y = o.y || 360;
      this.w = 88;
      this.h = 78;
      this.vx = -75;
      this.vy = 0;
      this.hp = o.hp || 1600;
      this.maxHp = this.hp;
      this.minX = o.minX || 320;
      this.maxX = o.maxX || 820;
      this.groundY = o.groundY || 440;
      this.immuneToStomp = true;

      this.stunTimer = 0;
      this.hurtFlash = 0;
      this.hopTimer = 1.1;
      this.shootTimer = 2.0;
      this.squash = 1;
      this.time = 0;
      this.defeated = false;
      this.candies = [];
    }

    takeDamage(amount, sourceType) {
      if (this.defeated) return;
      const mult = this.stunTimer > 0 ? 1.5 : 1.0;
      this.hp = Math.max(0, this.hp - Math.round(amount * mult));
      this.hurtFlash = 0.16;

      // 被星光足球或弹反命中：进入 2.5s 彩虹眩晕，头顶足球震歪！
      if (sourceType === 'soccer' || sourceType === 'reflect') {
        this.stunTimer = 2.5;
        this.vy = -210;
      }

      if (this.hp <= 0) {
        this.defeated = true;
        this.spawnCandyBurst();
      }
    }

    spawnCandyBurst() {
      const colors = ['#FFE066', '#A8D5BA', '#FF8FAB', '#72EFDD', '#C77DFF'];
      for (let i = 0; i < 28; i++) {
        const angle = (Math.PI * 2 * i) / 28 + Math.random() * 0.2;
        const sp = 110 + Math.random() * 210;
        this.candies.push({
          x: this.x + this.w * 0.5,
          y: this.y + this.h * 0.4,
          vx: Math.cos(angle) * sp,
          vy: Math.sin(angle) * sp - 140,
          color: colors[i % colors.length],
          size: 6 + (i % 4) * 2,
          life: 1.6
        });
      }
    }

    update(dt, env) {
      this.time += dt;
      if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);

      // 爆糖粒子
      for (let i = this.candies.length - 1; i >= 0; i--) {
        const c = this.candies[i];
        c.vy += 520 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.life -= dt;
        if (c.life <= 0) this.candies.splice(i, 1);
      }

      if (this.defeated) return;

      if (this.stunTimer > 0) {
        this.stunTimer = Math.max(0, this.stunTimer - dt);
        this.vx *= 0.9;
      } else {
        this.hopTimer -= dt;
        if (this.hopTimer <= 0 && this.y + this.h >= this.groundY - 2) {
          this.vy = -370;
          this.vx = (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 60);
          this.hopTimer = 1.45;
        }
        this.shootTimer -= dt;
        if (this.shootTimer <= 0) {
          this.shootTimer = 2.3;
          if (env && env.onSpawnJellyShot) {
            env.onSpawnJellyShot({
              x: this.x + 12,
              y: this.y + 34,
              vx: -230,
              vy: -40,
              reflectable: true
            });
          }
        }
      }

      this.vy += 980 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (this.x < this.minX) { this.x = this.minX; this.vx = Math.abs(this.vx); }
      if (this.x + this.w > this.maxX) { this.x = this.maxX - this.w; this.vx = -Math.abs(this.vx); }

      if (this.y + this.h >= this.groundY) {
        this.y = this.groundY - this.h;
        this.vy = 0;
        this.squash = 1 + Math.sin(this.time * 7) * 0.05;
      } else {
        this.squash = 0.92;
      }
    }

    draw(ctx, camX) {
      const ox = camX || 0;

      // 爆糖粒子
      for (let i = 0; i < this.candies.length; i++) {
        const c = this.candies[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
        ctx.fillStyle = c.color;
        ctx.fillRect(Math.round(c.x - ox), Math.round(c.y), c.size, c.size);
        ctx.restore();
      }
      if (this.defeated) return;

      const cx = Math.round(this.x - ox + this.w * 0.5);
      const bottomY = Math.round(this.y + this.h);
      const rx = Math.round((this.w * 0.5) * this.squash);
      const ry = Math.round((this.h * 0.52) / this.squash);

      ctx.save();
      // 影子
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, this.groundY - 2, rx * 0.85, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 果冻身体（眩晕时彩虹闪烁，受击闪白）
      let bodyColor = '#9B5DE5';
      if (this.hurtFlash > 0) bodyColor = '#FFFFFF';
      else if (this.stunTimer > 0) {
        const rainbow = ['#FF6B6B', '#FFE066', '#6BCB77', '#4CC9F0', '#C77DFF'];
        bodyColor = rainbow[Math.floor(this.time * 12) % rainbow.length];
      }

      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = '#24143A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - rx, bottomY);
      ctx.quadraticCurveTo(cx - rx - 4, bottomY - ry * 2.05, cx, bottomY - ry * 2.05);
      ctx.quadraticCurveTo(cx + rx + 4, bottomY - ry * 2.05, cx + rx, bottomY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 呆萌像素眼睛
      ctx.fillStyle = '#1E1130';
      if (this.stunTimer > 0) {
        ctx.fillRect(cx - 22, bottomY - 42, 12, 4);
        ctx.fillRect(cx + 10, bottomY - 42, 12, 4);
      } else {
        ctx.fillRect(cx - 20, bottomY - 44, 8, 10);
        ctx.fillRect(cx + 12, bottomY - 44, 8, 10);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(cx - 18, bottomY - 42, 3, 3);
        ctx.fillRect(cx + 14, bottomY - 42, 3, 3);
      }

      // 头顶叼着的发光足球（眩晕时歪到一边摇晃）
      const ballOffX = this.stunTimer > 0 ? Math.sin(this.time * 22) * 14 : 0;
      const ballY = bottomY - ry * 2.05 - 12;
      ctx.fillStyle = 'rgba(255,224,102,0.45)';
      ctx.beginPath();
      ctx.arc(cx + ballOffX, ballY, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#222831';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx + ballOffX, ballY, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#222831';
      ctx.fillRect(cx + ballOffX - 3, ballY - 3, 6, 6);

      // 头顶精简血条
      const bw = 96;
      const bx = cx - bw / 2;
      const by = ballY - 26;
      ctx.fillStyle = 'rgba(15,18,38,0.8)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, 10);
      ctx.fillStyle = this.stunTimer > 0 ? '#FFE066' : '#FF5D8F';
      ctx.fillRect(bx, by, Math.round(bw * (this.hp / this.maxHp)), 6);
      ctx.restore();
    }
  }

  /* -------------------- 5. 剧情对话条渲染器 -------------------- */
  class StoryDialogOverlay {
    constructor(lines, portraitsMap, onComplete) {
      this.lines = lines || [];
      this.portraits = portraitsMap || {};
      this.onComplete = onComplete || null;
      this.index = 0;
      this.active = this.lines.length > 0;
    }

    next() {
      if (!this.active) return;
      this.index += 1;
      if (this.index >= this.lines.length) {
        this.active = false;
        if (this.onComplete) this.onComplete();
      }
    }

    draw(ctx, canvasW, canvasH) {
      if (!this.active || !this.lines[this.index]) return;
      const item = this.lines[this.index];
      const pad = 16;
      const boxH = 98;
      const boxW = Math.min(canvasW - pad * 2, 760);
      const bx = Math.round((canvasW - boxW) * 0.5);
      const by = canvasH - boxH - 18;

      ctx.save();
      ctx.fillStyle = 'rgba(16, 21, 46, 0.92)';
      ctx.strokeStyle = item.color || '#FFE066';
      ctx.lineWidth = 3;
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeRect(bx, by, boxW, boxH);

      let textX = bx + 18;
      const port = this.portraits[item.speakerId];
      if (port && port.complete && port.naturalWidth > 0) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(port, bx + 10, by + 9, 80, 80);
        textX = bx + 104;
      }

      ctx.fillStyle = item.color || '#FFE066';
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(item.speaker, textX, by + 32);

      ctx.fillStyle = '#F5F7FF';
      ctx.font = '15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(item.text, textX, by + 62);

      ctx.fillStyle = '#9AA7CC';
      ctx.font = '12px sans-serif';
      ctx.fillText('点击画面 / 按空格继续 ▶', bx + boxW - 148, by + boxH - 12);
      ctx.restore();
    }
  }

  global.StarStrikerModule = {
    STORAGE_KEY: STORAGE_KEY,
    FRAME_INDEX: FRAME_INDEX,
    UnlockStorage: UnlockStorage,
    StarSoccerProjectile: StarSoccerProjectile,
    StarStrikerCompanion: StarStrikerCompanion,
    JellyKingBoss: JellyKingBoss,
    StoryDialogOverlay: StoryDialogOverlay
  };
})(window);
