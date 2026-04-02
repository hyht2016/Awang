# API 草稿（可按后端/BaaS调整）

## 通用约定
- 协议与风格：HTTPS + RESTful，资源用名词复数，标准动词 GET/POST/PATCH/DELETE。
- 数据格式：`Content-Type: application/json; charset=utf-8`，请求与响应均为 JSON。
- 鉴权：`Authorization: Bearer <token>`，401 需重新登录。
- 错误：建议统一错误包 `{ code, message, requestId? }`，429 返回 `Retry-After`（秒）。

## 鉴权
- `POST /auth/login` → `{ user_id, token, last_sync_ts }`

## 记账条目
- `GET /entries?since=ts&limit=500` 拉增量
- `POST /entries/sync`
  - 请求：`{ since: ts, changes: [{ id, op: 'upsert'|'delete', payload, ts_updated }] }`
  - 响应：`{ serverChanges: [...], serverTime }`
  - 合并策略：同 id 取较新 `ts_updated` 覆盖；客户端保留本地快照（最近 N 条）用于回滚。
  - 失败重试：建议前端指数退避；服务端可返回 `429` 触发退避。

## 分类
- `GET /categories`
- `POST /categories` 新增
- `PATCH /categories/:id` 更新/排序/隐藏

## 账户
- `GET /accounts`
- `POST /accounts`
- `PATCH /accounts/:id`

## 导出
- 方案一（默认）：前端本地生成 CSV，无需接口
- 方案二（大数据量）：`POST /export` → `{ downloadUrl, expiredAt }`

## 错误码示例
- 401 未授权：清理 token，重新登录
- 409 冲突：返回冲突条目，前端按较新 ts 覆盖并保留快照
- 429 限流：指数退避重试
- 5xx：提示稍后重试
