// 把 tiktok-live-connector 的事件压成游戏协议。
// 该库 2.x 实际下发 v3 proto 字段（content / gift / count / displayId），而其文档和 legacy 入口用旧名
// （comment / giftDetails / likeCount / uniqueId），这里两套都认。
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, n);
const avatar = u => { const i = u.avatarThumb || u.avatarMedium || u.profilePicture; const l = i?.urlList || i?.url || u.profilePictureUrl; const s = Array.isArray(l) ? l.find(x => /webp|jpe?g|png/i.test(x)) || l[0] : l; return /^https:\/\//.test(s || '') ? s : ''; };

export function user(raw, hostName) {
  const u = raw?.user || raw || {}, handle = str(u.displayId || u.uniqueId, 60), id = str(u.id || u.userId || handle, 60);
  if (!id || id === '0') return null;
  return { id: 'tt:' + id, name: str(u.nickname || handle || '观众', 30), avatar: avatar(u), host: !!hostName && handle.toLowerCase() === hostName.toLowerCase() };
}
export const chat = (d, h) => { const u = user(d, h), text = str(d.content ?? d.comment, 120).trim(); return u && text ? { type: 'chat', user: u, text } : null; };
export const like = (d, h) => { const u = user(d, h); return u && { type: 'like', user: u, count: Math.max(1, Number(d.count ?? d.likeCount) || 1) }; };
export const social = (type, d, h) => { const u = user(d, h); return u && { type, user: u }; };
export function gift(d, h) {
  const g = d.gift || d.giftDetails || {}, u = user(d, h), type = g.type ?? g.giftType ?? d.giftType;
  if (!u) return null;
  // 连击礼物（type 1）会连续推送，只在 repeatEnd 时按总数结算一次
  if (type === 1 && !d.repeatEnd) return null;
  const n = Math.max(1, Number(d.repeatCount) || 1), each = Number(g.diamondCount ?? d.diamondCount) || 1;
  return { type: 'gift', user: u, coins: each * n, count: n, name: str(g.name || g.giftName || d.giftName, 40) };
}
