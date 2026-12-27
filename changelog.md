## 更新内容

- 模块管理页重构为 Material Design 3 风格：统一色彩角色与表面层级、药丸形按钮、滑块开关、底部弹层与分段控件，并适配深色模式
- 新增「订阅源」分页，可直接增删改 `AdGuardHome.yaml` 中的拦截规则（`filters`）与白名单（`whitelist_filters`）订阅，支持单条启用/停用、编辑、删除与地址去重
- 内置常用规则源清单（AWAvenue、AdGuard DNS filter、HaGeZi、oisd、1Hosts、anti-AD、EasyList China、EasyPrivacy、NoCoin 等），点选即可填入名称与地址
- 点「应用」时先按 `AdGuardHome.yaml` 合并结果做 `--check-config` 预校验，再停止核心、备份为 `.bak`、写入配置并重启核心；核心未能启动会自动还原备份
- 订阅写入只替换 `filters` 与 `whitelist_filters` 两段，`user_rules`、`dhcp`、`filtering` 等其余配置保持原样
- 模块名称、Release 下载地址与更新检查地址统一指向 `YuyuAww/AdGuardHomeForFree`，同时保留原作者 twoone-3 的署名与项目的上游来源
- 模块 id 由 `AdGuardHome` 变更为 `AdGuardHomeForFree`，升级时自动迁移 `settings.conf` 中的 `MOD_PATH` 并把旧模块目录交给 Root 管理器移除
- Release 资产名统一为 `AdGuardHomeForFree_arm64.zip` / `AdGuardHomeForFree_armv7.zip`

## What's Changed

- Rebuilt the module WebUI in Material Design 3: unified color roles and surface levels, pill buttons, Material switches, bottom sheets and segmented controls, plus dark mode
- New Subscriptions tab: add, edit, delete and toggle the blocklist (`filters`) and allowlist (`whitelist_filters`) subscriptions stored in `AdGuardHome.yaml`, with per-entry enable/disable and duplicate URL detection
- Built-in list of popular rule sources (AWAvenue, AdGuard DNS filter, HaGeZi, oisd, 1Hosts, anti-AD, EasyList China, EasyPrivacy, NoCoin and more) that fills in name and URL with one tap
- Applying validates the merged config with `--check-config` first, then stops the core, backs `AdGuardHome.yaml` up as `.bak`, writes the new subscriptions and restarts the core; the backup is restored if the core fails to come up
- Only the `filters` and `whitelist_filters` sections are rewritten, so `user_rules`, `dhcp`, `filtering` and the rest of the config stay untouched
- Module name, release download URL and update check URL now point at `YuyuAww/AdGuardHomeForFree`, keeping the original twoone-3 attribution and upstream credit
- Module id changed from `AdGuardHome` to `AdGuardHomeForFree`; upgrades migrate `MOD_PATH` in `settings.conf` and hand the legacy module directory to the root manager for removal
- Release assets are now named `AdGuardHomeForFree_arm64.zip` / `AdGuardHomeForFree_armv7.zip`
