import '@logseq/libs'
import { BlockEntity, BlockUUID } from '@logseq/libs/dist/LSPlugin.user'

const REF_REGEXP = /\(\(((?:[\w\d]+-)+[\w\d]+)\)\)/g
const processingBlocks = new Set<BlockUUID>()
const PASTE_WINDOW_MS = 1500

let lastPasteAt = 0
let lastPastedText = ''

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

function markPaste (text = ''): void {
  lastPasteAt = Date.now()
  lastPastedText = text
}

function shouldProcessAfterPaste (content: string): boolean {
  if (!hasRawReference(content)) {
    return false
  }

  if (Date.now() - lastPasteAt > PASTE_WINDOW_MS) {
    return false
  }

  if (lastPastedText.length === 0) {
    return true
  }

  const pastedRefs = new Set(extractRawReferences(lastPastedText))

  if (pastedRefs.size === 0) {
    return false
  }

  return extractRawReferences(content).some(refUUID => pastedRefs.has(refUUID))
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

async function applyContextReference (block: BlockEntity, options?: { force?: boolean }): Promise<void> {
  const shouldProcess = options?.force === true
    ? hasRawReference(block.content)
    : shouldProcessAfterPaste(block.content)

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

      await applyContextReference(block, { force: true })
    }
  )

  try {
    const hostScope = logseq.Experiments.ensureHostScope()
    const hostWindow = hostScope?.window ?? hostScope
    const hostDocument = hostWindow?.document

    const handlePaste = (event: ClipboardEvent): void => {
      markPaste(event.clipboardData?.getData('text/plain') ?? '')
    }

    const handleBeforeInput = (event: InputEvent): void => {
      if (event.inputType === 'insertFromPaste') {
        markPaste()
      }
    }

    hostWindow?.addEventListener?.('paste', handlePaste, true)
    hostDocument?.addEventListener?.('beforeinput', handleBeforeInput, true)
  } catch (error) {
    console.warn('Failed to install paste-only listeners, automatic conversion will stay disabled.', error)
  }

  logseq.DB.onChanged(async ({ blocks }) => {
    for (const block of blocks) {
      await applyContextReference(block)
    }
  })
}

// bootstrap
logseq.ready(main).catch(console.error)
