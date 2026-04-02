# 架构设计（草稿）

## 总体
- 客户端：微信小程序，前端渲染 + 本地存储优先，弱网/离线可用。
- 后端（可自建或 BaaS）：鉴权、多设备同步、云端导出（可选）。
- 同步：增量同步 + 时间戳冲突覆盖，保留本地快照用于回滚。

## 模块
- 记账：本地写入 `entries` 表，3 秒内完成；最近 3 条支持快速编辑/撤销。
- 统计/图表：本地按日期、类别、账户索引聚合；图表封装 ECharts 小程序版。
- 导出：客户端生成 CSV（默认）；大数据量可调用云函数生成下载链接。
- 同步：维护 `last_sync_ts`；变更队列按 `ts_updated` 排序上传；冲突按较新覆盖并备份旧版本。

## 数据表（客户端）
- `entries`: `id, type, amount, category_id, account_id, note, date, ts_created, ts_updated, deleted, version`
- `categories`: `id, user_id|null, name, type, icon, order, is_common, is_hidden`
- `accounts`: `id, user_id, name, order, is_default, init_balance?`
- `settings`: `currency, theme, common_categories`
- `sync_state`: `last_sync_ts, device_id`

索引：`entries(date)`, `entries(ts_updated)`, `entries(category_id)`, `entries(account_id)`.

## 同步流程
1) 启动或手动同步 → 检查网络与登录态。
2) 上传本地队列（ts_updated > last_sync_ts），`op: upsert|delete`。
3) 拉取服务端自 `last_sync_ts` 后的变更。
4) 合并：同 id 取较新 ts 覆盖，旧版本入本地快照；更新 `last_sync_ts`。
5) 失败重试：指数退避；离线保留队列，网络恢复再推送。

## 错误兜底
- 401：清理 token，触发重新登录。
- 409：返回冲突条目列表；提示并使用较新 ts 覆盖。
- 429：限流，前端退避。
- 5xx：提示“稍后重试”，队列不丢失。

## 性能要点
- 记账写入本地优先；弱提示成功，失败后台重试。
- 大列表：分段加载/虚拟列表；过滤搜索用前端索引。
- 图表：懒加载；数据量大时降采样或分段请求。
