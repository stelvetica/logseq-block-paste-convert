// 自检：转换逻辑的边界断言。运行：npm run check
import { execSync } from 'node:child_process'
import assert from 'node:assert'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = mkdtempSync(join(tmpdir(), 'lbc-check-'))
const outFile = join(outDir, 'convert.mjs')

execSync(
  `npx esbuild src/convert.ts --bundle --format=esm --outfile=${JSON.stringify(outFile)}`,
  { cwd: root, stdio: 'inherit' }
)

const { hasRawReference, convertRawReferences } = await import(pathToFileURL(outFile))

const UUID_A = '66325137-bbed-472c-9462-24f804120054'
const UUID_B = '0a4b9c1d-2e3f-4a5b-6c7d-8e9f0a1b2c3d'

// 1. 正则只命中原始引用，不命中已转换链接（幂等前提）
assert.ok(hasRawReference(`前缀 ((${UUID_A})) 后缀`))
assert.ok(!hasRawReference(`[已转换](${UUID_A})`), 'converted link must not rematch')

// 2. 基础转换
assert.equal(
  await convertRawReferences(`((${UUID_A}))`, async () => ({ content: 'A 的内容' })),
  `[A 的内容](${UUID_A})`
)

// 3. 引用文本含 $ 序列不被 String.replace 吞掉
assert.equal(
  await convertRawReferences(`((${UUID_A}))`, async () => ({ content: '价格 $&$1 $` 100$' })),
  `[价格 $&$1 $\` 100$](${UUID_A})`
)

// 4. 嵌套引用递归解析：B 内容里含 ((A))
const nestedLookup = async uuid => uuid === UUID_B
  ? { content: `外层 ((${UUID_A})) 完` }
  : { content: '内层' }
assert.equal(
  await convertRawReferences(`((${UUID_B}))`, nestedLookup),
  `[外层 [内层](${UUID_A}) 完](${UUID_B})`
)

// 5. id:: 属性块剔除 + 多行压平
assert.equal(
  await convertRawReferences(`((${UUID_A}))`, async () => ({ content: '第一行\n第二行\nid:: xyz' })),
  `[第一行 第二行](${UUID_A})`
)

// 6. 查不到的引用保留原文
const untouched = `不存在 ((${UUID_A})) 保留`
assert.equal(await convertRawReferences(untouched, async () => null), untouched)

// 7. 幂等：转换结果再过一遍不变
const once = await convertRawReferences(`((${UUID_A}))`, async () => ({ content: 'X' }))
assert.equal(await convertRawReferences(once, async () => ({ content: 'X' })), once)

rmSync(outDir, { recursive: true, force: true })
console.log('self-check: 7/7 passed')
