# 一键把本地 backend 同步到云服务器并重启服务（PowerShell）
# 使用前：1）在下面填好服务器信息；2）本机已装 OpenSSH（scp/ssh）；3）云服务器已装 Node、pm2
# 执行：在 PowerShell 中 cd backend，然后 .\deploy.ps1

# ========== 请修改为你的云服务器信息 ==========
$SERVER_USER = "your_ssh_user"
$SERVER_HOST = "CHANGE_ME"
$REMOTE_DIR  = "/path/to/awang-api"
# ==============================================

if ($SERVER_HOST -eq "CHANGE_ME" -or [string]::IsNullOrWhiteSpace($SERVER_HOST)) {
  Write-Host "请先编辑 deploy.ps1：填写 SERVER_USER、SERVER_HOST、REMOTE_DIR" -ForegroundColor Red
  exit 1
}

$ErrorActionPreference = "Stop"
$backendDir = $PSScriptRoot
$exclude = @("node_modules", "data", ".env")

Write-Host ">>> Syncing backend to ${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}"
Get-ChildItem -Path $backendDir -Force | Where-Object { $_.Name -notin $exclude } | ForEach-Object {
  scp -r $_.FullName "${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}/"
}

Write-Host ">>> Installing deps and restarting on server..."
ssh "${SERVER_USER}@${SERVER_HOST}" "cd ${REMOTE_DIR} && npm install --production && (pm2 restart api 2>/dev/null || pm2 start app.js --name api)"

Write-Host ">>> Deploy done."
