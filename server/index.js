// 本地直播服务：TikTok LIVE → WebSocket → 游戏页。用法：npm run live -- 你的用户名
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import * as N from './normalize.js';

const PORT = +(process.env.PORT || 8787), HOST = process.env.HOST || '127.0.0.1', DIST = join(import.meta.dirname, '..', 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };

const server = http.createServer(async (q, r) => {
  let path; try { path = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (path === '/') path = '/index.html'; if (path === '/host') path = '/host.html';
  const f = normalize(join(DIST, path)); if (!f.startsWith(DIST + sep)) { r.writeHead(403).end(); return; }
  try { const b = await readFile(f); r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('没找到文件。先运行 npm run build。'); }
});

// 只接受同源页面，避免别的网站在你浏览器里偷偷连本地控制台
const okOrigin = q => { const o = q.headers.origin; if (!o) return true; try { const h = new URL(o).host; return h === q.headers.host || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h); } catch { return false; } };
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384, verifyClient: ({ req }) => okOrigin(req) });
const cast = (o, role) => { if (!o) return; const s = JSON.stringify(o); for (const c of wss.clients) if (c.readyState === 1 && (!role || c.role === role)) c.send(s); };
let status = { type: 'status', text: '服务已启动，尚未连接直播间' };
const say = text => { console.log('[live]', text); cast(status = { type: 'status', text }); };

wss.on('connection', (ws, q) => {
  ws.role = new URL(q.url, 'http://x').searchParams.get('role') === 'host' ? 'host' : 'game'; ws.send(JSON.stringify(status));
  ws.on('message', b => { let m; try { m = JSON.parse(b); } catch { return; } if (m.type === 'state') cast(m, 'host'); if (m.type === 'connect' || (m.type === 'host' && m.cmd === 'connect')) connect(m.username || m.value); else if (m.type === 'host') cast(m, 'game'); });
  ws.on('error', () => {});
});

let conn = null, want = '', timer = null;
async function connect(name) {
  name = String(name || '').trim().replace(/^@/, ''); if (!/^[\w.]{2,40}$/.test(name)) return say('用户名格式不对，只填 @ 后面的部分');
  clearTimeout(timer); want = name; const old = conn; conn = null; try { await old?.disconnect(); } catch {}
  say(`正在连接 @${name} 的直播间…`);
  const { TikTokLiveConnection, WebcastEvent: E, ControlEvent: C } = await import('tiktok-live-connector');
  const c = conn = new TikTokLiveConnection(name, { processInitialData: false, ...(process.env.TIKTOK_API_KEY ? { apiKey: process.env.TIKTOK_API_KEY } : {}) });
  const retry = why => { if (conn !== c || want !== name) return; conn = null; say(`${why}，20 秒后重试`); timer = setTimeout(() => connect(name), 20000); };
  const on = (ev, f) => c.on(ev, d => { try { cast(f(d), 'game'); } catch (e) { console.warn('[live] 事件解析失败', ev, e.message); } });
  on(E.CHAT, d => N.chat(d, name)); on(E.LIKE, d => N.like(d, name)); on(E.GIFT, d => N.gift(d, name)); on(E.FOLLOW, d => N.social('follow', d, name)); on(E.SHARE, d => N.social('share', d, name));
  c.on(C.ERROR, e => console.warn('[live]', e?.info || e?.message || e)); c.on(C.DISCONNECTED, () => retry('直播间连接断开'));
  try { const s = await c.connect(); say(`已连接 @${name}（房间 ${s.roomId}）`); } catch (e) { retry(`连接失败：${String(e.message).slice(0, 120)}`); }
}
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `端口 ${PORT} 被占用，可用 PORT=8788 npm run live 换一个` : e); process.exit(1); });
server.listen(PORT, HOST, () => { console.log(`游戏画面  http://${HOST}:${PORT}/?panel=0\n主播控制  http://${HOST}:${PORT}/host`); const u = process.argv[2] || process.env.TIKTOK_USERNAME; if (u) connect(u); });
