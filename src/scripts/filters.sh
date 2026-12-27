#!/system/bin/sh
# Rewrite the filter subscriptions of AdGuardHome.yaml.
#
# The WebUI stores two prepared YAML fragments in $AGH_DIR/tmp, then runs:
#   filters.sh apply
# Order: validate -> stop core -> back up as .bak -> write -> restart.  When the
# core does not come up with the new file the backup is restored, so a typo in a
# subscription can never leave the device without DNS.

. /data/adb/agh/settings.conf
. /data/adb/agh/scripts/base.sh

# Android only ships toybox awk on some ROMs and none at all on others, so use
# busybox when it is around instead of relying on the caller's PATH.
if command -v busybox >/dev/null 2>&1; then
  AWK="busybox awk"
else
  AWK="awk"
fi

YAML_FILE="$BIN_DIR/AdGuardHome.yaml"
TMP_DIR="$AGH_DIR/tmp"
BLOCK_FRAG="$TMP_DIR/filters.frag"
ALLOW_FRAG="$TMP_DIR/whitelist.frag"
MERGED="$TMP_DIR/AdGuardHome.yaml.new"
CHECK_LOG="$TMP_DIR/check-config.log"

fail() {
  log "❌ $1" "❌ $2"
  printf '%s\n' "$1" >&2
  exit 1
}

apply_filters() {
  mkdir -p "$TMP_DIR" || exit 1

  [ -f "$YAML_FILE" ] || fail "AdGuardHome.yaml was not found" "未找到 AdGuardHome.yaml"
  if [ ! -f "$BLOCK_FRAG" ] || [ ! -f "$ALLOW_FRAG" ]; then
    fail "subscription payload is missing, refresh and retry" "订阅数据缺失，请刷新后重试"
  fi

  if ! $AWK -v f1="$BLOCK_FRAG" -v f2="$ALLOW_FRAG" \
    -f "$SCRIPT_DIR/filters_merge.awk" "$YAML_FILE" >"$MERGED"; then
    rm -f "$MERGED"
    fail "failed to merge the new subscriptions" "合并新的订阅配置失败"
  fi

  # Validate before stopping anything: a broken YAML must never replace a
  # working configuration just because the user clicked apply.
  if ! "$BIN_DIR/AdGuardHome" --check-config -c "$MERGED" -w "$BIN_DIR" >"$CHECK_LOG" 2>&1; then
    log "❌ The merged configuration did not pass validation" "❌ 合并后的配置未通过校验"
    cat "$CHECK_LOG" >&2
    rm -f "$MERGED" "$CHECK_LOG"
    exit 1
  fi

  log "🛑 Stopping AdGuardHome to rewrite the subscriptions" "🛑 停止 AdGuardHome 以写入订阅配置"
  $SCRIPT_DIR/tool.sh stop >/dev/null 2>&1

  cp -f "$YAML_FILE" "$YAML_FILE.bak" ||
    fail "failed to back up AdGuardHome.yaml" "备份 AdGuardHome.yaml 失败"

  if ! cat "$MERGED" >"$YAML_FILE"; then
    cat "$YAML_FILE.bak" >"$YAML_FILE"
    rm -f "$MERGED" "$CHECK_LOG"
    fail "failed to write AdGuardHome.yaml" "写入 AdGuardHome.yaml 失败"
  fi
  chmod 600 "$YAML_FILE" 2>/dev/null
  rm -f "$MERGED" "$CHECK_LOG"

  start_output=$($SCRIPT_DIR/tool.sh start 2>&1)
  printf '%s\n' "$start_output"

  # A failed iptables step still leaves a healthy resolver, so judge success by
  # whether the core is alive instead of by the exit code of tool.sh.
  if [ -z "$($SCRIPT_DIR/tool.sh status)" ]; then
    log "❌ AdGuardHome did not start, restoring AdGuardHome.yaml.bak" "❌ AdGuardHome 未能启动，正在还原 AdGuardHome.yaml.bak"
    cat "$YAML_FILE.bak" >"$YAML_FILE"
    chmod 600 "$YAML_FILE" 2>/dev/null
    $SCRIPT_DIR/tool.sh start >/dev/null 2>&1
    exit 1
  fi

  rm -f "$BLOCK_FRAG" "$ALLOW_FRAG"
  log "✅ Subscriptions applied, AdGuardHome restarted" "✅ 订阅源已写入，AdGuardHome 已重启"
  exit 0
}

read_filters() {
  [ -f "$YAML_FILE" ] || exit 1
  # awk comes from busybox via base.sh, so this also works in a bare app shell.
  $AWK -f "$SCRIPT_DIR/filters_read.awk" "$YAML_FILE"
}

case "$1" in
apply)
  apply_filters
  ;;
read)
  read_filters
  ;;
*)
  echo "Usage: $0 {apply|read}"
  exit 1
  ;;
esac
