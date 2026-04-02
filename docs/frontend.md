# 前端实现骨架（微信小程序，TypeScript 伪代码）

## 目录建议
- `pages/ledger/` 记账
- `pages/stats/` 统计
- `pages/charts/` 图表
- `pages/profile/` 我的（同步、导出、设置）
- `components/` 数字键盘、日期选择器、分类选择器、图表封装
- `services/` `storage.ts`, `sync.ts`, `api.ts`, `csv.ts`, `auth.ts`
- `utils/` 时间/金额、节流防抖、网络检测

## storage.ts（本地存储封装，示意）
```typescript
export type Entry = { id: string; type: 'expense'|'income'|'transfer'; amount: number; category_id: string; account_id: string; note?: string; date: string; ts_created: number; ts_updated: number; deleted?: boolean; version?: number };

const KEYS = { entries: 'entries', categories: 'categories', accounts: 'accounts', settings: 'settings', sync: 'sync_state', queue: 'change_queue' };

export const storage = {
  getEntriesByDate(range) { /* 按 date 索引过滤 */ },
  upsertEntry(entry: Entry) { /* 写入并记录变更到队列 */ },
  deleteEntry(id: string) { /* 标记 deleted=true 并入队 */ },
  getQueuedChangesSorted(): Change[] { /* 取出队列按 ts_updated 排序 */ },
  clearQueuedChanges(ids: string[]) { /* 成功后移除已上传变更 */ },
  getLastSyncTs(): number { /* 从 sync_state 读 */ },
  setLastSyncTs(ts: number) { /* 更新 sync_state */ },
};
```

## api.ts（请求封装）
```typescript
export async function entriesSync(body) {
  return request('/entries/sync', { method: 'POST', data: body });
}
export async function fetchEntriesSince(ts, limit = 500) {
  return request(`/entries?since=${ts}&limit=${limit}`);
}
```

## sync.ts（同步服务示意，结合 docs/sync.md 状态机）
```typescript
import { storage } from './storage';
import * as api from './api';

let state: 'idle' | 'syncing' | 'success' | 'failed' = 'idle';
let retry = 0;

export async function syncNow() {
  if (!online() || state === 'syncing') return;
  state = 'syncing';
  try {
    const since = storage.getLastSyncTs();
    const changes = storage.getQueuedChangesSorted();
    const res = await api.entriesSync({ since, changes });
    storage.applyServerChanges(res.serverChanges); // 合并时按 ts_updated 覆盖
    storage.clearQueuedChanges(changes.map(c => c.id));
    storage.setLastSyncTs(res.serverTime || Date.now());
    state = 'success'; retry = 0;
  } catch (e) {
    retry++;
    const delay = Math.min(32000, 2000 * Math.pow(2, retry - 1)); // 2s, 4s, 8s...
    state = 'failed';
    setTimeout(syncNow, delay);
  }
}
```

## csv.ts（导出）
```typescript
export function toCSV(rows: any[]) {
  const header = ['date','type','amount','category','account','note','created_at','updated_at'];
  const lines = rows.map(r => header.map(k => escape(r[k] ?? '')).join(','));
  return [header.join(','), ...lines].join('\n');
}
```

## 页面要点
- 记账页：保存时 `upsertEntry`，成功提示与撤销；默认聚焦金额，常用分类置顶。
- 统计/图表页：读取本地 entries 聚合；可触发 `syncNow` 后刷新。
- 我的页：展示最近同步时间、手动同步按钮、导出按钮、分类/账户管理入口。

## 联调建议
- 先本地存储全链路打通（记账/统计/导出）。
- 接入 `/entries/sync` 后：本地变更 → 手动同步 → 检查合并和队列清理。
- 异常场景：离线、429 限流、冲突覆盖、回退快照。

## scaffold 说明
- 本仓库提供 `scaffold/` 作为可运行的最小骨架（含 `app.json`、4 个页面、storage/sync/csv 等）。
- 使用方式：将 `scaffold/` 内容拷贝到微信开发者工具创建的小程序工程根目录（或按你的工程结构放到 `miniprogram/` 下）。
