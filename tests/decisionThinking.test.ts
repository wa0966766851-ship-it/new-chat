import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { geminiDecision, thinkingConfigFor } from '../server/battleAI/geminiDecision';
import { createDecisionLog } from '../server/battleAI/decisionLog';

const input = { context: { turn: 1 }, candidates: [{ id: 'a0', label: '技能A', score: 10 }] };
const ok = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"choice":"a0","confidence":0.8,"reason":"r"}' }] } }], usageMetadata: { promptTokenCount: 42 } }), { status: 200 });

test('思考等級依模型系列設定', () => {
  assert.deepEqual(thinkingConfigFor('gemini-3.8-flash'), { thinkingLevel: 'minimal' });
  assert.deepEqual(thinkingConfigFor('gemini-3.1-pro-preview'), { thinkingLevel: 'low' });
  assert.deepEqual(thinkingConfigFor('gemini-2.5-flash-lite'), { thinkingBudget: 0 });
  assert.equal(thinkingConfigFor('gemini-2.5-pro'), undefined);
});

test('請求帶思考設定；模型回 400 時不帶設定重試一次', async () => {
  const bodies: any[] = [];
  const transport = (async (_u: string, init: any) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? new Response('{"error":{"status":"INVALID_ARGUMENT"}}', { status: 400 }) : ok(); }) as typeof fetch;
  const answer = await geminiDecision('k', input, 5000, undefined, transport, 'gemini-3.8-flash');
  assert.equal(answer.choice, 'a0');
  assert.deepEqual(bodies[0].generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
  assert.equal(bodies[1].generationConfig.thinkingConfig, undefined);
  assert.equal(bodies.length, 2);
});

test('不支援思考設定的模型只送一次、400 不重試', async () => {
  let calls = 0;
  const transport = (async () => { calls++; return new Response('{}', { status: 400 }); }) as typeof fetch;
  await assert.rejects(geminiDecision('k', input, 5000, undefined, transport, 'gemini-2.5-pro'), /PROVIDER_400/);
  assert.equal(calls, 1);
});

test('決策紀錄只寫耗時與結果，不含金鑰', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'declog-'));
  const log = createDecisionLog(dir);
  log({ model: 'gemini-3.8-flash', timeoutMs: 6000, ms: 812, status: 'ok', candidates: 4, choice: 'other', confidence: 0.7, inputTokens: 900 });
  log({ model: 'gemini-3.8-flash', timeoutMs: 6000, ms: 6001, status: 'TIMEOUT', candidates: 4 });
  await new Promise(r => setTimeout(r, 100));
  const lines = fs.readFileSync(path.join(dir, 'decision-log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[1].status, 'TIMEOUT');
  assert.deepEqual(Object.keys(lines[0]).sort(), ['candidates', 'choice', 'confidence', 'inputTokens', 'model', 'ms', 'status', 't', 'timeoutMs']);
});
