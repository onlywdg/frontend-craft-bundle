// Code-level design directions. Structured data consumed by the fc_presets tool.

// Color method (from current mature practice): prefer the brand palette; when
// it is too restrictive, derive harmonious colors in oklch (perceptually uniform);
// never invent hues from scratch. Concrete hex values below are reference points,
// not a license to hard-code arbitrary colors.
const COLOR_METHOD =
  '配色方法：优先用品牌色/设计系统色；不够用时用 oklch 派生和谐色（保持 L 与 C、改变 H）；绝对不要凭空发明新色相。';

const DEFAULTS_2026 =
  '避免 2026 新默认值：暖奶油底+高反差衬线+陶土色、近黑底+单一荧光色、报纸式细线分栏、全大写小标签/中点分隔/箭头后缀。';

export const DIRECTIONS = {
  data: {
    title: 'A. 精密数据台 — 仪表盘 / 后台 / 监控',
    fonts: 'IBM Plex Sans + IBM Plex Mono；数字用 tabular-nums；避免 Inter',
    scale: '数据 2rem+ / 标签 0.75rem 大写宽字距；跨度 ≥ 3×',
    color: '深中性底 #0d1117，文字 #c9d1d9，单一功能蓝 #58a6ff；网格线 rgba(255,255,255,.04)',
    colorMethod: COLOR_METHOD,
    avoid2026: DEFAULTS_2026,
    layout: '密集网格，信息层级靠尺寸 / 字重 / 颜色，不靠边框卡片',
    motion: '仅数据更新做微小过渡；禁止装饰性脉冲（真实同步中除外）',
    notFor: '营销页、内容阅读页',
  },
  tool: {
    title: 'B. 任务工具 — 待办 / 项目管理 / 设置页',
    fonts: 'Geist 或 Public Sans；字重跨度用 400 / 700，不用 400 / 600',
    scale: '标题 1.75rem / 正文 1rem / 辅助 0.8125rem；跨度 ≥ 2×',
    color: '高对比中性（#fafafa 底 / #18181b 字）+ 一个品牌强调色占 10%；60/30/10 法则',
    colorMethod: COLOR_METHOD,
    avoid2026: DEFAULTS_2026,
    layout: '主工作区大且非对称，次要信息收紧；用留白和分隔线，不用卡片套卡片',
    motion: '乐观更新即时反馈；状态切换 150ms 内完成',
    notFor: '强调氛围感的内容站',
  },
  editorial: {
    title: 'C. 编辑叙事 — 文档 / 博客 / 内容站',
    fonts: '衬线标题（Newsreader / Source Serif 4）+ 无衬线正文；禁止 Fraunces + JetBrains Mono 默认组合',
    scale: '标题 clamp(2.5rem,6vw,4.5rem) 字重 700 / 正文 1.0625rem；跨度 ≥ 3×',
    color: '纸感中性 + 一个克制强调色；正文与背景对比度 ≥ 4.5:1',
    colorMethod: COLOR_METHOD,
    avoid2026: DEFAULTS_2026,
    layout: '不对称栏，充足留白；正文限宽 65ch',
    motion: '页面加载做一次 staggered reveal（animation-delay 递增），不做滚动视差',
    notFor: '高密度数据、后台',
  },
  marketing: {
    title: 'D. 商业转化 — 落地页 / 产品营销',
    fonts: '一个有性格的展示字体（Bricolage Grotesque 等，Space Grotesk 之外）+ 干净正文；避免 Inter / Roboto',
    scale: 'Hero 标题 clamp(3rem,8vw,6rem) 字重 800–900 / 正文 1rem；跨度 ≥ 3×',
    color: '品牌色为主 + 一个尖锐强调色；避免紫蓝渐变、135° 对角渐变与光斑',
    colorMethod: COLOR_METHOD,
    avoid2026: DEFAULTS_2026,
    layout: 'CTA 首屏可见；打破居中模板，用非对称构图与满幅色块',
    motion: '一次编排好的入场动画胜过散落的微交互',
    notFor: '工具型界面、后台',
  },
  industrial: {
    title: 'E. 原始工业 — 开发者工具 / 技术产品',
    fonts: '等宽为主（Geist Mono / IBM Plex Mono）；标签大写宽字距只用于真实终端输出或编号',
    scale: '等宽 0.875rem 统一，标题用字重与颜色拉开层级',
    color: '高对比黑白 + 一个荧光强调色；硬边框、零圆角',
    colorMethod: COLOR_METHOD,
    avoid2026: DEFAULTS_2026,
    layout: '刚性网格、full-bleed 色块、克制留白',
    motion: '锐利即时，无缓动；禁止玻璃拟态与模糊背景',
    notFor: '面向普通消费者的产品',
  },
};

export function getPreset(domain) {
  const key = String(domain || '').toLowerCase().trim();
  const d = DIRECTIONS[key];
  if (!d) {
    return {
      found: false,
      available: Object.keys(DIRECTIONS),
      message: '未匹配到方向。请按问题域选择，不要默认选第一个。',
    };
  }
  return { found: true, domain: key, ...d };
}
