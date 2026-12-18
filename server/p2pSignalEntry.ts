import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createP2PSignalRouter } from './p2pSignal';

const app = express();
app.disable('x-powered-by');
// 放在反向代理（Cloudflare 等）後面時，才信任代理轉來的玩家位址；否則所有玩家都會被當成同一個來源共用速率上限。
if (process.env.SEER_P2P_TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.SEER_P2P_TRUST_PROXY) ? Number(process.env.SEER_P2P_TRUST_PROXY) : process.env.SEER_P2P_TRUST_PROXY);
const webRoot = path.resolve(process.env.SEER_P2P_WEB_ROOT || (fs.existsSync('online.html') && fs.existsSync('signal.cjs') ? '.' : 'dist-online'));
const buildFile=path.join(webRoot,'build-complete.json');
const build=fs.existsSync(buildFile)?JSON.parse(fs.readFileSync(buildFile,'utf8')).builtAt:'development';
// 啟動器用 pid／root 確認連接埠上是這一份服務；只回給本機直接連線（經反向代理或外部連入時不透露本機路徑與程序編號）。
const directLocal = (req: express.Request) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')
  && !req.get('x-forwarded-for') && !req.get('forwarded') && !req.get('cf-connecting-ip') && !req.get('x-real-ip');
app.get('/api/p2p/identity', (req,res)=>res.json(directLocal(req) ? {app:'seer-online',pid:process.pid,root:webRoot,build} : {app:'seer-online',build}));
app.use('/api/p2p', createP2PSignalRouter(process.env, req => process.env.SEER_P2P_PUBLIC_ORIGIN || `${req.protocol}://${req.get('host')}`));
app.use('/api', (_req, res) => { res.status(404).json({ error: '找不到連線服務' }); });
if (fs.existsSync(path.join(webRoot, 'online.html'))) {
  app.use((req, res, next) => {
    if (/\.cjs$/i.test(req.path)) { res.sendStatus(404); return; }
    next();
  });
  // assets/ 底下是內容雜湊檔名，可長期快取；online.html 每次都重新取，才拿得到新版檔名。
  app.use(express.static(webRoot, { index: false, dotfiles: 'deny', setHeaders(res, file) {
    if (/[\\/]assets[\\/][^\\/]+-[\w-]{8}\.(?:js|css)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    else if (/\.html$/.test(file)) res.setHeader('Cache-Control', 'no-store');
  } }));
  app.get('/', (_req, res) => res.sendFile(path.join(webRoot, 'online.html')));
}
const port = Number(process.env.SEER_P2P_PORT || 3091);
app.listen(port, process.env.SEER_P2P_HOST || '127.0.0.1', () => {
  console.log(`雙人連線服務已啟動（連接埠 ${port}）`);
});
