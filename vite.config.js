import { defineConfig } from 'vite';
import { resolve } from 'node:path';
// 现代浏览器只需 woff2：去掉 fontsource 里的 woff 回退，构建产物减半
const woff2Only = { name: 'woff2-only', enforce: 'pre', transform(code, id) { if (/fontsource.*\.css/.test(id)) return { code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, ''), map: null }; } };
export default defineConfig({
  base: './', plugins: [woff2Only],
  server: { host: '127.0.0.1', port: 5173, proxy: { '/ws': { target: 'ws://127.0.0.1:8787', ws: true } } },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), host: resolve(import.meta.dirname, 'host.html') } } },
});
