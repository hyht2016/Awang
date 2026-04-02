# 为 api.example.com 配置 HTTPS（Nginx + Let's Encrypt）

## 前提条件

- 服务器 IP：`你的公网IP`
- 域名：`api.example.com` 已解析到服务器 IP
- 后端服务：运行在 `http://127.0.0.1:3000`

---

## 步骤 1：安装 Nginx

在服务器上执行：

```bash
# OpenCloudOS / CentOS
dnf install -y nginx
# 或
yum install -y nginx

# 启动并设置开机自启
systemctl start nginx
systemctl enable nginx

# 检查状态
systemctl status nginx
```

---

## 步骤 2：安装 Certbot（Let's Encrypt 证书工具）

```bash
# 安装 certbot
dnf install -y certbot python3-certbot-nginx
# 或
yum install -y certbot python3-certbot-nginx
```

---

## 步骤 3：申请 SSL 证书

```bash
# 方法 A：让 certbot 自动配置 Nginx（推荐）
certbot --nginx -d api.example.com

# 按提示输入：
# - Email address（邮箱，用于证书到期提醒）
# - 同意服务条款（Y）
# - 是否分享邮箱（可选，N）
# - 是否重定向 HTTP 到 HTTPS（选 2，重定向）
```

**如果方法 A 失败**（certbot 无法自动配置），用方法 B：

```bash
# 方法 B：只申请证书，不自动配置 Nginx
certbot certonly --standalone -d api.example.com

# 按提示输入邮箱和同意条款
# 注意：执行前确保 80 端口未被占用（临时停止 nginx：systemctl stop nginx）
```

---

## 步骤 4：配置 Nginx 反向代理

### 如果步骤 3 用了方法 A（certbot 自动配置）

certbot 可能已经自动生成了配置，检查：

```bash
cat /etc/nginx/conf.d/api.example.com.conf
# 或
cat /etc/nginx/sites-enabled/api.example.com
```

如果文件存在且已配置好反向代理到 3000，跳到步骤 5。

### 如果步骤 3 用了方法 B（手动配置）

创建 Nginx 配置文件：

```bash
vi /etc/nginx/conf.d/api.conf
```

**文件内容：**

```nginx
server {
    listen 80;
    server_name api.example.com;
    
    # 重定向 HTTP 到 HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.example.com;
    
    # SSL 证书路径（certbot 自动生成）
    ssl_certificate /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;
    
    # SSL 配置（推荐）
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    
    # 反向代理到后端 Node.js（3000 端口）
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

保存并退出（`:wq`）。

---

## 步骤 5：测试并重启 Nginx

```bash
# 测试配置文件语法
nginx -t

# 如果显示 "syntax is ok" 和 "test is successful"，重启 Nginx
systemctl restart nginx

# 检查状态
systemctl status nginx
```

---

## 步骤 6：验证 HTTPS

在服务器上测试：

```bash
curl https://api.example.com/health
```

应该返回：`{"ok":true,"ts":...}`

在浏览器访问：`https://api.example.com/health`，应能看到 JSON 响应且浏览器显示「安全锁」图标。

---

## 步骤 7：设置证书自动续期

Let's Encrypt 证书有效期 90 天，certbot 会自动续期，但需要确认定时任务：

```bash
# 检查续期任务
systemctl status certbot.timer

# 如果未启用，手动启用
systemctl enable certbot.timer
systemctl start certbot.timer

# 测试续期（不会真的续期，只是测试）
certbot renew --dry-run
```

---

## 步骤 8：小程序配置

1. **在小程序「我的」页**，把 API 服务地址改成：
   ```
   https://api.example.com
   ```
   （不要带端口，HTTPS 默认 443）

2. **在微信公众平台**：
   - 登录 https://mp.weixin.qq.com
   - 小程序 → **开发** → **开发管理** → **开发设置**
   - **服务器域名** → **request 合法域名**
   - 添加：`https://api.example.com`
   - 保存

---

## 常见问题

### 1. certbot 报错 "Could not bind to port 80"

说明 80 端口被占用，先停止 Nginx：
```bash
systemctl stop nginx
certbot certonly --standalone -d api.example.com
systemctl start nginx
```

### 2. Nginx 启动失败

检查错误日志：
```bash
tail -n 50 /var/log/nginx/error.log
```

### 3. 访问 https://api.example.com 显示 502 Bad Gateway

- 确认后端在运行：`pm2 status`
- 确认后端监听 3000：`curl http://127.0.0.1:3000/health`
- 检查 Nginx 错误日志：`tail -f /var/log/nginx/error.log`

### 4. 防火墙需要开放端口

```bash
# 开放 80 和 443
firewall-cmd --permanent --add-service=http
firewall-cmd --permanent --add-service=https
firewall-cmd --reload

# 或直接开放端口
firewall-cmd --permanent --add-port=80/tcp
firewall-cmd --permanent --add-port=443/tcp
firewall-cmd --reload
```

---

## 完成

配置完成后，你的 API 地址就是：**`https://api.example.com`**，小程序可以正常使用 HTTPS 请求了。
