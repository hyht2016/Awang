# 登录 request:fail / ERR_CONNECTION_RESET 排查

当模拟器和真机都报 `request:fail`、`ERR_CONNECTION_RESET`，而浏览器访问同一接口正常时，按下面步骤排查。

---

## 一、先用本地后端验证（必做）

确认「小程序 → 请求」这条链路是否正常，排除远程域名/备案/TLS 问题。

### 1. 在电脑上启动本地后端

在项目目录执行：

```bash
cd backend
npm install
node app.js
```

保持运行，应看到：`阿旺记账 API 已启动: http://0.0.0.0:3000`

### 2. 模拟器里改用本地地址

- 打开小程序「我的」页，点击「API 服务地址」进入设置（开发版才显示）。
- 把地址改成你电脑的局域网 IP，例如：`http://192.168.1.100:3000`（把 `192.168.1.100` 换成你电脑 IP）。
- 在 Windows 上查 IP：`ipconfig`，看「IPv4 地址」。

### 3. 开发者工具设置

- **详情 → 本地设置**：勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。

### 4. 测试登录

在模拟器点「微信登录」，走完授权流程。

- **若本地能登录成功**：说明小程序和开发者工具请求正常，问题在**远程域名/服务器/备案/TLS**，继续做第二节。
- **若本地也 request:fail**：说明本机网络或防火墙拦截了开发者工具访问本机 3000 端口，需放行或关防火墙再试。

---

## 二、服务器 Nginx 配置建议

在**已确认本地能登录**的前提下，再检查线上。SSH 登录服务器后编辑站点配置（路径以你实际为准，例如 `/etc/nginx/conf.d/api.conf`）。

在 `listen 443 ssl;` 的 server 里，建议：

1. **开启 TLS 1.3**（与微信客户端兼容更好）  
2. **适当加大代理超时与缓冲**，避免连接被提前关掉。

在 `location /` 的 `proxy_pass` 上方或下方增加/调整：

```nginx
# 在 server { listen 443 ssl; ... } 内，location / 里增加：

proxy_connect_timeout 60s;
proxy_read_timeout 60s;
proxy_send_timeout 60s;
proxy_buffer_size 64k;
proxy_buffers 4 64k;
```

若当前只有 `ssl_protocols TLSv1.2;`，可改为同时支持 1.2 和 1.3：

```nginx
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-RSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-SHA256:ECDHE-RSA-AES256-SHA384;
```

改完后执行：

```bash
nginx -t && systemctl reload nginx
```

再在真机/模拟器用 `https://api.example.com` 测试登录。

---

## 三、ICP 备案（真机必看）

微信小程序从**真机**发出的请求，若域名未备案，在国内网络下常被拦截或重置，表现就是 `ERR_CONNECTION_RESET`。

- 在 [工信部备案查询](https://beian.miit.gov.cn/) 查你实际使用的**根域名**是否已备案。
- 若**未备案**：需要先完成域名备案，再在微信公众平台配置该域名为 request 合法域名，真机才能稳定访问。
- 若**已备案**：仍失败则结合第二节 Nginx 配置，并看服务器防火墙/安全组是否放行 443。

---

## 四、小结

| 步骤 | 目的 |
|------|------|
| 一、本地后端 + 模拟器用 http://本机IP:3000 | 确认小程序请求链路正常，排除远程域名/TLS/备案 |
| 二、Nginx 加超时、TLS 1.3 | 避免连接被提前关闭、兼容微信客户端 |
| 三、确认域名已备案 | 真机在国内访问未备案域名易被重置 |

先完成「一」并反馈：本地能否登录成功，再决定是否重点查 Nginx 和备案。
