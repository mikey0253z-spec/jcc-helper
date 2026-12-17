# 铲奕局 · 本地一键发布（Windows PowerShell）
# 用法：已提交改动后，在项目根目录执行
#   pwsh -File .\scripts\deploy.ps1
# 或指定服务器：
#   pwsh -File .\scripts\deploy.ps1 -Server root@110.42.36.20
# 说明：先 git push 当前分支到 origin，再通过 SSH 执行服务器上的
#       /www/wwwroot/chanyiju/scripts/deploy-server.sh。
#       服务器 SSH 登录方式（密码或密钥）需事先可用，脚本不保存任何密码。

param(
  [string]$Server = 'root@110.42.36.20',
  [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'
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

  ssh $Server "bash /www/wwwroot/chanyiju/scripts/deploy-server.sh"
  if ($LASTEXITCODE -ne 0) {
    throw '服务器发布失败，查看 /www/wwwlogs/chanyiju-deploy.log'
  }

  Write-Host '发布完成。' -ForegroundColor Green
} finally {
  Pop-Location
}
