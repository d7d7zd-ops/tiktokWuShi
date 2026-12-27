// 全局玩法与场景尺寸。逻辑层与渲染层共用，改这里两边同时生效。
export const TEAMS = [
  { id: 0, glyph: '赤', name: '赤狮', en: 'RED',  ui: '#ff4a36', lead: '#c8201a' },
  { id: 1, glyph: '金', name: '金狮', en: 'GOLD', ui: '#ffc02e', lead: '#e39a10' },
  { id: 2, glyph: '玄', name: '玄狮', en: 'BLACK', ui: '#cfd6ea', lead: '#23242e' },
  { id: 3, glyph: '青', name: '青狮', en: 'JADE', ui: '#2fe0b4', lead: '#0b8f78' },
];

// 木塔：0 = 地面，1..TOP-1 = 环形木台，TOP = 塔顶圆台
export const TOP = 9;
export const TIER_H = 3.3;
export const SECTORS = 12;
export const tierY = t => t * TIER_H;
export const tierR = t => 10.4 - (t / TOP) * 5.9;      // 木台中线半径 10.4 → 4.5
export const ledgeW = 1.75;                            // 木台宽度
export const BALL_Y = tierY(TOP) + 3.1;

export const RULES = {
  maxLions: 60,
  holdToWin: 40,        // 全队累计护球秒数
  roundTime: 240,       // 单局上限（秒），到时护球最多者胜
  topCapacity: 9,
  attackCd: 2.2,
  guardTime: 3.2,
  frenzyTime: 9,
  lateJoin: true,
  collapseEvery: 32,
  // 礼物档位按「钻石 × 数量」
  giftTiers: [
    { id: 'wine',    min: 1,   name: '醒狮酒',   en: 'LION WINE',    desc: '回满血 · 疾跑' },
    { id: 'cracker', min: 10,  name: '爆竹阵',   en: 'FIRECRACKERS', desc: '炸翻周围敌狮' },
    { id: 'golden',  min: 99,  name: '金狮附体', en: 'GOLDEN LION',  desc: '变身 · 双倍伤害' },
    { id: 'king',    min: 499, name: '狮王降临', en: 'LION KING',    desc: '巨狮直冲塔顶' },
  ],
};
