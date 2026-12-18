import type { DecisionReport } from './types';
import { actionKey } from './types';

/**
 * 模型在這一步的角色（2026-11-30）：採用、同意、否決（含原因）、逾時或錯誤都要看得到，
 * 不能默默改用本地決策。沒有開啟模型時回傳 undefined。
 */
export function modelDecisionSummary(report: DecisionReport): string | undefined {
  const m = report.model;
  if (!m) return undefined;
  const label = (action = report.action) => report.candidates.find(c => actionKey(c.action) === actionKey(action))?.label || '等待';
  const conf = m.confidence !== undefined ? `信心 ${Math.round(m.confidence * 100)}%` : '';
  const secs = m.providerMs !== undefined ? `${(m.providerMs / 1000).toFixed(1)} 秒` : '';
  const meta = [conf, secs, m.prepared ? '選招期間預先思考' : '', m.cacheHit ? '相同局面決策快取' : ''].filter(Boolean).join(' · ');
  const why = m.reason ? `：${m.reason}` : '';
  switch (m.status) {
    case 'used': return `🤖 模型決定【${m.suggestedLabel || label()}】（本地原選【${label(m.localAction)}】）${meta ? ' · ' + meta : ''}${why}`;
    case 'agreed': return `🤖 模型同意本地選擇【${label()}】${meta ? ' · ' + meta : ''}${why}`;
    case 'vetoed': return `🤖 模型建議【${m.suggestedLabel || '?'}】被本地安全網否決（${m.veto}），改用【${label()}】${meta ? ' · ' + meta : ''}`;
    case 'low-confidence': return `🤖 模型建議【${m.suggestedLabel || '?'}】信心不足，沿用【${label()}】${meta ? ' · ' + meta : ''}`;
    case 'local': return `🤖 模型建議【${m.suggestedLabel || '?'}】與本地驗算差距過大，沿用【${label()}】${meta ? ' · ' + meta : ''}`;
    case 'timeout': return `⚠ 模型逾時，這一步使用本地決策【${label()}】（可在 AI 設定延長模型等待時間）`;
    case 'error': case 'unavailable': return `⚠ 模型未使用：${m.error || '沒有回應'}；這一步使用本地決策【${label()}】`;
    case 'limit': return '⚠ 本場模型請求已達上限，之後使用本地決策';
    case 'stale': return '⚠ 局面已變更，模型建議作廢';
    case 'skipped': return undefined; // 只有一個可選行動：不需要說明
  }
}
