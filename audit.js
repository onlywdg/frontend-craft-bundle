// Pure, dependency-free static audit engine for Frontend Craft.
// All static checks are heuristic: they flag candidate patterns for human
// confirmation, never claim a violation with certainty.

import { resolveMode } from './method.js';

const VISUAL_RULES = [
  {
    id: 'heavy-dark-gradient',
    severity: 'warn',
    message: '浅色界面中出现大面积深色渐变块（深海军蓝 / 近黑）',
    fix: '先确认它是否服务真实深色媒介（视频、终端）；浅色后台应提亮为浅蓝渐变或浅色底+深字，深色只留给真实画面。',
    evaluate(source) {
      const hits = [];
      for (const [i, line] of String(source).split(/\r?\n/).entries()) {
        const gradients = line.match(/(?:linear|radial)-gradient\([^;\n]*/gi) || [];
        for (const gradient of gradients) {
          const colors = gradient.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
          const dark = colors.some((hex) => relativeLuminance(hex) < 0.06);
          if (dark) {
            hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
            break;
          }
        }
        if (hits.length >= 2) break;
      }
      return hits;
    },
  },
  {
    id: 'tiny-type',
    severity: 'info',
    pattern: /font-size\s*:\s*(?:[0-9]|10(?:\.\d+)?)px|text-\[(?:[0-9]|10(?:\.\d+)?)px\]/i,
    message: '存在 10.5px 及以下的极小字号',
    fix: '单个状态胶囊可例外；正文/关键元信息保持 ≥11.5–12px，通过删重复说明和压缩留白腾空间，不要把辅助字越缩越小。',
  },
  {
    id: 'purple-gradient',
    severity: 'error',
    pattern: /#(6366f1|8b5cf6|7c3aed|a855f7|818cf8)|linear-gradient\([^)]*(purple|violet|indigo|#6366f1|#8b5cf6)/i,
    message: '紫 / 靛蓝渐变——统计均值里最典型的一种',
    fix: '换成高对比中性色 + 单一品牌强调色；能用纯色就别用渐变',
  },
  {
    id: 'diagonal-135',
    severity: 'warn',
    pattern: /135deg/,
    message: '135° 对角渐变',
    fix: '避免对角渐变与背景光斑；改用纯色或水平/垂直分层',
  },
  {
    id: 'aurora-blur',
    severity: 'warn',
    pattern: /backdrop-filter|filter:\s*blur\([2-9]|[a-z]+(purple|violet).*radial-gradient/i,
    message: '氛围光斑 / 大面积模糊',
    fix: '删除无信息作用的模糊与光斑；动效必须服务于状态或层级',
  },
  {
    id: 'generic-font',
    severity: 'error',
    pattern: /\b(Inter|Roboto|Open\s?Sans|Lato|Arial|system-ui)\b/i,
    message: '通用字体，缺乏问题域性格',
    fix: '按问题域选字体；字重跨度 400↔800，字号跨度 ≥ 3×',
  },
  {
    id: 'emoji-decor',
    severity: 'warn',
    pattern: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
    message: 'UI 中出现 emoji 装饰',
    fix: '控件与标题禁用 emoji；统一用 Lucide / Phosphor / Heroicons 单色线性图标',
  },
  {
    id: 'fake-telemetry',
    severity: 'warn',
    pattern: /\b(ACTIVE|VERIFIED|LIVE|SYSTEM\s+READY|SYNCED)\b/,
    message: '常态状态徽章 / 假遥测',
    fix: '徽章只用于异常或动态态（断连、报错、同步中）；常态不显示',
  },
  {
    id: 'performative-copy',
    severity: 'error',
    pattern: /\b(supercharge|unleash|elevate|streamline|empower|revolutionize|seamless|cutting-edge|game-chang\w*|next-generation)\b/i,
    message: '表演型营销文案',
    fix: '改成直接、朴素、功能性的名词和动词，例如"分配 Bug、跟踪进度、发布更新"',
  },
  {
    id: 'card-inception',
    severity: 'warn',
    pattern: /rounded-(xl|2xl)[^;\n]*border[^;\n]*shadow-sm|border[^;\n]*rounded-(xl|2xl)[^;\n]*shadow/i,
    message: '统一描边 + 圆角 + 阴影的卡片（卡片套娃高风险）',
    fix: '用留白、分隔线、字号层级替代边框容器，禁止 12 卡网格',
  },
  {
    id: 'context-leak',
    severity: 'error',
    pattern: /\b(100%\s+client-side|built\s+with|powered\s+by|no\s+mocks?|processed\s+locally)\b/i,
    message: '技术栈 / 架构 / 实现细节泄漏到用户文案',
    fix: '删除所有面向用户的技术栈、架构、prompt 痕迹。',
  },
  {
    id: 'internal-leak',
    severity: 'error',
    message: '内部实现泄漏到用户文案：接口字段名 / 请求参数、调试数据、推理过程 / 工具调用轨迹或业务思考标注被渲染到界面',
    fix:
      '面向用户只呈现业务语言：把 userId / create_time 等字段映射成"用户 ID""创建时间"，不展示 /api 路径与 JSON 原文；' +
      'TODO / 待对接 / 模拟数据 / 这里需要… 等开发标注只留在代码注释或文档，不进 UI；调试信息不渲染给用户。' +
      '推理过程、工具调用入参出参、调用状态与"AI 改了什么"只留在日志/调试面板；工具调用轮的旁白不要留在正文，流式与定稿保持一致。',
    evaluate(source) {
      const text = String(source);
      const lines = text.split(/\r?\n/);
      const hits = [];
      // 业务思考标注 / 开发备注 / 推理与工具轨迹泄漏到界面文案
      const annotation = /TODO|FIXME|HACK|XXX|待对接|待补充|待替换|模拟数据|假数据|临时数据|占位符|先写死|写死|演示用|测试数据|接口返回|后端返回|请求参数|响应参数|这里(?:需要|应该|要|先)|注[：:][^\n]*(?:接口|后端|字段|mock)|推理过程|思考过程|思维链|chain[- ]of[- ]thought|工具调用轨迹|工具调用记录|工具调用日志|调用轨迹|AI\s*变更说明|模型推理|正在调用工具|工具执行结果|内部思考|<think>|<\/think>/i;
      // 后端字段名直接当作可见 label / title / placeholder
      const fieldAsLabel = /(?:label|title|placeholder|aria-label)\s*=\s*["'`](?:[a-z]+[A-Z]\w*|[a-z]+_[a-z_]+)["'`]/;
      // 中文文案里紧跟原始字段名
      const fieldInline = /[\u4e00-\u9fa5][：:]\s*[a-z]+_[a-z_]+/;
      // 调试数据直接渲染
      const rawDump = /JSON\.stringify\s*\(|\{\{\s*\w+\s*\}\}/;
      // 接口路径 / 地址作为可见文案
      const apiVisible = /(?:接口|地址|请求|api)\s*(?:地址|路径|path|url)?\s*[：:][^\n]*["'`]?\s*\/?(?:api|v\d)\//i;
      for (let i = 0; i < lines.length && hits.length < 2; i++) {
        const line = lines[i];
        if (annotation.test(line) || fieldAsLabel.test(line) || fieldInline.test(line) || rawDump.test(line) || apiVisible.test(line)) {
          hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
        }
      }
      return hits;
    },
  },
  {
    id: 'eyebrow',
    severity: 'info',
    pattern: /\b(eyebrow|tracking-widest|uppercase[^;\n]*tracking-)/i,
    message: '可能的等宽小标签（eyebrow）',
    fix: '标题本身能说清就删掉；只在真实终端输出或编号场景使用',
  },
  {
    id: 'default-2026-cream-serif',
    severity: 'warn',
    pattern: /#(F4F1EA|faf8f4|FBF9F5)|Fraunces|Cormorant|陶土|terracotta|#D97757/i,
    message: '2026 新默认值：暖奶油底 + 高反差衬线 + 陶土色',
    fix: '这是躲紫渐变后最容易滑入的新聚类；按真实媒介与问题域另选方向，而非套用另一套模板',
  },
  {
    id: 'default-2026-near-black',
    severity: 'warn',
    pattern: /#(0B0B0B|111111|111)\b|近黑|acid.green|荧光绿|朱红/i,
    message: '2026 新默认值：近黑底 + 单一亮色点缀',
    fix: '同样是新的统计均值；确认它匹配问题域，否则换一个方向',
  },
  {
    id: 'default-2026-newspaper',
    severity: 'info',
    pattern: /newspaper|报纸|columns:\s*[23]|column-count|细线分栏/i,
    message: '2026 新默认值：报纸式细线分栏',
    fix: '若非内容阅读场景，避免把它当作通用版式默认值',
  },
  {
    id: 'template-ornament',
    severity: 'info',
    pattern: /[A-Z][A-Za-z]*\s*·\s*[A-Z][A-Za-z]*|[A-Z]{2,}\s*[—–]\s*[A-Za-z]|→\s*<\/|\bWORD\s*—/i,
    message: '模板装饰：中点分隔 / 大写标签 / 箭头后缀',
    fix: '删除" A · B · C "、"WORD — 片段"、链接后的 → 等顺手装饰',
  },
  {
    id: 'reduced-motion-missing',
    severity: 'info',
    message: '存在位移动效 / 弹簧动画，但同一段源码未见 prefers-reduced-motion 降级',
    fix:
      '用 @media (prefers-reduced-motion: reduce) 取消位移动画或直接到位；JS 弹簧 / rAF 读取 matchMedia 后跳过错冲。' +
      '降级只是关动效，不隐藏控件、不砍功能。',
    evaluate(source) {
      const text = String(source);
      if (/prefers-reduced-motion/i.test(text)) return [];
      const motionLine = /@keyframes|requestAnimationFrame\s*\(|\bSpring\s*\(|new\s+\w*Spring\b|(?:transition|animation)[^{;\n]*:[^;\n]*(?:transform|width|height|left|right|margin|scale|translate)/i;
      const hits = [];
      for (const [i, line] of text.split(/\r?\n/).entries()) {
        if (motionLine.test(line)) {
          hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
          if (hits.length >= 2) break;
        }
      }
      return hits;
    },
  },
];

const INTERACTION_RULES = [
  {
    id: 'route-tab-remount',
    severity: 'warn',
    message: '页签切换看起来依赖路由 query，可能触发整页重挂载与重复请求',
    fix: '先确认 router-view 是否以 route.fullPath 为 key。若是，工作区页签改用组件内 ref，只切换本地状态；只有筛选/分页等需要分享的状态才进 URL。',
    evaluate(source) {
      const text = String(source);
      const usesTabQuery = /\broute\.query\.tab\b|\bquery\.tab\b|searchParams\.set\(\s*['"]tab['"]/i.test(text);
      const touchesRoute = /\brouter\.(replace|push)\s*\(|\bhistory\.(pushState|replaceState)\s*\(/i.test(text);
      if (!usesTabQuery || !touchesRoute) return [];
      const hits = [];
      for (const [i, line] of text.split(/\r?\n/).entries()) {
        if (/route\.query\.tab|query\.tab|router\.(replace|push)|history\.(pushState|replaceState)/i.test(line)) {
          hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
        }
        if (hits.length >= 2) break;
      }
      return hits;
    },
  },
  {
    id: 'disabled-submit',
    severity: 'warn',
    pattern: /disabled\s*=\s*\{[^}]*(length|!\w+|isValid|valid)/i,
    message: '提交按钮被提前禁用',
    fix: '表单校验不要提前禁用提交；仅在加载中、当前对象未成功读取或无权限等真实约束下禁用写操作，并同时给出原因/重试路径。',
  },
  {
    id: 'alert-error',
    severity: 'warn',
    pattern: /\balert\s*\(/,
    message: '用 alert 报错',
    fix: '错误信息给出路（原因 + 下一步动作）；内联提示优先，tooltip 是最后手段',
  },
  {
    id: 'paste-block',
    severity: 'error',
    pattern: /(onPaste|paste[^;\n]*preventDefault|preventDefault\(\)[^;\n]*paste)/i,
    message: '拦截用户输入 / 粘贴',
    fix: '不拦截粘贴、不拦截用户输入；只给验证反馈',
  },
  {
    id: 'failure-recovery-missing',
    severity: 'info',
    pattern: /\bcatch\s*(?:\([^)]*\))?\s*\{|\.catch\s*\(/,
    absence: /重试|重新读取|重新查询|恢复|retry|retryable|ElMessage\.error|ElMessage\.warning|error\s*[:=]/i,
    message: '存在异步失败捕获，但未见错误提示或恢复动作',
    fix: '失败要有原因和下一步（重试/重置/返回）；写配置前先成功读取当前对象，读取失败要清旧值并用中性占位，不要伪装成 0 条空态。',
  },
  {
    id: 'url-state-missing',
    severity: 'info',
    pattern: /\b(filter|pageNo|page|keyword|筛选|分页|展开)\b/i,
    absence: /\b(URLSearchParams|searchParams|useSearchParams|history\.|router\.|\?\w+=)/,
    message: '存在筛选 / 分页 / 展开等可分享状态，但未见进 URL 的迹象',
    fix: '仅把筛选、分页、展开等需要分享/刷新恢复的状态放 URL；先确认路由变化不会重挂载整页。局部工作区页签保留本地状态，不要强塞 URL。',
  },
  {
    id: 'no-empty-state',
    severity: 'info',
    pattern: /\b(\.map\(|v-for|table|list|列表|表格)\b/i,
    absence: /\b(empty|isEmpty|空态|暂无|no\s+data|nothing\s+here|没有数据)\b/i,
    message: '存在列表 / 表格，但未见空态处理',
    fix: '空态、稀疏态、密集态、错误态都要设计，不能只画理想态',
  },
];

function collectEvidence(source, rule) {
  const lines = String(source).split(/\r?\n/);
  const hits = [];
  const matcher = rule.pattern;
  const absence = rule.absence;
  for (let i = 0; i < lines.length && hits.length < 2; i++) {
    const line = lines[i];
    matcher.lastIndex = 0;
    if (matcher.test(line)) {
      if (!absence || !absence.test(source)) {
        hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
      }
    }
  }
  return hits;
}

function relativeLuminance(input) {
  let hex = String(input || '').replace('#', '');
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  if (hex.length === 8) hex = hex.slice(0, 6);
  if (hex.length !== 6 || /[^0-9a-f]/i.test(hex)) return 1;
  const rgb = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function evidenceFor(source, rule) {
  if (typeof rule.evaluate === 'function') return rule.evaluate(source) || [];
  return collectEvidence(source, rule);
}

export function runAudit(source, focus = 'all') {
  const text = typeof source === 'string' ? source : '';
  const groups = [];
  if (focus === 'all' || focus === 'visual') groups.push(...VISUAL_RULES);
  if (focus === 'all' || focus === 'interaction') groups.push(...INTERACTION_RULES);

  const findings = [];
  for (const rule of groups) {
    const evidence = evidenceFor(text, rule);
    if (evidence.length) {
      findings.push({
        severity: rule.severity,
        rule: rule.id,
        message: rule.message,
        fix: rule.fix,
        evidence,
      });
    }
  }

  const count = (s) => findings.filter((f) => f.severity === s).length;
  const errors = count('error');
  const warnings = count('warn');
  const infos = count('info');

  return {
    focus,
    scannedChars: text.length,
    summary: {
      errors,
      warnings,
      infos,
      passed: errors === 0 && warnings === 0,
    },
    findings: findings.slice(0, 40),
    truncated: findings.length > 40,
    note: '静态启发式检测，仅提示候选问题，需人工确认；不能替代真实浏览器走查。',
  };
}

export function validateTradeoff({ screen, task, budget, candidates }) {
  const issues = [];
  const maxKeep = Number.isInteger(budget) && budget > 0 ? budget : 3;
  const list = Array.isArray(candidates) ? candidates : [];

  if (!screen || typeof screen !== 'string' || !screen.trim()) {
    issues.push('缺少 screen（界面名称）');
  }
  if (!task || typeof task !== 'string' || !task.trim()) {
    issues.push('缺少 task（用户来这里要完成的任务）');
  }
  if (list.length < 3) {
    issues.push('候选信息项少于 3 个，尚未构成取舍');
  }

  let keepCount = 0;
  let reducedCount = 0;
  list.forEach((c, i) => {
    const label = c && c.name ? c.name : `第 ${i + 1} 项`;
    if (!c || typeof c.name !== 'string' || !c.name.trim()) {
      issues.push(`候选 ${i + 1} 缺少 name`);
    }
    const decision = c && c.decision;
    if (!['keep', 'aggregate', 'collapse', 'drop'].includes(decision)) {
      issues.push(`"${label}" 的决策无效（须为 keep / aggregate / collapse / drop）`);
    }
    if (!c || typeof c.reason !== 'string' || c.reason.trim().length < 6) {
      issues.push(`"${label}" 缺少理由（至少 6 个字，说明为何保留或取舍）`);
    }
    if (decision === 'keep') keepCount++;
    else reducedCount++;
  });

  if (keepCount > maxKeep) {
    issues.push(`保留项 ${keepCount} 个，超过预算 ${maxKeep} 个——这是数据平铺，不是取舍`);
  }
  if (reducedCount === 0 && list.length > 0) {
    issues.push('没有任何聚合 / 折叠 / 删除项，等于把数据原样铺出，门禁不通过');
  }

  return {
    passed: issues.length === 0,
    screen: screen || '',
    task: task || '',
    budget: maxKeep,
    keepCount,
    reducedCount,
    total: list.length,
    issues,
    next: issues.length
      ? '补齐上述条目后重新调用本工具，通过后才允许开始写 UI 代码。'
      : '门禁通过。按选定的设计方向逐区块生成，每屏写完调用 fc_audit。',
  };
}

// ---- Independent evaluator rubric (Anthropic generator/evaluator pattern) ----
// The rubric is mode-aware. Greenfield work rewards a distinct design identity;
// refining an accepted system rewards inheritance, craft and operational
// correctness instead of forcing visual novelty.

const EVAL_SCALE = '每项 1–5 分，并为每个分数附具体证据（至少 10 字）';

export const EVAL_RUBRICS = {
  create: {
    key: 'create',
    label: '创作模式：从零生成新界面',
    dimensions: [
      {
        key: 'design_quality',
        label: '设计质量',
        weight: 3,
        high: true,
        anchor:
          '整体是否协调统一、像一个完整作品而非零件拼凑；是否有清晰设计主张与适配问题域的 identity，主任务一眼可理解',
      },
      {
        key: 'originality',
        label: '原创性',
        weight: 3,
        high: true,
        anchor:
          '是否有定制化的设计决策，还是模板 / 库默认 / AI slop 的堆砌；原创不等于装饰堆叠',
      },
      {
        key: 'craft',
        label: '工艺',
        weight: 1,
        high: false,
        anchor:
          '排版层级、间距一致性、色彩和谐；真实字号与对比度可读，控件/弹窗/表格在目标视口不裁切，主题变量作用域正确',
      },
      {
        key: 'functionality',
        label: '功能性',
        weight: 1,
        high: false,
        anchor:
          '用户能否理解并使用，下一步与恢复路径是否清晰；空态与失败态可区分，异步写有就绪前提，危险操作有确认或撤销，数据文案与真实来源一致',
      },
    ],
    scale: EVAL_SCALE,
    verdictRule:
      '两个高权重维度（设计质量 / 原创性）任一 ≤ 2 → 不通过；加权均分 ≥ 4 → 通过；其余 → 需修改',
  },
  refine: {
    key: 'refine',
    label: '精修模式：优化既有界面 / 沿用既有设计系统',
    dimensions: [
      {
        key: 'design_quality',
        label: '设计质量',
        weight: 3,
        high: true,
        anchor:
          '是否与既有系统同族、延续其层级与密度，同时解决本次指出的具体痛点；整体协调而非另起一套风格',
      },
      {
        key: 'originality',
        label: '原创性',
        weight: 1,
        high: false,
        anchor:
          '沿用成熟设计系统不扣分；看是否基于本业务任务做出具体的信息组织、交互与信息取舍，而非模板套壳或为不同而不同',
      },
      {
        key: 'craft',
        label: '工艺',
        weight: 2,
        high: true,
        anchor:
          '同族表面（主卡/弹窗/状态/标签/按钮）成组一致；真实字号、对比与控件尺寸可读可点；弹窗/表格/多视口不裁切、无孤字或溢出，作用域正确；自定义动效可打断、过冲克制并有 reduced-motion 降级',
      },
      {
        key: 'functionality',
        label: '功能性',
        weight: 2,
        high: true,
        anchor:
          '加载/空/失败/成功/权限可区分，空≠失败，失败不伪装 0 并给重试；异步写前对象已读取就绪，失败或切换时禁写并清旧值；局部页签不因路由重挂载重复请求；汇总标签/单位/Mock 对齐真实来源；破坏操作确认或可撤销；未保存修改在所有离开入口有确认、保存后重挂载清 dirty；同一内容的编辑/预览/导出同源一致，派生标题/编号不写回存储',
      },
    ],
    scale: EVAL_SCALE,
    verdictRule:
      '高权重维度（设计质量 / 工艺 / 功能性）任一 ≤ 2 → 不通过；加权均分 ≥ 4 → 通过；其余 → 需修改（原创性为低权重，不单独一票否决）',
  },
};

// Backward-compatible default export: older callers read the create rubric.
export const EVAL_RUBRIC = EVAL_RUBRICS.create;

export function getRubric(mode = 'auto', ...hints) {
  return EVAL_RUBRICS[resolveMode(mode, ...hints)];
}

export function evaluationRubric(target = '', context = '', mode = 'auto') {
  const resolved = resolveMode(mode, target, context);
  const rubric = EVAL_RUBRICS[resolved];
  return {
    mode: 'rubric',
    evaluationMode: resolved,
    modeLabel: rubric.label,
    target,
    context,
    rubric,
    weights: Object.fromEntries(rubric.dimensions.map((d) => [d.key, d.weight])),
    independence: [
      '重要：本评估必须由未参与生成该界面的 Agent 完成。',
      '生成者自评会可靠地偏高——即使人类一眼看出平庸，Agent 也会自信夸赞自己的作品。',
      '若你是生成者，请把本 rubric 连同源码交给一个全新的 subagent 评估，不要把分数填回给自己。',
    ].join('\n'),
    scoresShape: {
      target: '被评估的界面 / 交付物',
      evaluator: '评估者标识，例如 subagent:design-review',
      independent: true,
      mode: resolved,
      scores: {
        design_quality: { score: '1-5', evidence: '具体证据，至少 10 字' },
        originality: { score: '1-5', evidence: '具体证据，至少 10 字' },
        craft: { score: '1-5', evidence: '具体证据，至少 10 字' },
        functionality: { score: '1-5', evidence: '具体证据，至少 10 字' },
      },
    },
    next: `把以上 ${resolved} 模式 rubric 交给独立评估者；回传分数时原样传 mode="${resolved}" 与 context，调用本工具得到结论。`,
  };
}

export function runEvaluation({ target, evaluator, independent, scores, mode, context } = {}) {
  const resolved = resolveMode(mode, target, context);
  const rubric = EVAL_RUBRICS[resolved];
  const issues = [];
  if (!target || typeof target !== 'string' || !target.trim()) {
    issues.push('缺少 target（被评估对象）');
  }
  if (independent !== true) {
    issues.push('independent 必须为 true：评估者必须未参与生成，禁止自评');
  }
  if (!evaluator || typeof evaluator !== 'string' || !evaluator.trim()) {
    issues.push('缺少 evaluator（评估者标识）');
  } else if (/^(self|me|author|generator|生成者|自己)$/i.test(evaluator.trim())) {
    issues.push('evaluator 表明是生成者本人，违反独立性要求');
  }

  const s = scores && typeof scores === 'object' ? scores : {};
  const parsed = {};
  for (const d of rubric.dimensions) {
    const item = s[d.key];
    const score = item && Number(item.score);
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      issues.push(`${d.label} 分数无效（须为 1–5 的整数）`);
    }
    if (!item || typeof item.evidence !== 'string' || item.evidence.trim().length < 10) {
      issues.push(`${d.label} 缺少证据（至少 10 字，说明为何给这个分）`);
    }
    parsed[d.key] = score;
  }

  let weighted = null;
  let verdict = 'incomplete';
  if (issues.length === 0) {
    const totalWeight = rubric.dimensions.reduce((sum, d) => sum + d.weight, 0);
    weighted =
      rubric.dimensions.reduce((sum, d) => sum + d.weight * parsed[d.key], 0) / totalWeight;
    const highFail = rubric.dimensions.some((d) => d.high && parsed[d.key] <= 2);
    verdict = highFail ? '不通过' : weighted >= 4 ? '通过' : '需修改';
  }

  return {
    mode: 'score',
    evaluationMode: resolved,
    modeLabel: rubric.label,
    target: target || '',
    evaluator: evaluator || '',
    independent: independent === true,
    verdict,
    weightedScore: weighted === null ? null : Number(weighted.toFixed(2)),
    dimensionScores: parsed,
    weights: Object.fromEntries(rubric.dimensions.map((d) => [d.key, d.weight])),
    issues,
    rule: rubric.verdictRule,
    next:
      issues.length > 0
        ? '评估表不完整或违反独立性，补齐后重新提交。'
        : verdict === '通过'
          ? '评估通过。品牌一致性、信息重点与文案语气仍需人工终审。'
          : '评估未通过：把低分维度与证据交给生成者迭代，再由同一独立评估者复审。',
  };
}
