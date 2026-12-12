import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import { isEnabledLocale } from './i18n/config.js'

const parser = unified().use(remarkParse).use(remarkGfm)
const MARKER = '<!-- modrinth-proxy:description'
const DESCRIPTION_BLOCK = /^<!-- modrinth-proxy:description(?:[ \t]+([a-z][a-z0-9-]*))?[ \t]*(?:\r\n|\r|\n)([\s\S]*?)(?:\r\n|\r|\n)-->[ \t]*$/
const COMMENT_DELIMITER = /<!--|--!?>/

export function selectProjectDescription(body, locale) {
  if (typeof body !== 'string' || !body.includes(MARKER)) return body

  let children
  try {
    children = parser.parse(body).children
  } catch {
    return body
  }

  const descriptions = new Map()
  const originalParts = []
  // Remark's offsets exclude the leading byte-order mark.
  const offsetAdjustment = body.startsWith('\uFEFF') ? 1 : 0
  let originalStart = 0
  for (const node of children) {
    if (node.type !== 'html' || node.position.start.column !== 1) continue

    const match = DESCRIPTION_BLOCK.exec(node.value)
    if (!match) continue

    // Keep the Markdown block boundary while hiding the payload from the content filters.
    const { start, end } = node.position
    originalParts.push(body.slice(originalStart, start.offset + offsetAdjustment), '<!-- -->')
    originalStart = end.offset + offsetAdjustment

    const [, blockLocale = '', description] = match
    if (blockLocale && !isEnabledLocale(blockLocale)) continue
    if (!description.trim() || COMMENT_DELIMITER.test(description)) continue

    descriptions.set(blockLocale, descriptions.has(blockLocale) ? null : description)
  }

  const selected = descriptions.get(locale) ?? descriptions.get('')
  if (selected != null) return selected
  return originalParts.join('') + body.slice(originalStart)
}
