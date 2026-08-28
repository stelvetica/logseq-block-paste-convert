# Logseq Block Paste Convert

把粘贴进 Logseq 的原始 block 引用自动转换成可读链接。

![](./assets/usage.gif)

## 效果

将这类内容：

```text
((66325137-bbed-472c-9462-24f804120054))
```

自动改写为：

```text
[A meaningful block ready to reference](66325137-bbed-472c-9462-24f804120054)
```

## 当前行为

- 粘贴或手动输入 `((uuid))` 形式的原始引用时，自动转换成可读链接
- 插入含 `((uuid))` 的模板时同样自动转换
- 剪切、移动、缩进 block 不会触发转换
- 保留 `/Block Paste Convert` 斜杠命令，可手动转换当前 block
- 不会修改系统级剪贴板内容

## 工作方式

插件不会修改系统剪贴板。

它会：

- 监听 Logseq 的 block 变更事务
- 仅在"新写入"类操作（`outlinerOp` 为 `save-block` / `insert-blocks` / 模板插入，兼容旧版 `paste` / `paste-blocks`）时识别 `((uuid))`
- 自动替换成 `[引用文本](uuid)`
- 剪切/移动/缩进等操作不触发，避免误转已有引用

这种方式更稳，也不会污染你复制到其他应用的内容。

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

转换逻辑自检（正则幂等、`$` 序列安全、嵌套引用等边界）：

```bash
npm run check
```

## 已知限制

- 多行 block 的显示文本目前会被压成单行
- embed 场景未单独处理
- ORG block 兼容性未专门适配
- 当前只保留引用文本，不保留原始 block 的样式信息

## 来源

基于上游项目改造：

- https://github.com/tejonaco/logseq-brc
