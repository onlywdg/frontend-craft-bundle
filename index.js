// Frontend Craft — Host plugin entry.
// Registers six executable tools and one slash command. No network, no file writes.

import {
  runAudit,
  validateTradeoff,
  evaluationRubric,
  runEvaluation,
} from './audit.js';
import { getPreset } from './presets.js';
import { getMethod, validateVerification } from './method.js';

const textBlock = (text) => [{ type: 'text', text }];

const objectOutput = {
  schema: { type: 'object', additionalProperties: true },
  render(_args, value) {
    return textBlock(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  },
};

// ---- Tool 1: information tradeoff gate ------------------------------------
const tradeoffTool = {
  name: 'fc_tradeoff_gate',
  description:
    '信息取舍门禁。在创建或修改任何前端界面、写任何 UI 代码之前必须调用。' +
    '把该屏的所有候选信息项连同你的取舍决策（keep/aggregate/collapse/drop）与理由一起提交；' +
    '工具会机器校验是否构成真正的取舍：每项都要有理由、至少一项被聚合/折叠/删除、保留项不超过预算。' +
    '全部 keep（数据平铺）会被判定不通过。这是对抗"数据平铺无设计无取舍"的核心工具。',
  parameters: {
    type: 'object',
    properties: {
      screen: { type: 'string', description: '界面名称，例如"订单管理后台"' },
      task: { type: 'string', description: '用户来这里要完成的核心任务' },
      budget: {
        type: 'integer',
        description: '主区域最多保留多少个直接展示的信息项，默认 3',
        default: 3,
      },
      candidates: {
        type: 'array',
        description: '候选信息项清单，逐项给出取舍决策与理由',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: '信息项名称' },
            decision: {
              type: 'string',
              enum: ['keep', 'aggregate', 'collapse', 'drop'],
              description: 'keep=主区域直接展示；aggregate=聚合成指标/摘要；collapse=折叠进详情/二级；drop=删除不展示',
            },
            reason: { type: 'string', description: '为什么这样取舍，至少 6 个字' },
          },
          required: ['name', 'decision', 'reason'],
        },
      },
    },
    required: ['screen', 'task', 'candidates'],
  },
  async execute(args) {
    const result = validateTradeoff(args || {});
    return {
      passed: result.passed,
      screen: result.screen,
      task: result.task,
      budget: result.budget,
      keepCount: result.keepCount,
      reducedCount: result.reducedCount,
      total: result.total,
      issues: result.issues,
      next: result.next,
    };
  },
  output: objectOutput,
};

// ---- Tool 2: visual + interaction audit -----------------------------------
const auditTool = {
  name: 'fc_audit',
  description:
    '视觉与交互反 slop 审计。每写完一个界面区块/页面后调用，把源码文本传进来。' +
    '机器扫描紫渐变、浅色后台中的深色大块、过小字号、Inter、假遥测、表演文案、卡片套娃、emoji、提前禁用提交、' +
    '路由驱动的页签重挂载、失败态缺恢复、可分享状态未进 URL、缺空态等候选问题，' +
    '返回带行号与修复建议的结构化清单。静态启发式，只提示候选问题，需人工确认，不能替代真实浏览器走查。',
  parameters: {
    type: 'object',
    properties: {
      source: { type: 'string', description: '待审计的源码文本（HTML / CSS / JSX / TSX / Vue 等）' },
      focus: {
        type: 'string',
        enum: ['all', 'visual', 'interaction'],
        description: '审计范围：all=全部，visual=视觉，interaction=交互，默认 all',
        default: 'all',
      },
    },
    required: ['source'],
  },
  async execute(args) {
    const a = args || {};
    return runAudit(a.source, a.focus || 'all');
  },
  output: objectOutput,
};

// ---- Tool 3: design direction knowledge base ------------------------------
const presetsTool = {
  name: 'fc_presets',
  description:
    '设计方向知识库。在阶段 0 选择视觉方向时调用。按问题域取回一个可直接落地的设计方向：' +
    '字体、字号跨度、配色比例、布局、状态与动效的具体代码级参数。六个方向：' +
    'data=深色数据台/仪表盘，light=已有浅色设计系统的企业中台/台账/监控，tool=任务工具/待办/设置，editorial=文档/博客/内容站，' +
    'marketing=落地页/营销，industrial=开发者工具/技术产品。不要默认选第一个，要匹配问题域与项目已有设计系统。' +
    '这些是参考方向不是换肤模板；优化既有系统时先 fc_method("refine")，沿用项目 tokens 与组件，只补缺失参数。',
  parameters: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        enum: ['data', 'light', 'tool', 'editorial', 'marketing', 'industrial'],
        description: '问题域对应的设计方向',
      },
    },
    required: ['domain'],
  },
  async execute(args) {
    return getPreset((args || {}).domain);
  },
  output: objectOutput,
};

// ---- Tool 4: engagement method -------------------------------------------
const methodTool = {
  name: 'fc_method',
  description:
    '前端优化/创作方法。开始任务前调用，按模式取回阶段、关键动作、出口条件、证据义务与反模式。' +
    'create=从零创作新界面；refine=优化/重做既有界面或沿用已有设计系统（把既有系统当资产，不换肤、不逼视觉求异）。' +
    'mode 可传 auto，按 context/target 自动判断。后续 fc_verify 与 fc_evaluate 必须沿用同一 mode。',
  parameters: {
    type: 'object',
    properties: {
      mode: {
        type: 'string',
        enum: ['auto', 'create', 'refine'],
        description: 'auto=按 context/target 推断；create=新创作；refine=既有界面精修',
        default: 'auto',
      },
      context: {
        type: 'string',
        description: '任务背景，例如“优化已有浅色后台的报警查询页，沿用现有 Element Plus 系统”',
      },
    },
  },
  async execute(args) {
    const a = args || {};
    return getMethod(a.mode || 'auto', a.context || '');
  },
  output: objectOutput,
};

const checkEntrySchema = {
  type: 'object',
  description: '{status: "pass"|"fail"|"n/a", evidence: string}；n/a 也要写清为何不适用',
  properties: {
    status: { type: 'string', enum: ['pass', 'fail', 'n/a'] },
    evidence: { type: 'string', description: '实测事实或 n/a 理由，至少 8 字' },
  },
  required: ['status', 'evidence'],
};

const verificationChecksSchema = {
  type: 'object',
  description:
    '8 项检查证据。primaryFlow/responsive 必须 pass；其余不适用可写 n/a 并说明，任何 fail 都不会通过。',
  properties: {
    primaryFlow: { ...checkEntrySchema, description: '主任务闭环：真实浏览器完成核心任务并看到结果/下一步' },
    systemConsistency: { ...checkEntrySchema, description: '与既有设计系统/已验收页同族；同层表面成组同步' },
    responsive: { ...checkEntrySchema, description: '多尺寸不溢出/不裁切/不孤字，主操作可见，纵向可滚' },
    failureRecovery: { ...checkEntrySchema, description: '空≠失败，失败有原因+重试，旧值清除，不伪装 0' },
    asyncWrite: { ...checkEntrySchema, description: '异步写前对象已成功读取；未就绪禁写，保存内再守卫' },
    stateLocation: { ...checkEntrySchema, description: '仅可分享筛选/分页进 URL，局部页签用组件态，无重挂载重复请求' },
    dataSemantics: { ...checkEntrySchema, description: '标签/单位/计数/Mock 对齐真实后端或数据契约' },
    destructiveActions: { ...checkEntrySchema, description: '破坏操作有确认或撤销，后果明确' },
  },
};

// ---- Tool 5: real-browser verification gate -------------------------------
const verifyTool = {
  name: 'fc_verify',
  description:
    '真实浏览器验证门禁。完成界面并实际走查后调用，提交证据：至少 3 个不同宽度视口（含 ≥1280 与 ≤1024）、' +
    'loading/empty/error/success 四态（不适用可 n/a+理由，但 success 必须 pass）以及 8 项检查（primaryFlow/responsive 必须 pass，其余可 n/a+理由）。' +
    '机器校验证据结构是否完整、是否存在 fail/漏项；不能验证自报证据真实性，必须保留截图/请求记录/日志供人工抽查。',
  parameters: {
    type: 'object',
    properties: {
      target: { type: 'string', description: '被验证的界面/任务' },
      mode: {
        type: 'string',
        enum: ['auto', 'create', 'refine'],
        description: '与 fc_method / fc_evaluate 使用同一模式，默认 auto',
        default: 'auto',
      },
      context: { type: 'string', description: '用于 auto 判定模式的背景' },
      viewports: {
        type: 'array',
        description: '实际浏览器视口证据；至少 3 个不同宽度，宽视口 ≥1280、紧凑 ≤1024',
        items: {
          type: 'object',
          properties: {
            width: { type: 'integer', description: '视口宽度 px' },
            height: { type: 'integer', description: '视口高度 px，可选' },
            status: { type: 'string', enum: ['pass', 'fail'] },
            evidence: { type: 'string', description: '实测现象，如无横向溢出/按钮不换行，至少 8 字' },
          },
          required: ['width', 'status', 'evidence'],
        },
      },
      states: {
        type: 'array',
        description: '状态证据；必须覆盖 loading / empty / error / success',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'loading / empty / error / success；其它如 permission 可追加' },
            status: { type: 'string', enum: ['pass', 'fail', 'n/a'] },
            evidence: { type: 'string', description: '实测现象或 n/a 理由，至少 8 字' },
          },
          required: ['name', 'status', 'evidence'],
        },
      },
      checks: verificationChecksSchema,
    },
    required: ['target', 'viewports', 'states', 'checks'],
  },
  async execute(args) {
    return validateVerification(args || {});
  },
  output: objectOutput,
};

// ---- Tool 6: independent evaluator (generator/evaluator pattern) -----------
const evaluateTool = {
  name: 'fc_evaluate',
  description:
    '独立设计评估工具（双模式），基于 Anthropic generator/evaluator 模式。必须在界面生成完成后调用，' +
    '且必须由未参与生成的 Agent 在干净上下文中评估——生成者自评会可靠偏高，不能自己给自己打分。' +
    'mode=create 面向从零创作：重设计质量与原创性；mode=refine 面向优化既有界面/沿用既有设计系统：重设计质量、工艺与功能性，' +
    '原创性降为低权重并改看业务定制（沿用成熟系统不扣分）。' +
    '不传 scores 时为 rubric 模式：返回四维度评分标准与交给独立 subagent 的委派说明；' +
    '传 scores 时必须回传同一 mode 与 context，校验独立性、分数与证据完整性，按对应模式权重给出通过/需修改/不通过结论。' +
    '四个维度：设计质量、原创性、工艺、功能性，权重与判据随模式变化。',
  parameters: {
    type: 'object',
    properties: {
      target: { type: 'string', description: '被评估的界面 / 交付物描述' },
      context: { type: 'string', description: '任务背景与用户目标' },
      mode: {
        type: 'string',
        enum: ['auto', 'create', 'refine'],
        description: 'auto=按 context/target 推断；create=从零创作；refine=优化既有界面/沿用既有设计系统。评分时须与取 rubric 时一致',
        default: 'auto',
      },
      evaluator: {
        type: 'string',
        description: '评估者标识，例如 subagent:design-review；不能是生成者本人',
      },
      independent: {
        type: 'boolean',
        description: '评估者是否未参与生成；必须为 true',
      },
      scores: {
        type: 'object',
        description: '四维度评分；不传则返回 rubric 模式',
        properties: {
          design_quality: { type: 'object', description: '{score:1-5, evidence:string}' },
          originality: { type: 'object', description: '{score:1-5, evidence:string}' },
          craft: { type: 'object', description: '{score:1-5, evidence:string}' },
          functionality: { type: 'object', description: '{score:1-5, evidence:string}' },
        },
      },
    },
    required: ['target'],
  },
  async execute(args) {
    const a = args || {};
    const mode = a.mode || 'auto';
    if (!a.scores || typeof a.scores !== 'object') {
      return evaluationRubric(a.target, a.context || '', mode);
    }
    return runEvaluation({
      target: a.target,
      context: a.context || '',
      mode,
      evaluator: a.evaluator,
      independent: a.independent,
      scores: a.scores,
    });
  },
  output: objectOutput,
};

// ---- Slash command --------------------------------------------------------
const fcCommand = {
  name: 'fc',
  description: 'Frontend Craft：打印双模式前端工作流清单，供 Agent 按阶段执行',
  handler() {
    const refine = getMethod('refine');
    const guide = [
      '【Frontend Craft 工作流】',
      '先定模式：create=从零创作新界面；refine=优化/重做既有界面或沿用已有设计系统。调用 fc_method(mode, context) 取完整阶段、动作与出口条件；全流程沿用同一 mode。',
      '项目优先：读 AGENTS、既有已验收页面/组件、真实后端或数据契约。fc_presets 只提供参考参数（已有浅色业务后台优先 light，不把浅色系统硬套深色模板）；不要另起一套皮肤。',
      '硬门禁：写任何 UI 代码前调用 fc_tradeoff_gate，逐项说明 keep/aggregate/collapse/drop 与理由；通过后才能动手。',
      ...refine.steps.map(
        (step) => `${step.stage}：${step.goal} 出口：${step.exitCriteria}`
      ),
      '验证：每屏 fc_audit 修复 error/warn；在真实浏览器至少 3 个不同宽度（含 ≥1280 与 ≤1024）走 loading/empty/error/success，留存截图/请求记录，用 fc_verify(mode) 提交证据并清零 gaps。',
      '评审：用同一 mode 调 fc_evaluate 取 rubric，交未参与生成的独立 subagent 评分（禁止自评）；阻塞/low 分项修复后由同一评估者复审；品牌与文案人工终审。',
    ].join('\n');
    return { kind: 'success', text: guide };
  },
};

// ---- Compact always-on steering ------------------------------------------
// Short on purpose: mirrors Anthropic's finding that a compact, targeted
// prompt steers better than a long list of prohibitions.
const STEERING = [
  '[Frontend Craft] 当任务涉及创建/重做/审查/打磨任何前端界面（网站、落地页、仪表盘、后台、组件、表单、设置页、引导、空状态）时：',
  '1) 先定模式：create=从零创作；refine=优化/重做既有界面或沿用已有设计系统。调用 fc_method(mode, context) 取阶段、出口条件与证据义务，后续 fc_verify/fc_evaluate 沿用同一 mode。',
  '2) 先沿用再改造：读项目 AGENTS、既有已验收页面/组件与真实后端或数据契约；提取既有 tokens 与家族。fc_presets 只补参考（已有浅色业务后台优先 light，不把浅色系统硬套成深色模板）；同层表面成组改，不换肤、不只改被圈出的一张卡。',
  '3) 写任何 UI 代码前调用 fc_tradeoff_gate，逐项给 keep/aggregate/collapse/drop 与理由；拒绝数据平铺，预算不够先删重复说明/折叠明细，不先缩字号。',
  '4) 逐区块实现、一次一个；每屏写完调用 fc_audit 修复 error/warn（静态候选，需人工确认）。',
  '5) 交互不变量：仅可分享的筛选/分页进 URL；局部页签用组件状态，先确认路由不会整页重挂载；异步写前当前对象已成功读取，加载/失败/切换时禁写并清旧值、给原因与重试；空态≠失败态，失败不伪装 0；破坏操作有确认或撤销。',
  '6) 真实浏览器多尺寸/多态走查（至少 3 个不同宽度、含紧凑端与弹窗），核对标签/单位/Mock 与真实来源口径一致；用 fc_verify 提交视口、四态与检查证据，工具不替代人工抽查截图/日志。',
  '7) 用同一 mode 调 fc_evaluate 取 rubric 并交未参与生成的独立 subagent 评分，生成者不得自评；低分项修复后由同一评估者复审；品牌与文案人工终审。',
  '纯后端任务不触发以上流程。',
].join('\n');

export const inject = ['tools'];

export function apply(ctx) {
  ctx.effect(() => {
    const off = [
      ctx.tools.register(tradeoffTool),
      ctx.tools.register(auditTool),
      ctx.tools.register(presetsTool),
      ctx.tools.register(methodTool),
      ctx.tools.register(verifyTool),
      ctx.tools.register(evaluateTool),
    ];

    const commands = ctx.get('commands');
    if (commands) off.push(commands.register(fcCommand));

    const systemPrompt = ctx.get('systemPrompt');
    if (systemPrompt) {
      try {
        off.push(
          systemPrompt.section({
            name: 'frontend-craft-steering',
            order: 50,
            text: STEERING,
          })
        );
      } catch {
        // Section placement is advisory; activation must not fail because of it.
      }
    }

    return () => off.forEach((fn) => fn && fn());
  });
}
