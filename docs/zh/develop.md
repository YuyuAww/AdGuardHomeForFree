# 开发与打包

[← 返回文档目录](../index.md)

面向开发者的说明。普通用户请从[文档目录](../index.md)开始阅读。

## 目录结构

```text
.
├── src/                  # 模块源码（打包时映射到 ZIP 根目录）
│   ├── bin/              # AdGuardHome.yaml 与其它运行所需文件
│   ├── scripts/          # tool.sh / iptables.sh / inotify.sh / debug.sh / filters.sh / base.sh
│   ├── webroot/          # 模块管理页构建产物（由 webui/ 生成，不入库）
│   ├── customize.sh      # 安装脚本（含保留/备份配置逻辑）
│   ├── service.sh        # 开机启动
│   ├── action.sh         # root 管理器 action 按钮
│   ├── uninstall.sh      # 卸载脚本
│   ├── settings.conf     # 模块配置
│   ├── module.prop       # 模块信息
│   └── META-INF/         # 安装器
├── webui/                # 模块管理页源码（Vue 3 + miuix-vue + TypeScript）
│   ├── src/
│   │   ├── lib/          # 命令执行、YAML 解析、bcrypt、日志高亮等无 UI 逻辑
│   │   ├── composables/  # 状态、设置、订阅、日志、密码的业务逻辑
│   │   ├── views/        # 五个分页：设置 / 订阅 / 日志 / 工具 / 密码
│   │   └── components/   # 订阅编辑弹窗、确认框等复用组件
│   ├── scripts/smoke.mjs # 构建产物冒烟测试（jsdom 渲染校验）
│   └── vite.config.ts    # 产物输出到 ../src/webroot，单文件 IIFE
├── docs/                 # 用户文档（index.md 为索引，zh/ 与 en/ 分别为中英文）
├── cache/                # 打包缓存与输出（已被 .gitignore 忽略）
├── pack.ps1              # Windows 打包脚本
├── pack.sh               # Linux / macOS / CI 打包脚本
├── version.json          # 版本与更新信息
└── changelog.md          # 当前版本的更新说明（同时作为 Release 正文）
```

## 构建模块管理页

管理页源码在 `webui/`，构建产物输出到 `src/webroot/`，产物**不随仓库提交**（见 `.gitignore`），因此打包前必须先构建：

```shell
cd webui
npm ci            # 首次或依赖变动时使用；也可用 npm install
npm run build     # 产物写入 ../src/webroot
```

其他命令：

```shell
npm run dev         # 本地开发，浏览器直接打开（内置命令替身，无需 root 环境）
npm run type-check  # vue-tsc 类型检查
node scripts/smoke.mjs   # 用 jsdom 执行构建产物，校验页面能否正常挂载
```

`npm run dev` 在没有 KernelSU / APatch 注入的普通浏览器里也能用：开发模式会注入一份固定输出的命令替身（`src/lib/dev-mock.ts`），只用于渲染校验，不会写任何文件。

> 管理页刻意保持「单文件 IIFE + 相对路径」的产物形态：管理器 WebView 的加载方式不固定，ES module 在 `file://` 或严格来源下会被 CORS 拒绝执行。详见 `webui/vite.config.ts` 中的注释。

## 本地打包

`pack.ps1`（Windows）与 `pack.sh`（Linux / macOS / CI）逻辑一致：下载并缓存最新版 AdGuardHome，与 `src/` 一起打包成模块 ZIP，CI 打包同样复用 `pack.sh`。两者都会先检查 `src/webroot/index.html` 是否存在，缺失时直接报错退出，避免打出没有管理页的模块包。

Windows（需要已安装 7-Zip，脚本会调用 `C:\Program Files\7-Zip\7z.exe`）：

```powershell
.\pack.ps1
```

Linux / macOS（需要 `curl` 或 `wget`、`tar`，以及 `zip`、`7z`/`7za`、`python3` 三者之一）：

```shell
./pack.sh          # 打包 arm64 + armv7
./pack.sh arm64    # 仅打包 arm64
./pack.sh armv7    # 仅打包 armv7
```

运行脚本后会自动完成：

1. 创建 `cache` 目录（如果尚未存在）。
2. 下载并缓存最新版本的 AdGuardHome（仅在 `cache` 目录中未找到缓存时执行下载）。
3. 将 AdGuardHome 与 `src/` 的内容打包成 ZIP（输出至 `cache/AdGuardHomeForFree_<arch>.zip`）。

产物 ZIP 的结构与 `src/` 一致，AdGuardHome 二进制位于 `bin/AdGuardHome`。脚本具有缓存机制：如果 `cache` 目录中已存在 AdGuardHome 的缓存版本，则不会重复下载，从而节省时间和带宽。

## CI 与发版

推送形如 `YYYYMMDD` 的 tag 会触发 [`pack.yml`](../../.github/workflows/pack.yml)，该 workflow 只负责发版：

1. 校验 tag 必须为 8 位日期（`YYYYMMDD`）
2. 调用 `pack.sh all` 打包两个架构
3. 创建 GitHub Release，正文取自 `changelog.md`，附件为 `cache/` 下的两个 ZIP

workflow 也可手动触发，此时只验证打包、不产出可下载文件。Actions 页面不上传构建产物，可安装的模块包只从 Releases 获取，本地自测请用 `pack.sh`。

发版前请同步更新以下文件：

- `version.json`：`versionCode` 递增，`version` 使用 `YYYYMMDD`
- `src/module.prop`：`version` 与 `versionCode`
- `changelog.md`：仅保留**当前版本**的变更，中英各一段

## 提交规范

仓库使用 [Conventional Commits](https://www.conventionalcommits.org/)，常用前缀：`feat`、`fix`、`docs`、`chore`、`ci`、`refactor`。
