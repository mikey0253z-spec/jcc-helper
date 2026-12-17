#!/usr/bin/env bash
# 铲奕局 · 服务器一键发布脚本
#
# 默认读取 /www/wwwroot/chanyiju 的 origin/main，依次完成：
#   数据库备份 → 备份 public/data → 停服务 → 拉取代码 → npm ci（依赖未变则跳过）
#   → 官方数据同步（失败则恢复旧数据）→ typecheck → test → build（保留旧 .next 以便回滚）
#   → 启动服务并检查 /api/health
#
# 用法（需要 root）：
#   /www/wwwroot/chanyiju/scripts/deploy-server.sh
#
# 可选环境变量：
#   FETCH=0            跳过 git fetch/reset，用当前工作区发布
#   SKIP_SYNC=1        不拉取官方数据（沿用当前/仓库中的 public/data）
#   SKIP_TESTS=1       跳过 typecheck 与 test
#   FORCE_NPM_CI=1     强制重新 npm ci
#   BRANCH=main        Git 分支
#   REMOTE=origin      Git 远程名

set -Eeuo pipefail

APP_DIR="${APP_DIR:-/www/wwwroot/chanyiju}"
RUN_USER="${RUN_USER:-chanyiju}"
SERVICE="${SERVICE:-chanyiju}"
NODE_BIN="${NODE_BIN:-/opt/node24/bin}"
BRANCH="${BRANCH:-main}"
REMOTE="${REMOTE:-origin}"
PORT="${PORT:-3100}"
LOG_FILE="${LOG_FILE:-/www/wwwlogs/chanyiju-deploy.log}"

mkdir -p "$(dirname "$LOG_FILE")"
exec > >(tee -a "$LOG_FILE") 2>&1

log() { printf '[deploy %s] %s\n' "$(date '+%F %T')" "$*"; }
die() { log "失败: $*"; exit 1; }

[ "$(id -u)" -eq 0 ] || die "请使用 root 运行"
[ -d "$APP_DIR/.git" ] || die "找不到 Git 仓库: $APP_DIR"
[ -x "$NODE_BIN/node" ] || die "找不到 Node: $NODE_BIN/node"
[ -f "/etc/systemd/system/${SERVICE}.service" ] || die "找不到 systemd 服务: ${SERVICE}.service"

exec 9>/var/lock/chanyiju-deploy.lock
flock -n 9 || die "已有发布任务正在运行"

cd "$APP_DIR"

run_app() {
  runuser -u "$RUN_USER" -- env HOME="$APP_DIR" PATH="$NODE_BIN:/usr/local/bin:/usr/bin:/bin" "$@"
}
run_git() {
  runuser -u "$RUN_USER" -- env HOME="$APP_DIR" git -C "$APP_DIR" "$@"
}

DATA_BACKUP=""
BUILD_BACKUP=""
SERVICE_STOPPED=0

cleanup() {
  if [ -n "$DATA_BACKUP" ] && [ -d "$DATA_BACKUP" ]; then
    rm -rf "$DATA_BACKUP"
  fi
}
on_error() {
  local code=$?
  trap - ERR INT TERM
  log "发布失败（退出码 $code），尝试恢复"
  if [ "$SERVICE_STOPPED" = "1" ]; then
    systemctl stop "$SERVICE" 2>/dev/null || true
  fi
  if [ -n "$BUILD_BACKUP" ] && [ -d "$BUILD_BACKUP" ]; then
    rm -rf "$APP_DIR/.next"
    mv "$BUILD_BACKUP" "$APP_DIR/.next"
    BUILD_BACKUP=""
    log "已恢复上一次的 .next 构建产物"
  fi
  if [ "$SERVICE_STOPPED" = "1" ]; then
    systemctl start "$SERVICE" 2>/dev/null || true
  fi
  cleanup
  log "发布中止"
  exit "$code"
}
trap on_error ERR
trap 'log "收到中断信号"; false' INT TERM
trap cleanup EXIT

OLD_COMMIT="$(run_git rev-parse --short HEAD 2>/dev/null || echo unknown)"
log "开始发布：当前提交 $OLD_COMMIT，目标 $REMOTE/$BRANCH"

if [ -x /usr/local/bin/chanyiju-backup.sh ]; then
  log "备份数据库"
  /usr/local/bin/chanyiju-backup.sh || log "数据库备份失败，继续发布"
fi

DATA_BACKUP="$(mktemp -d /var/tmp/chanyiju-data.XXXXXX)"
if [ -d "$APP_DIR/public/data" ]; then
  cp -a "$APP_DIR/public/data/." "$DATA_BACKUP/"
fi
log "已备份当前 public/data"

log "停止服务"
systemctl stop "$SERVICE"
SERVICE_STOPPED=1

if [ "${FETCH:-1}" != "0" ]; then
  log "拉取 $REMOTE/$BRANCH"
  run_git fetch --depth 1 "$REMOTE" "$BRANCH"
  TARGET_COMMIT="$(run_git rev-parse FETCH_HEAD)"
  log "切换到 $TARGET_COMMIT"
  run_git reset --hard "$TARGET_COMMIT"
else
  log "FETCH=0，跳过拉取"
fi

NEW_COMMIT="$(run_git rev-parse --short HEAD)"

LOCK_SHA="$(sha256sum "$APP_DIR/package.json" "$APP_DIR/package-lock.json" | sha256sum | cut -d' ' -f1)"
DEP_STAMP="$APP_DIR/.deploy-deps.sha"
if [ "${FORCE_NPM_CI:-0}" != "1" ] \
  && [ -d "$APP_DIR/node_modules" ] \
  && [ -f "$DEP_STAMP" ] \
  && [ "$(cat "$DEP_STAMP")" = "$LOCK_SHA" ]; then
  log "依赖未变化，跳过 npm ci"
else
  log "安装依赖：npm ci"
  run_app npm ci --no-audit --no-fund
  printf '%s\n' "$LOCK_SHA" > "$DEP_STAMP"
  chown "$RUN_USER:$RUN_USER" "$DEP_STAMP"
fi

if [ "${SKIP_SYNC:-0}" != "1" ]; then
  log "同步官方数据"
  if run_app npm run sync:data; then
    log "官方数据同步完成"
  else
    log "官方数据同步失败，恢复发布前的 public/data"
    rm -rf "$APP_DIR/public/data"
    mkdir -p "$APP_DIR/public/data"
    cp -a "$DATA_BACKUP/." "$APP_DIR/public/data/"
    chown -R "$RUN_USER:$RUN_USER" "$APP_DIR/public/data"
  fi
fi

if [ "${SKIP_TESTS:-0}" != "1" ]; then
  log "类型检查：npm run typecheck"
  run_app npm run typecheck
  log "运行测试：npm test"
  run_app npm test
fi

BUILD_BACKUP="$APP_DIR/.next.deploy-prev"
rm -rf "$BUILD_BACKUP"
if [ -d "$APP_DIR/.next" ]; then
  mv "$APP_DIR/.next" "$BUILD_BACKUP"
fi
log "构建生产包：npm run build"
run_app npm run build

if [ ! -f "$APP_DIR/.next/BUILD_ID" ]; then
  log "构建产物缺少 .next/BUILD_ID"
  false
fi

log "启动服务"
systemctl start "$SERVICE"
HEALTH_OK=0
for _ in $(seq 1 20); do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' -m 3 "http://127.0.0.1:${PORT}/api/health" || true)"
  if [ "$CODE" = "200" ]; then
    HEALTH_OK=1
    break
  fi
  sleep 1
done
[ "$HEALTH_OK" = "1" ] || { log "健康检查未通过（/api/health）"; false; }

rm -rf "$BUILD_BACKUP"
BUILD_BACKUP=""
log "发布成功：$OLD_COMMIT -> $NEW_COMMIT，服务健康检查 200"
