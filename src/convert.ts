/**
 * 纯转换逻辑：把 content 中的原始 block 引用 ((uuid)) 改写为 Logseq 原生
 * 带标签引用 [引用文本](((uuid)))。原生形态会进入 :block/refs 索引，
 * 支持"源块变动 -> 链接文本同步"的索引反查。
 * 不依赖 logseq API——宿主通过 BlockLookup 注入取块能力，便于自检与复用。
 */

export interface BlockLike {
  content: string
}

export type BlockLookup = (uuid: string) => Promise<BlockLike | null>

// 仅匹配裸引用 ((uuid))。负向断言排除 labeled ref [text](((uuid))) 中
// 的 ((uuid)) 子串，保证转换幂等（否则会被二次转换破坏格式）。
const REF_REGEXP = /(?<!\()\(\(((?:[\w\d]+-)+[\w\d]+)\)\)(?!\))/g

export function normalizeRefContent (content: string): string {
  return content
    .split('\nid::')[0]
    .replace(/\s+/g, ' ')
    .trim()
}

export function hasRawReference (content: string): boolean {
  REF_REGEXP.lastIndex = 0
  return REF_REGEXP.test(content)
}

function extractRawReferences (content: string): string[] {
  REF_REGEXP.lastIndex = 0
  return [...content.matchAll(REF_REGEXP)].map(match => match[1])
}

/**
 * 迭代解析引用：某 block 的文本里若再含 ((uuid))，后续轮次继续解析，
 * 直至无变化或达到轮次上限。查过的 block 结果缓存，避免重复取块。
 * 无法解析的（块已删除等）保留原文。
 */
export async function convertRawReferences (
  content: string,
  lookup: BlockLookup,
  maxPasses = 20
): Promise<string> {
  const cache = new Map<string, string | null>()
  let current = content

  for (let pass = 0; pass < maxPasses; pass++) {
    const refUUIDs = [...new Set(extractRawReferences(current))]

    if (refUUIDs.length === 0) {
      return current
    }

    await Promise.all(refUUIDs
      .filter(uuid => !cache.has(uuid))
      .map(async uuid => {
        const block = await lookup(uuid).catch(() => null)
        const text = block == null ? '' : normalizeRefContent(block.content)
        cache.set(uuid, text.length > 0 ? text : null)
      }))

    // 用函数替换，避免引用文本中的 $ 序列被 String.replace 误解释
    const updated = current.replace(REF_REGEXP, (match, refUUID: string) => {
      const text = cache.get(refUUID)
      return text == null ? match : `[${text}](((${refUUID})))`
    })

    if (updated === current) {
      return current
    }

    current = updated
  }

  return current
}

/**
 * 源块同步：源块 uuid 的当前文本为 newText 时，把 content 中所有指向它的
 * 链接（旧裸链接 [t](uuid)、旧 labeled [t](((uuid)))）统一改写为新文本的
 * labeled 形式。不含该链接时原样返回。
 */
export function updateLinkTexts (content: string, uuid: string, newText: string): string {
  // uuid 字符集为 [\w\d-]，无正则元字符；\(+\)+ 匹配 1~3 层括号，
  // 兼容旧裸链接 [t](uuid) 与旧/新 labeled [t](((uuid)))
  const re = new RegExp(`\\[([^\\]]*)\\]\\(+${uuid}\\)+`, 'g')
  return content.replace(re, () => `[${newText}](((${uuid})))`)
}
