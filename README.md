# Frontend Craft 前端工艺插件

把“前端视觉与交互质量”从一条**自觉遵守的规范**，变成一组**可执行的机器门禁**。

它解决的问题不是“再多列几条禁令”，而是三个纯文本 Skill 管不住的行为：

1. **数据平铺 / 无取舍** —— 用 `fc_tradeoff_gate` 强制逐项声明取舍决策与理由，全部 `keep` 无法通过。
2. **反 slop 靠自觉** —— 用 `fc_audit` 正则扫描源码，输出带行号与修复建议的候选问题清单。
3. **设计方向收敛** —— 用 `fc_presets` 按问题域取回代码级参数，避免默认落到紫渐变/Inter。

## 能力清单

| 入口 | 名称 | 作用 |
|---|---|---|
| 工具 | `fc_tradeoff_gate` | 信息取舍门禁。写 UI 代码前调用，机器校验是否构成真正取舍 |
| 工具 | `fc_audit` | 视觉 + 交互反 slop 审计，返回结构化清单（静态启发式，需人工确认） |
| 工具 | `fc_presets` | 设计方向知识库，5 个方向的代码级参数（字体/字号/配色/布局/动效） |
| 命令 | `/fc` | 打印完整工作流清单，供 Agent 按阶段执行 |

插件还会注入一段精简的自动触发指令：遇到前端任务时，Agent 会主动按
“取舍门禁 → 选方向 → 逐区块生成 → 审计 → 验收”的流程走。纯后端任务不触发。

## 安装

### 方式 A：Plugin Manager（推荐）

1. 打开 DSH 的 **Plugins / 插件** 页面。
2. 选择 **Add plugin / 添加插件** → 本地目录。
3. 选择本目录：`E:\dhsworkplace\frontend-craft-bundle`
4. 在插件列表中确认 **Frontend Craft 前端工艺** 出现并可启用。

安装会对当前 profile 生效并跨会话保留。

### 方式 B：命令行（若 agent 有 plugin_manager 工具）

让 Agent 执行：

```
install_bundle，target = E:\dhsworkplace\frontend-craft-bundle 的绝对路径
```

### 验证安装

新开一个会话，输入 `/fc`。若打印出“【Frontend Craft 工作流】”清单，说明插件已激活；
或直接问一个前端任务，观察 Agent 是否主动调用 `fc_tradeoff_gate` / `fc_presets`。

## 使用方式

正常提前端需求即可，例如“帮我重做这个后台仪表盘”。Agent 应当：

1. 扫描项目已有设计系统 / 组件 / 参考页（有则沿用）。
2. 调用 `fc_presets` 按问题域选一个设计方向。
3. 调用 `fc_tradeoff_gate` 提交信息取舍决策——**这是硬门槛**，不通过不得写 UI 代码。
4. 逐区块生成，一次一个；每屏写完调用 `fc_audit`，修复 `error` / `warn`。
5. 真实浏览器走查完整任务流，数点击数与预算对比，用结论词判定，人工终审。

想手动调出流程清单，输入 `/fc`。

## 跨项目复用

这是一个 **Host-only 插件**：一旦安装到当前 profile，所有项目、所有会话都能用，
不需要在每个项目里复制文件。

- **换项目**：无需任何操作，工具随 profile 全局可用。
- **换 profile / 换电脑**：复制整个 `frontend-craft-bundle` 目录，按“安装”一节重新 Add plugin。
- **同步到别人**：把目录打包（zip）发给对方，对方用本地目录方式添加。

## 与现有 SKILL.md 的关系

之前的 `frontend-craft` Skill（`C:\Users\dgwan\.dsh\skills\frontend-craft\SKILL.md`）仍然可以作为
“纯文本规范”单独使用。插件是它的**执行增强版**：

- Skill：告诉 Agent “应该怎么做”，靠模型自觉。
- 插件：提供 `fc_tradeoff_gate` 等工具，把关键动作变成**可被机器校验**的步骤。

两者内容一致、互不冲突。若你希望“既有规范文本、又有强制工具”，保留两者即可；
插件里 `STEERING` 常驻段已经涵盖了 Skill 的核心流程，所以也可以只保留插件。

## 设计取舍与局限（诚实说明）

- `fc_audit` 是**静态正则启发式**：它只提示候选问题，会误报也会漏报，必须人工确认，
  不能替代真实浏览器走查与人工终审。
- 门禁校验的是“决策的结构完整性”（每项有理由、有聚合/折叠/删除、保留项不超预算），
  **不判断理由的真实合理性**——理由写得好不好仍需人看。
- 插件不联网、不写文件、不读取你的源码文件（源码由 Agent 读好后作为参数传入 `fc_audit`），
  没有数据外发风险。
- 常驻的 `STEERING` 段约 300 字，会在每次请求时进入上下文；这是为了“自动触发”，
  若你希望零常驻开销，可停用插件、回退到纯 Skill。

## 文件结构

```
frontend-craft-bundle/
├── package.json          # 清单：name / version / engines.dsh / exports / files
├── cordis.patch.yml      # 插入插件行
├── index.js              # 注册 3 个工具 + 1 个命令 + 常驻指令
├── audit.js              # 审计与门禁的纯逻辑（零依赖）
├── presets.js            # 5 个设计方向的结构化数据
├── locale/
│   ├── en.json           # 英文展示元数据
│   └── zh.json           # 中文展示元数据
├── icon.svg              # 原创图标（36×36）
└── README.md             # 本文件（插件详情页回退文档）
```
