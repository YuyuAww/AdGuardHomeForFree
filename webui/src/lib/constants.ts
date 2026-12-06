/**
 * 模块路径常量。
 *
 * 这些路径与 scripts/*.sh、settings.conf 中的定义保持一致，改动会直接
 * 影响 WebUI 与后端的交互，请与脚本同步更新。
 */
export const ADB_DIR = '/data/adb/agh'
export const SETTINGS_PATH = ADB_DIR + '/settings.conf'
export const BIN_LOG_PATH = ADB_DIR + '/bin.log'
export const HISTORY_LOG_PATH = ADB_DIR + '/history.log'
export const SCRIPT_TOOL = ADB_DIR + '/scripts/tool.sh'
export const SCRIPT_DEBUG = ADB_DIR + '/scripts/debug.sh'
export const SCRIPT_FILTERS = ADB_DIR + '/scripts/filters.sh'
export const DEBUG_LOG_PATH = ADB_DIR + '/debug.log'
export const PID_FILE = ADB_DIR + '/bin/agh.pid'
export const YAML_PATH = ADB_DIR + '/bin/AdGuardHome.yaml'
export const YAML_STAGING_PATH = ADB_DIR + '/bin/.AdGuardHome.yaml.new'

/** AdGuardHome 二进制的位置，用于读取版本号 */
export const AGH_BINARY = ADB_DIR + '/bin/AdGuardHome'
