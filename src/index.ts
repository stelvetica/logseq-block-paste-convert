import '@logseq/libs'
import { BlockEntity, BlockUUID } from '@logseq/libs/dist/LSPlugin.user'

const REF_REGEXP = /\(\(((?:[\w\d]+-)+[\w\d]+)\)\)/g
const processingBlocks = new Set<BlockUUID>()

// 仅在"新写入"类 outlinerOp 时自动转换，避免剪切/移动/编辑等场景误触。
// 取值来自 Logseq cljs 侧 :outliner-op（kebab-case 串）。
// paste/paste-blocks = 粘贴；insert-blocks = 新建/插入（部分版本粘贴走此 op）。
// move-blocks（剪切/拖拽/缩进）不在列，故剪切移动不触发。
const PASTE_OPS = new Set(['paste', 'paste-blocks', 'insert-blocks'])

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

async function applyContextReference (block: BlockEntity, options?: { force?: boolean, outlinerOp?: string }): Promise<void> {
  const shouldProcess = options?.force === true
    ? hasRawReference(block.content)
    : PASTE_OPS.has(options?.outlinerOp ?? '') && hasRawReference(block.content)

  if (processingBlocks.has(block.uuid) || !shouldProcess) {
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

      await applyContextReference(block as BlockEntity, { force: true })
    }
  )

  // 商店版禁用 Experiments API，拿不到宿主粘贴事件。
  // 改为按事务的 outlinerOp 判定：仅在 paste / paste-blocks / insert-blocks
  // 时对含 ((uuid)) 的 block 转换；move-blocks 等剪切/移动不触发。
  logseq.DB.onChanged(async ({ blocks, txMeta }) => {
    const op = txMeta?.outlinerOp
    if (op == null || !PASTE_OPS.has(op)) {
      return
    }

    for (const block of blocks) {
      await applyContextReference(block, { outlinerOp: op })
    }
  })
}

// bootstrap
logseq.ready(main).catch(console.error)
