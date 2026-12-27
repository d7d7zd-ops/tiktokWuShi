// 弹幕 → 指令。中英文都认；只匹配开头，避免聊天内容误触发。
const J = [
  [/^(1|红|赤|关|red)/i, 0], [/^(2|金|黄|刘|gold|yellow)/i, 1],
  [/^(3|黑|玄|张|black)/i, 2], [/^(4|青|绿|赵|green|jade)/i, 3],
];
export function parseTeam(text) {
  const s = String(text).trim();
  for (const [re, t] of J) if (re.test(s)) return t;
  return /^(加入|参战|报名|join|play|来|我来|上场)/i.test(s) ? -1 : null;
}
export function parseAction(text) {
  const s = String(text).trim();
  if (/^(攻|打|踢|咬|杀|att|atk|hit|kick|fight|a$)/i.test(s)) return 'attack';
  if (/^(守|防|挡|盾|block|def|guard|d$)/i.test(s)) return 'guard';
  if (/^(冲|跳|上|爬|飞|go|jump|up|climb|w$)/i.test(s)) return 'jump';
  return null;
}
