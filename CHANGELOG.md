# Changelog

## 0.3.0

- 转换目标从裸链接 `[text](uuid)` 改为 Logseq 原生带标签引用 `[text](((uuid)))`：进入 `:block/refs` 索引，反向链接面板可见，且为源变同步提供索引反查
- 新增源变同步：源块内容修改后，全图指向它的链接文本自动更新（datascript `:block/refs` 索引查询，O(引用数)，无全图扫描、无防抖）
- 同步兼容历史格式：旧裸链接 `[text](uuid)` 与 labeled 形式在同步时统一升级为 labeled
- 正则加负向断言排除 labeled ref 内的 `((uuid))` 子串，保证转换幂等不破坏格式
- 自检扩到 11 项（新增同步幂等、旧格式升级、uuid 不误伤等）

## 0.2.0

- 修复 0.1.x 在 Logseq 1.0（DB 版，含 Logseq-OG）上完全不生效的根因：单行文本粘贴（复制 block ref 后粘贴的主场景）落库 op 是 `save-block`，不在旧白名单内；而白名单里的 `paste` / `paste-blocks` 在该版本从未作为最终 `outlinerOp` 出现
- 触发白名单改为新写入类 op 并集：`save-block` / `insert-blocks` / `insert-template-blocks` / `apply-template`，并保留旧版 `paste` / `paste-blocks` 兼容
- 转换写回前校验 DB 最新内容，避免转换期间用户继续输入时新内容被旧快照覆盖
- 粘贴后目标块处于编辑态时转换暂不可见，属预期：退出编辑的回写会再次触发转换，自动收敛
- 纯转换逻辑抽到 `src/convert.ts`，新增 `npm run check` 自检（正则幂等、`$` 序列安全、嵌套引用、`id::` 剔除、失败保留原文）

## 0.1.5

- 修复 0.1.4 在部分 Logseq 版本上粘贴不转换：粘贴在该版本走 `insert-blocks` 而非 `paste`
- 白名单扩大为 `paste` / `paste-blocks` / `insert-blocks`，覆盖粘贴与手动输入
- 剪切/移动/缩进（`move-blocks`）仍不触发，避免误转已有引用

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
