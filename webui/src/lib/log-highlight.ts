/**
 * 日志行的轻量高亮。
 *
 * 移植自重构前的 assets/index.js：先转义 HTML，再给时间戳与
 * [info] / [warn] / [error] 三类标签着色。刻意不引入高亮库——日志格式固定，
 * 正则足够，且能保证模块包体积。
 */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
}

export function escapeHtml(input: string): string {
  return String(input).replace(/[&<>"]/g, (ch) => ESCAPES[ch])
}

const TIME_RE = /^(\d{4}[-/]\d{2}[-/]\d{2}\s\d{2}:\d{2}:\d{2}(?:\.\d+)?)/
const INFO_RE = /\[(?:info|INFO|debug|DEBUG)\]/
const WARN_RE = /\[(?:warn|WARN|warning|WARNING)\]/
const ERROR_RE = /\[(?:error|ERROR|fatal|FATAL)\]/

/** 把一行日志转成带 <span> 的 HTML 片段 */
export function highlightLogLine(line: string): string {
  let out = escapeHtml(line)

  out = out.replace(TIME_RE, '<span class="log-time">$1</span>')
  out = out.replace(INFO_RE, (m) => `<span class="log-info">${m}</span>`)
  out = out.replace(WARN_RE, (m) => `<span class="log-warn">${m}</span>`)
  out = out.replace(ERROR_RE, (m) => `<span class="log-error">${m}</span>`)

  return out
}

/** 把整段日志转成多行 HTML；空行用 &nbsp; 保持行高 */
export function highlightLog(text: string): string {
  return text
    .split('\n')
    .map((line) => `<div>${highlightLogLine(line) || '&nbsp;'}</div>`)
    .join('')
}
