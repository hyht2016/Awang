# 同步设计与前端状态机（草稿）

## 目标
- 多设备同步，离线可用；增量传输，冲突按较新时间戳覆盖。

## 状态机
- 状态：`idle` → `syncing` → `success | failed`
- 触发：前台启动且有网；手动“立即同步”；本地有未同步变更。
- 退出：成功后更新 `last_sync_ts`；失败记录原因并保留队列。

## 队列与合并
- 队列：本地变更按 `ts_updated` 排序去重（同 id 只留最新）。
- 上传：`op: upsert | delete`，携带 `ts_updated`。
- 下载：服务端返回 `serverChanges`（since `last_sync_ts`）。
- 合并：同 id 取较新 `ts_updated` 覆盖；旧版本入本地快照（最近 N 条）用于回滚。

## 重试与限流
- 失败重试：指数退避（例 2s→8s→32s），最大重试次数后转失败态。
- 服务端限流可返回 `429`，前端退避后再试。
- 离线：检测网络不可用则暂停，网络恢复后继续。

## 最简前端伪代码（TypeScript）
```typescript
type Change = { id: string; op: 'upsert' | 'delete'; payload?: any; ts_updated: number };

async function sync() {
  if (!online()) return;
  if (state === 'syncing') return;
  state = 'syncing';
  try {
    const since = local.getLastSyncTs();
    const changes: Change[] = local.getQueuedChangesSorted();
    const res = await api.entriesSync({ since, changes });
    local.applyServerChanges(res.serverChanges);   // 按 ts_updated 合并
    local.clearQueuedChanges(changes);             // 成功后清理已上传
    local.setLastSyncTs(res.serverTime || now());
    state = 'success';
  } catch (e) {
    handleRetry(e);
    state = 'failed';
  }
}
```

## 冲突提示
- 冲突以较新覆盖时，保留本地快照；可在“同步详情”里查看被覆盖条目（最近 N 条）。

## 可选增强
- 后端返回批次标识，便于幂等与追踪。
- 支持按账号/类别筛选增量（高阶需求）。
