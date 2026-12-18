#!/usr/bin/env node
/**
 * 紅隊：雙人連線信令服務攻擊腳本（2026-11-28）。
 * 只對「自己啟動在本機的測試服務」發送惡意格式請求，不寫檔、不碰存檔、不連外。
 *
 *   node tests/redteam/signalAttack.mjs http://127.0.0.1:3091 [--version=seer-room-1v1-v4]
 *
 * 每項輸出 ✓（守住）／✗ VULN（被突破）／- 略過；有 ✗ 時結束碼為 1。
 * 速率限制會消耗寫入額度，所以「灌請求」放在最後；同一個服務一分鐘內不要重跑。
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';

const base = (process.argv[2] || 'http://127.0.0.1:3091').replace(/\/$/, '') + '/api/p2p';
const VERSION = (process.argv.find(a => a.startsWith('--version=')) || '--version=seer-room-1v1-v4').split('=')[1];
const ORIGIN = new URL(base).origin;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok === null ? '-' : ok ? '✓' : '✗ VULN'} ${name}${detail ? '  (' + detail + ')' : ''}`); };
const req = (path, { method, body, token, origin = ORIGIN, raw, headers = {} } = {}) => fetch(base + path, {
  method: method || (body !== undefined || raw !== undefined ? 'POST' : 'GET'),
  headers: { ...(origin ? { Origin: origin } : {}), ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
  body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
});
const pubKey = () => {
  const jwk = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey.export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
};
const sdp = (candidate = 'a=candidate:1 1 udp 2122260223 10.0.0.2 50000 typ relay raddr 0.0.0.0 rport 0', extra = '') =>
  `v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\n${candidate}\r\n${extra}`;
const fake43 = () => randomBytes(32).toString('base64url');

const status = await (await req('/status')).json().catch(() => ({}));
console.log(`目標 ${base}  transport=${status.transport}  available=${status.available}`);
if (!status.available) { console.log('信令服務未啟用（需設定 TURN 或 SEER_P2P_ALLOW_DIRECT=1）'); process.exit(2); }

// ── 1. 來源偽造 ──
check('惡意網站來源（Origin: https://evil.example）被拒', (await req('/status', { origin: 'https://evil.example' })).status === 403);
check('惡意來源的 CORS 預檢被拒', (await req('/rooms', { method: 'OPTIONS', origin: 'https://evil.example' })).status === 403);
check('"null" 來源（沙箱 iframe）被拒', (await req('/status', { origin: 'null' })).status === 403);

// ── 1b. 靜態檔案與服務資訊（服務對外開放時）──
const idRes = await fetch(ORIGIN + '/api/p2p/identity', { headers: { 'X-Forwarded-For': '203.0.113.9' } }).catch(() => null);
if (idRes && idRes.status === 200) { const id = await idRes.json(); check('經代理連入時不透露本機路徑與程序編號', id.root === undefined && id.pid === undefined); }
else check('服務資訊端點', null, '目標沒有 /api/p2p/identity');
for (const p of ['/signal.cjs', '/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/.env', '/server/p2p.env', '/..\\..\\package.json', '/%2e%2e%5c%2e%2e%5cpackage.json']) {
  const r = await fetch(ORIGIN + p).catch(() => null);
  const text = r && r.status === 200 ? await r.text() : '';
  check(`靜態檔案路徑穿越／敏感檔案 ${p} 讀不到`, !/"devDependencies"|SEER_P2P|require\(|module\.exports/.test(text));
}

// ── 2. 建房、加入、權杖 ──
const hostRes = await req('/rooms', { body: { version: VERSION } });
const host = await hostRes.json();
if (hostRes.status !== 200) { console.log('無法建房：', hostRes.status, host); process.exit(2); }
const room = '/rooms/' + host.code;
check('舊版本客戶端不能建房', (await req('/rooms', { body: { version: 'seer-room-1v1-v1' } })).status === 409);
check('房間回應不含 TURN 密鑰／明文設定', !/secret|SEER_/i.test(JSON.stringify(host)));
check('偽造權杖讀房被拒', (await req(room, { token: fake43() })).status === 404);
check('無權杖讀房被拒', (await req(room)).status === 404);
check('權杖格式注入（Bearer 後接多餘字元）被拒', (await req(room, { headers: { Authorization: `Bearer ${host.token} x` } })).status === 404);
for (const code of ['..%2F..%2Fstatus', '__proto__', 'constructor', '%00' + host.code.slice(1), host.code + 'A', "' OR 1=1 --"])
  check(`房號注入 ${JSON.stringify(code)} 被拒`, [400, 404].includes((await req('/rooms/' + code, { token: host.token })).status));
const guestRes = await req(room + '/join', { body: { version: VERSION } });
const guest = await guestRes.json();
check('第三人加入已滿房間被拒', (await req(room + '/join', { body: { version: VERSION } })).status === 409);
const other = await (await req('/rooms', { body: { version: VERSION } })).json();
check('拿別房的權杖讀這一房被拒', (await req(room, { token: other.token })).status === 404);
check('拿別房的權杖關這一房被拒', (await req(room, { method: 'DELETE', token: other.token })).status === 404);

// ── 3. 身分綁定（中間人改公鑰）──
const hostKey = pubKey(), guestKey = pubKey();
check('不在曲線上的公鑰被拒', (await req(room + '/identity', { token: host.token, body: { publicKey: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url') } })).status === 400);
check('公鑰附帶多餘欄位被拒', (await req(room + '/identity', { token: host.token, body: { publicKey: hostKey, admin: true } })).status === 400);
check('提早送信令（雙方身分未綁定）被拒', (await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: sdp() } })).status === 400);
await req(room + '/identity', { token: host.token, body: { publicKey: hostKey } });
await req(room + '/identity', { token: guest.token, body: { publicKey: guestKey } });
check('已綁定的身分不能被換成攻擊者公鑰', (await req(room + '/identity', { token: host.token, body: { publicKey: pubKey() } })).status === 409);

// ── 4. 信令內容 ──
const relay = status.transport === 'relay';
check('房客冒充房主送 offer 被拒', (await req(room + '/signal', { token: guest.token, body: { type: 'offer', sdp: sdp() } })).status === 400);
check('多個 m= 區段（夾帶影音）被拒', (await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: sdp(undefined, 'm=audio 9 RTP/AVP 0\r\n') } })).status === 400);
check('非 v=0 開頭的信令被拒', (await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: 'x' + sdp() } })).status === 400);
check('超大信令（>14KB）被拒', [400, 413].includes((await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: sdp(undefined, 'a=x:' + 'A'.repeat(15000) + '\r\n') } })).status));
if (relay) check('中繼模式下夾帶本機 IP 候選（洩漏玩家 IP）被拒', (await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: sdp('a=candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host') } })).status === 400);
else check('中繼模式 IP 候選過濾', null, '目標為直連模式，依設計允許');
check('正常 offer 可送出', (await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: sdp() } })).status === 204);
check('已交換的 offer 不能被覆寫（劫持連線）', (await req(room + '/signal', { token: host.token, body: { type: 'offer', sdp: sdp(undefined, 'a=x:hijack\r\n') } })).status === 409);

// ── 5. 請求本體 ──
await req('/rooms', { raw: `{"version":"${VERSION}","__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted2":"yes"}}}` }).then(r => r.json()).then(r => { if (r.code) req('/rooms/' + r.code, { method: 'DELETE', token: r.token }); }).catch(() => {});
check('原型污染後服務仍正常（/status 未被改寫）', (await (await req('/status')).json()).polluted === undefined);
check('超過 20KB 的請求本體被拒', (await req('/rooms', { raw: JSON.stringify({ version: VERSION, pad: 'A'.repeat(25000) }) })).status === 413);
check('壞掉的 JSON 不會讓服務崩潰', (await req('/rooms', { raw: '{"version":' })).status === 400 && (await req('/status')).status === 200);

// ── 6. 配對券 ──
const t1 = await (await req('/match', { body: { version: VERSION, mode: 'peak' } })).json();
check('偷看別人的配對券被拒', (await req('/match/' + t1.id, { token: fake43() })).status === 404);
check('配對券多餘欄位被拒', (await req('/match', { body: { version: VERSION, mode: 'peak', rank: 9999 } })).status === 400);
const t2 = await (await req('/match', { body: { version: VERSION, mode: 'peak' } })).json();
const m1 = await (await req('/match/' + t1.id, { token: t1.token })).json();
check('配對成功後雙方拿到不同座位', m1.state === 'matched' && m1.admission?.seat === 'host');
await req('/match/' + t1.id + '/claim', { method: 'POST', body: {}, token: t1.token });
check('同一張配對券不能領兩次', (await req('/match/' + t1.id + '/claim', { method: 'POST', body: {}, token: t1.token })).status === 404);
await req('/match/' + t2.id, { method: 'DELETE', token: t2.token });

// ── 7. 佔房（單一來源把房間佔滿，讓其他人開不了房）──
// 已開：host、other、配對房 1 間（t1 已領取）。再開 3 間，第 4 間以後應被擋。
let roomsOk = 0, blocked = false;
for (let i = 0; i < 6 && !blocked; i++) { const r = await req('/rooms', { body: { version: VERSION } }); if (r.status === 200) roomsOk++; else blocked = r.status === 429; }
check('單一來源不能無限開房（佔滿 256 間房）', blocked, blocked ? `再開 ${roomsOk} 間後被擋` : `連開 ${roomsOk} 間都成功`);

// ── 8. 灌寫入請求 ──
let limited = false, sent = 0;
for (; sent < 80 && !limited; sent++) limited = (await req('/rooms', { body: { version: 'flood' } })).status === 429;
check('灌寫入請求會被限流', limited, `第 ${sent} 個請求被擋`);
check('被限流後讀取仍可用（不影響別的操作）', (await req('/status')).status === 200);

const vulns = results.filter(r => r.ok === false).length;
console.log(`\n共 ${results.length} 項：守住 ${results.filter(r => r.ok).length}、被突破 ${vulns}、略過 ${results.filter(r => r.ok === null).length}`);
process.exit(vulns ? 1 : 0);
