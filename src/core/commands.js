// 弹幕 → 指令。中英文都认；只匹配开头，避免聊天内容误触发。
export function parseTeam(text) {
  const s = String(text).trim();
  if (/^(1|红|赤|red)/i.test(s)) return 0;
  if (/^(2|青|绿|蓝|jade|green|blue)/i.test(s)) return 1;
  return /^(加入|参战|报名|join|play|来|我来|上场)/i.test(s) ? -1 : null;
}
export function parseAction(text) {
  const s = String(text).trim();
  if (/^(攻|打|踢|咬|杀|踹|撞|att|atk|hit|kick|fight|a$)/i.test(s)) return 'attack';
  if (/^(守|防|挡|盾|拉|block|def|guard|d$)/i.test(s)) return 'guard';
  if (/^(冲|跳|上|爬|飞|go|jump|up|climb|w$)/i.test(s)) return 'rush';
  return null;
}
