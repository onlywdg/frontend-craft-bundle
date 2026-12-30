// Frontend Craft — Host plugin entry.
// Registers seven executable tools and one slash command. No network, no file writes.

import {
  runAudit,
  validateTradeoff,
  evaluationRubric,
  runEvaluation,
} from './audit.js';
import { getPreset } from './presets.js';
import { getMethod, validateVerification } from './method.js';
import { getTierPlan, resolveTier, TIER_NAMES } from './tier.js';

const textBlock = (text) => [{ type: 'text', text }];

const objectOutput = {
  schema: { type: 'object', additionalProperties: true },
  render(_args, value) {
    return textBlock(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  },
};

// Heavy tools are deferred so their schemas stay out of context until needed.
const DEFER = { deferLoading: true };

// ---- Tool 0: unified plan (fast path entry + merged startup context) -------
const planTool = {
  name: 'fc_plan',
  description:
    '前端任务统一起手式。一次调用即返回：执行档位(fast/standard/deep)、该档位的精简步骤、跳过项、' +
    '以及按 mode 取回的方法要点——把原本需要 fc_method + 多步判断合并成一次调用。' +
    '写任何 UI 代码前先调用本工具；日常小改动用 fast,常规用 standard,复杂/从零用 deep。' +
    'tier 可传 auto,按 context 中的"快速/小改/仔细/从零"等措辞推断。',
  parameters: {
    type: 'object',
    properties: {
      tier: {
        type: 'string',
        enum: ['auto', 'fast', 'standard', 'deep'],
        description: '执行档位:fast=快速小改,standard=常规(默认),deep=完整含独立评估；auto=按措辞推断',
        default: 'auto',
      },
      mode: {
        type: 'string',
        enum: ['auto', 'create', 'refine'],
        description: 'create=从零创作,refine=优化既有；auto=按 context 推断',
        default: 'auto',
      },
      context: { type: 'string', description: '任务背景,例如"快速改一下这个按钮颜色"或"从零做一版发布会落地页"' },
    },
  },
  async execute(args) {
    const a = args || {};
    const tierPlan = getTierPlan(a.tier || 'auto', a.mode || 'auto', a.context || '');
    // Merge in only the method essentials for standard/deep (fast skips full method).
    let method = null;
    if (tierPlan.tier !== 'fast') {
      const m = getMethod(a.mode || 'auto', a.context || '');
      method = { mode: m.mode, title: m.title, premise: m.premise, steps: m.steps.map((s) => s.stage) };
    }
    return { ...tierPlan, method, availableTiers: TIER_NAMES };
  },
  output: objectOutput,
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
    '路由驱动的页签重挂载、失败态缺恢复、可分享状态未进 URL、缺空态、内部实现泄漏（字段名/接口路径/调试数据/推理过程与工具调用轨迹进 UI）、位移动效缺 reduced-motion 降级等候选问题，' +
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
  ...DEFER,
  description:
    '前端优化/创作方法。开始任务前调用，按模式取回阶段、关键动作、出口条件、证据义务与反模式。' +
    'create=从零创作新界面；refine=优化/重做既有界面或沿用已有设计系统（把既有系统当资产，不换肤、不逼视觉求异）。' +
    'mode 可传 auto，按 context/target 自动判断。后续 fc_verify 与 fc_evaluate 必须沿用同一 mode。' +
    '同时返回 interactionPatterns：来自真实迭代的 8 张交互模式卡片（内联推挤轨、紧凑展开行、折叠 chrome、轻默认按需重型预览、直接编辑、未保存保护、同源多视图、弹簧动效）。',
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
    '8 项必填检查证据 + 3 项可选补充检查（unsavedGuard / viewConsistency / motionQuality）。primaryFlow/responsive 必须 pass；必填项不适用可写 n/a 并说明，任何 fail 都不会通过。',
  properties: {
    primaryFlow: { ...checkEntrySchema, description: '主任务闭环：真实浏览器完成核心任务并看到结果/下一步' },
    systemConsistency: { ...checkEntrySchema, description: '与既有设计系统/已验收页同族；同层表面成组同步' },
    responsive: { ...checkEntrySchema, description: '多尺寸不溢出/不裁切/不孤字，主内容完整可见，主操作可见，纵向可滚' },
    failureRecovery: { ...checkEntrySchema, description: '空≠失败，失败有原因+重试，旧值清除，不伪装 0' },
    asyncWrite: { ...checkEntrySchema, description: '异步写前对象已成功读取；未就绪禁写，保存内再守卫' },
    stateLocation: { ...checkEntrySchema, description: '仅可分享筛选/分页进 URL，局部页签用组件态，无重挂载重复请求' },
    dataSemantics: { ...checkEntrySchema, description: '标签/单位/计数/Mock 对齐真实后端；文案为业务语言，无字段名/接口路径/调试数据/思考标注' },
    destructiveActions: { ...checkEntrySchema, description: '破坏操作有确认或撤销，后果明确' },
    unsavedGuard: { ...checkEntrySchema, description: '（可选）未保存保护闭环：所有会离开/重载编辑器的入口有确认；保存后重挂载清 dirty' },
    viewConsistency: { ...checkEntrySchema, description: '（可选）同源多视图：编辑/预览/导出同源；派生标题/编号不写回存储；双写快照有同步或失效规则' },
    motionQuality: { ...checkEntrySchema, description: '（可选）动效质量：可中断、无闪烁、过冲克制、仅显式控件触发、reduced-motion 到位' },
  },
};

// ---- Tool 5: real-browser verification gate -------------------------------
const verifyTool = {
  name: 'fc_verify',
  ...DEFER,
  description:
    '真实浏览器验证门禁。完成界面并实际走查后调用，提交证据：至少 3 个不同宽度视口（含 ≥1280 与 ≤1024）、' +
    'loading/empty/error/success 四态（不适用可 n/a+理由，但 success 必须 pass）以及 8 项检查（primaryFlow/responsive 必须 pass，其余可 n/a+理由）。' +
    '可选补交 unsavedGuard / viewConsistency / motionQuality（编辑、多视图、自定义动效界面）。' +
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
  ...DEFER,
  description:
    '独立设计评估工具（双模式），基于 Anthropic generator/evaluator 模式。按需启用：仅在 deep 档或用户明确要求时调用，' +
    'fast/standard 档默认跳过以节省时间与上下文开销。' +
    '界面生成完成后调用，' +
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
  description: 'Frontend Craft：打印三档工作流清单',
  handler() {
    const lines = ['【Frontend Craft 三档工作流】', '先调 fc_plan(tier, mode, context) 定档位与精简步骤。'];
    for (const t of TIER_NAMES) {
      const p = getTierPlan(t);
      lines.push(`${t}（${p.label}）：${p.steps.length} 步 | 独立评估=${p.tools.evaluation} | 验证=${p.tools.verify} | ${p.intent}`);
    }
    lines.push('默认 standard；fast=快速小改，deep=完整含独立评估。写码前必过 fc_tradeoff_gate。');
    return { kind: 'success', text: lines.join('\n') };
  },
};

// ---- Compact always-on steering ------------------------------------------
// Progressive disclosure: only the trigger + entry point stay resident.
// Full workflow is loaded on demand via fc_plan (mirrors Anthropic/MCP
// guidance that a small, stable prefix keeps prompt cache warm and context lean).
const STEERING = [
  '[Frontend Craft] 前端任务（创建/重做/审查/打磨界面、组件、表单、设置页、空状态等）时：先调 fc_plan(tier, mode, context) 定档位与精简步骤。',
  'tier: fast=快速小改(仅取舍门禁+一次审计),standard=常规(+真实浏览器验证，默认),deep=完整(+独立评估)。',
  '写 UI 代码前必过 fc_tradeoff_gate；沿用既有设计系统与 tokens，不换肤。文案只说用户语言，字段/接口/调试/思考标注不进页面。结构/交互大改先样例或可点击 Demo 确认；布局先量测，向重复 chrome 要空间，不缩字号不删功能。纯后端任务不触发。',
].join('\n');

export const inject = ['tools'];

export function apply(ctx) {
  ctx.effect(() => {
    const off = [
      ctx.tools.register(planTool),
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
