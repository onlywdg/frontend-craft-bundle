// Execution-tier engine for Frontend Craft.
// `tier` (fast/standard/deep) is orthogonal to `mode` (create/refine):
// mode = what kind of work; tier = how deep the process goes.
// Pure data + resolution only: no network, no file I/O.

const FAST_CUES =
  /快速|简单|小改|微调|就改|顺手|赶时间|加急|快点|直接改|赶|快一点|fast|quick|simple|minor|tiny|small change|just tweak|asap|hurry/i;

const DEEP_CUES =
  /仔细|认真|完整|彻底|从零|全新|复杂|高要求|严格|仔细做|做扎实|deep|thorough|full|rigorous|complex|greenfield|from scratch|high.?stakes/i;

const TIERS = {
  fast: {
    label: '快速档',
    intent: '小改动、样式微调、明确的单一需求；用最小流程快速交付。',
    singleAgent: true,
    steps: [
      '信息取舍：调用 fc_tradeoff_gate 逐项标 keep/aggregate/collapse/drop 与理由（不可跳过——这是核心门禁）。',
      '直接实现：复用既有 tokens 与组件，逐块改，不另起风格。',
      '一次审计：写完后一次 fc_audit 扫全量源码，修复 error/warn。',
    ],
    skip: ['逐区块人工确认', '结构/交互大改的样例/Demo 确认（小改直接实现）', '真实浏览器多尺寸取证(fc_verify)', '独立评估 subagent(fc_evaluate)'],
    evaluation: 'off',
    verify: 'off',
    audit: 'once-at-end',
    tradeoff: 'required',
    stop: '审计通过后交付；品牌与文案由人工顺手确认。',
  },
  standard: {
    label: '标准档（默认）',
    intent: '常规界面开发或优化；保证质量但省掉独立 subagent 的开销。',
    singleAgent: true,
    steps: [
      '定 mode：create=从零创作 / refine=优化既有（沿用既有系统与真实数据契约）。',
      '信息取舍：fc_tradeoff_gate 逐项决策与理由，通过后才能写码。',
      '原型确认：结构/交互大改先出静态样例或可点击 Demo 给用户确认，再动真实代码（小改直接实现）。',
      '逐区块实现：一次一个，同层表面成组同步；每屏写完 fc_audit 修复 error/warn。',
      '真实浏览器取证：至少 3 个不同宽度、四态走查，fc_verify 提交证据。',
    ],
    skip: ['独立评估 subagent(fc_evaluate)——默认关闭，可在 deep 档或用户要求时启用'],
    evaluation: 'optional',
    verify: 'required',
    audit: 'per-block',
    tradeoff: 'required',
    stop: 'fc_verify 通过即交付；独立评估与人工终审按需。',
  },
  deep: {
    label: '深度档',
    intent: '复杂页面、从零设计、高要求场景；启用完整质量门禁含独立评估。',
    singleAgent: false,
    steps: [
      '定 mode 并取完整方法：fc_method(mode, context) 返回阶段、出口条件与证据义务。',
      '侦察与契约：读 AGENTS、既有已验收页面/组件、真实后端或数据契约，提取 tokens 与家族。',
      '信息取舍：fc_tradeoff_gate 逐项决策与理由。',
      '原型确认：结构/交互大改先出静态样例或可点击 Demo 给用户确认，再动真实代码（小改直接实现）。',
      '逐区块实现：复用既有家族成组改造；每屏 fc_audit。',
      '真实浏览器取证：多尺寸多态 + 弹窗，fc_verify 提交证据。',
      '独立评估：取 fc_evaluate rubric 交未参与生成的 subagent，低分修复后同评估者复审。',
    ],
    skip: [],
    evaluation: 'required',
    verify: 'required',
    audit: 'per-block',
    tradeoff: 'required',
    stop: 'fc_verify + 独立评估通过，人工终审品牌与文案。',
    parallel: '生成完成后，fc_audit 全量扫描与 fc_evaluate 独立评估可并行发起。',
  },
};

export function resolveTier(tier, ...hints) {
  const raw = String(tier || '').trim().toLowerCase();
  if (raw === 'fast' || raw === 'standard' || raw === 'deep') return raw;
  const text = hints.filter((item) => typeof item === 'string' && item.trim()).join(' ');
  // Explicit user wording wins; deep beats fast when both appear (caution first).
  if (DEEP_CUES.test(text)) return 'deep';
  if (FAST_CUES.test(text)) return 'fast';
  return 'standard';
}

export function getTierPlan(tier, mode = 'auto', context = '') {
  const resolved = resolveTier(tier, context);
  const plan = TIERS[resolved];
  return {
    found: true,
    tier: resolved,
    label: plan.label,
    intent: plan.intent,
    mode,
    singleAgent: plan.singleAgent,
    steps: plan.steps,
    skip: plan.skip,
    tools: {
      tradeoff: plan.tradeoff,
      audit: plan.audit,
      verify: plan.verify,
      evaluation: plan.evaluation,
    },
    parallel: plan.parallel || null,
    stop: plan.stop,
    next:
      resolved === 'fast'
        ? '直接按 3 步走；不要调用 fc_verify / fc_evaluate，除非用户随后要求。'
        : resolved === 'standard'
          ? '按步骤走；独立评估默认关闭，用户说"仔细做/完整评估"时再启用。'
          : '走完整流程；生成完成后并行发起 fc_audit 与独立 fc_evaluate。',
  };
}

export const TIER_NAMES = Object.keys(TIERS);
