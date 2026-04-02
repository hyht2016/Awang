#!/bin/bash
# 一键把本地 backend 同步到云服务器并重启服务
# 使用前：1）在下面填好服务器信息；2）本机已装 ssh/scp 或 rsync；3）云服务器已装 Node、pm2，且曾运行过 npm install
# Windows 用户可用 Git Bash 或 WSL 执行此脚本

# ========== 请修改为你的云服务器信息 ==========
SERVER_USER="your_ssh_user"           # 登录用户名，如 root 或 ubuntu
SERVER_HOST="CHANGE_ME"               # 公网 IP 或 api.example.com
REMOTE_DIR="/path/to/awang-api"       # 服务器上 backend 所在目录
# ==============================================

if [[ "$SERVER_HOST" == "CHANGE_ME" ]] || [[ -z "$SERVER_HOST" ]]; then
  echo "请先编辑 deploy.sh，填写 SERVER_USER、SERVER_HOST、REMOTE_DIR"
  exit 1
fi

set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo ">>> 同步 backend 到 ${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}"
# 排除 node_modules 和 data，只传代码与 package.json
rsync -avz --delete \
  --exclude 'node_modules' \
  --exclude 'data' \
  --exclude '.env' \
  "$SCRIPT_DIR/" "${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}/"

echo ">>> 在服务器上安装依赖并重启"
ssh "${SERVER_USER}@${SERVER_HOST}" "cd ${REMOTE_DIR} && npm install --production && (pm2 restart api 2>/dev/null || pm2 start app.js --name api)"

echo ">>> 部署完成。可执行: ssh ${SERVER_USER}@${SERVER_HOST} 'pm2 logs api' 查看日志"
