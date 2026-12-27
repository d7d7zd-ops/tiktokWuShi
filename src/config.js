// 全局玩法与场景尺寸。逻辑层与渲染层共用，改这里两边同时生效。
// 坐标：镜头在 +Z 正前方；X 轴左负右正。赤营永远在左（x<0），青营永远在右（x>0）。
export const TEAMS = [
  { id: 0, side: -1, glyph: '赤', name: '赤狮', camp: '赤营', en: 'RED', ui: '#ff4a36', lead: '#c8201a', skin: 0 },
  { id: 1, side: 1, glyph: '青', name: '青狮', camp: '青营', en: 'JADE', ui: '#2fe0b4', lead: '#0b8f78', skin: 3 },
];

export const TOPY = 15;                                    // 顶台高度
export const STAGE = { rx: 4.5, rz: 2.7 };                 // 顶台半宽 / 半深（圆角矩形）
export const SHRINK = 0.775;                               // 缩圈后边长比例，面积约剩 60%
export const LAMPS = 4;

// 攀爬：塔上没有路。木塔正面是一面桩架，狮子手脚并用竖着往上爬。
// 六条攀爬线按 赤青赤青赤青 相间，左右紧挨的永远是对手。s∈[0,1] 为离地到台沿下方的进度，s<0 是塔前空地排队区。
export const COLS = 6;
export const CLIMB_H = 13.3;                               // 爬到顶时狮子重心的高度（再往上是翻身上台）
export const NECK = .6;                                    // 缩圈后以下部分坍塌，双方改从塔颈起爬
const mix = (a, b, t) => a + (b - a) * t;
export const towerW = y => mix(6.9, 4.6, y / (TOPY - .5)), towerD = y => mix(5, 2.8, y / (TOPY - .5));   // 塔身半宽 / 半深
export const colTeam = c => c % 2;
// col 可为小数（跳桩途中），lat 为横向位移（米），out 为离开木架的距离
export function climbPos(col, s, lat = 0, out = 0) {
  const y = Math.max(0, s) * CLIMB_H, W = towerW(y), D = towerD(y), x = (col - (COLS - 1) / 2) / ((COLS - 1) / 2) * .8 * W + lat, q = Math.min(.99, Math.abs(x / W));
  return { x, y, z: D * (1 - q ** 4) ** .25 + .22 + out + (s < 0 ? .9 - s * CLIMB_H : 0) };
}
// 踏桩飞踢用的三根悬空梅花桩（右侧坐标，左侧取反）
export const STAKES = [[9.2, 5.4, 7.4], [8.9, 10.2, 6.6], [8.6, 14.8, 4.6]];

export const RULES = {
  maxLions: 60,
  holdToWin: 40,        // 四盏灯合计秒数；每盏 = holdToWin / 4
  roundTime: 240,
  finalTime: 60,        // 剩余多少秒触发缩圈
  matchPointFinal: true, // 任一方点亮第 3 盏灯，立刻进入最后 60 秒
  topCap: 4,            // 每方台上普通狮上限，其余攀在台沿下等位
  hangTime: 3.5,
  stanceTime: 3,
  drumTime: 5,
  duelTime: 5,
  lateJoin: true,
  // 按「单个礼物」的币值分档；连刷数量另计
  giftTiers: [
    { id: 'wine', min: 1, name: '醒狮酒', en: 'DRUNKEN LIONS', desc: '前排狂暴 + 2 铜狮' },
    { id: 'kick', min: 10, name: '踏桩飞踢', en: 'FLYING KICK', desc: '踏空桩直踹持球狮' },
    { id: 'cracker', min: 52, name: '爆竹阵', en: 'FIRECRACKERS', desc: '3 秒连环炸台' },
    { id: 'chain', min: 99, name: '铁索护台桩', en: 'IRON CHAIN', desc: '救回扒台 + 6 秒护栏' },
    { id: 'golden', min: 299, name: '金狮附体', en: 'GOLDEN LION', desc: '10 秒霸体 · 读条加速' },
    { id: 'king', min: 520, name: '狮王降临', en: 'LION KING', desc: '震碎金身 · 强夺绣球' },
  ],
};
// 见招拆招：对方出了 key，本方该用 value 来解
export const COUNTER = { wine: 'cracker', kick: 'chain', cracker: 'chain', chain: 'golden', golden: 'king', king: 'king' };

// 各类狮子：push 推力 / wt 重量 / poise 架势 / size 体型 / big 能扒台
export const KINDS = {
  cub:    { push: 1,   wt: 1,   poise: 60,  size: .84, big: false },
  lion:   { push: 1.3, wt: 1.3, poise: 85,  size: 1,   big: true },
  bronze: { push: .9,  wt: 1,   poise: 50,  size: .8,  big: false },
  elite:  { push: 1.9, wt: 1.6, poise: 130, size: 1.08, big: true },
  kicker: { push: 1.3, wt: 1.1, poise: 80,  size: .95, big: true },
  heavy:  { push: 2.2, wt: 3,   poise: 200, size: 1.18, big: true },
  golden: { push: 2.8, wt: 3,   poise: 260, size: 1.5, big: true },
  king:   { push: 6,   wt: 7,   poise: 700, size: 2.05, big: true },
};
