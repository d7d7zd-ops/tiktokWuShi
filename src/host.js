import './ui/style.css';
import { mountPanel } from './ui/panel.js';
import { Live } from './net.js';
const st = document.getElementById('st');
const live = new Live('host', m => { if (m.type === 'state') p.state(m); if (m.type === 'status') p.msg(m.text); }, ok => { st.textContent = ok ? '已连接游戏服务，按钮会即时控制直播画面' : '未连上服务，请先运行 npm run live'; });
const p = mountPanel(document.getElementById('panel'), (cmd, value) => live.send({ type: 'host', cmd, value }));
