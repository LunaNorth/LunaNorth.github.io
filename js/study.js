/**
 * 学习记录页（/study/）
 *
 * 页面正文是加密的：访客输密码解开后，这组卡片才出现在 DOM 里，
 * 所以这里除了等 DOMContentLoaded，还要听 hexo-blog-decrypt
 * （插件解密成功后派发的事件）。
 *
 * 负责三件事：
 *   1. yml 里没写 status 的课程，按当天日期判断「未开始 / 学习中」
 *   2. 算「还剩 N 天」和进度条百分比
 *   3. 分组（后端学习 / 前端学习……）的展开收起，状态记在 localStorage
 */
;(() => {
  'use strict'

  const DAY = 86400000
  const GROUP_KEY = 'study-groups'

  const STATUS_TEXT = {
    planned: '计划中',
    pending: '未开始',
    learning: '学习中',
    done: '已完成'
  }

  const toDate = (str) => {
    const parts = String(str || '').split('-').map(Number)
    if (!parts[0] || !parts[1] || !parts[2]) return null
    return new Date(parts[0], parts[1] - 1, parts[2])
  }

  const today = () => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }

  const diffDays = (from, to) => Math.round((to - from) / DAY)

  // 分组的展开状态：记住每个组上次是开着还是收着的
  const readGroupState = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(GROUP_KEY) || '[]')
      return Array.isArray(saved) ? saved : []
    } catch (error) {
      return []
    }
  }

  const writeGroupState = (state) => {
    try {
      localStorage.setItem(GROUP_KEY, JSON.stringify(state))
    } catch (error) {}
  }

  // 没写状态时的兜底：开始之前算「未开始」，其余算「学习中」
  const autoStatus = (start, end, now) => {
    if (!start) return 'planned'
    if (now < start) return 'pending'
    if (end && now > end) return 'learning'
    return 'learning'
  }

  // 一张卡片的最终状态：yml 里的 completed / status > 按日期自动判断
  const resolveRow = (row, now) => {
    const start = toDate(row.dataset.start)
    const end = toDate(row.dataset.end)
    const base = row.dataset.status || ''
    const fallback = row.dataset.completed === '1'

    const completed = fallback

    let status
    if (completed) {
      status = 'done'
    } else if (base && base !== 'done') {
      status = base
    } else {
      status = autoStatus(start, end, now)
    }

    // 进度条：完成的走满，没开始的走 0，其余按日期走
    let percent = 0
    if (completed) {
      percent = 100
    } else if (status === 'learning' && start && end && end > start) {
      const span = diffDays(start, end)
      percent = Math.max(0, Math.min(100, Math.round((diffDays(start, now) / span) * 100)))
    }

    // 「还剩 N 天」这类跟着当天变的说明
    let left = ''
    if (completed) {
      left = '已完成'
    } else if (start && now < start) {
      left = diffDays(now, start) + ' 天后开始'
    } else if (end && now > end) {
      left = '已超出计划 ' + diffDays(end, now) + ' 天'
    } else if (end) {
      const rest = diffDays(now, end)
      left = rest === 0 ? '今天最后一天' : '还剩 ' + rest + ' 天'
    }

    return { status, completed, percent, left }
  }

  function renderCard (row, now) {
    const state = resolveRow(row, now)

    row.classList.remove('is-planned', 'is-pending', 'is-learning', 'is-done')
    row.classList.add('is-' + state.status)
    if (state.completed) row.classList.add('is-done')

    const statusEl = row.querySelector('.study-status')
    if (statusEl) {
      statusEl.className = 'study-status is-' + state.status
      statusEl.textContent = STATUS_TEXT[state.status] || state.status
    }

    const leftEl = row.querySelector('.study-left')
    if (leftEl) leftEl.textContent = state.left

    const barEl = row.querySelector('.study-bar > i')
    if (barEl) barEl.style.width = state.percent + '%'

    return state
  }

  function renderStats (states) {
    const total = states.length
    const done = states.filter((s) => s.completed).length
    const learning = states.filter((s) => s.status === 'learning').length
    const planned = total - done - learning
    const percent = total ? Math.round((done / total) * 100) : 0

    const setNum = (selector, value) => {
      const el = document.querySelector(selector)
      if (el) el.textContent = value
    }

    setNum('[data-study-total]', total)
    setNum('[data-study-learning]', learning)
    setNum('[data-study-planned]', planned)
    setNum('[data-study-done]', done)
    setNum('[data-study-percent]', percent + '%')

    const barEl = document.querySelector('.study-bar-lg > i')
    if (barEl) barEl.style.width = percent + '%'
  }

  // 每个分组右上角的统计：3 门 · 学习中 1 · 已完成 1
  function renderGroupCount (group, index) {
    const el = group.querySelector('[data-group-count]')
    if (!el) return

    const cards = Array.from(group.querySelectorAll('.study-card'))
    const total = cards.length
    const done = cards.filter((card) => card.classList.contains('is-done')).length
    const learning = cards.filter((card) => card.classList.contains('is-learning')).length

    const parts = [total + ' 门']
    if (learning) parts.push('学习中 ' + learning)
    if (done) parts.push('已完成 ' + done)
    el.textContent = parts.join(' · ')
  }

  function renderGroups () {
    const groups = Array.from(document.querySelectorAll('.study-group'))
    if (!groups.length) return

    const state = readGroupState()

    groups.forEach((group, index) => {
      const collapsed = state[index] === true
      group.classList.toggle('is-collapsed', collapsed)

      const head = group.querySelector('.study-group-head')
      if (head) head.setAttribute('aria-expanded', collapsed ? 'false' : 'true')

      renderGroupCount(group, index)
    })

    updateToggleAllLabel()
  }

  function currentGroupState () {
    return Array.from(document.querySelectorAll('.study-group')).map((group) => group.classList.contains('is-collapsed'))
  }

  function updateToggleAllLabel () {
    const btn = document.querySelector('[data-study-toggle]')
    if (!btn) return
    const groups = Array.from(document.querySelectorAll('.study-group'))
    const allCollapsed = groups.length > 0 && groups.every((group) => group.classList.contains('is-collapsed'))
    btn.textContent = allCollapsed ? '展开全部' : '收起全部'
  }

  function render () {
    const cards = document.querySelectorAll('.study-card')
    if (!cards.length) {
      renderGroups()
      return
    }

    const now = today()
    const states = []
    cards.forEach((card) => states.push(renderCard(card, now)))
    renderStats(states)
    renderGroups()
  }

  // 插件的「忘记已保存的密钥」按钮默认渲染在正文上方，
  // 这里把它搬进头图右上角，跟横幅融在一起。
  function mountForgetButton () {
    const banner = document.querySelector('.study-banner')
    if (!banner) return

    const forget = document.querySelector('.hbe-forget')
    if (!forget || forget.parentElement === banner) return

    banner.appendChild(forget)
  }

  // 按钮是插件解密后才插进 DOM 的，所以盯一下它的出现
  function watchForgetButton () {
    mountForgetButton()

    if (!document.body || typeof MutationObserver === 'undefined') return

    const observer = new MutationObserver(() => mountForgetButton())
    observer.observe(document.body, { childList: true, subtree: true })
  }

  // 点标题折叠 / 展开一个分组
  document.addEventListener('click', (event) => {
    const target = event.target
    if (!target || !target.closest) return

    const head = target.closest('.study-group-head')
    if (head) {
      const group = head.closest('.study-group')
      if (!group) return
      group.classList.toggle('is-collapsed')
      head.setAttribute('aria-expanded', group.classList.contains('is-collapsed') ? 'false' : 'true')
      writeGroupState(currentGroupState())
      updateToggleAllLabel()
      return
    }

    // 一键收起 / 展开全部分组
    const toggleAll = target.closest('[data-study-toggle]')
    if (toggleAll) {
      const groups = Array.from(document.querySelectorAll('.study-group'))
      const collapse = groups.some((group) => !group.classList.contains('is-collapsed'))
      groups.forEach((group) => {
        group.classList.toggle('is-collapsed', collapse)
        const head = group.querySelector('.study-group-head')
        if (head) head.setAttribute('aria-expanded', collapse ? 'false' : 'true')
      })
      writeGroupState(currentGroupState())
      updateToggleAllLabel()
    }
  })

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render)
  } else {
    render()
  }

  // 解密成功后卡片才进 DOM，这时再画一次
  window.addEventListener('hexo-blog-decrypt', render)
  document.addEventListener('pjax:complete', render)

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchForgetButton)
  } else {
    watchForgetButton()
  }
})()
