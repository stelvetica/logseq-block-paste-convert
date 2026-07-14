import '@logseq/libs'
import { BlockEntity, BlockUUID } from '@logseq/libs/dist/LSPlugin.user'

const REF_REGEXP = /\(\(((?:[\w\d]+-)+[\w\d]+)\)\)/g
const processingBlocks = new Set<BlockUUID>()

function normalizeRefContent (content: string): string {
  return content
    .split('\nid::')[0]
    .replace(/\s+/g, ' ')
    .trim()
}

function hasRawReference (content: string): boolean {
  REF_REGEXP.lastIndex = 0
  return REF_REGEXP.test(content)
}

function extractRawReferences (content: string): string[] {
  REF_REGEXP.lastIndex = 0
  return [...content.matchAll(REF_REGEXP)].map(match => match[1])
}

async function contextReference (content: string): Promise<string> {
  let nextContent = content

  for (let i = 0; i < 20; i++) {
    const refUUIDs = [...new Set(extractRawReferences(nextContent))]

    if (refUUIDs.length === 0) {
      return nextContent
    }

    const replacements = new Map<string, string>()

    for (const refUUID of refUUIDs) {
      const ref = await logseq.Editor.getBlock(refUUID)

      if (ref == null) {
        continue
      }

      const refContent = normalizeRefContent(ref.content)

      if (refContent.length === 0) {
        continue
      }

      replacements.set(refUUID, `[${refContent}](${refUUID})`)
    }

    const updatedContent = nextContent.replace(REF_REGEXP, (match, refUUID: string) => {
      return replacements.get(refUUID) ?? match
    })

    if (updatedContent === nextContent) {
      return nextContent
    }

    nextContent = updatedContent
  }

  return nextContent
}

async function applyContextReference (block: BlockEntity): Promise<void> {
  if (processingBlocks.has(block.uuid) || !hasRawReference(block.content)) {
    return
  }
  processingBlocks.add(block.uuid)

  try {
    const newContent = await contextReference(block.content)

    if (newContent !== block.content) {
      await logseq.Editor.updateBlock(block.uuid, newContent)
    }
  } finally {
    processingBlocks.delete(block.uuid)
  }
}

async function main (): Promise<void> {
  await logseq.Editor.registerSlashCommand(
    'Block Paste Convert',
    async () => {
      const block = await logseq.Editor.getCurrentBlock()

      if (block == null) {
        return
      }

      await applyContextReference(block as BlockEntity)
    }
  )

  // 商店版禁用 Experiments API，无法监听宿主粘贴事件。
  // 改为在 DB 变更时对任何含 ((uuid)) 的 block 做转换：手动输入或粘贴的
  // 原始引用都会被改写为可读链接，行为可预测且无歧义。
  logseq.DB.onChanged(async ({ blocks }) => {
    for (const block of blocks) {
      await applyContextReference(block)
    }
  })
}

// bootstrap
logseq.ready(main).catch(console.error)
