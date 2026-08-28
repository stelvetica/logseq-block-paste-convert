import '@logseq/libs'
import { BlockEntity } from '@logseq/libs/dist/LSPlugin.user'
import {
  BlockLike,
  convertRawReferences,
  hasRawReference,
  normalizeRefContent,
  updateLinkTexts
} from './convert'

// 仅在"新写入"类事务时处理。取值依据 Logseq 源码中落入最终 tx-meta 的 :outliner-op：
//   save-block               编辑器写入：手动输入、单行文本粘贴、失焦保存
//                            （复制 block ref 后粘贴走 CodeMirror 插入，op 即此值）
//   insert-blocks            新建块 / 多块粘贴（外层批事务 meta；内层 :paste 被覆盖不外传）
//   insert-template-blocks
//   apply-template           模板插入
// move-blocks / delete-blocks / collapse-blocks 等不写新内容，不触发，剪切拖拽安全。
// paste / paste-blocks 为旧版（markdown 版 Logseq ≤0.10.x）粘贴 op，并集兼容。
const NEW_CONTENT_OPS = new Set([
  'save-block',
  'insert-blocks',
  'insert-template-blocks',
  'apply-template',
  'paste',
  'paste-blocks'
])

const processingBlocks = new Set<string>()

const lookupBlock = async (uuid: string): Promise<BlockLike | null> => {
  const block = await logseq.Editor.getBlock(uuid)
  if (block == null || typeof block.content !== 'string') {
    return null
  }
  return { content: block.content }
}

// 经 :block/refs 索引反查引用某块的块。#uuid 字面量使 datascript 端
// 以原生 UUID 等值匹配（传 JS 字符串与 cljs uuid 不相等）。
const backlinksQuery = (uuid: string): string =>
  `[:find (pull ?b [:block/uuid :block/content :block/title])
    :where [?b :block/refs ?r] [?r :block/uuid #uuid "${uuid}"]]`

interface BacklinkBlock {
  uuid: string
  content?: string
  title?: string
}

// 源块变动 -> 更新所有指向它的链接文本。datascript 索引查询，O(引用数)，
// 无需防抖。写回沿用 CAS 守卫：快照过期即放弃，留待该块的下一笔事务收敛。
async function syncBacklinks (sourceUuid: string, sourceText: string): Promise<void> {
  const rows = (await logseq.DB.datascriptQuery(backlinksQuery(sourceUuid))) ?? []

  for (const row of rows) {
    const linked = (Array.isArray(row) ? row[0] : row) as BacklinkBlock | null
    if (linked?.uuid == null || processingBlocks.has(linked.uuid)) {
      continue
    }

    const content = linked.content ?? linked.title
    if (typeof content !== 'string') {
      continue
    }

    const updated = updateLinkTexts(content, sourceUuid, sourceText)
    if (updated === content) {
      continue
    }

    processingBlocks.add(linked.uuid)
    try {
      const fresh = await logseq.Editor.getBlock(linked.uuid)
      const freshContent = fresh?.content
      if (freshContent == null || freshContent !== content) {
        continue
      }
      await logseq.Editor.updateBlock(linked.uuid, updated)
    } finally {
      processingBlocks.delete(linked.uuid)
    }
  }
}

async function convertBlock (block: BlockEntity): Promise<void> {
  const content = block.content

  if (typeof content !== 'string' || !hasRawReference(content)) {
    return
  }
  if (processingBlocks.has(block.uuid)) {
    return
  }
  processingBlocks.add(block.uuid)

  try {
    const converted = await convertRawReferences(content, lookupBlock)

    if (converted === content) {
      return
    }

    // 事务快照到写回之间用户可能已产生新内容（连续输入/新事务），
    // 基于旧快照回写会吞掉新输入，此时放弃，留待后续事务收敛。
    const fresh = await logseq.Editor.getBlock(block.uuid)

    if (fresh == null || fresh.content !== content) {
      return
    }

    await logseq.Editor.updateBlock(block.uuid, converted)
  } finally {
    processingBlocks.delete(block.uuid)
  }
}

async function main (): Promise<void> {
  await logseq.Editor.registerSlashCommand(
    'Block Paste Convert',
    async () => {
      const block = await logseq.Editor.getCurrentBlock()

      if (block != null) {
        await convertBlock(block)
      }
    }
  )

  // 粘贴发生时目标块常处于编辑态，此时 updateBlock 不可见且会被失焦保存回写。
  // 转换幂等：编辑器回写会再次触发 onChanged，块退出编辑态后即转换成功。
  // 同一事务里对每个变更块做两件事：转换其裸引用；以它为源同步反向链接文本。
  logseq.DB.onChanged(({ blocks, txMeta }) => {
    const op = txMeta?.outlinerOp

    if (op == null || !NEW_CONTENT_OPS.has(op)) {
      return
    }

    void (async () => {
      for (const block of blocks) {
        try {
          await convertBlock(block)
          if (typeof block.content === 'string') {
            await syncBacklinks(block.uuid, normalizeRefContent(block.content))
          }
        } catch (error) {
          console.error('[block-paste-convert]', error)
        }
      }
    })()
  })
}

// bootstrap
logseq.ready(main).catch(console.error)
