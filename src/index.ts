import '@logseq/libs'
import { BlockEntity } from '@logseq/libs/dist/LSPlugin.user'
import { BlockLike, convertRawReferences, hasRawReference } from './convert'

// 仅在"新写入"类事务时转换。取值依据 Logseq-OG 1.0.0 (DB 版) 源码中
// 落入最终 tx-meta 的 :outliner-op：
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
  logseq.DB.onChanged(({ blocks, txMeta }) => {
    const op = txMeta?.outlinerOp

    if (op == null || !NEW_CONTENT_OPS.has(op)) {
      return
    }

    void (async () => {
      for (const block of blocks) {
        try {
          await convertBlock(block)
        } catch (error) {
          console.error('[block-paste-convert]', error)
        }
      }
    })()
  })
}

// bootstrap
logseq.ready(main).catch(console.error)
