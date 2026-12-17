# 铲奕局 · 本地一键发布（Windows PowerShell）
#
# 用法：
#   pwsh -File .\scripts\deploy.ps1 -Server root@your-server
#   $env:CHANYIJU_SERVER = 'root@your-server'
#   pwsh -File .\scripts\deploy.ps1
#
# 可选参数 / 环境变量：
#   -Server         / CHANYIJU_SERVER          SSH 目标（必填，例如 root@your-server）
#   -Branch         / CHANYIJU_BRANCH          发布分支，默认 main
#   -RemoteAppDir   / CHANYIJU_REMOTE_APP_DIR  服务器代码目录，默认 /www/wwwroot/chanyiju
#
# 说明：先 git push 当前分支到 origin，再通过 SSH 执行服务器上的
#       <RemoteAppDir>/scripts/deploy-server.sh。
#       服务器 SSH 登录方式（密码或密钥）需事先可用，脚本不保存任何密码。

param(
  [string]$Server = $env:CHANYIJU_SERVER,
  [string]$Branch = $(if ($env:CHANYIJU_BRANCH) { $env:CHANYIJU_BRANCH } else { 'main' }),
  [string]$RemoteAppDir = $(if ($env:CHANYIJU_REMOTE_APP_DIR) { $env:CHANYIJU_REMOTE_APP_DIR } else { '/www/wwwroot/chanyiju' })
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($Server)) {
  throw '请用 -Server 参数或 CHANYIJU_SERVER 环境变量指定 SSH 目标，例如：-Server root@your-server'
}

$remoteScript = ($RemoteAppDir.TrimEnd('/')) + '/scripts/deploy-server.sh'

Push-Location (Join-Path $PSScriptRoot '..')
try {
  $dirty = git status --porcelain
  if ($dirty) {
    Write-Host '提示：工作区有未提交改动，这些改动不会随本次发布上传。' -ForegroundColor Yellow
  }

  git push origin $Branch
  if ($LASTEXITCODE -ne 0) {
    throw 'git push 失败，服务器代码未更新'
  }

  ssh $Server "bash '$remoteScript'"
  if ($LASTEXITCODE -ne 0) {
    throw "服务器发布失败，查看服务器日志输出或 $RemoteAppDir 下的发布日志"
  }

  Write-Host '发布完成。' -ForegroundColor Green
} finally {
  Pop-Location
}
