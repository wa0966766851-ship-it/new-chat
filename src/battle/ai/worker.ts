import type { DecisionRequest, DecisionReport } from './types';
const scope = self as unknown as { postMessage: (message: unknown) => void; onmessage: (event: MessageEvent<any>) => void };
const loaded = Promise.all([import('./search'), import('./simulation')]);
void loaded.then(() => scope.postMessage({ type: 'ready' })).catch(e => scope.postMessage({ type: 'boot-error', error: String(e) }));
/** 已取消的工作（2026-11-30）：每個分支開始前讓出一次事件迴圈，才收得到取消訊息；Worker 不必終止重開。 */
const cancelled = new Set<number>(), active = new Set<number>();
const CANCELLED = '已取消';
const channel = typeof MessageChannel === 'undefined' ? undefined : new MessageChannel();
const waiters: (() => void)[] = [];
if (channel) channel.port1.onmessage = () => waiters.shift()?.();
const yieldTask = () => new Promise<void>(resolve => { if (channel) { waiters.push(resolve); channel.port2.postMessage(0); } else setTimeout(resolve, 0); });
scope.onmessage = async (event: MessageEvent<any>) => {
  if (event.data?.type === 'cancel') { if (active.has(event.data.id)) cancelled.add(event.data.id); return; }
  const { id, request, assumptions } = event.data as { id: number; request: DecisionRequest; assumptions: string[] };
  active.add(id);
  try {
    const [{ planDecision }, { simulateAction }] = await loaded;
    const simulate: typeof simulateAction = async (...args) => {
      await yieldTask();
      if (cancelled.has(id)) throw Error(CANCELLED);
      return simulateAction(...args);
    };
    const report = await planDecision(request, simulate, (report: DecisionReport) => { if (!cancelled.has(id)) scope.postMessage({ type: 'progress', id, report }); }, assumptions);
    scope.postMessage(cancelled.has(id) ? { type: 'cancelled', id } : { type: 'done', id, report });
  } catch (error) {
    scope.postMessage(cancelled.has(id) ? { type: 'cancelled', id } : { type: 'error', id, error: error instanceof Error ? error.message : String(error) });
  } finally { cancelled.delete(id); active.delete(id); }
};
