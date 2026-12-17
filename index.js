// Frontend Craft — Host plugin entry.
// Registers three executable tools and one slash command. No network, no file writes.

import {
  runAudit,
  validateTradeoff,
  evaluationRubric,
  runEvaluation,
  EVAL_RUBRIC,
} from './audit.js';
import { getPreset } from './presets.js';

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
    '机器扫描紫渐变、Inter、假遥测、表演文案、卡片套娃、emoji、提前禁用提交、状态未进 URL、缺空态等候选问题，' +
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
    '字体、字号跨度、配色比例、布局、动效的具体代码级参数。五个方向：' +
    'data=数据台/仪表盘/后台，tool=任务工具/待办/设置，editorial=文档/博客/内容站，' +
    'marketing=落地页/营销，industrial=开发者工具/技术产品。不要默认选第一个，要匹配问题域。',
  parameters: {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        enum: ['data', 'tool', 'editorial', 'marketing', 'industrial'],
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

// ---- Tool 4: independent evaluator (generator/evaluator pattern) -----------
const evaluateTool = {
  name: 'fc_evaluate',
  description:
    '独立设计评估工具，基于 Anthropic generator/evaluator 模式。必须在界面生成完成后调用，' +
    '且必须由未参与生成的 Agent 在干净上下文中评估——生成者自评会可靠偏高，不能自己给自己打分。' +
    '不传 scores 时为 rubric 模式：返回四维度评分标准与交给独立 subagent 的委派说明；' +
    '传 scores 时为 score 模式：校验独立性、分数与证据完整性，按加权规则给出通过/需修改/不通过结论。' +
    '四个维度：设计质量(高权重)、原创性(高权重)、工艺、功能性。',
  parameters: {
    type: 'object',
    properties: {
      target: { type: 'string', description: '被评估的界面 / 交付物描述' },
      context: { type: 'string', description: '任务背景与用户目标' },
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
    if (!a.scores || typeof a.scores !== 'object') {
      return evaluationRubric(a.target, a.context || '');
    }
    return runEvaluation({
      target: a.target,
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
  description: 'Frontend Craft：打印前端工作流清单，供 Agent 按阶段执行',
  handler(invocation) {
    const guide = [
      '【Frontend Craft 工作流】',
      '阶段 0：先扫描项目已有设计系统；列出 3–5 个核心任务的点击路径与点击预算；' +
        '按问题域调用 fc_presets 选一个设计方向；明确硬约束（一个 H1、≤6 区块、≤2 字体、单强调色、主 CTA 首屏可见）。',
      '门禁：写任何 UI 代码前调用 fc_tradeoff_gate，逐项给出取舍决策与理由，通过后才能动手。',
      '阶段 1：逐区块生成，一次一个，等确认；四态（空/加载/错误/成功）齐全。',
      '阶段 2/3：每屏写完调用 fc_audit 扫视觉与交互候选问题，修复 error/warn。',
      '阶段 4：用 fc_evaluate 取 rubric，交给未参与生成的独立 subagent 按四维度打分后回传结论（禁止生成者自评）；',
      '       再在真实浏览器按交付尺寸走完整任务流，数点击数与预算对比，人工终审。',
    ].join('\n');
    return { kind: 'success', text: guide };
  },
};

// ---- Compact always-on steering ------------------------------------------
// Short on purpose: mirrors Anthropic's finding that a compact, targeted
// prompt steers better than a long list of prohibitions.
const STEERING = [
  '[Frontend Craft] 当任务涉及创建/重做/审查/打磨任何前端界面（网站、落地页、仪表盘、后台、组件、表单、设置页、引导、空状态）时：',
  '1) 写任何 UI 代码前先调用 fc_tradeoff_gate 做信息取舍门禁——拒绝把数据字段原样铺出；',
  '2) 调用 fc_presets 按问题域选一个设计方向并完整落地（字体/字号跨度/配色比例/布局/动效）；',
  '3) 先扫描并沿用项目已有设计系统与组件，不重造；',
  '4) 逐区块生成，一次一个；每屏写完调用 fc_audit，修复 error/warn；',
  '5) 交互遵循：状态进 URL、乐观更新、错误给出路、破坏性操作确认或 Undo、每屏有恢复路径；',
  '6) 验收用 fc_evaluate 取 rubric 并交给独立 subagent 打分，生成者不得自评；品牌与文案由人工终审。',
  '纯后端任务不触发以上流程。',
].join('\n');

export const inject = ['tools'];

export function apply(ctx) {
  ctx.effect(() => {
    const off = [
      ctx.tools.register(tradeoffTool),
      ctx.tools.register(auditTool),
      ctx.tools.register(presetsTool),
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
