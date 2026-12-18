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
  light: {
    title: 'F. 浅色企业中台 — 已有浅色设计系统的 B2B 管理 / 台账 / 监控',
    whenToUse:
      '项目已有浅色设计系统（如 Element Plus 业务后台、既有品牌蓝侧栏/顶栏）时优先沿用：先从已验收页提取底色、卡面、边框、字号、圆角、控件高度、状态色与弹窗形态作为项目 tokens，下列数值只在项目缺失时作参考。不要为了“换风格”把成熟浅色后台强套成深色模板；新增或改版页面必须与已验收页面同族。',
    fonts:
      '沿用项目已加载业务字体栈；数字用 DIN Alternate / Bahnschrift 等窄体等宽数字并开 tabular-nums；编码用 ui-monospace；避免额外引入 Inter。中文标题 14–18px / 正文 12.5–13px / 辅助 11.5–12px。',
    scale:
      '概览主数字 36–38px / 普通指标 24–30px / 区块标题 14–15px / 正文 12.5–13px；主次跨度 ≥ 2.5×。10–10.5px 只允许短状态胶囊；不要用缩小字号来塞信息。',
    color:
      '冷蓝灰底 #f3f6fb + 白卡 + 浅边框 #e3eaf4；主强调 #2457d6；主卡浅蓝渐变 #dcebff→#e8f3ff→#f5f9ff，少量暖橙光晕（透明 ≤.32）；深字浅底：主文字 #172a46 / 次级 ≥ #5d728c；状态用蓝/青绿/琥珀/红语义，不要大面积深海军蓝。深色只留给真实视频/终端预览。',
    colorMethod: COLOR_METHOD,
    avoid2026: DEFAULTS_2026,
    contrast:
      '白色或浅蓝底上一次文字目标 ≥4.5:1，关键元信息 ≥11.5px；若强调色在浅底对比不足，改用同色相更深文字 + 浅色底（例如 #0b6a56 on #e0f8f1）。',
    layout:
      '顶部 1 张主指标卡 + 3–5 张辅助卡（自适应 5/4/3/2/1 列）；筛选栏、结果标题与页面级操作、表格、分页合为一个 16px 圆角结果面板，不为每组信息各包一张卡；宽表重组为 6–8 组复合列，完整字段进居中详情弹窗；行内低频操作收进「更多」。',
    controls:
      '筛选输入/选择、主按钮、数字输入、日期控件统一 34px 高、9px 圆角；页面级操作 30–32px；弹窗头部 44–48px 品牌图标 + 17–18px 标题 + 固定底部操作区；所有 teleported 弹窗需在弹窗根作用域定义主题变量。',
    states:
      '每屏具备加载 / 正常 / 真实空态 / 失败 / 无权限态。空态给重置或下一步；失败给原因 + 重试，并用中性「—」避免伪装成 0；表头固定滚动区，桌面 1706/1366 不横向溢出，平板可横向滚动但不得锁死纵向滚动。',
    motion:
      'hover 上浮 ≤2px / 150–200ms；进度条/数字更新 300–350ms；遵循 prefers-reduced-motion；不做装饰性脉冲和持续动画。',
    pitfalls: [
      '把待处理/汇总主卡做成深海军蓝大色块：浅色后台会显得压抑；改浅蓝渐变 + 深蓝数字 + 亮橙进度，并同步弹窗头图、标签、关闭按钮与已处理浅绿态。',
      '工作区页签通过 router.replace 写 ?tab=：若布局以 route.fullPath 为 key 会重挂载整页、重复拉数；页签改组件内 ref，仅需要分享的筛选/分页才进 URL。',
      '异步配置保存前未校验当前车辆/对象已成功读取：切车/加载中/失败时可能把旧值或默认值写回；用 flowLoaded + loadedDeviceNo + flowLoading 守卫，读取失败清旧值并禁用保存，同时给错误条和重新读取。',
      '验收 Mock 与后端真实汇总口径不一致：先读后端 service/mapper，按后端实际计数、单位、formatDuration 与未配对原因造数；界面标签不得比后端口径更宽。',
      '只在大屏截图看起来好：小字对比不足、行操作挤到换行、弹窗主题变量丢失导致按钮/选中态不可见；须用真实浏览器覆盖多尺寸、空态、失败态、已处理态并做独立评审。',
    ],
    method:
      '这不是换肤预设：先用 fc_method("refine") 走双模式精修流程，fc_tradeoff_gate 做信息取舍，改动用成组表面同步，真实浏览器证据交 fc_verify，最后用 fc_evaluate("refine") 做独立评审（原创性低权重，业务定制比视觉求异重要）。',
    notFor: '希望做成深色监控大屏或强品牌营销页的项目；没有既有浅色系统且需要深色数据台氛围时选 data。',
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
