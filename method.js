// Method layer for Frontend Craft: two engagement modes, field-tested
// workflows, and a structured real-browser verification gate.
// Pure data + validation only: no network, no file reads or writes.

import { INTERACTION_PATTERNS } from './patterns.js';

const REFINE_CUES =
  /优化|重做|改造|精修|打磨|迭代|沿用|现有|已有|既有|存量|对齐|翻新|修缮|refine|redesign|optimiz|improve|rework|revamp|existing|legacy|align\b|iterate/i;

const CREATE_CUES =
  /从零|新建|新做|全新|打造|创作|greenfield|from scratch|new (?:site|page|app|product|interface)/i;

export function resolveMode(mode, ...hints) {
  const raw = String(mode || '').trim().toLowerCase();
  if (raw === 'refine' || raw === 'create') return raw;
  const text = hints.filter((item) => typeof item === 'string' && item.trim()).join(' ');
  // Explicit "from scratch" wording wins over incidental mentions of an existing brand.
  if (CREATE_CUES.test(text) && !REFINE_CUES.test(text)) return 'create';
  if (REFINE_CUES.test(text)) return 'refine';
  return 'create';
}

export const PROOF_OBLIGATIONS = [
  {
    key: 'primaryFlow',
    label: '主任务闭环',
    question: '在真实浏览器里从入口完成用户来这里要做的核心任务；成功结果、下一步与边界看得懂。',
    na: '不可标 n/a：每个界面都必须实测主任务。',
  },
  {
    key: 'systemConsistency',
    label: '系统家族一致',
    question: '对照项目既有设计系统与已验收页：主卡、弹窗、状态、标签、按钮同族；提亮/收紧是成组同步而非只改单页孤例。',
    na: '仅从零创作且没有既有系统可对照时可标 n/a，并写明“无既有系统，按所选方向建立基线”。',
  },
  {
    key: 'responsive',
    label: '多尺寸不挤压',
    question: '桌面 / 笔记本 / 紧凑视口逐一看过：主内容（编辑器 / 纸面 / 表格）完整可见、无横向溢出或裁切、无孤字、按钮不换行挤压、弹窗头脚与主操作可见、纵向不被锁死。空间从重复 chrome 与常驻栏来，不缩字号、不删功能；必要时补 768 级宽度。',
    na: '不可标 n/a：至少覆盖 3 个不同宽度并记录结果。',
  },
  {
    key: 'failureRecovery',
    label: '失败可恢复',
    question: '空态≠失败态：失败给原因与重试/返回等下一步，旧值清除并保持中性占位，不把失败伪装成 0 条或空结果。',
    na: '界面完全没有异步读取/写入时可标 n/a，并说明为何不适用。',
  },
  {
    key: 'asyncWrite',
    label: '异步写先就绪',
    question: '写配置/保存前当前对象已成功读取；加载中、读取失败或对象已切换时禁写，保存函数内再次守卫，失败后清旧值并给重试。',
    na: '界面没有写操作时可标 n/a，并说明为何不适用。',
  },
  {
    key: 'stateLocation',
    label: '状态位置正确',
    question: '仅筛选/分页等可分享查询进 URL；局部工作区页签用组件状态。实测切换前后请求次数一致、无路由重挂载与重复拉数。',
    na: '界面没有页签、筛选、分页或可恢复查询状态时可标 n/a，并说明为何不适用。',
  },
  {
    key: 'dataSemantics',
    label: '数字口径对齐',
    question: '先读后端/数据契约；界面汇总标签、单位、计数、空值含义与 Mock/示例数据一致，不把组数写成条数或保留过时口径。',
    na: '纯静态展示且页面没有任何数据/数值主张时可标 n/a，并说明为何不适用。',
  },
  {
    key: 'destructiveActions',
    label: '破坏操作有保护',
    question: '删除/卸载/解绑等破坏操作有二次确认或撤销，说明后果与影响范围；不把不可逆动作藏在无提示点击里。',
    na: '界面没有破坏性操作时可标 n/a，并说明为何不适用。',
  },
];

// Optional evidence obligations: submitting them never blocks older callers
// (the 8 required checks stay the pass/fail baseline), but any submitted
// optional check is validated and a `fail` still blocks.
export const OPTIONAL_PROOF_OBLIGATIONS = [
  {
    key: 'unsavedGuard',
    label: '未保存保护闭环',
    question: '有本地未保存修改的编辑界面：切对象 / 切父级 / 切路由 / 切预览 / 重新生成 / 批量 / 改写 / 刷新关闭等会离开或重载编辑器的入口都先确认；保存成功后 dirty 清除并重建编辑器，无多余确认。',
    na: '界面没有本地未保存编辑态（无编辑器或每次即时保存）时可标 n/a 并说明。',
  },
  {
    key: 'viewConsistency',
    label: '同源多视图一致',
    question: '同一内容的编辑 / 预览 / 导出多个视图来自同一事实：派生展示（自动标题 / 编号）只在视觉层补齐、不写回存储；若存在两个可写快照，有明确同步或失效规则并可验证。',
    na: '界面只有单一视图或单一数据来源时可标 n/a 并说明。',
  },
  {
    key: 'motionQuality',
    label: '动效可控且克制',
    question: '推挤 / 展开 / 折叠动效可中途反向、无闪烁抖动、过冲幅度小；只由显式控件触发；prefers-reduced-motion 下直接到位。',
    na: '界面没有自定义过渡或弹簧动画时可标 n/a 并说明。',
  },
];

export const REQUIRED_STATES = ['loading', 'empty', 'error', 'success'];
const REQUIRED_CHECK_KEYS = PROOF_OBLIGATIONS.map((item) => item.key);

const PRINCIPLES = [
  '先沿用再改造：已有系统是约束与资产，不是待替换的模板；优化不是换肤。',
  '先做减法再排版：一主多辅，重复说明合并，低频明细折叠进弹窗；不要用缩小字号塞信息。',
  '改模式不改孤例：同一层级的表面、状态和 token 成组同步，避免只改被截图圈出的一张卡。',
  '把状态与前置条件当功能：空≠失败，失败有恢复，异步写先确认对象读取就绪。',
  '数据先读真实来源：后端实现、接口契约与真实口径优先于旧界面和顺手 Mock。',
  '内部实现不外露：界面只说用户语言，字段名/接口路径/请求参数/调试信息/业务思考标注都不渲染到页面。',
  '不靠静态截图与自述验收：真实浏览器多尺寸/多态 + 可核对证据 + 独立评审。',
  '原创不等于视觉求异：沿用时看业务定制与取舍，而不是为了不同而不同。',
  '先量再改：布局问题先量容器/主内容可用宽高与 chrome 占用，向重复入口和常驻栏要空间；不先缩字号、不先删功能。',
  '先原型后落地：结构或交互大改先出方案→静态样例→可点击 Demo，用户确认后再接真实代码；原型阶段不动仓库。',
  '默认轻量、按需增强：轻能力做默认，重型预览/编辑器显式开启并记住全局偏好；能直接操作的地方不再摆“编辑”模式入口。',
  '可编辑就要守住未保存修改：所有会离开或重载编辑器的入口先确认，保存成功后重挂载清 dirty。',
  '同源一致：同一内容的多个视图（编辑/预览/导出）必须来自同一事实；展示层派生的标题/编号不写回存储；双可写快照须约定同步或失效。',
  '动效克制且可打断：推挤/展开只服务空间因果，可中途反向，不闪、过冲小；只让用户点的控件触发，不加全局收起手势。',
];

const ANTI_PATTERNS = [
  '把优化做成重做或换肤：无视既有设计系统与已验收页，另起一套风格。',
  '只改截图圈出的单个卡：同层弹窗、状态、标签、按钮仍留旧深色或旧尺寸。',
  '用缩小字号塞信息：正文与辅助字跌破可读下限，只为腾出空间。',
  '把局部页签写进路由：触发整页重挂载与重复拉数，却只看 URL 可分享。',
  '异步写未先读取就绪：加载、失败或切换对象后仍可保存旧值或默认值。',
  '把失败当空结果：显示 0 条或暂无数据，让用户误以为查无内容。',
  '凭旧前端或随手 Mock 编口径：汇总标签、单位、计数与真实来源矛盾。',
  '把字段名/接口参数直接当文案：label 写 create_time、页面显示 /api 路径、渲染 JSON 原文或 TODO/待对接/模拟数据等思考标注。',
  '只截大屏或只看静态图：遗漏紧凑视口溢出、teleported 弹窗变量失效与按钮不可见。',
  '生成者自评或凭自述勾表过门禁：没有真实浏览器截图、请求记录与独立评审。',
  '把空间从字号和功能里抠：chrome 叠了一层又一层、常驻大栏把主内容挤到最小可用宽度以下，却只会缩小字号或删功能。',
  '大改交互直接改真仓库：不给样例与 Demo、不等确认，边写边猜；或用弹窗遮罩代替内联面板、点正文任意处也触发收起。',
  '把编辑藏在“编辑正文 / 人工编写”按钮后面：可编辑纸面默认显示成只读预览；默认加载重型预览，全局偏好刷新即丢。',
  '只保护切章的未保存修改：切卷册、切预览、重新生成/改写时静默丢稿；保存成功后编辑器不重挂载、dirty 不清。',
  '同一内容的两个可写快照（原始稿 vs 导出 docx）没有同步或失效规则；把导出才补的标题/编号写回保存内容。',
  '用夸张弹跳或长缓动做面板推挤、滑入叠淡入；无视 prefers-reduced-motion；用全局手势抢控件语义。',
];

const REFINE_STEPS = [
  {
    stage: '1. 侦察、量测与契约',
    goal: '先理解系统、任务与数据，并量出问题，不先选皮肤。',
    actions: [
      '读项目 AGENTS/设计规范，扫描既有已验收页面、组件和 tokens（色、字、圆角、控件高、状态色、弹窗形态）。',
      '读真实后端/service/mapper 或数据契约，确认字段、单位、汇总方式与空值含义。',
      '按真实用户主路径真机走一遍：用真实账号与数据跑核心任务，记下摩擦点；列出用户指出的问题与不能破坏的既有约束。',
      '布局/响应式问题先量再改：记录主内容可用宽高与最小可用宽度、常驻栏与顶部 chrome 占用，改后复测对比。',
      '对照同一内容的所有视图与来源（原始数据、清洗展示稿、导出件），区分派生展示差异、渲染引擎差异与双写快照不同步。',
    ],
    exitCriteria: '能说出既有家族、真实数据口径、问题根因与量测数字。',
  },
  {
    stage: '2. 定主任务与范围',
    goal: '先决定该改什么，以及改到多大范围。',
    actions: [
      '写出用户来此的核心任务、主路径与完成结果；列出 3–5 个核心任务的点击预算。',
      '区分局部单页优化与同族全局修正：用户说“太深/太挤”时列出所有同层表面与页面。',
      '既有系统先沿用；fc_presets 仅补缺失的参考参数，不另起一套风格。',
    ],
    exitCriteria: '主任务、改动范围与不改项明确。',
  },
  {
    stage: '3. 信息取舍',
    goal: '把数据字段变成服务任务的信息层级。',
    actions: [
      '写任何 UI 代码前调用 fc_tradeoff_gate，把所有候选信息逐项标为 keep / aggregate / collapse / drop 并写理由。',
      '主区域先保留核心指标/任务；完整字段进详情弹窗；低频操作收进“更多”。',
      '同一事实/动作只保留一个入口，重复入口先删；预算不够先删重复说明、合并口径、折叠明细，不先缩字号。',
    ],
    exitCriteria: '门禁通过，且有真实的聚合/折叠/删除。',
  },
  {
    stage: '4. 原型确认（结构/交互大改先样例与 Demo）',
    goal: '先让用户看到并玩到方案，再决定是否动真实代码。',
    actions: [
      '小改可直接实现；结构、布局或交互大改先出方案（现状 + 量测 + 取舍 + 目标），不先改代码。',
      '要确认视觉时先出高保真静态样例，覆盖目标视口（如 1440/1280/1024/768）与关键状态（默认/展开/折叠/空态）；沿用既有 tokens，不另起风格。',
      '交互与手感（推挤/展开/折叠/动效）先做可点击 Demo（独立静态页，不接真实仓库）；按用户反馈逐条改，确认后再接入真实代码。',
      '形态选择参考返回的 interactionPatterns 卡片（内联推挤轨、紧凑展开行、折叠 chrome、轻默认按需重型预览、直接编辑、未保存保护、同源多视图、弹簧动效）。',
    ],
    exitCriteria: '用户确认样例/Demo，或任务确为小改可直接实现。',
  },
  {
    stage: '5. 成组改造视觉家族与空间分配',
    goal: '在既有系统内修正层级、空间与可读性，并同步整组表面。',
    actions: [
      '先复用项目 tokens/组件；缺的用所选方向参考值，不覆盖品牌与既有组件。',
      '空间先向重复 chrome 与常驻栏要：合并/折叠重复横条、去重入口；常驻大侧栏可改窄轨 + 内联滑出面板（推挤主内容），不缩字号、不删功能；同层表面成组同步。',
      '需要提亮/压低时，把主卡、汇总条、弹窗 hero、标签、按钮、进度条、关闭按钮一起成组调整；保留单一强调色与清晰主次。',
      '默认轻量、按需增强：重型预览显式切换才加载，偏好全局持久；可编辑内容直接可编辑，不再摆“编辑正文/人工编写”入口；折叠 chrome 默认展开、退出复位。',
      '检查真实字号下限、对比度、控件高度与间距；确保弹窗 teleported 后主题变量仍在正确作用域。',
    ],
    exitCriteria: '改后的表面同族一致，可读可点，主内容拿到更多空间且无孤例。',
  },
  {
    stage: '6. 状态机与交互不变量',
    goal: '让交互和数据在异常路径同样正确。',
    actions: [
      '补齐加载/空/失败/成功（必要时无权限）并使它们视觉可辨；空态给重置/新增等下一步，失败给原因+重试。',
      '确认局部页签与可分享查询的状态归属：页签用组件态，筛选/分页进 URL 前先确认路由变化不会重挂载整页；实测请求次数。',
      '异步写先成功读取当前对象；加载中/失败/对象切换时禁写、保存内再守卫、失败清旧值并给恢复路径。',
      '编辑态用 computed 从权限/锁定/读取状态派生；所有会离开/重载编辑器的入口（切对象/父级/路由/预览/重生成/批量/改写/刷新关闭）都要有未保存确认；保存成功后重读并重挂载（nonce/版本键），dirty 清零、保存按钮回禁。',
      '同一内容多视图同源：展示层派生的标题/编号/行距只在视觉层补齐，不写回存储；双可写快照要有同步或失效规则；流式/生成内容只上屏用户结果，过程与内部术语不外泄。',
      '对齐标签、单位、Mock 与真实统计口径；文案用业务语言，字段名/接口路径/思考标注不进页面；破坏性操作补确认或撤销。',
    ],
    exitCriteria: '每条证据义务都有实现与实测位置，而不是口头“已处理”。',
  },
  {
    stage: '7. 真实浏览器取证并过 fc_verify',
    goal: '用真实运行结果而不是静态截图证明完成。',
    actions: [
      '在至少 3 个不同宽度真实视口走查主流程（覆盖桌面、笔记本与紧凑端；既有一个 ≥1280，也有一个 ≤1024；移动/桌面 C 端必要时补 768）。',
      '逐项覆盖 loading / empty / error / success，抽看失败与恢复、读失败后禁写、对象切换、破坏操作、弹窗主按钮与选中态。',
      '除截图外做量测断言：容器 clientWidth/scrollWidth、主内容最小可用宽度与 chrome 高度、page_errors 为空；保存/切换流程可用请求拦截 + 状态断言验证（toast、按钮禁用、重挂载），必要时不改库。',
      '自定义动效采样宽度/缩放随时间（峰值、过冲、收敛）；验证中途反向、键盘（Enter/Space/Esc）、aria-expanded、reduced-motion 与刷新持久化。',
      '记录请求次数/参数与真实口径对照；保留截图、请求记录或测试日志，调用 fc_verify 提交结构化证据（可选补交 unsavedGuard / viewConsistency / motionQuality）。',
    ],
    exitCriteria: 'fc_verify 返回 passed=true；任何 fail 修复后重新取证。',
  },
  {
    stage: '8. 独立评估、修复复审与人工终审',
    goal: '修正生成者自评偏差，并完成人的最终判断。',
    actions: [
      '用 fc_evaluate(mode="refine") 取 rubric，交未参与生成的独立 subagent 按同一 mode 评分。',
      '低分项与阻塞项修复后，让同一独立评估者复审；不要把分数填回给生成者自评。',
      '把未保存保护、同源多视图与动效质量作为评审重点；品牌一致性、信息重点与文案语气由人工终审。',
    ],
    exitCriteria: '独立评分通过或修改项闭环，人工终审完成。',
  },
];

const CREATE_STEPS = [
  {
    stage: '1. 定向与约束',
    goal: '先定问题域、受众与品牌约束，再看视觉方向。',
    actions: [
      '读项目 AGENTS/品牌规范与已有资产；明确用户核心任务、主路径与点击预算。',
      '明确硬约束（一个 H1、区块预算、单一强调色、首屏可见 CTA 或主操作）。',
      '用 fc_presets 按问题域选择方向；不要默认选第一个，也不要套用统计均值模板。',
    ],
    exitCriteria: '方向、任务与约束能一句话说清。',
  },
  {
    stage: '2. 信息取舍与结构',
    goal: '先决定信息层级，再排视觉。',
    actions: [
      '写任何 UI 代码前调用 fc_tradeoff_gate，逐项给取舍决策与理由。',
      '主区域只留任务核心，次要信息折叠或删除；不把数据字段原样铺成卡片网格。',
      '把空态、加载、错误与成功路径当一等结构设计。',
    ],
    exitCriteria: '门禁通过，结构有真实压缩而非平铺。',
  },
  {
    stage: '3. 逐区块落地',
    goal: '从方向和约束派生一组克制、可读的系统。',
    actions: [
      '按所选方向完整落地字体、字号跨度、配色比例、布局与动效，不边写边混入别的风格。',
      '建立 token/组件作用域；每完成一屏调用 fc_audit 修复 error/warn，包括内部实现泄漏（internal-leak）。',
      '补足空/错恢复路径、异步写前置条件、数据真实口径与破坏操作保护；文案用业务语言，不渲染字段名/接口/思考标注。',
    ],
    exitCriteria: '各区块共享同一套 token 与状态语言。',
  },
  {
    stage: '4. 真实浏览器取证并过 fc_verify',
    goal: '在目标用户实际使用的尺寸与路径上验证。',
    actions: [
      '至少 3 个不同宽度（包含 ≥1280 与 ≤1024）走主任务流与各种状态。',
      '留存截图、请求记录或测试日志；调用 fc_verify(mode="create") 提交证据与检查项。',
      '修复所有 fail；不适用项须给出理由而非跳过。',
    ],
    exitCriteria: 'fc_verify 返回 passed=true。',
  },
  {
    stage: '5. 独立评估与人工终审',
    goal: '用未参与生成的独立视图审核，再让人定品牌与文案。',
    actions: [
      '用 fc_evaluate(mode="create") 取 rubric，交独立 subagent 评分（不得自评）。',
      '低分项修改后由同一独立评估者复审；品牌与文案最终由人工确认。',
    ],
    exitCriteria: '独立评分通过或修改项闭环，人工终审完成。',
  },
];

export function getMethod(mode, context = '') {
  const resolved = resolveMode(mode, context);
  const refine = resolved === 'refine';
  return {
    found: true,
    mode: resolved,
    title: refine ? '既有界面精修方法（refine）' : '新界面创作方法（create）',
    premise: refine
      ? '适用于优化/重做已有页面，或沿用项目既有设计系统。目标是把既有系统当资产，解决具体问题，而不是换一套皮肤。'
      : '适用于没有既有系统可沿用的新界面。目标是在约束内建立一套有主张且可验收的视觉与交互系统。',
    principles: PRINCIPLES,
    antiPatterns: ANTI_PATTERNS,
    steps: refine ? REFINE_STEPS : CREATE_STEPS,
    proofObligations: PROOF_OBLIGATIONS,
    optionalProofObligations: OPTIONAL_PROOF_OBLIGATIONS,
    interactionPatterns: INTERACTION_PATTERNS,
    verificationCall: {
      tool: 'fc_verify',
      mode: resolved,
      required: ['target', 'mode', 'viewports', 'states', 'checks'],
      optionalChecks: OPTIONAL_PROOF_OBLIGATIONS.map((item) => item.key),
      note: '证据是结构化自报，工具不验证其真实性；保留截图、请求记录与测试日志供人工抽查。',
    },
    next: refine
      ? '先完成阶段 1 的侦察、量测与契约；写 UI 前调用 fc_tradeoff_gate；结构/交互大改先样例与可点击 Demo 确认；验收时 fc_verify 与 fc_evaluate 都传 mode="refine"。'
      : '先完成阶段 1 的方向与硬约束；写 UI 前调用 fc_tradeoff_gate；验收时 fc_verify 与 fc_evaluate 都传 mode="create"。',
  };
}

function normalizeStatus(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['pass', 'passed', 'ok'].includes(raw)) return 'pass';
  if (['fail', 'failed', 'error'].includes(raw)) return 'fail';
  if (['n/a', 'na', 'not-applicable', 'not_applicable', 'not applicable'].includes(raw)) return 'n/a';
  return '';
}

function normalizeStateName(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['normal', 'default', 'ready', 'done'].includes(raw)) return 'success';
  if (['fatal', 'failure'].includes(raw)) return 'error';
  if (['request', 'pending'].includes(raw)) return 'loading';
  return raw;
}

function evidenceOf(item) {
  return item && typeof item.evidence === 'string' ? item.evidence.trim() : '';
}

export function validateVerification(input = {}) {
  const data = input && typeof input === 'object' ? input : {};
  const target = typeof data.target === 'string' ? data.target.trim() : '';
  const gaps = [];
  if (!target) gaps.push('缺少 target（被验证的界面/任务）');

  const mode = resolveMode(data.mode, target, data.context);
  const feedback = gaps;
  const viewports = Array.isArray(data.viewports) ? data.viewports : [];
  const states = Array.isArray(data.states) ? data.states : [];
  const checks =
    data.checks && typeof data.checks === 'object' && !Array.isArray(data.checks) ? data.checks : {};

  // --- Viewports: at least 3 distinct widths spanning desktop and compact ---
  const viewportWidths = new Set();
  if (viewports.length === 0) {
    feedback.push('缺少 viewports：至少提供 3 个不同宽度的真实浏览器走查证据');
  }
  viewports.forEach((item, index) => {
    const label = `viewports[${index}]`;
    if (!item || typeof item !== 'object') {
      feedback.push(`${label} 不是有效对象`);
      return;
    }
    const width = Number(item.width);
    const height = item.height === undefined ? null : Number(item.height);
    const status = normalizeStatus(item.status);
    const evidence = evidenceOf(item);
    if (!Number.isInteger(width) || width < 240) feedback.push(`${label}.width 须为 ≥240 的整数`);
    if (height !== null && (!Number.isInteger(height) || height < 240)) {
      feedback.push(`${label}.height 须为 ≥240 的整数`);
    }
    if (status !== 'pass' && status !== 'fail') {
      feedback.push(`${label}.status 须为 pass 或 fail（视口实测不可标 n/a）`);
    }
    if (evidence.length < 8) feedback.push(`${label}.evidence 至少 8 个字，写清看过的页面与结果`);
    if (Number.isInteger(width)) viewportWidths.add(width);
    if (status === 'fail') {
      feedback.push(`视口 ${width}x${height || '?'} 未通过：${evidence || '未写原因'}`);
    }
  });
  if (viewports.length > 0 && viewportWidths.size < 3) {
    feedback.push(`视口宽度只有 ${viewportWidths.size} 种，至少需要 3 个不同宽度`);
  }
  if (viewports.length > 0 && ![...viewportWidths].some((w) => w >= 1280)) {
    feedback.push('视口需包含一个 ≥1280 的桌面宽度');
  }
  if (viewports.length > 0 && ![...viewportWidths].some((w) => w <= 1024)) {
    feedback.push('视口需包含一个 ≤1024 的紧凑宽度（不能只测大屏）');
  }

  // --- States: loading / empty / error / success ---
  const stateMap = new Map();
  if (states.length === 0) {
    feedback.push('缺少 states：至少提交 loading / empty / error / success 的结果与证据');
  }
  states.forEach((item, index) => {
    const label = `states[${index}]`;
    if (!item || typeof item !== 'object') {
      feedback.push(`${label} 不是有效对象`);
      return;
    }
    const name = normalizeStateName(item.name);
    const status = normalizeStatus(item.status);
    const evidence = evidenceOf(item);
    if (!name) feedback.push(`${label}.name 不能为空`);
    if (!['pass', 'fail', 'n/a'].includes(status)) {
      feedback.push(`${label}.status 须为 pass / fail / n/a`);
    }
    if (evidence.length < 8) feedback.push(`${label}.evidence 至少 8 个字，写清实测结果或为何不适用`);
    if (name) {
      if (stateMap.has(name)) feedback.push(`状态「${name}」重复，保留一条即可`);
      stateMap.set(name, { status, evidence });
    }
    if (status === 'fail') feedback.push(`状态「${name || index}」未通过：${evidence || '未写原因'}`);
  });
  for (const required of REQUIRED_STATES) {
    const entry = stateMap.get(required);
    if (!entry) {
      feedback.push(`缺少「${required}」状态证据`);
    } else if (entry.status === 'n/a') {
      if (required === 'success') feedback.push('成功/正常态必须实测并通过，不能标 n/a');
      else if (entry.evidence.length < 8) feedback.push(`状态「${required}」标 n/a 须说明为何不适用`);
    } else if (entry.status === 'pass' && required === 'success') {
      // Required normal path verified.
    }
  }

  // --- Named proof obligations ---
  if (Object.keys(checks).length === 0) {
    feedback.push('缺少 checks：提交 8 项必填检查证据（不适用项写 n/a 与理由）；另可选 unsavedGuard / viewConsistency / motionQuality');
  }
  for (const key of REQUIRED_CHECK_KEYS) {
    const item = checks[key];
    if (!item || typeof item !== 'object') {
      feedback.push(`缺少检查项 checks.${key}`);
      continue;
    }
    const status = normalizeStatus(item.status);
    const evidence = evidenceOf(item);
    if (!['pass', 'fail', 'n/a'].includes(status)) {
      feedback.push(`checks.${key}.status 须为 pass / fail / n/a`);
    }
    if (evidence.length < 8) {
      feedback.push(`checks.${key}.evidence 至少 8 个字，写清已验证事实或为何不适用`);
    }
    if (status === 'fail') feedback.push(`检查项 ${key} 未通过：${evidence || '未写原因'}`);
    if (status === 'n/a' && ['primaryFlow', 'responsive'].includes(key)) {
      feedback.push(`checks.${key} 必须实测通过，不能标 n/a`);
    }
  }

  // Optional checks: omission is fine (keeps older callers valid), but any
  // submitted optional check follows the same evidence rules and a `fail`
  // still blocks.
  for (const item of OPTIONAL_PROOF_OBLIGATIONS) {
    const key = item.key;
    const entry = checks[key];
    if (entry === undefined) continue;
    if (!entry || typeof entry !== 'object') {
      feedback.push(`checks.${key} 不是有效对象（可选检查，提交时须为 {status, evidence}）`);
      continue;
    }
    const status = normalizeStatus(entry.status);
    const evidence = evidenceOf(entry);
    if (!['pass', 'fail', 'n/a'].includes(status)) {
      feedback.push(`checks.${key}.status 须为 pass / fail / n/a`);
    }
    if (evidence.length < 8) {
      feedback.push(`checks.${key}.evidence 至少 8 个字，写清已验证事实或为何不适用`);
    }
    if (status === 'fail') feedback.push(`检查项 ${key} 未通过：${evidence || '未写原因'}`);
  }

  const checkList = Object.values(checks).filter((c) => c && typeof c === 'object');
  const scan = (list) => {
    const counts = { pass: 0, fail: 0, na: 0 };
    for (const item of list) {
      const status = normalizeStatus(item.status);
      if (status === 'pass') counts.pass++;
      else if (status === 'fail') counts.fail++;
      else if (status === 'n/a') counts.na++;
    }
    return counts;
  };
  const stateCounts = scan(states);
  const checkCounts = scan(checkList);
  const viewportCounts = scan(viewports);
  const passed = gaps.length === 0;

  return {
    passed,
    mode,
    target,
    summary: {
      viewportWidths: viewportWidths.size,
      viewports: viewportCounts,
      states: stateCounts,
      checks: checkCounts,
    },
    gaps,
    note:
      '本门禁校验证据结构是否完整、结果是否全部通过；证据由调用方自报，工具无法验证其真实性。请保留真实浏览器截图、请求记录与测试日志供人工抽查。',
    next: passed
      ? `证据结构完整。用同一 mode="${mode}" 调用 fc_evaluate 取 rubric 并交未参与生成的独立评估者评分；人工仍需抽查截图与日志。`
      : '按 gaps 修复或补齐真实浏览器验证后，重新调用 fc_verify。',
  };
}
