// 自检：转换与同步逻辑的边界断言。运行：npm run check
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

const { hasRawReference, convertRawReferences, updateLinkTexts } =
  await import(pathToFileURL(outFile))

const UUID_A = '66325137-bbed-472c-9462-24f804120054'
const UUID_B = '0a4b9c1d-2e3f-4a5b-6c7d-8e9f0a1b2c3d'

// 1. 正则只命中裸引用；labeled ref / 旧裸链接 / 带标签引用不误命中（幂等前提）
assert.ok(hasRawReference(`前缀 ((${UUID_A})) 后缀`))
assert.ok(!hasRawReference(`[已转换](((${UUID_A})))`), 'labeled ref must not rematch')
assert.ok(!hasRawReference(`[已转换](${UUID_A})`), 'bare link must not rematch')

// 2. 基础转换：输出为原生 labeled ref 形态
assert.equal(
  await convertRawReferences(`((${UUID_A}))`, async () => ({ content: 'A 的内容' })),
  `[A 的内容](((${UUID_A})))`
)

// 3. 转换幂等：labeled 输出再过一遍不变（负向断言生效）
const once = await convertRawReferences(`((${UUID_A}))`, async () => ({ content: 'X' }))
assert.equal(await convertRawReferences(once, async () => ({ content: 'X' })), once)

// 4. 引用文本含 $ 序列不被 String.replace 吞掉
assert.equal(
  await convertRawReferences(`((${UUID_A}))`, async () => ({ content: '价格 $&$1 $` 100$' })),
  `[价格 $&$1 $\` 100$](((${UUID_A})))`
)

// 5. 嵌套引用递归解析，内层同为 labeled 形态
const nestedLookup = async uuid => uuid === UUID_B
  ? { content: `外层 ((${UUID_A})) 完` }
  : { content: '内层' }
assert.equal(
  await convertRawReferences(`((${UUID_B}))`, nestedLookup),
  `[外层 [内层](((${UUID_A}))) 完](((${UUID_B})))`
)

// 6. id:: 属性块剔除 + 多行压平
assert.equal(
  await convertRawReferences(`((${UUID_A}))`, async () => ({ content: '第一行\n第二行\nid:: xyz' })),
  `[第一行 第二行](((${UUID_A})))`
)

// 7. 查不到的引用保留原文
const untouched = `不存在 ((${UUID_A})) 保留`
assert.equal(await convertRawReferences(untouched, async () => null), untouched)

// 8. 同步：labeled 链接文本更新
assert.equal(
  updateLinkTexts(`前 [旧文本](((${UUID_A}))) 后`, UUID_A, '新文本'),
  `前 [新文本](((${UUID_A}))) 后`
)

// 9. 同步：旧裸链接一并升级为 labeled
assert.equal(
  updateLinkTexts(`[旧文本](${UUID_A})`, UUID_A, '新文本'),
  `[新文本](((${UUID_A})))`
)

// 10. 同步：无该链接时原样返回；uuid 不同不误伤
assert.equal(updateLinkTexts('没有链接', UUID_A, '新文本'), '没有链接')
assert.equal(
  updateLinkTexts(`[旧文本](((${UUID_B})))`, UUID_A, '新文本'),
  `[旧文本](((${UUID_B})))`
)

// 11. 同步：新文本含 $ 序列安全
assert.equal(
  updateLinkTexts(`[旧](((${UUID_A})))`, UUID_A, '$& 100$'),
  `[$& 100$](((${UUID_A})))`
)

rmSync(outDir, { recursive: true, force: true })
console.log('self-check: 11/11 passed')
