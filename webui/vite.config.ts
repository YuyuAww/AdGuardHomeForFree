import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * 把产出的 `<script type="module">` 降级为经典脚本。
 *
 * 模块脚本在 file:// 或严格来源下会被 CORS 规则拒绝执行，而 KernelSU / APatch
 * 的 WebUI 加载方式并不固定。产物本身已经是单文件 IIFE（见下方 rollupOptions），
 * 不存在 import/export，因此去掉 module 类型后行为完全一致，兼容性更好。
 */
function demoteModuleScript(): Plugin {
  return {
    name: 'agh-demote-module-script',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/<script type="module" crossorigin/g, '<script defer')
        .replace(/<script type="module"/g, '<script defer')
    },
  }
}

// KernelSU / APatch 的 WebUI 从模块解压目录加载页面，没有固定的站点根路径，
// 因此所有资源引用都必须是相对路径。
//
// 构建产物直接写回 ../src/webroot：pack.sh / pack.ps1 / CI 都是原样打包 src/，
// customize.sh 又用 `unzip "webroot/*"` 解压，所以产物目录结构与文件名不能变。
export default defineConfig({
  base: './',
  plugins: [vue(), demoteModuleScript()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: '../src/webroot',
    emptyOutDir: true,
    // 管理器内 WebView 的版本不可控，降到 chrome87 / safari14，避免新语法在旧内核上
    // 直接抛 SyntaxError 导致白屏。
    target: ['chrome87', 'safari14'],
    // 模块包体积敏感，且管理页不需要调试映射。
    sourcemap: false,
    cssCodeSplit: false,
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        // 单文件 IIFE：WebUI 可能以 file:// 或受限来源加载，ES module 会被 CORS 拦住。
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/app.[ext]',
      },
    },
  },
})
