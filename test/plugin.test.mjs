import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runAudit, validateTradeoff, evaluationRubric, runEvaluation } from '../audit.js'
import { getPreset } from '../presets.js'
import { resolveMode, getMethod, validateVerification } from '../method.js'
import { getTierPlan } from '../tier.js'

const ruleIds = (result) => result.findings.map((item) => item.rule)

test('light preset is available alongside the original directions', () => {
  for (const domain of ['data', 'light', 'tool', 'editorial', 'marketing', 'industrial']) {
    assert.equal(getPreset(domain).found, true, domain)
  }
  const light = getPreset('light')
  assert.match(light.title, /浅色企业中台/)
  assert.match(light.whenToUse, /已有浅色设计系统/)
  assert.match(light.color, /#f3f6fb/)
  assert.match(light.controls, /34px/)
  assert.ok(light.pitfalls.length >= 5)
  assert.match(light.pitfalls.join('\n'), /route|路由/i)
})

test('heavy dark gradients are flagged in light admin surfaces; light gradients pass', () => {
  const heavy = runAudit(
    '.card { background: linear-gradient(128deg, #112650 0%, #1a3c7a 52%, #2359aa 100%); }',
    'visual',
  )
  assert.ok(ruleIds(heavy).includes('heavy-dark-gradient'))
  const light = runAudit(
    '.card { background: linear-gradient(128deg, #dcebff 0%, #e8f3ff 54%, #f5f9ff 100%); }',
    'visual',
  )
  assert.ok(!ruleIds(light).includes('heavy-dark-gradient'))
})

test('route-driven tab switching is flagged; local tab state is recommended', () => {
  const routed = runAudit(
    [
      'const route = useRoute()',
      'const router = useRouter()',
      'function selectTab(value) {',
      '  router.replace({ path: route.path, query: { ...route.query, tab: value } })',
      '}',
      'watch(() => route.query.tab, sync)',
    ].join('\n'),
    'interaction',
  )
  assert.ok(ruleIds(routed).includes('route-tab-remount'))

  const local = runAudit(
    ['const tab = ref("usage")', 'function selectTab(value) { tab.value = value }'].join('\n'),
    'interaction',
  )
  assert.ok(!ruleIds(local).includes('route-tab-remount'))
  assert.ok(!ruleIds(local).includes('url-state-missing'))
})

test('shareable filters still trigger URL-state hint without forcing local tabs into URL', () => {
  const filters = runAudit(
    '<el-input v-model="keyword" /><el-pagination v-model:page="pageNo" /><button>筛选</button>',
    'interaction',
  )
  assert.ok(ruleIds(filters).includes('url-state-missing'))
})

test('tiny type is reported as info with readability guidance', () => {
  const result = runAudit('.hint { font-size: 10.5px; color: #96a2b5; }', 'visual')
  const rule = result.findings.find((item) => item.rule === 'tiny-type')
  assert.ok(rule)
  assert.equal(rule.severity, 'info')
  assert.match(rule.fix, /11\.5/)
})

test('catch without recovery is flagged; explicit error + retry passes', () => {
  const missing = runAudit(
    'async function load() { try { await getInfo() } catch (err) { console.error(err) } }',
    'interaction',
  )
  assert.ok(ruleIds(missing).includes('failure-recovery-missing'))

  const recovered = runAudit(
    'async function load() { try { await getInfo() } catch (err) { flowError.value = err.message; ElMessage.error(err.message) } }',
    'interaction',
  )
  assert.ok(!ruleIds(recovered).includes('failure-recovery-missing'))
})

test('internal implementation leaking into UI copy is flagged; business language passes', () => {
  const leaked = runAudit(
    [
      '<el-table-column label="create_time" />',
      '<span>这里需要对接后端接口，TODO 改成真实数据</span>',
      '<div>接口地址：/api/v1/orders</div>',
      '<p>{JSON.stringify(formData)}</p>',
    ].join('\n'),
    'all',
  )
  assert.ok(ruleIds(leaked).includes('internal-leak'))
  assert.equal(leaked.findings.find((item) => item.rule === 'internal-leak').severity, 'error')

  const clean = runAudit(
    ['<el-table-column label="创建时间" />', '<span>提交后 3 个工作日内审核</span>'].join('\n'),
    'all',
  )
  assert.ok(!ruleIds(clean).includes('internal-leak'))
})

test('reasoning / tool-call traces rendered into UI copy are internal leaks', () => {
  for (const source of [
    '<p>模型推理过程：先读招标文件再写响应</p>',
    '<span>正在调用工具：search_assets</span>',
    '<div>AI 变更说明：重写了第 3 段</div>',
    '<div><think>hidden chain of thought</think></div>',
  ]) {
    const result = runAudit(source, 'all')
    assert.ok(ruleIds(result).includes('internal-leak'), source)
  }
  const clean = runAudit('<p>正在生成第 2 节，约需 30 秒</p>', 'all')
  assert.ok(!ruleIds(clean).includes('internal-leak'))
})

test('displacement motion without prefers-reduced-motion fallback is reported as info', () => {
  const flagged = runAudit(
    '.panel { transition: width 260ms ease; } @keyframes slide { from { transform: translateX(-40px); } }',
    'visual',
  )
  const rule = flagged.findings.find((item) => item.rule === 'reduced-motion-missing')
  assert.ok(rule)
  assert.equal(rule.severity, 'info')

  const fine = runAudit(
    '@media (prefers-reduced-motion: reduce) { .panel { transition: none; } } .panel { transition: width 260ms ease; }',
    'visual',
  )
  assert.ok(!ruleIds(fine).includes('reduced-motion-missing'))

  const colorOnly = runAudit('.btn { transition: background-color .15s ease, color .15s ease; }', 'visual')
  assert.ok(!ruleIds(colorOnly).includes('reduced-motion-missing'))
})

test('refine method ships prototype gate, interaction pattern cards and optional proof obligations', () => {
  const refine = getMethod('refine', '优化既有标书编辑页')
  assert.ok(refine.steps.length >= 8)
  assert.match(refine.steps.map((step) => step.stage).join('\n'), /原型确认/)
  assert.equal(refine.proofObligations.length, 8)
  assert.deepEqual(refine.optionalProofObligations.map((item) => item.key), [
    'unsavedGuard',
    'viewConsistency',
    'motionQuality',
  ])
  assert.equal(refine.interactionPatterns.length, 8)
  const keys = refine.interactionPatterns.map((card) => card.key)
  for (const key of [
    'inline-push-rail',
    'compact-expand-rows',
    'collapsible-chrome',
    'light-default-heavy-on-demand',
    'direct-edit',
    'unsaved-guard-matrix',
    'single-source-views',
    'motion-spring',
  ]) {
    assert.ok(keys.includes(key), key)
  }
  assert.match(refine.principles.join('\n'), /先量再改|先原型后落地/)
  assert.match(refine.antiPatterns.join('\n'), /常驻大栏|把编辑藏在/)
})

test('standard and deep tiers gate prototype confirmation; fast stays lean', () => {
  assert.match(getTierPlan('standard').steps.join('\n'), /原型确认/)
  assert.match(getTierPlan('deep').steps.join('\n'), /原型确认/)
  assert.match(getTierPlan('fast').skip.join('\n'), /Demo/)
  assert.ok(getTierPlan('fast').steps.length <= 3)
})

test('tradeoff gate still requires real reduction and a budget', () => {
  assert.equal(
    validateTradeoff({
      screen: '台账',
      task: '核查',
      candidates: [
        { name: 'A', decision: 'keep', reason: '作为第一屏核心指标' },
        { name: 'B', decision: 'keep', reason: '作为第一屏辅助指标' },
        { name: 'C', decision: 'keep', reason: '作为第一屏辅助指标' },
      ],
    }).passed,
    false,
  )
  assert.equal(
    validateTradeoff({
      screen: '台账',
      task: '核查',
      budget: 2,
      candidates: [
        { name: 'A', decision: 'keep', reason: '作为第一屏核心指标' },
        { name: 'B', decision: 'aggregate', reason: '并入主卡说明不单占卡' },
        { name: 'C', decision: 'collapse', reason: '完整字段放进居中详情弹窗' },
      ],
    }).passed,
    true,
  )
})

test('method layer separates greenfield creation from existing-system refinement', () => {
  assert.equal(resolveMode('auto', '优化已有浅色后台的报警查询页，沿用现有系统'), 'refine')
  assert.equal(resolveMode('auto', '从零打造一个全新的品牌落地页'), 'create')
  assert.equal(resolveMode('refine', '从零打造一个全新的品牌落地页'), 'refine')

  const refine = getMethod('auto', '重做既有报警查询页面')
  assert.equal(refine.mode, 'refine')
  assert.ok(refine.steps.length >= 7)
  assert.match(refine.steps.map((step) => step.goal).join('\n'), /既有|系统/)
  assert.equal(refine.proofObligations.length, 8)
  assert.ok(refine.antiPatterns.length >= 8)
  assert.match(refine.antiPatterns.join('\n'), /换肤|缩小字号/)
  assert.match(refine.next, /fc_tradeoff_gate/)
  assert.match(refine.next, /mode="refine"/)

  const create = getMethod('create')
  assert.equal(create.mode, 'create')
  assert.match(create.premise, /没有既有系统可沿用/)
  assert.ok(create.steps.length >= 5)
})

test('dual-mode rubric changes weights and anchors instead of forcing visual novelty in refinement', () => {
  const create = evaluationRubric('品牌落地页', '从零打造全新品牌落地页', 'create')
  assert.equal(create.evaluationMode, 'create')
  assert.deepEqual(create.weights, { design_quality: 3, originality: 3, craft: 1, functionality: 1 })

  const refine = evaluationRubric('报警查询', '优化已有浅色后台，沿用既有设计系统')
  assert.equal(refine.evaluationMode, 'refine')
  assert.deepEqual(refine.weights, { design_quality: 3, originality: 1, craft: 2, functionality: 2 })
  const dimension = (key) => refine.rubric.dimensions.find((d) => d.key === key)
  assert.match(dimension('originality').anchor, /沿用成熟设计系统不扣分/)
  assert.match(dimension('craft').anchor, /可读|裁切/)
  assert.match(dimension('functionality').anchor, /口径|读取就绪|重挂载/)

  const score = runEvaluation({
    target: '报警查询',
    context: '优化已有浅色后台，沿用既有设计系统',
    mode: 'refine',
    evaluator: 'subagent:design-review',
    independent: true,
    scores: {
      design_quality: { score: 4, evidence: '统一浅蓝白语言，层级清楚，与既有页面同族。' },
      originality: { score: 4, evidence: '复合列和设备核查卡体现业务定制决策。' },
      craft: { score: 4, evidence: '控件尺寸一致，浅底深字对比度达标，弹窗不裁切。' },
      functionality: { score: 4, evidence: '口径与后端口径一致，失败态可重试，保存先校验读取就绪。' },
    },
  })
  assert.equal(score.evaluationMode, 'refine')
  assert.deepEqual(score.weights, { design_quality: 3, originality: 1, craft: 2, functionality: 2 })
  assert.equal(score.weightedScore, 4)
  assert.equal(score.verdict, '通过')

  const lowOriginality = runEvaluation({
    target: '报警查询',
    context: '优化已有浅色后台，沿用既有设计系统',
    mode: 'refine',
    evaluator: 'subagent:design-review',
    independent: true,
    scores: {
      design_quality: { score: 4, evidence: '与既有系统同族，主任务层级清晰，保留品牌蓝。' },
      originality: { score: 2, evidence: '沿用既有侧面栏组件，缺少本页新意，但符合系统。' },
      craft: { score: 4, evidence: '字号对比达标，弹窗与表格在大屏小屏均不裁切。' },
      functionality: { score: 4, evidence: '空态失败态可区分，失败可重试，汇总口径与后端一致。' },
    },
  })
  assert.equal(lowOriginality.weightedScore, 3.75)
  assert.equal(lowOriginality.verdict, '需修改')

  const brokenFunction = runEvaluation({
    target: '报警查询',
    context: '优化已有浅色后台，沿用既有设计系统',
    mode: 'refine',
    evaluator: 'subagent:design-review',
    independent: true,
    scores: {
      design_quality: { score: 4, evidence: '与既有系统同族，主任务层级清晰，保留品牌蓝。' },
      originality: { score: 4, evidence: '按业务任务重排报警字段，信息取舍有定制决策。' },
      craft: { score: 4, evidence: '字号对比达标，弹窗与表格在大屏小屏均不裁切。' },
      functionality: { score: 2, evidence: '切车后仍能保存上一对象配置，失败也显示零条报警。' },
    },
  })
  assert.equal(brokenFunction.verdict, '不通过')
})

const validVerification = () => ({
  target: '流量管理配置弹窗',
  mode: 'refine',
  viewports: [
    { width: 1706, height: 819, status: 'pass', evidence: '桌面主表与配置弹窗均无横向溢出，主按钮可见' },
    { width: 1366, height: 768, status: 'pass', evidence: '笔记本布局收紧正常，操作列不换行，弹窗脚固定' },
    { width: 1024, height: 768, status: 'pass', evidence: '紧凑视口正文可纵向滚动，无裁切且页面不锁死' },
  ],
  states: [
    { name: 'loading', status: 'pass', evidence: '加载中显示禁用骨架并禁止保存，不显示旧对象值' },
    { name: 'empty', status: 'pass', evidence: '真实空结果显示空态说明与恢复默认筛选按钮' },
    { name: 'error', status: 'pass', evidence: '读取失败显示原因与重新读取，旧值清除并用中性占位' },
    { name: 'success', status: 'pass', evidence: '正常读取后回填当前车辆配置，保存后重新拉取详情' },
  ],
  checks: {
    primaryFlow: { status: 'pass', evidence: '在真实浏览器完成查车、筛选、打开配置并保存的完整路径' },
    systemConsistency: { status: 'pass', evidence: '沿用既有浅蓝白家族，配置弹窗与已验收页面同族一致' },
    responsive: { status: 'pass', evidence: '三个宽度逐一看过，无横向溢出、孤字与操作挤压裁切' },
    failureRecovery: { status: 'pass', evidence: '失败给原因与重试按钮，清除旧值并保持中性占位不伪装零条' },
    asyncWrite: { status: 'pass', evidence: '读取未就绪或对象不匹配时禁写，保存函数内再次守卫校验' },
    stateLocation: { status: 'pass', evidence: '切换页签用组件状态，实测前后请求次数一致，无重挂载重复拉数' },
    dataSemantics: { status: 'pass', evidence: '汇总标签、单位、计数与后端口径一致，Mock 数据关系真实' },
    destructiveActions: { status: 'n/a', evidence: '当前界面没有删除、卸载或解绑等破坏性操作' },
  },
})

test('verification gate accepts complete evidence and permits justified n/a checks', () => {
  const result = validateVerification(validVerification())
  assert.equal(result.mode, 'refine')
  assert.equal(result.passed, true)
  assert.deepEqual(result.gaps, [])
  assert.equal(result.summary.viewportWidths, 3)
})

test('verification gate rejects partial viewports, missing required states and failed checks', () => {
  const missingTarget = validVerification()
  delete missingTarget.target
  assert.equal(validateVerification(missingTarget).passed, false)

  const wideOnly = validVerification()
  wideOnly.viewports = [
    { width: 1706, height: 819, status: 'pass', evidence: '桌面主表无溢出，弹窗主按钮始终可见' },
    { width: 1440, height: 900, status: 'pass', evidence: '宽屏布局正常，表格操作列不换行不裁切' },
    { width: 1366, height: 768, status: 'pass', evidence: '笔记本布局正常，正文可读且无横向滚动条' },
  ]
  const noCompact = validateVerification(wideOnly)
  assert.equal(noCompact.passed, false)
  assert.match(noCompact.gaps.join('\n'), /≤1024/)

  const missingState = validVerification()
  missingState.states = missingState.states.filter((state) => state.name !== 'error')
  const stateResult = validateVerification(missingState)
  assert.equal(stateResult.passed, false)
  assert.match(stateResult.gaps.join('\n'), /error/)

  const failedWrite = validVerification()
  failedWrite.checks.asyncWrite = { status: 'fail', evidence: '切换车辆后旧值仍可保存并覆盖新对象配置' }
  const writeResult = validateVerification(failedWrite)
  assert.equal(writeResult.passed, false)
  assert.match(writeResult.gaps.join('\n'), /asyncWrite/)

  const skipPrimary = validVerification()
  skipPrimary.checks.primaryFlow = { status: 'n/a', evidence: '仅做了静态截图检查，没有走主任务' }
  assert.equal(validateVerification(skipPrimary).passed, false)

  const thinEvidence = validVerification()
  thinEvidence.checks.dataSemantics.evidence = '已核对'
  assert.equal(validateVerification(thinEvidence).passed, false)
})

test('optional proof checks are validated when submitted without breaking the 8-check baseline', () => {
  assert.equal(validateVerification(validVerification()).passed, true)

  const withOptional = validVerification()
  withOptional.checks.unsavedGuard = {
    status: 'pass',
    evidence: '切章、切卷册、切预览、重生成前均弹确认；取消保留改动，保存后重挂载且保存置灰',
  }
  withOptional.checks.viewConsistency = {
    status: 'pass',
    evidence: '保存载荷不含自动编号，两视图归一后纯文本一致；定稿失效规则已实测',
  }
  withOptional.checks.motionQuality = {
    status: 'pass',
    evidence: '采样宽度先过冲约 4% 后收敛；中途反向可接住；reduced-motion 直接到位',
  }
  const ok = validateVerification(withOptional)
  assert.equal(ok.passed, true)
  assert.equal(ok.summary.checks.pass, 10)

  const failed = validVerification()
  failed.checks.unsavedGuard = {
    status: 'fail',
    evidence: '切卷册时未保存改动直接丢失，保存后保存按钮仍可反复点击',
  }
  assert.equal(validateVerification(failed).passed, false)

  const thin = validVerification()
  thin.checks.motionQuality = { status: 'pass', evidence: '已看' }
  assert.equal(validateVerification(thin).passed, false)
})

test('manifest engines.dsh accepts the DSH 0.4.0-alpha.1 line while keeping 0.3', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.3 || ^0.4.0-alpha.1')
  assert.ok(pkg.files.includes('patterns.js'))
})
