# B：网络检测 / 鉴权 / 错误处理（scaffold 已实现）

## 已实现的 scaffold 文件
- `scaffold/services/config.ts`：存储与读取 `baseURL`
- `scaffold/services/auth.ts`：token 缓存（含 mock 登录占位）
- `scaffold/services/network.ts`：网络状态初始化与监听（在线/离线、networkType）
- `scaffold/services/api.ts`：自动注入 `Authorization: Bearer <token>`，统一错误类型 `ApiError`
- `scaffold/services/sync.ts`：基于网络状态决定是否同步；处理 401 停止、429 按 Retry-After/退避重试；暴露 `getSyncState()`
- `scaffold/pages/profile/*`：展示网络状态、同步状态/错误；可设置 BaseURL、Mock 登录/退出

## 联调步骤
1) 在“我的”页点击「设置 BaseURL」填入你的后端地址（例如 `https://xxx.com`）。
2) 点击「Mock 登录」写入本地 token（联调阶段占位；正式需接 `/auth/login`）。
3) 在“记账”页保存几笔数据。
4) 在“我的”页点击「立即同步」，观察同步状态与错误提示。

## 错误策略
- **离线**：不发起同步，提示“离线状态，等待网络恢复”
- **401**：停止重试，提示“登录已失效”，等待用户重新登录
- **429**：读取响应头 `Retry-After`（秒）并结合指数退避重试
- **5xx**：指数退避重试

## 下一步（从 mock 到正式登录）
- 用 `wx.login()` 获取 `code` → 调用后端 `/auth/login` 换取 `token`
- 将返回的 `token/user_id/last_sync_ts` 写入 `auth` 与 `sync_state`
