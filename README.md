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

- 仅在 Logseq 内发生粘贴时自动处理
- 手动输入 `((uuid))` 不会自动转换
- 保留 `/Block Paste Convert` 斜杠命令，可手动转换当前 block
- 不会修改系统级剪贴板内容

## 工作方式

插件不会修改系统剪贴板。

它会：

- 监听 Logseq 内的粘贴动作
- 在粘贴后的 block 内容中识别 `((uuid))`
- 自动替换成 `[引用文本](uuid)`

这种方式更稳，也不会污染你复制到其他应用的内容。

## 安装

1. 在项目目录执行：

```bash
npm install
npm run build
```

2. 打开 Logseq。
3. 进入 `Plugins`。
4. 选择 `Load unpacked plugin`。
5. 选择这个目录：

```text
C:\001_TEMP\Playground\logseq-block-paste-convert
```

6. Logseq 会读取目录中的 `package.json`。
7. 实际加载入口是 `package.json` 里声明的：

```text
dist/index.html
```

不要手动选择 `dist/index.html` 文件本身。  
Logseq 需要的是插件目录，不是单个文件。

## 开发

```bash
npm run build
```

## 已知限制

- 多行 block 的显示文本目前会被压成单行
- embed 场景未单独处理
- ORG block 兼容性未专门适配
- 当前只保留引用文本，不保留原始 block 的样式信息

## 来源

基于上游项目改造：

- https://github.com/tejonaco/logseq-brc
