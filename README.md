# Logseq Block Paste Convert

把粘贴进 Logseq 的原始 block 引用自动转换成**原生带标签引用**，并且当被引用的块内容变化时，所有指向它的链接文本**自动同步更新**。

![](./assets/usage.gif)

## 效果

粘贴这类内容：

```text
((66325137-bbed-472c-9462-24f804120054))
```

自动改写为 Logseq 原生带标签引用（labeled block reference）：

```text
[A meaningful block ready to reference](((66325137-bbed-472c-9462-24f804120054)))
```

编辑器里显示为可读文本，而不是一串 uuid。

## 为什么用 `[text](((uuid)))` 而不是 `[text](uuid)`

| | 裸链接 `[text](uuid)` | 原生 labeled ref `[text](((uuid)))` |
|---|---|---|
| 可读性 | ✓ | ✓ |
| 出现在反向链接面板 | ✗ | ✓ |
| 源块改名后可索引反查 | ✗ | ✓ |
| 点击跳转到源块 | 取决于版本 | ✓ |

裸链接只是一段文本，Logseq 不"认识"它；原生 labeled ref 是真正的块引用，只是换了显示文本，因此能吃到 Logseq 的引用索引。

## 功能

### 1. 自动转换

- 粘贴或手动输入 `((uuid))` 时，自动改写为 `[引用文本](((uuid)))`
- 插入含 `((uuid))` 的模板时同样自动转换
- 剪切、移动、缩进 block 不会触发
- `/Block Paste Convert` 斜杠命令可手动转换当前 block
- 不修改系统剪贴板

### 2. 源变同步（0.3.0 新增）

修改某个块的内容后，全图所有指向它的链接文本会自动更新为新内容：

```text
# 源块改成新文本后
[旧文本](((uuid)))   →   [新文本](((uuid)))
```

- 反查走 Logseq 的 `:block/refs` datascript 索引，只查引用了该块的块，不做全图扫描，无需防抖
- 历史遗留的旧格式 `[text](uuid)` 会在同步时一并升级为 labeled 形式
- 同步写回前校验目标块最新内容，转换期间的新输入不会被旧快照覆盖

## 工作方式

- 监听 Logseq 的 block 变更事务，仅在"新写入"类操作（`outlinerOp` 为 `save-block` / `insert-blocks` / 模板插入，兼容旧版 `paste` / `paste-blocks`）时处理
- 对每个变更块：转换其中的 `((uuid))` 裸引用；同时以它为源，同步全图反向链接的文本
- 剪切、移动、缩进（`move-blocks` 等）不触发，避免误转已有引用

### 编辑中的 block

粘贴后 Logseq 通常会让目标 block 处于编辑态，此时插件暂不改动它（避免和编辑器缓冲区互相覆盖）。退出编辑时 Logseq 会回写内容并再次触发转换，最终自动完成；也可用斜杠命令手动补一次。

## 安装

### 从 Logseq Marketplace 安装（推荐）

1. 打开 Logseq。
2. 左下角齿轮 ⚙️ → `Plugins` → `Marketplace`。
3. 搜索 `Block Paste Convert`，点击安装。

### 本地开发安装

1. 克隆仓库并构建：

```bash
git clone https://github.com/stelvetica/logseq-block-paste-convert.git
cd logseq-block-paste-convert
npm install
npm run build
```

2. 打开 Logseq → 齿轮 ⚙️ → `Plugins` → `Load unpacked plugin`。
3. 选择项目根目录（包含 `package.json` 的目录），不要选 `dist/index.html`。
4. Logseq 会读取 `package.json` 中声明的 `"main": "dist/index.html"` 作为入口。

## 开发

一次性构建：

```bash
npm run build
```

监听模式（改代码自动重建，配合 Logseq 重载插件调试）：

```bash
npm run dev
```

转换与同步逻辑自检（幂等、`$` 序列安全、嵌套引用、同步收敛等边界）：

```bash
npm run check
```

## 已知限制

- 多行 block 的显示文本会被压成单行
- 链接文本是源块内容的快照副本：同步由插件在源块变动时触发，Logseq 之外直接改 .md 文件不会同步
- 源块文本本身含 `((uuid))` 时会被原样放进链接文本，不再递归解析
- embed 场景未单独处理；ORG block 兼容性未专门适配
- 只保留引用文本，不保留原始 block 的样式信息

## 来源

基于上游项目改造：

- https://github.com/tejonaco/logseq-brc
