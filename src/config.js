// 全局玩法与场景尺寸。逻辑层与渲染层共用，改这里两边同时生效。
// 坐标：镜头在 +Z 正前方；X 轴左负右正。赤营永远在左（x<0），青营永远在右（x>0）。
export const TEAMS = [
  { id: 0, side: -1, glyph: '赤', name: '赤狮', camp: '赤营', en: 'RED', ui: '#ff4a36', lead: '#c8201a', skin: 0 },
  { id: 1, side: 1, glyph: '青', name: '青狮', camp: '青营', en: 'JADE', ui: '#2fe0b4', lead: '#0b8f78', skin: 3 },
];

export const TOPY = 15;                                    // 顶台高度
export const STAGE = { rx: 4.5, rz: 2.7 };                 // 顶台半宽 / 半深（圆角矩形）
export const SHRINK = 0.775;                               // 缩圈后边长比例，面积约剩 60%
export const BRIDGE = { len: 2.5, hw: .8 };                // 左右踏板桥
export const LAMPS = 4;

// 高桩栈道：赤青共用一条正面折返的双道栈道（赤走左道、青走右道），一路并肩推挤；
// 爬到塔颈才左右分岔，各自绕到本方踏板桥。s∈[0,1] 为进度，s<0 是塔前空地上的排队区。
const SHARED = [[0, 0, 19], [0, 0, 16], [.7, .5, 13.2], [3, 1.3, 11.8], [5, 2, 11.5], [6.1, 2.6, 10.4], [5, 3.2, 9.4], [2.5, 4, 9.3], [-2.5, 5.6, 9.2], [-5, 6.4, 9.1], [-6.1, 6.9, 8.1], [-5, 7.4, 7.1], [-2.5, 8.2, 7], [2.5, 9.6, 6.9], [4.6, 10.2, 6.8], [5.5, 10.6, 6], [4.5, 11, 5.4], [2.2, 11.5, 5.3]];
const FORK = [[.4, 12, 4.7], [1.6, 12.5, 4], [4, 13.4, 4.1], [6.2, 14.3, 3.4], [7.35, 14.9, 1.8], [7.25, 15, .7], [7, 15, 0]];
export const LANE = .74;                                    // 车道中心到栈道中线的距离
const PATHS = TEAMS.map(T => {
  const c = [...SHARED, ...FORK.map(([x, y, z]) => [x * T.side, y, z])], P = [], n = c.length;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < 24; j++) { const t = j / 24, g = k => c[Math.min(n - 1, Math.max(0, k))]; P.push([0, 1, 2].map(k => { const a = g(i - 1)[k], b = g(i)[k], d = g(i + 1)[k], e = g(i + 2)[k]; return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); })); }
  P.push(c[n - 1]); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  return { P, L, len: L[L.length - 1], split: L[(SHARED.length - 1) * 24] };
});
export const RAMP_LEN = (PATHS[0].len + PATHS[1].len) / 2;
export const SPLIT = Math.min(...PATHS.map(p => p.split / p.len));   // 分岔点：在此之前两营贴身
const at = (Q, d) => { const { P, L } = Q; let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; L[m] <= d ? a = m : b = m; } const t = (d - L[a]) / (L[b] - L[a] || 1); return [0, 1, 2].map(k => P[a][k] + (P[b][k] - P[a][k]) * t); };
// lat：相对本道中心的横移，正值朝向对方车道。返回坐标与前进方向 t、朝对方的水平法向 n
export function rampPos(team, s, lat = 0) {
  const Q = PATHS[team], d = Math.min(1, s) * Q.len, c = at(Q, Math.max(0, d)), a = at(Q, Math.max(0, Math.min(Q.len - .5, d - .25))), b = at(Q, Math.min(Q.len, Math.max(.5, d + .25)));
  if (d < 0) c[2] -= d; c[1] = Math.max(0, c[1]); const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = Math.hypot(t[0], t[2]) || 1, sg = team ? 1 : -1, n = [t[2] / h * sg, 0, -t[0] / h * sg];
  const w = Math.min(1, Math.max(0, 1 - (d - Q.split) / 3)), o = lat - LANE * w; return { x: c[0] + n[0] * o, y: c[1], z: c[2] + n[2] * o, t, n };
}
// 踏桩飞踢用的三根悬空梅花桩（右侧坐标，左侧取反）
export const STAKES = [[9.2, 5.4, 7.4], [8.9, 10.2, 6.6], [8.6, 14.8, 4.6]];

export const RULES = {
  maxLions: 60,
  holdToWin: 40,        // 四盏灯合计秒数；每盏 = holdToWin / 4
  roundTime: 240,
  finalTime: 60,        // 剩余多少秒触发缩圈
  matchPointFinal: true, // 任一方点亮第 3 盏灯，立刻进入最后 60 秒
  topCap: 4,            // 每方台上普通狮上限，其余在桥口排队
  hangTime: 3.5,
  stanceTime: 3,
  drumTime: 5,
  duelTime: 5,
  lateJoin: true,
  // 按「单个礼物」的币值分档；连刷数量另计
  giftTiers: [
    { id: 'wine', min: 1, name: '醒狮酒', en: 'DRUNKEN LIONS', desc: '前排狂暴 + 2 铜狮' },
    { id: 'kick', min: 10, name: '踏桩飞踢', en: 'FLYING KICK', desc: '绕桥直踹持球狮' },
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
