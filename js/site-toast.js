/* ==========================================================================
   站内轻提示 · 原生 Toast（2026-12-19）
   --------------------------------------------------------------------------
   本地实现，不引 Vue 2 / Element UI / 任何 CDN：样式在 /css/site-toast.css，
   配置由 scripts/site-toast.js 从 _config.butterfly.yml 的 notice 段注入到
   window.BTF_NOTICE。

   接管三处提示：
     1. 代码块右上角「复制」按钮：main.js 复制成功后调用 btf.snackbarShow(text)，
        这里把 btf.snackbarShow 接管，换成「圆形图标 + 标题 + 说明」的卡片；
     2. 选中文字后 Ctrl+C / 右键复制：监听 document 的 copy 事件，
        选中了内容 → 复制成功卡片；没有选中内容 → 复制失败卡片；
     3. 深浅色切换：用 MutationObserver 观察 <html data-theme>，
        不管是右下角日/夜按钮、中控台的外观按钮还是跟随系统变化，
        切换后统一弹出带进度条填充的胶囊：「你已切换为深色模式 / 你已切换为浅色模式」。

   其它主题 Snackbar 文案（如简繁切换）会落到通用信息卡片。
   notice.enable: false 时直接退出、不接管，恢复主题原来的蓝色 Snackbar。
   ========================================================================== */

(() => {
  'use strict'

  if (window.__btfSiteToast) return
  window.__btfSiteToast = true

  const raw = window.BTF_NOTICE || {}
  const defaults = {
    copySuccessTitle: '嘿！复制成功',
    copySuccessMessage: '若要转载请务必保留原文链接！谢谢~',
    copyFailTitle: '咦？复制失败',
    copyFailMessage: '啊噢…你还没有选中内容呢！',
    darkTitle: '你已切换为深色模式',
    lightTitle: '你已切换为浅色模式'
  }
  const messages = Object.assign({}, defaults)
  if (raw.messages && typeof raw.messages === 'object') {
    Object.keys(defaults).forEach(key => {
      const value = raw.messages[key]
      if (typeof value === 'string' && value.trim()) messages[key] = value.trim()
    })
  }

  const config = {
    enable: raw.enable !== false,
    copy: raw.copy !== false,
    modeSwitch: raw.modeSwitch !== false,
    messages
  }
  if (!config.enable) return

  const LAYER_ID = 'btf-toast-layer'
  const MAX_VISIBLE = 4
  const activeToasts = new Map()
  let layer = null

  const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  const ICONS = {
    success: SVG_OPEN + '<path d="m5.6 12.6 4 4 8.8-9.4" stroke-width="2.6"/></svg>',
    error: SVG_OPEN + '<path d="M7 7l10 10M17 7 7 17" stroke-width="2.5"/></svg>',
    info: SVG_OPEN + '<path d="M12 11v5.2" stroke-width="2.2"/><circle cx="12" cy="7.6" r="1.15" fill="currentColor" stroke="none"/></svg>'
  }

  const ensureLayer = () => {
    if (layer && layer.isConnected) return layer
    layer = document.getElementById(LAYER_ID)
    if (!layer) {
      layer = document.createElement('div')
      layer.id = LAYER_ID
      layer.className = 'btf-toast-layer'
      layer.setAttribute('role', 'region')
      layer.setAttribute('aria-label', '站内提示')
      layer.setAttribute('aria-live', 'polite')
      layer.setAttribute('aria-atomic', 'false')
    }
    if (layer.parentNode !== document.body) document.body.appendChild(layer)
    return layer
  }

  const dismiss = (entry, immediate = false) => {
    if (!entry || entry.removed) return
    entry.removed = true
    window.clearTimeout(entry.timer)
    if (activeToasts.get(entry.key) === entry) activeToasts.delete(entry.key)
    const el = entry.el
    el.classList.remove('is-visible')
    el.classList.add('is-leaving')
    if (immediate) {
      el.remove()
      return
    }
    window.setTimeout(() => el.remove(), 400)
  }

  const dismissAll = () => {
    Array.from(activeToasts.values()).forEach(entry => dismiss(entry))
  }

  const buildCard = (type, title, message) => {
    const el = document.createElement('div')
    const safeType = ICONS[type] ? type : 'info'
    el.className = 'btf-toast btf-toast--' + safeType + (message ? '' : ' btf-toast--simple')
    el.setAttribute('role', safeType === 'error' ? 'alert' : 'status')

    const icon = document.createElement('span')
    icon.className = 'btf-toast__icon'
    icon.setAttribute('aria-hidden', 'true')
    icon.innerHTML = ICONS[safeType]
    el.appendChild(icon)

    const content = document.createElement('span')
    content.className = 'btf-toast__content'
    const titleEl = document.createElement('strong')
    titleEl.className = 'btf-toast__title'
    titleEl.textContent = title
    content.appendChild(titleEl)
    if (message) {
      const messageEl = document.createElement('span')
      messageEl.className = 'btf-toast__message'
      messageEl.textContent = message
      content.appendChild(messageEl)
    }
    el.appendChild(content)

    const progress = document.createElement('span')
    progress.className = 'btf-toast__progress'
    progress.setAttribute('aria-hidden', 'true')
    el.appendChild(progress)
    return el
  }

  const buildModeToast = title => {
    const el = document.createElement('div')
    el.className = 'btf-toast btf-toast--mode'
    el.setAttribute('role', 'status')
    const label = document.createElement('span')
    label.className = 'btf-toast__label'
    label.textContent = title
    el.appendChild(label)
    return el
  }

  const show = (options = {}) => {
    if (!config.enable) return null
    const type = options.type === 'mode' ? 'mode' : (ICONS[options.type] ? options.type : 'info')
    const title = String(options.title == null ? '' : options.title).trim()
    const message = type === 'mode' ? '' : String(options.message == null ? '' : options.message).trim()
    if (!title && !message) return null

    const duration = Math.max(1200, Number(options.duration) || (type === 'mode' ? 2400 : 3200))
    const key = String(options.key || (type + ':' + title + '|' + message))
    ensureLayer()

    // 同一个 key 连续触发（连点复制、快速切深浅色）先收掉旧的，避免堆叠
    const previous = activeToasts.get(key)
    if (previous) dismiss(previous, true)

    while (activeToasts.size >= MAX_VISIBLE) {
      const oldest = activeToasts.values().next().value
      if (!oldest) break
      dismiss(oldest, true)
    }

    const el = type === 'mode' ? buildModeToast(title) : buildCard(type, title, message)
    el.dataset.toastKey = key
    el.style.setProperty('--toast-duration', duration + 'ms')

    const entry = { key, el, removed: false, timer: 0 }
    activeToasts.set(key, entry)
    layer.appendChild(el)

    // 先以初始态完成一次布局，再在下一帧加 is-visible，保证进入过渡能触发
    void el.offsetWidth
    window.requestAnimationFrame(() => {
      if (!entry.removed) el.classList.add('is-visible')
    })
    el.addEventListener('click', () => dismiss(entry))
    entry.timer = window.setTimeout(() => dismiss(entry), duration + 40)
    return el
  }

  const showCopySuccess = () => show({
    type: 'success',
    title: config.messages.copySuccessTitle,
    message: config.messages.copySuccessMessage,
    duration: 3200,
    key: 'copy'
  })

  const showCopyFailure = () => show({
    type: 'error',
    title: config.messages.copyFailTitle,
    message: config.messages.copyFailMessage,
    duration: 2800,
    key: 'copy'
  })

  const showModeToast = mode => show({
    type: 'mode',
    title: mode === 'dark' ? config.messages.darkTitle : config.messages.lightTitle,
    duration: 2400,
    key: 'mode'
  })

  window.btfToast = Object.assign(show, { dismissAll })

  /* ---------- 1. 接管主题 Snackbar（代码块复制按钮等） ---------- */

  // 主题把全局配置写成顶层词法常量 `const GLOBAL_CONFIG = {...}`，
  // 它不会挂到 window 上；这里优先读裸变量，读不到再退回 window。
  const GLOBAL =
    (typeof GLOBAL_CONFIG !== 'undefined' && GLOBAL_CONFIG) || window.GLOBAL_CONFIG || {}
  const copyConfig = GLOBAL.copy || {}
  const snackbarConfig = GLOBAL.Snackbar || {}

  const copySuccessTexts = [copyConfig.success, '复制成功'].filter(Boolean)
  const copyFailTexts = [copyConfig.noSupport, copyConfig.error, '浏览器不支持', '复制失败'].filter(Boolean)
  const legacyModeTexts = [
    snackbarConfig.day_to_night,
    snackbarConfig.night_to_day,
    '已切换为深色模式',
    '已切换为浅色模式'
  ].filter(Boolean)

  let originalSnackbarShow = null

  const patchSnackbar = () => {
    if (!window.btf || typeof window.btf.snackbarShow !== 'function') return false
    if (window.btf.snackbarShow.__btfToastPatched) return true

    originalSnackbarShow = window.btf.snackbarShow
    const patched = function (text, showAction = false, duration = 2000) {
      const value = String(text == null ? '' : text).trim()
      if (!value) return

      // 深浅色文案交给 data-theme 观察器统一弹进度胶囊，不重复弹 Snackbar
      if (legacyModeTexts.indexOf(value) !== -1) {
        if (config.modeSwitch) return
        return originalSnackbarShow.apply(this, arguments)
      }

      if (copySuccessTexts.indexOf(value) !== -1 || /^复制成功[!！]?$/.test(value)) {
        if (config.copy) return showCopySuccess()
        return originalSnackbarShow.apply(this, arguments)
      }

      if (copyFailTexts.indexOf(value) !== -1 || /^(复制失败|浏览器不支持)/.test(value)) {
        if (config.copy) return showCopyFailure()
        return originalSnackbarShow.apply(this, arguments)
      }

      const durationMs = Number(duration) > 0 ? Math.max(1600, Number(duration)) : 2000
      return show({
        type: 'info',
        title: value,
        message: '',
        duration: durationMs,
        key: 'snackbar:' + value
      })
    }
    patched.__btfToastPatched = true
    window.btf.snackbarShow = patched
    return true
  }

  if (!patchSnackbar()) {
    let tries = 0
    const retry = window.setInterval(() => {
      tries += 1
      if (patchSnackbar() || tries >= 20) window.clearInterval(retry)
    }, 100)
  }

  /* ---------- 2. 选中文字复制（Ctrl+C / 右键复制） ---------- */

  if (config.copy) {
    const readCopiedText = event => {
      const target = event && event.target
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        try {
          if (typeof target.selectionStart === 'number' && typeof target.selectionEnd === 'number') {
            return String(target.value || '').slice(target.selectionStart, target.selectionEnd)
          }
        } catch (error) {
          // 忽略无法读取选区的 input 类型，继续走 window.getSelection
        }
      }
      if (window.getSelection) {
        const selection = window.getSelection()
        return selection ? selection.toString() : ''
      }
      if (document.selection && document.selection.type !== 'None') {
        return document.selection.createRange().text
      }
      return ''
    }

    document.addEventListener('copy', event => {
      const text = readCopiedText(event)
      if (text && text.length > 0) showCopySuccess()
      else showCopyFailure()
    })
  }

  /* ---------- 3. 深浅色切换 → 进度胶囊 ---------- */

  if (config.modeSwitch && typeof MutationObserver !== 'undefined') {
    const root = document.documentElement
    const normalizeTheme = value => (value === 'dark' || value === 'light' ? value : '')
    let lastTheme = normalizeTheme(root.dataset.theme)

    new MutationObserver(() => {
      const nextTheme = normalizeTheme(root.dataset.theme)
      if (nextTheme === lastTheme) return
      lastTheme = nextTheme
      if (!nextTheme) return
      showModeToast(nextTheme)
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  }
})()
