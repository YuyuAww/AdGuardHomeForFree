/**
 * users 段的用户与 password 行定位工具。
 *
 * 与重构前 listUsers() 等价：按行扫描，返回每个用户的用户名与 password 行的
 * 1 基行号（-1 表示该条目没有 password 行）。之所以按行号处理，是为了让写回
 * 只改动这一行，不影响 yaml 里其它字段的排版。
 */
import { YAML_PATH } from '@/lib/constants'
import { exec } from '@/lib/exec'

export interface YamlUser {
  name: string
  /** 1 基行号 */
  nameLine: number
  /** 1 基行号；-1 表示没有 password 行 */
  pwLine: number
}

interface Range {
  start: number
  end: number
}

/** users 段的行号范围（左闭右开，不含 `users:` 自身与下一段的起始行） */
function usersRange(lines: string[]): Range | null {
  let start = -1
  for (let i = 0; i < lines.length; i++) {
    if (/^users:[ \t]*$/.test(lines[i])) {
      start = i + 1
      break
    }
  }
  if (start < 0) return null

  let end = lines.length
  for (let i = start; i < lines.length; i++) {
    if (/^[^\s#]/.test(lines[i])) {
      end = i
      break
    }
  }
  return { start, end }
}

export function listUsers(lines: string[]): YamlUser[] {
  const range = usersRange(lines)
  if (!range) return []

  const users: YamlUser[] = []
  let entry = -1

  for (let i = range.start; i <= range.end; i++) {
    const isEntry = i < range.end && /^\s*-\s*name:/.test(lines[i])
    if (!isEntry && i !== range.end) continue

    if (entry >= 0) {
      const m = /^\s*-\s*name:\s*(.+?)\s*$/.exec(lines[entry])
      if (m) {
        let pwLine = -1
        for (let j = entry + 1; j < i; j++) {
          if (/^\s*password:/.test(lines[j])) {
            pwLine = j + 1
            break
          }
        }
        users.push({
          name: m[1].replace(/^["']|["']$/g, ''),
          nameLine: entry + 1,
          pwLine,
        })
      }
    }
    entry = i
  }

  return users
}

/** 读取 AdGuardHome.yaml 并按行切分；读不到时返回 null */
export async function readYamlLines(): Promise<string[] | null> {
  const res = await exec(`cat ${YAML_PATH}`)
  if (!res.s) return null
  return res.s.split('\n')
}
