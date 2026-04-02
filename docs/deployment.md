# 部署与调试说明

## 调试阶段：本地调试

- **API BaseURL**：在「我的 → API 服务地址」中填写本机或 NAS 的**局域网地址**，例如：
  - 电脑本机：`http://192.168.1.100:3000`（把 `192.168.1.100` 换成你电脑的局域网 IP，端口换成后端实际端口）
  - NAS 本机：`http://192.168.1.50:3000`（同上，换成 NAS 的局域网 IP）
- **微信开发者工具**：在「详情 → 本地设置」中勾选：
  - **不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书**
  这样小程序才能请求 `http://` 的局域网地址。
- **手机真机调试**：手机需与电脑/NAS 在同一局域网；BaseURL 填电脑/NAS 的 IP，真机调试时同样需要在开发者工具中勾选上述「不校验」选项（对当前项目生效）。

---

## 上架：后端部署在 NAS 上

**可以。** 小程序上架后，只要请求的接口是 **HTTPS + 合法域名**，后端放在哪里都行，包括 NAS。

### 1. NAS 上跑后端

- 在 NAS 上部署你的后端服务（Node.js / Java / Python 等），监听一个端口（如 3000）。
- 确保 NAS 防火墙放行该端口（若仅通过 Nginx 反向代理访问，可只放行 80/443）。

### 2. 让外网能访问（HTTPS + 域名）

微信小程序**正式环境**只允许请求 **HTTPS** 且域名需在公众平台配置为「request 合法域名」，因此需要：

| 项目 | 说明 |
|------|------|
| **域名** | 有一个域名解析到你的 NAS（家庭宽带多为动态 IP，可用 **DDNS** 把域名解析到当前公网 IP）。 |
| **HTTPS** | 在 NAS 上用 **Nginx**（或 Caddy）做反向代理，并配置 **SSL 证书**（如 **Let's Encrypt** 免费证书）。 |
| **反向代理** | 例如：`https://api.yourdomain.com` → Nginx → `http://127.0.0.1:3000`（你的后端）。 |

这样你的 **API BaseURL** 就是：`https://api.yourdomain.com`（或你实际使用的路径，如 `https://api.yourdomain.com/api`）。

### 3. 微信公众平台配置

- 登录 [微信公众平台](https://mp.weixin.qq.com) → 开发 → 开发管理 → 开发设置。
- 在 **「服务器域名」→「request 合法域名」** 中，添加你的接口域名，例如：`https://api.yourdomain.com`（只填域名，不要带路径）。
- 保存后，正式版/体验版小程序即可请求该域名下的 HTTPS 接口。

### 4. 小结

| 阶段 | BaseURL 示例 | 说明 |
|------|----------------|------|
| **本地调试** | `http://192.168.x.x:3000` | 开发者工具勾选「不校验合法域名」等。 |
| **上架（NAS）** | `https://api.yourdomain.com` | NAS 上后端 + Nginx + SSL + 域名，并在公众平台配置 request 合法域名。 |

调试阶段用本地局域网地址；上架后把后端部署在 NAS，通过域名 + HTTPS 暴露接口即可。

---

## 把后端部署到云服务器

小程序的后端（提供 `/auth/login`、同步等接口）可以部署在**云服务器**上，流程大致如下。

---

### 下一步：部署到云服务器（操作清单）

假设你已有云服务器（如腾讯云轻量）、已能 SSH 登录且已安装 Node.js（如用 nvm），按下面顺序做即可。

| 步骤 | 做什么 | 说明 |
|------|--------|------|
| **1** | 上传后端 | 本机执行：`scp -r backend root@你的公网IP:/root/awang-api`（把 `你的公网IP` 换成服务器 IP） |
| **2** | 安装依赖并启动 | SSH 登录服务器后：`cd /root/awang-api` → `npm install` → `npm install -g pm2` → `pm2 start app.js --name api` → `pm2 save && pm2 startup` |
| **3** | 自检 | 在服务器执行：`curl http://127.0.0.1:3000/health`，应返回 `{"ok":true,...}` |
| **4** | （可选）先不配域名 | 小程序「API 服务地址」填 `http://你的公网IP:3000`，开发者工具勾选「不校验合法域名」，可先联调登录 |
| **5** | 买域名并解析 | 在域名控制台添加 **A 记录**，指向服务器公网 IP（如 `api.你的域名` → `你的公网IP`） |
| **6** | 装 Nginx + 配反向代理 | 服务器上：`apt install nginx`（或 yum），新建站点配置，把 80/443 反代到 `http://127.0.0.1:3000` |
| **7** | 申请 HTTPS 证书 | 使用 Let's Encrypt：`certbot --nginx -d api.你的域名`，按提示完成 |
| **8** | 配置微信合法域名 | 微信公众平台 → 开发设置 → 服务器域名 → request 合法域名 → 添加 `https://api.你的域名` |
| **9** | 小程序填 BaseURL | 「我的」→「API 服务地址」填 `https://api.你的域名`，正式/体验版即可访问 |

详细命令与配置见下文各小节。

---

### 订购完后第一步（腾讯云轻量）

1. **登录腾讯云控制台**  
   打开 [腾讯云控制台](https://console.cloud.tencent.com)，用购买时的账号登录。

2. **找到你的轻量服务器**  
   左侧菜单进入 **「轻量应用服务器」**，在实例列表里能看到刚买的机器，状态为「运行中」即可。

3. **记下公网 IP**  
   在实例列表中有一列「主 IP 地址」或「公网 IP」，复制保存，后面 SSH 登录和域名解析都要用。

4. **获取 root 密码（若未设置）**  
   - 购买时若已设密码：在「更多」→「密码」里可「重置密码」并保存。  
   - 若从未设置：点该实例 → 「更多」→ 「重置密码」，设置 root 密码并保存（只显示一次）。

5. **（可选）放行端口**  
   轻量服务器一般自带「防火墙」：实例详情里找到「防火墙」→ 确保放行 **22（SSH）**、**80**、**443**。若无单独防火墙，可先尝试 SSH，连不上再检查。

6. **本机 SSH 登录**  
   在你自己电脑上打开终端（PowerShell / CMD / 终端），执行（把 `你的公网IP` 换成第 3 步的 IP）：
   ```bash
   ssh root@你的公网IP
   ```
   提示输入密码时，输入第 4 步的 root 密码。登录成功后即可按下面「2. 安全组」之后的步骤继续（安装环境、上传后端、Nginx、HTTPS 等）。

---

### 1. 申请 / 购买云服务器

在任一家云厂商购买一台**云服务器（ECS）**即可，例如：

| 厂商 | 入口 | 说明 |
|------|------|------|
| **腾讯云** | [云服务器 CVM](https://cloud.tencent.com/product/cvm) | 与微信同厂，国内访问稳定 |
| **阿里云** | [云服务器 ECS](https://www.aliyun.com/product/ecs) | 新用户常有优惠 |
| **华为云** | [弹性云服务器](https://www.huaweicloud.com/product/ecs.html) | 同上 |

- **系统**：选 **Linux**（如 Ubuntu 22.04、CentOS 7/8）。
- **配置**：个人或小项目一般 **1 核 2G** 即可，带宽 1M 起步。
- **地域**：选离用户近的（国内需备案才能用域名访问）。

购买后记下：**公网 IP**、**root 密码**（或密钥）。

### 2. 安全组放行端口

在云控制台的「安全组」里，放行以下端口，否则外网无法访问：

- **22**：SSH 登录
- **80**：HTTP（可选，若只用 HTTPS 可只放 443）
- **443**：HTTPS（小程序正式版必须用 HTTPS）

### 3. 登录服务器并安装运行环境

用 SSH 登录（把 `你的公网IP` 换成实际 IP）：

```bash
ssh root@你的公网IP
```

若后端是 **Node.js**，可安装 Node（以 Ubuntu 为例）：

```bash
# 安装 Node.js 18（示例）
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # 确认有输出
```

若后端是 **Java / Python**，则安装对应 JDK / Python 和运行方式。

### 4. 上传后端代码并运行

本项目自带最小可运行后端，位于 **`backend/`** 目录（详见 [backend/README.md](../backend/README.md)），提供 `POST /auth/login`、`/auth/send-sms`、`/auth/phone-login`，与小程序登录页对接。

- 把 **`backend/`** 目录**上传到服务器**（如 `/root/awang-api`），可用本机执行：
  ```bash
  scp -r backend root@你的公网IP:/root/awang-api
  ```
  或在服务器上 Git 克隆整个项目后，将 `backend/` 内容放到目标目录。
- 在服务器上安装依赖并启动：

```bash
export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
cd /root/awang-api
npm install
npm install -g pm2
pm2 start app.js --name api
pm2 save && pm2 startup
```

- 确认后端在**内网端口 3000** 正常响应：`curl http://127.0.0.1:3000/health`，应返回 `{"ok":true,"ts":...}`。

### 5. 配置 Nginx 反向代理 + HTTPS（小程序上架必做）

小程序正式版只认 **HTTPS**，且域名要在微信公众平台配置为「request 合法域名」，因此需要：

1. **域名**：在云厂商或域名商处买一个域名，并做 **A 记录**解析到你这台云服务器的**公网 IP**。
2. **Nginx**：在服务器上安装 Nginx，把对外 80/443 转到后端内网端口，例如：

```bash
sudo apt install nginx
sudo nano /etc/nginx/sites-available/api
```

配置示例（替换成你的域名和端口）：

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用并重载：

```bash
sudo ln -s /etc/nginx/sites-available/api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

3. **HTTPS 证书**：用 **Let's Encrypt** 免费证书（需先保证 80 端口能访问）：

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.yourdomain.com
```

按提示操作后，Nginx 会自动配好 443 和证书。

---

#### OpenCloudOS / CentOS / 腾讯云轻量（yum 系）操作步骤

你的服务器若是 **OpenCloudOS** 或 **CentOS**（腾讯云轻量常见），按下面执行（域名以 `api.example.com` 为例，换成你自己的）：

**1. 安装 Nginx**

```bash
yum install -y nginx
# 或
dnf install -y nginx
```

**2. 新建站点配置**

```bash
vi /etc/nginx/conf.d/api.conf
```

写入下面内容（把 `api.example.com` 换成你的域名，端口 3000 与后端一致即可）：

```nginx
server {
    listen 80;
    server_name api.example.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

保存退出（`:wq`）。

**3. 检查配置并启动 Nginx**

```bash
nginx -t
systemctl start nginx
systemctl enable nginx
```

**4. 放行 80 / 443**

云控制台「防火墙」或「安全组」中放行 **80**、**443**（若已放行可跳过）。

**5. 安装 Certbot（Let's Encrypt）**

OpenCloudOS/CentOS 可用以下方式之一：

```bash
# 方式一：用 yum 安装（需 EPEL）
yum install -y epel-release
yum install -y certbot python3-certbot-nginx

# 若上面没有 python3-certbot-nginx，可只装 certbot，手动配置证书
yum install -y certbot
```

若 yum 里没有 certbot，可用 **snap**（若系统支持）：

```bash
snap install --classic certbot
ln -s /snap/bin/certbot /usr/bin/certbot
```

**6. 申请证书并自动配置 Nginx HTTPS**

```bash
certbot --nginx -d api.example.com
```

按提示输入邮箱、同意条款；选「2」重定向 HTTP 到 HTTPS（推荐）。成功后 Nginx 会自动增加 443 和证书配置。

**7. 重载 Nginx（若 certbot 未自动重载）**

```bash
nginx -t && systemctl reload nginx
```

**8. 验证**

浏览器访问：`https://api.example.com/health`，应返回 `{"ok":true,"ts":...}` 且为 HTTPS。

**9. 微信公众平台**

- 开发 → 开发管理 → 开发设置 → **request 合法域名** → 添加 `https://api.example.com`
- 小程序「我的」→「API 服务地址」填：`https://api.example.com`

---

### 6. 微信公众平台配置 request 合法域名

- 登录 [微信公众平台](https://mp.weixin.qq.com) → 开发 → 开发管理 → 开发设置。
- 在 **「服务器域名」→「request 合法域名」** 里添加：`https://api.yourdomain.com`（只填域名，不要路径）。
- 保存后，小程序的 API BaseURL 填：`https://api.yourdomain.com` 即可。

### 7. 小结

| 步骤 | 内容 |
|------|------|
| 1 | 购买云服务器（Linux），记下公网 IP、密码/密钥 |
| 2 | 安全组放行 22、80、443 |
| 3 | SSH 登录，安装 Node/Java/Python 等运行环境 |
| 4 | 上传后端代码，安装依赖，用 PM2 等方式常驻运行 |
| 5 | 域名解析到服务器 IP，Nginx 反向代理 + Let's Encrypt HTTPS |
| 6 | 公众平台配置 request 合法域名，小程序填 BaseURL 为 `https://api.你的域名` |

完成后，小程序里在「我的」→「API 服务地址」填写 `https://api.yourdomain.com`，即可在正式/体验环境中访问你在云服务器上的后端。
