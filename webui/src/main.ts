import { createApp } from 'vue'
import 'miuix-vue/style.css'

import App from './App.vue'
import './styles/app.css'
// bcrypt 是纯函数实现，使用前必须先把自身挂到 window 上
import './lib/bcrypt-api'

const bootstrap = async (): Promise<void> => {
  // 桌面浏览器没有 ksu / ap 注入，开发时用固定输出渲染界面
  if (import.meta.env.DEV) {
    const { installDevExecutor } = await import('./lib/dev-mock')
    installDevExecutor()
  }

  createApp(App).mount('#app')
}

void bootstrap()
