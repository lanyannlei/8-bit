/**
 * 《沁沁的游戏世界冒险》番外好友章数据（第 11 关：向阳星草坪）
 * --------------------------------------------------------------------------
 * 星萌射手（Star-Striker）= 沁沁现实中的好朋友 / 踢球小伙伴
 * 触发节点：第 10 关击败《虚空星皇》、三人通关合影后 → 归途星门偶遇 → 番外第 11 关
 * 关卡结构（buildLevel11）在 js/levels.js（引擎字段格式）；本文件提供剧情对话与提示文案。
 */
(function (global) {
  'use strict';

  const LEVEL11_DIALOGUES = {
    intro: [
      { speakerId: 'striker', speaker: '星萌射手（好朋友）', color: '#FFE066', text: '沁沁！我的发光足球滚进这扇星星门里啦！' },
      { speakerId: 'guardian', speaker: '星辉盾卫', color: '#FFD166', text: '哈哈，你这好朋友一脚就把捣乱小怪全清了！' },
      { speakerId: 'mage', speaker: '星织魔导师', color: '#4CC9F0', text: '快看，那团紫果冻把她的足球叼跑啦！' },
      { speakerId: 'hero', speaker: '沁沁', color: '#72EFDD', text: '别急，好朋友的球包在我身上，一起去抢回来！' }
    ],
    victory: [
      { speakerId: 'striker', speaker: '星萌射手（好朋友）', color: '#FFE066', text: '耶！球球回来啦！这里好好玩，下次带我一起闯关吧！' },
      { speakerId: 'hero', speaker: '沁沁', color: '#72EFDD', text: '一言为定！欢迎加入星光冒险团！' }
    ],
    banners: {
      goalTip: '按 F / 点 ⚽：好朋友踢出 3 连弹跳星光球，击中高处球门靶！',
      cheerTip: '向阳星光加油！全队提速 +18%，羁绊槽狂涨！',
      bossIntro: '番外趣味首领：贪吃星云果冻王 — 用足球砸晕它！',
      unlocked: '★ 好友伙伴解锁：星萌射手加入星光冒险团！（全关卡可用）★'
    },
    quadUltimateCutIn: {
      title: '星穹齐心 · 极光流星大满贯',
      strikerLine: '好朋友来助攻！超级星光球！'
    }
  };

  global.Level11FriendData = {
    LEVEL11_DIALOGUES: LEVEL11_DIALOGUES
  };
})(window);
