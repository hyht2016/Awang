# 阿旺记账 · 后端 API

与小程序 `scaffold` 对接的登录接口：`POST /auth/login`、`/auth/send-sms`、`/auth/phone-login`；记账数据同步：`GET /entries`、`POST /entries/sync`。

- **推荐（生产）**：配置 MySQL（`DB_HOST` 等环境变量），用户、登录会话、记账数据持久化到 MySQL（支持后续多机/支付级部署）。
- **兼容（旧版/调试）**：不配置 MySQL 时，继续写入 `data/` 目录（单机可用，不适合多机）。

## 位置

- **目录**：项目根目录下的 **`backend/`**
- **入口**：`backend/app.js`
- **依赖**：`backend/package.json`（express、cors）

## 本地运行

```bash
cd backend
npm install
npm start
```

默认监听 **3000** 端口。浏览器访问 `http://localhost:3000/health` 应返回 `{"ok":true,"ts":...}`。

## 环境变量（可选）

| 变量 | 说明 |
|------|------|
| `PORT` | 端口，默认 3000 |
| `WECHAT_APP_ID` | 小程序 AppID（配置后微信登录走真实 openid） |
| `WECHAT_APP_SECRET` | 小程序 AppSecret |

不配置微信时，`POST /auth/login` 会返回**模拟用户**，适合本地/调试；配置后则调用微信接口换取 openid。

复制 `.env.example` 为 `.env` 后按需填写（本仓库不提交 `.env`）。

## MySQL（推荐）

在 `backend/.env` 中配置：

- `DB_HOST` / `DB_PORT`
- `DB_USER` / `DB_PASSWORD`
- `DB_NAME`

启动时会自动建表：`users`、`sessions`、`entries`。

### 从旧版 data/ 迁移到 MySQL（可选）

如果你以前已经在服务器上跑过旧版本（写入了 `backend/data/`），可在配置好 MySQL 后执行一次：

```bash
cd backend
node migrate_from_store.js
```

## 一键同步到云服务器（本地改完即更新线上）

每次在本地改完 backend 后，可一键把代码同步到云服务器并重启，无需手动拷文件。

1. **首次**：在 `backend/deploy.sh`（或 Windows 下 `deploy.ps1`）里填好：
   - `SERVER_USER`：登录用户名（如 root）
   - `SERVER_HOST`：服务器 IP 或域名
   - `REMOTE_DIR`：服务器上 backend 所在目录（如 `/root/awang-api`）

2. **执行**：
   - **Linux / Mac / Git Bash**：`cd backend` → `bash deploy.sh`
   - **Windows PowerShell**：`cd backend` → `.\deploy.ps1`

脚本会：把本地 `backend/`（排除 node_modules、data、.env）同步到服务器 → 在服务器执行 `npm install --production` 和 `pm2 restart api`。  
云服务器上的用户与记账数据在 `data/` 里，**不会**被覆盖；只有代码会更新。

## 上传到云服务器并运行（首次部署）

1. **上传**：把整个 `backend/` 目录传到服务器（如 `/root/awang-api`），可用：
   - 本机执行：`scp -r backend root@你的服务器IP:/root/awang-api`
   - 或 Git 克隆项目后在服务器上只保留 `backend/` 内容

2. **安装依赖并启动**（在服务器上，且已安装 Node.js / nvm）：
   ```bash
   export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
   cd /root/awang-api
   npm install
   npm install -g pm2
   pm2 start app.js --name api
   pm2 save && pm2 startup
   ```

3. **验证**：在服务器上执行 `curl http://127.0.0.1:3000/health`，应返回 `{"ok":true,...}`。

4. **对外访问**：再按项目根目录 `docs/deployment.md` 配置 **Nginx 反向代理 + HTTPS**，并在微信公众平台配置 **request 合法域名**。小程序里「API 服务地址」填：`https://api.你的域名`。

## 接口说明

- `POST /auth/login`  
  请求：`{ code, userInfo?: { nickName, avatarUrl } }`  
  响应：`{ token, user_id, last_sync_ts?, nickName?, avatarUrl? }`

- `POST /auth/send-sms`  
  请求：`{ phone }`  
  响应：`{ success: true }`（当前为内存存储验证码，控制台会打印验证码，生产需接短信服务）

- `POST /auth/phone-login`  
  请求：`{ phone, code }`  
  响应：`{ token, user_id, last_sync_ts?, nickName?, avatarUrl? }`

- `GET /health`  
  响应：`{ ok: true, ts }`（健康检查）

- `GET /entries?since=ts&limit=500`（需登录）  
  拉取该用户 since 之后的记账记录，用于登录/启动时恢复数据。

- `POST /entries/sync`（需登录）  
  请求：`{ since, changes }`；上传本地变更并拉取服务端增量，用于保存/删除记录后同步。
