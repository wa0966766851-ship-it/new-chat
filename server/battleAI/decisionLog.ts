import fs from 'node:fs';
import path from 'node:path';

/**
 * 決策紀錄（2026-11-30）：每次呼叫 Gemini 決策寫一行 JSON 到本機 decision-log.jsonl，
 * 用來調整等待時間、思考等級與模型權重。只記錄耗時、結果代碼、token 數、信心與是否沿用本地，
 * 不記錄金鑰、對戰內容或模型原文。超過 256KB 時輪替成 .old（只留一份舊檔）。
 */
export interface DecisionLogEntry {
  model: string; timeoutMs: number; ms: number; status: string; candidates: number;
  choice?: 'local' | 'other'; confidence?: number; inputTokens?: number;
}
const LIMIT = 256 * 1024;

export function createDecisionLog(directory: string) {
  const file = path.join(directory, 'decision-log.jsonl');
  let queue = Promise.resolve();
  return (entry: DecisionLogEntry) => {
    const line = JSON.stringify({ t: new Date().toISOString(), ...entry }) + '\n';
    queue = queue.then(async () => {
      await fs.promises.mkdir(directory, { recursive: true });
      const size = await fs.promises.stat(file).then(s => s.size, () => 0);
      if (size > LIMIT) await fs.promises.rename(file, file + '.old').catch(() => {});
      await fs.promises.appendFile(file, line, 'utf8');
    }).catch(() => { /* 紀錄失敗不影響對戰 */ });
  };
}
