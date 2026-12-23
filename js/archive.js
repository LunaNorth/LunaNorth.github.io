/**
 * 归档 / 分类 / 标签清单页：年份 / 分页局部切换
 *
 * 结构 archive.pug / category.pug / tag.pug，样式 source/css/archive.css
 * 1. 按根容器 id 识别当前清单类型（archive / category / tag）与允许的路径前缀
 * 2. 只拦截年份胶囊与分页链接，其它链接（含返回全部分类 / 标签）仍交给浏览器
 * 3. 异步取目标静态页，解析后只替换当前根容器内部，地址栏用 history 同步
 * 4. 加载期间在原列表区域显示「文章列表加载中...」，失败自动退回整页跳转
 */
;(() => {
  'use strict'

  const PAGE_ROOTS = {
    archive: '/archives/',
    category: '/categories/',
    tag: '/tags/'
  }
  const rootId = ['archive', 'category', 'tag'].find(id => {
    const node = document.getElementById(id)
    return node && node.classList.contains('archive-page')
  })
  if (!rootId) return

  const root = document.getElementById(rootId)
  const pathPrefix = PAGE_ROOTS[rootId]
  const LINK_SELECTOR = '.archive-year-pill[href], #pagination a[href]'
  const MIN_LOADING_MS = 220

  let controller = null
  let requestSeq = 0
  let pillSnapshot = null
  let renderedPath = location.pathname + location.search

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

  const isListUrl = url => {
    if (url.origin !== location.origin) return false
    if (rootId === 'archive') return /^\/archives(?:\/|$)/.test(url.pathname)
    // /categories/ 与 /tags/ 本身是分类 / 标签总览页，不属于清单详情
    return url.pathname.startsWith(pathPrefix) && url.pathname !== pathPrefix
  }
  const isSamePage = url => url.pathname === location.pathname && url.search === location.search

  const scrollToListTop = () => {
    const header = document.getElementById('page-header')
    const offset = header ? header.getBoundingClientRect().height : 72
    const top = root.getBoundingClientRect().top + window.scrollY - offset - 12
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
  }

  const setLoading = (loading, anchor) => {
    const results = root.querySelector('[data-archive-results]')
    const loader = root.querySelector('[data-archive-loading]')

    if (loading) {
      const pill = anchor ? anchor.closest('.archive-year-pill') : null
      if (pill && !pillSnapshot) {
        pillSnapshot = Array.from(root.querySelectorAll('.archive-year-pill')).map(item => ({
          item,
          active: item.classList.contains('is-active'),
          aria: item.getAttribute('aria-current')
        }))
      }
      if (pill && pillSnapshot) {
        pillSnapshot.forEach(entry => {
          const pressed = entry.item === pill
          entry.item.classList.toggle('is-active', pressed)
          if (pressed) entry.item.setAttribute('aria-current', 'page')
          else entry.item.removeAttribute('aria-current')
        })
      }
    }

    if (results) {
      results.classList.toggle('is-loading', loading)
      results.setAttribute('aria-busy', loading ? 'true' : 'false')
    }
    if (loader) loader.hidden = !loading
    root.classList.toggle('is-loading', loading)

    if (!loading && pillSnapshot) {
      pillSnapshot.forEach(entry => {
        entry.item.classList.toggle('is-active', entry.active)
        if (entry.aria === null) entry.item.removeAttribute('aria-current')
        else entry.item.setAttribute('aria-current', entry.aria)
      })
      pillSnapshot = null
    }
  }

  const playEnterAnimation = () => {
    const results = root.querySelector('[data-archive-results]')
    if (!results) return
    results.classList.add('is-entering')
    setTimeout(() => results.classList.remove('is-entering'), 320)
  }

  const cancelLoading = () => {
    if (!controller) return
    requestSeq += 1
    controller.abort()
    controller = null
    setLoading(false)
  }

  const loadListPage = async (url, options = {}) => {
    const { push = true, anchor = null } = options
    if (controller) controller.abort()
    controller = new AbortController()
    const seq = ++requestSeq
    const startedAt = Date.now()
    setLoading(true, anchor)

    try {
      const response = await fetch(url.href, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        signal: controller.signal
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)

      const html = await response.text()
      const page = new DOMParser().parseFromString(html, 'text/html')
      const nextRoot = page.getElementById(rootId)
      if (!nextRoot || !nextRoot.classList.contains('archive-page')) {
        throw new Error('目标页面缺少文章列表')
      }

      const elapsed = Date.now() - startedAt
      if (elapsed < MIN_LOADING_MS) await wait(MIN_LOADING_MS - elapsed)
      if (seq !== requestSeq) return

      root.innerHTML = nextRoot.innerHTML
      renderedPath = url.pathname + url.search
      document.title = page.title
      if (push) history.pushState({ listPage: true }, '', url.href)
      playEnterAnimation()
      root.setAttribute('tabindex', '-1')
      root.focus({ preventScroll: true })
    } catch (error) {
      if (seq !== requestSeq || error.name === 'AbortError') return
      console.warn('[list-page] 局部加载失败，改为整页跳转：', error)
      window.location.assign(url.href)
    } finally {
      if (seq === requestSeq) {
        controller = null
        setLoading(false)
      }
    }
  }

  // 必须挂在 window 的捕获阶段：主题全屏加载遮罩在 document 捕获阶段监听所有站内
  // 链接点击，只有比它更早 preventDefault，它才不会误以为要整页跳转而弹出遮罩
  window.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const target = event.target
    if (!target || !target.closest) return
    const anchor = target.closest(LINK_SELECTOR)
    if (!anchor || !root.contains(anchor)) return
    if (anchor.target && anchor.target !== '_self') return
    if (anchor.hasAttribute('download')) return

    const url = new URL(anchor.href, location.href)
    if (!isListUrl(url)) return
    event.preventDefault()

    // 点的是当前已激活的年份 / 当前页：不重复请求；若有正在加载的任务就取消并还原
    if (isSamePage(url)) {
      cancelLoading()
      return
    }

    if (anchor.closest('#pagination')) scrollToListTop()
    loadListPage(url, { push: true, anchor })
  }, true)

  window.addEventListener('popstate', () => {
    const url = new URL(location.href)
    if (!isListUrl(url)) return
    const currentRoot = document.getElementById(rootId)
    if (!currentRoot || !currentRoot.classList.contains('archive-page')) return

    // 浏览器恢复缓存 / 返回的正是当前已渲染的页：不重复请求
    if (url.pathname + url.search === renderedPath) {
      cancelLoading()
      return
    }
    loadListPage(url, { push: false })
  })
})()
