// Pure, dependency-free static audit engine for Frontend Craft.
// All checks are heuristic: they flag candidate patterns for human confirmation,
// never claim a violation with certainty.

const VISUAL_RULES = [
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
    fix: '删除所有面向用户的技术栈、架构、prompt 痕迹',
  },
  {
    id: 'eyebrow',
    severity: 'info',
    pattern: /\b(eyebrow|tracking-widest|uppercase[^;\n]*tracking-)/i,
    message: '可能的等宽小标签（eyebrow）',
    fix: '标题本身能说清就删掉；只在真实终端输出或编号场景使用',
  },
];

const INTERACTION_RULES = [
  {
    id: 'disabled-submit',
    severity: 'warn',
    pattern: /disabled\s*=\s*\{[^}]*(length|!\w+|isValid|valid)/i,
    message: '提交按钮被提前禁用',
    fix: '不提前禁用提交按钮；保持可点并只给验证反馈',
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
    id: 'url-state-missing',
    severity: 'info',
    pattern: /\b(filter|tab|page|筛选|分页|展开)\b/i,
    absence: /\b(URLSearchParams|searchParams|useSearchParams|history\.|router\.|\?\w+=)/,
    message: '存在筛选 / Tab / 分页，但未见状态进 URL 的迹象',
    fix: '让筛选、Tab、分页、展开面板都能深链，支持分享和浏览器前进后退',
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

export function runAudit(source, focus = 'all') {
  const text = typeof source === 'string' ? source : '';
  const groups = [];
  if (focus === 'all' || focus === 'visual') groups.push(...VISUAL_RULES);
  if (focus === 'all' || focus === 'interaction') groups.push(...INTERACTION_RULES);

  const findings = [];
  for (const rule of groups) {
    const evidence = collectEvidence(text, rule);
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
