# Changelog

## 0.1.4

- 收紧自动转换触发条件：仅在粘贴（`outlinerOp` 为 `paste` / `paste-blocks`）时转换
- 修复 0.1.3 引入的副作用：剪切/移动/编辑含 `((uuid))` 的 block 时不再被误转换
- 保留 `/Block Paste Convert` 斜杠命令手动转换当前 block

## 0.1.3

- 修复商店版无法自动转换：移除对 Experiments API（`ensureHostScope`）的依赖，该 API 在 Marketplace 被禁用
- 改为在 DB 变更时对任何含 `((uuid))` 的 block 自动转换，不再依赖粘贴事件
- 保留 `/Block Paste Convert` 斜杠命令手动转换当前 block

## 0.1

- 改为仅在 Logseq 内粘贴时自动转换原始 block 引用
- 保留 `/Block Paste Convert` 手动转换命令
- 收紧粘贴判定，降低误处理手动输入的概率
- 改进重复 UUID 的全量替换
- 重写 README，删除过时说明并补充当前行为边界
- 更新插件名称与描述，使其更贴合当前分支用途
