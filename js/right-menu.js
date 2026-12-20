/* ==========================================================================
   自定义右键菜单 · 原生本地实现（2026-12-20）
   --------------------------------------------------------------------------
   不依赖 jQuery / Snackbar CDN / 图标字体：
     · 菜单 DOM 由本脚本按需生成，挂在 body 末尾，不改主题的 pug 模板；
     · 图标全部是内联 SVG，不额外请求字体或图片；
     · 轻提示复用站内 /js/site-toast.js 的 btfToast，没有就退回主题 Snackbar；
     · 样式在 /css/right-menu.css，亮 / 暗两套配色都读站点令牌
       （--btf-theme / --btf-theme-muted 等），中控台换色会自动跟随。

   交互约定：
     · 桌面端鼠标右键打开；按住 Ctrl（macOS 可按住 ⌘）再右键保留浏览器原菜单；
     · 触屏 / 移动端不拦截，继续用系统自带的长按菜单，避免影响选字与滚动；
     · 支持 Esc 关闭、方向键 / Home / End 在菜单项间移动焦点、点击外部或滚动关闭；
     · 菜单项根据指针所在位置动态出现：选中文字、输入框、链接、图片各显示对应操作；
     · 常驻操作包含复制地址、站内搜索、版权声明、随便逛逛、文章归档、昼夜切换、
       繁简转换、阅读模式与打开中控台，首页也会是一套完整好用的快捷菜单；
     · 版权声明使用原生 <dialog> 弹窗：文章页读取主题渲染出的版权卡信息，其它页面
       读取构建期注入的站点作者与许可协议，不硬编码站点名或协议。

   与本博客已有功能的衔接：
     · 昼夜切换优先走 window.LUMINA_CONSOLE.applyAppearance 并写回本地偏好，
       与中控台、右下角日/夜按钮保持同步；站点 Toast 会监听 data-theme 自动弹提示；
     · 站内搜索对接 Butterfly 5.7.2 的 #search-button / #search-input，并触发现有
       input 搜索逻辑（不是教程里旧版的 .local-search-box--input）；
     · 阅读模式、繁简转换直接触发主题右下角已有按钮，复用其逻辑；
     · 随机文章读取导航或资料卡上的 data-random-posts，走与站内按钮相同的跳转。
   ========================================================================== */

(() => {
  'use strict'

  if (window.__btfRightMenu) return
  window.__btfRightMenu = true

  const root = document.documentElement
  const MENU_ID = 'btf-right-menu'
  const EDITABLE_TYPES = new Set(['text', 'search', 'url', 'tel', 'email', 'password'])
  const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  const ICONS = {
    back: SVG_OPEN + '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>',
    forward: SVG_OPEN + '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    refresh: SVG_OPEN + '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>',
    top: SVG_OPEN + '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/><path d="M5 4h14"/></svg>',
    copy: SVG_OPEN + '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    search: SVG_OPEN + '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    paste: SVG_OPEN + '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11v6"/><path d="M9 14h6"/></svg>',
    link: SVG_OPEN + '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    external: SVG_OPEN + '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    goTo: SVG_OPEN + '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/><path d="m12 8 4 4-4 4"/></svg>',
    download: SVG_OPEN + '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>',
    maximize: SVG_OPEN + '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/></svg>',
    sun: SVG_OPEN + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    moon: SVG_OPEN + '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    language: SVG_OPEN + '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
    shuffle: SVG_OPEN + '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.8-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.4c1.3 0 2.5.6 3.3 1.7l.4.5"/><path d="M22 18h-5.6c-1.3 0-2.5-.6-3.3-1.7l-.4-.5"/><path d="m18 14 4 4-4 4"/></svg>',
    book: SVG_OPEN + '<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7Z"/></svg>',
    archive: SVG_OPEN + '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
    copyright: SVG_OPEN + '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5a4 4 0 1 0 0 5"/></svg>',
    sliders: SVG_OPEN + '<path d="M4 7h8"/><path d="M16 7h4"/><circle cx="14" cy="7" r="2"/><path d="M4 17h4"/><path d="M12 17h8"/><circle cx="10" cy="17" r="2"/></svg>',
    close: SVG_OPEN + '<path d="m6 6 12 12"/><path d="M18 6 6 18"/></svg>'
  }

  const META = window.BTF_RIGHT_MENU || {}
  let menu = null
  let isOpen = false
  let lastFocused = null
  let closeTimer = 0
  let copyrightDialog = null
  let copyrightState = null

  const isDark = () => root.dataset.theme === 'dark'

  const notify = (type, title, message, duration = 2600) => {
    if (typeof window.btfToast === 'function') {
      window.btfToast({ type, title, message, duration, key: 'right-menu' })
      return
    }
    if (window.btf && typeof window.btf.snackbarShow === 'function') window.btf.snackbarShow(title)
  }

  const prettyUrl = url => {
    try {
      return decodeURI(url)
    } catch (error) {
      return url
    }
  }

  const openNewTab = url => {
    try {
      const win = window.open(url, '_blank')
      if (!win) return false
      try {
        win.opener = null
      } catch (error) {}
      return true
    } catch (error) {
      return false
    }
  }

  const copyText = async text => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch (error) {}
    }
    try {
      const helper = document.createElement('textarea')
      helper.value = text
      helper.setAttribute('readonly', '')
      helper.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;pointer-events:none'
      document.body.appendChild(helper)
      helper.select()
      const copied = document.execCommand('copy')
      helper.remove()
      return copied
    } catch (error) {
      return false
    }
  }

  const copyWithFeedback = async (text, successTitle, successMessage, failMessage) => {
    if (!text) return
    const copied = await copyText(text)
    if (copied) {
      notify('success', successTitle, successMessage, 2600)
      return
    }
    notify('error', '复制失败', failMessage || '浏览器没有允许访问剪贴板，请选中文字后按 Ctrl+C 重试。', 3400)
  }

  const goBack = () => window.history.back()
  const goForward = () => window.history.forward()
  const reloadPage = () => window.location.reload()
  const scrollToTop = () => {
    if (window.btf && typeof window.btf.scrollToDest === 'function') window.btf.scrollToDest(0, 500)
    else window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /* ---------- 昼夜切换：优先走中控台，和站点当前外观保持一致 ---------- */

  const toggleTheme = () => {
    const next = isDark() ? 'light' : 'dark'
    const control = window.LUMINA_CONSOLE
    if (control && typeof control.applyAppearance === 'function') {
      control.applyAppearance(next)
      if (typeof control.applyAccent === 'function') {
        control.applyAccent(control.state && control.state.accent)
      }
      if (typeof control.save === 'function') control.save({ appearance: next })
      return
    }
    if (next === 'dark') {
      if (window.btf && typeof window.btf.activateDarkMode === 'function') window.btf.activateDarkMode()
      else root.dataset.theme = 'dark'
    } else if (window.btf && typeof window.btf.activateLightMode === 'function') {
      window.btf.activateLightMode()
    } else {
      root.dataset.theme = 'light'
    }
    try {
      if (window.btf && window.btf.saveToLocal && typeof window.btf.saveToLocal.set === 'function') {
        window.btf.saveToLocal.set('theme', next, 2)
      }
    } catch (error) {}
  }

  /* ---------- 选中文字：复制 / 站内搜索 ---------- */

  const openSiteSearch = query => {
    const searchButton = document.querySelector('#search-button > .search')
    const input = document.getElementById('search-input')
    if (!searchButton || !input) {
      notify('error', '暂时无法搜索', '当前页面没有可用的站内搜索入口。', 3000)
      return
    }
    searchButton.click()
    const fillQuery = () => {
      if (typeof query === 'string') {
        input.value = query
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      try {
        input.focus({ preventScroll: true })
        if (typeof query === 'string') {
          const end = input.value.length
          input.setSelectionRange(end, end)
        } else {
          input.select()
        }
      } catch (error) {}
    }
    const dialog = document.querySelector('#local-search .search-dialog')
    if (dialog && dialog.style.display === 'flex') fillQuery()
    else window.setTimeout(fillQuery, 180)
  }

  /* ---------- 输入框粘贴：保留光标位置，并派发 input 让站内搜索等逻辑响应 ---------- */

  const insertAtCursor = (field, text, start, end) => {
    try {
      field.focus({ preventScroll: true })
    } catch (error) {
      field.focus()
    }
    const length = field.value.length
    const from = typeof start === 'number' ? Math.min(Math.max(start, 0), length) : length
    const to = typeof end === 'number' ? Math.min(Math.max(end, from), length) : from
    try {
      field.setRangeText(text, from, to, 'end')
    } catch (error) {
      field.value = field.value.slice(0, from) + text + field.value.slice(to)
      const caret = from + text.length
      try {
        field.setSelectionRange(caret, caret)
      } catch (error) {}
    }
    try {
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: text }))
    } catch (error) {
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }

  const pasteInto = async (field, start, end) => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        throw new Error('clipboard unavailable')
      }
      const text = await navigator.clipboard.readText()
      if (typeof text !== 'string' || !text) return
      insertAtCursor(field, text, start, end)
    } catch (error) {
      notify('error', '无法读取剪贴板', '浏览器未授权读取剪贴板，可以改用 Ctrl+V 直接粘贴。', 3600)
    }
  }

  /* ---------- 图片：下载 / 新窗口查看 / 灯箱全屏 / 复制地址 ---------- */

  const imageFileName = (img, absoluteUrl) => {
    try {
      const name = decodeURIComponent(new URL(absoluteUrl).pathname.split('/').pop() || '')
      if (name && /\.[a-z0-9]{2,6}$/i.test(name)) return name
    } catch (error) {}
    const alt = String(img.alt || '').trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40)
    return (alt || 'image') + '.png'
  }

  const triggerDownload = (href, filename) => {
    const link = document.createElement('a')
    link.href = href
    link.download = filename || ''
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const saveImage = async (img, src) => {
    let parsed
    try {
      parsed = new URL(src, window.location.href)
    } catch (error) {
      notify('error', '无法保存图片', '这张图片没有可用的地址。', 3000)
      return
    }
    const filename = imageFileName(img, parsed.href)
    const direct = parsed.protocol === 'data:' || parsed.protocol === 'blob:' || parsed.origin === window.location.origin
    if (direct) {
      triggerDownload(parsed.href, filename)
      notify('success', '已开始保存图片', filename, 2400)
      return
    }
    // 外站图床（本站文章图片多来自博客园图床）：先尝试取回二进制再本地另存，
    // 图床没放开跨域时退回新标签页打开原图，由浏览器自身完成显示 / 保存。
    try {
      const response = await window.fetch(parsed.href, { mode: 'cors', credentials: 'omit' })
      if (!response.ok) throw new Error('http ' + response.status)
      const blob = await response.blob()
      if (!blob || !blob.size) throw new Error('empty image')
      const objectUrl = window.URL.createObjectURL(blob)
      triggerDownload(objectUrl, filename)
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 15000)
      notify('success', '已开始保存图片', filename, 2400)
    } catch (error) {
      if (openNewTab(parsed.href)) {
        notify('info', '已在新标签页打开原图', '浏览器直接显示图片时，按 Ctrl+S 或右键图片另存即可。', 4200)
      } else {
        notify('error', '无法直接下载这张图片', '图片来自外站图床，可按住 Ctrl 再右键，用浏览器原生菜单保存。', 4400)
      }
    }
  }

  const zoomImage = (img, gallery, src) => {
    try {
      if (gallery) {
        gallery.click()
        return
      }
      if (window.Fancybox && typeof window.Fancybox.show === 'function') {
        window.Fancybox.show([{ src, type: 'image' }])
        return
      }
    } catch (error) {}
    if (!openNewTab(src)) notify('error', '无法全屏查看', '浏览器拦截了新窗口，请允许本站打开新标签页。', 3200)
  }

  /* ---------- 随机文章 / 繁简转换 / 阅读模式 ---------- */

  const collectRandomPosts = () => {
    const nodes = document.querySelectorAll('#random-post-button [data-random-posts], .lumina-random-post[data-random-posts]')
    for (let index = 0; index < nodes.length; index += 1) {
      try {
        const list = JSON.parse(nodes[index].dataset.randomPosts || '[]')
        if (Array.isArray(list) && list.length) return list.filter(item => typeof item === 'string' && item)
      } catch (error) {}
    }
    return []
  }

  const openRandomPost = () => {
    let posts = collectRandomPosts()
    if (!posts.length) {
      notify('info', '暂时没有可逛的文章', '博客里还没有公开文章，先四处看看别的吧。', 2800)
      return
    }
    if (posts.length > 1) {
      const current = decodeURI(window.location.pathname)
      const others = posts.filter(item => {
        try {
          return decodeURI(new URL(item, window.location.href).pathname) !== current
        } catch (error) {
          return true
        }
      })
      if (others.length) posts = others
    }
    const target = posts[Math.floor(Math.random() * posts.length)]
    if (window.btf && typeof window.btf.pjaxTo === 'function') window.btf.pjaxTo(target)
    else window.location.href = target
  }

  const triggerTranslate = () => {
    const button = document.getElementById('translateLink')
    if (button) button.click()
    else notify('info', '暂未开启繁简转换', '当前页面没有繁简转换按钮。', 2600)
  }

  /* ---------- 版权声明：文章页读取主题版权卡，其它页面使用构建期站点信息 ---------- */

  const textFrom = (scope, selector) => {
    if (!scope) return ''
    const node = scope.querySelector(selector)
    return node ? String(node.textContent || '').trim() : ''
  }

  const copyrightItemValue = (scope, wantedLabel) => {
    if (!scope) return ''
    const items = Array.from(scope.querySelectorAll('.post-copyright__item'))
    for (let index = 0; index < items.length; index += 1) {
      const label = textFrom(items[index], '.post-copyright__label')
      if (label === wantedLabel) return textFrom(items[index], '.post-copyright__value')
    }
    return ''
  }

  const copyrightInfo = () => {
    const canonical = document.querySelector('link[rel="canonical"]')
    const currentUrl = canonical && canonical.href ? canonical.href : window.location.href.split('#')[0]
    const card = document.querySelector('#post .post-copyright')
    const isPost = !!document.getElementById('post')
    const siteTitle = META.siteTitle ||
      textFrom(document, '.site-name') ||
      document.title.split('|')[0].trim()
    const fallbackAuthor = META.author ||
      textFrom(document, '.lumina-profile-name') ||
      siteTitle
    if (!card) {
      return {
        isPost,
        url: currentUrl,
        title: isPost ? textFrom(document, '#post .post-title') : '',
        author: fallbackAuthor,
        published: '',
        updated: '',
        license: META.license || '',
        licenseUrl: META.licenseUrl || '',
        siteTitle
      }
    }
    const link = card.querySelector('.post-copyright__link')
    const licenseLink = card.querySelector('.post-copyright__license')
    return {
      isPost: true,
      url: link && link.href ? link.href : currentUrl,
      title: textFrom(card, '.post-copyright__title') || textFrom(document, '#post .post-title'),
      author: copyrightItemValue(card, '作者') || fallbackAuthor,
      published: copyrightItemValue(card, '发布于'),
      updated: copyrightItemValue(card, '更新于'),
      license: textFrom(card, '.post-copyright__license') || META.license || '',
      licenseUrl: licenseLink && licenseLink.href ? licenseLink.href : (META.licenseUrl || ''),
      siteTitle
    }
  }

  const makeNode = (tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (typeof text === 'string') node.textContent = text
    return node
  }

  const licenseDescription = info => {
    if (!info.license) return '版权归作者所有；转载请注明作者与原文链接，未经许可请勿用于商业用途。'
    if (/BY-NC-SA/i.test(info.license)) {
      return `许可协议为 ${info.license}：署名、非商业性使用、相同方式共享。`
    }
    return `除特别注明外，适用 ${info.license} 许可协议；商业转载或合作请联系作者。`
  }

  const closeCopyrightDialog = () => {
    if (!copyrightDialog) return
    if (copyrightDialog.open && typeof copyrightDialog.close === 'function') copyrightDialog.close()
    else copyrightDialog.removeAttribute('open')
  }

  const ensureCopyrightDialog = () => {
    if (copyrightDialog && copyrightDialog.isConnected) return copyrightDialog
    const dialog = document.createElement('dialog')
    dialog.id = 'btf-copyright-dialog'
    dialog.className = 'btf-cp'
    dialog.setAttribute('aria-labelledby', 'btf-cp-title')
    dialog.setAttribute('aria-describedby', 'btf-cp-lead')
    dialog.innerHTML =
      '<div class="btf-cp__head">' +
        `<span class="btf-cp__badge" aria-hidden="true">${ICONS.copyright}</span>` +
        '<div class="btf-cp__heading">' +
          '<span class="btf-cp__eyebrow">内容使用规范</span>' +
          '<h2 class="btf-cp__title" id="btf-cp-title">版权声明</h2>' +
        '</div>' +
        `<button type="button" class="btf-cp__close" data-cp-action="close" aria-label="关闭版权声明" title="关闭">${ICONS.close}</button>` +
      '</div>' +
      '<div class="btf-cp__body">' +
        '<p class="btf-cp__lead" id="btf-cp-lead"></p>' +
        '<dl class="btf-cp__meta"></dl>' +
        '<p class="btf-cp__note"></p>' +
      '</div>' +
      '<div class="btf-cp__foot">' +
        '<button type="button" class="btf-cp__btn" data-cp-action="close">关闭</button>' +
        '<button type="button" class="btf-cp__btn btf-cp__btn--primary" data-cp-action="copy">复制原文链接</button>' +
      '</div>'
    dialog.addEventListener('click', event => {
      if (event.target === dialog) closeCopyrightDialog()
    })
    dialog.addEventListener('cancel', event => {
      event.preventDefault()
      closeCopyrightDialog()
    })
    dialog.addEventListener('click', event => {
      const action = event.target instanceof Element
        ? event.target.closest('[data-cp-action]')
        : null
      if (!action) return
      const name = action.getAttribute('data-cp-action')
      if (name === 'close') {
        closeCopyrightDialog()
        return
      }
      if (name !== 'copy' || !copyrightState) return
      const { url, copyTitle } = copyrightState
      closeCopyrightDialog()
      window.setTimeout(() => {
        copyWithFeedback(
          prettyUrl(url),
          copyTitle,
          '链接已放进剪贴板，分享时记得保留作者与原文出处。'
        )
      }, 0)
    })
    document.body.appendChild(dialog)
    copyrightDialog = dialog
    return dialog
  }

  const appendMetaRow = (list, key, valueNode) => {
    const row = makeNode('div', 'btf-cp__row')
    row.appendChild(makeNode('dt', 'btf-cp__key', key))
    const value = makeNode('dd', 'btf-cp__val')
    if (valueNode instanceof Node) value.appendChild(valueNode)
    else value.textContent = valueNode
    row.appendChild(value)
    list.appendChild(row)
  }

  const makeExternalLink = (label, href) => {
    const link = makeNode('a', '', label)
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    return link
  }

  const openCopyrightDialog = () => {
    const dialog = ensureCopyrightDialog()
    if (dialog.open) closeCopyrightDialog()
    const info = copyrightInfo()
    copyrightState = {
      url: info.url,
      copyTitle: info.isPost ? '原文链接已复制' : '页面地址已复制'
    }

    dialog.querySelector('#btf-cp-lead').textContent = info.isPost
      ? `《${info.title || '本文'}》由 ${info.author} 创作并发布在「${info.siteTitle}」，转载请注明作者与原文链接。`
      : `「${info.siteTitle}」的原创内容除特别注明外，均由 ${info.author} 创作，转载请注明作者与原文链接。`

    const meta = dialog.querySelector('.btf-cp__meta')
    meta.textContent = ''
    appendMetaRow(meta, '内容作者', info.author)
    const published = info.published && info.updated && info.published !== info.updated
      ? `${info.published}（更新于 ${info.updated}）`
      : info.published
    if (info.isPost && published) appendMetaRow(meta, '发布时间', published)
    const displayUrl = prettyUrl(info.url)
    const urlNode = info.url ? makeExternalLink(displayUrl, info.url) : displayUrl
    appendMetaRow(meta, info.isPost ? '原文地址' : '页面地址', urlNode)
    if (info.license) {
      const licenseNode = info.licenseUrl
        ? makeExternalLink(info.license, info.licenseUrl)
        : info.license
      appendMetaRow(meta, '许可协议', licenseNode)
    } else {
      appendMetaRow(meta, '许可协议', '版权归作者所有')
    }

    dialog.querySelector('.btf-cp__note').textContent = licenseDescription(info)
    const copyButton = dialog.querySelector('[data-cp-action="copy"]')
    copyButton.textContent = info.isPost ? '复制原文链接' : '复制页面地址'
    copyButton.setAttribute('aria-label', copyButton.textContent)

    document.body.appendChild(dialog)
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
  }

  /* ---------- 根据右击位置组装菜单 ---------- */

  const editableFrom = target => {
    const field = target.closest('textarea, input')
    if (!field || field.disabled || field.readOnly) return null
    if (field.tagName === 'INPUT') {
      const type = String(field.getAttribute('type') || 'text').trim().toLowerCase()
      if (!EDITABLE_TYPES.has(type)) return null
    }
    return field
  }

  const selectedTextFrom = editable => {
    if (editable) {
      if (typeof editable.selectionStart === 'number' && editable.selectionEnd > editable.selectionStart) {
        return editable.value.slice(editable.selectionStart, editable.selectionEnd)
      }
      return ''
    }
    const selection = window.getSelection()
    return selection ? selection.toString() : ''
  }

  const quickGroup = () => ({
    kind: 'quick',
    items: [
      { id: 'back', label: '后退', icon: 'back', action: goBack },
      { id: 'forward', label: '前进', icon: 'forward', action: goForward },
      { id: 'refresh', label: '刷新页面', icon: 'refresh', action: reloadPage },
      { id: 'top', label: '回到顶部', icon: 'top', action: scrollToTop }
    ]
  })

  const selectionGroup = text => {
    if (!text || !text.trim()) return null
    const query = text.trim().replace(/\s+/g, ' ')
    const items = [{
      id: 'copy-selection',
      label: '复制',
      icon: 'copy',
      action: () => copyWithFeedback(text, '已复制选中文字', '内容已放进剪贴板，可以随时粘贴使用。')
    }]
    if (document.querySelector('#search-button > .search') && document.getElementById('search-input')) {
      items.push({
        id: 'search-selection',
        label: '站内搜索',
        icon: 'search',
        action: () => openSiteSearch(query)
      })
    }
    return { kind: 'selection', items }
  }

  const editGroup = (editable, start, end) => {
    if (!editable) return null
    return {
      kind: 'edit',
      items: [{
        id: 'paste',
        label: '粘贴',
        icon: 'paste',
        action: () => pasteInto(editable, start, end)
      }]
    }
  }

  const pageGroup = (includeSearch = true) => {
    const canonical = document.querySelector('link[rel="canonical"]')
    const href = canonical && canonical.href ? canonical.href : window.location.href.split('#')[0]
    const isPost = !!document.getElementById('post')
    const items = [{
      id: 'copy-address',
      label: '复制地址',
      icon: 'copy',
      action: () => copyWithFeedback(
        prettyUrl(href),
        isPost ? '文章地址已复制' : '页面地址已复制',
        '链接已放进剪贴板，快分享给朋友吧。'
      )
    }]
    if (includeSearch && document.querySelector('#search-button > .search') && document.getElementById('search-input')) {
      items.push({
        id: 'site-search',
        label: '站内搜索',
        icon: 'search',
        action: () => openSiteSearch()
      })
    }
    items.push({
      id: 'copyright',
      label: '版权声明',
      icon: 'copyright',
      action: openCopyrightDialog
    })
    return { kind: 'page', items }
  }

  const linkGroup = (anchor, img) => {
    const raw = (anchor.getAttribute('href') || '').trim()
    if (!raw || /^javascript:/i.test(raw)) return null
    // 图片外层的 Fancybox 灯箱链接交给图片操作组处理，不再重复显示链接项
    if (img && (anchor.hasAttribute('data-fancybox') || anchor.classList.contains('fancybox'))) return null
    let href
    try {
      href = new URL(raw, document.baseURI).href
    } catch (error) {
      return null
    }
    if (!/^(https?:|mailto:|tel:)/i.test(href)) return null
    return {
      kind: 'link',
      items: [
        {
          id: 'open-link-new',
          label: '在新窗口打开',
          icon: 'external',
          action: () => {
            if (!openNewTab(href)) notify('error', '无法打开新窗口', '浏览器拦截了新标签页，请允许本站打开新窗口后重试。', 3200)
          }
        },
        {
          id: 'open-link',
          label: '转到链接',
          icon: 'goTo',
          action: () => { window.location.href = href }
        },
        {
          id: 'copy-link',
          label: '复制链接',
          icon: 'copy',
          action: () => copyWithFeedback(prettyUrl(href), '链接已复制', '链接地址已放进剪贴板。')
        }
      ]
    }
  }

  const imageGroup = img => {
    const src = img.currentSrc || img.src
    if (!src) return null
    const gallery = img.closest('a[data-fancybox], a.fancybox')
    const items = [
      {
        id: 'save-image',
        label: '保存图片',
        icon: 'download',
        action: () => saveImage(img, src)
      },
      {
        id: 'open-image-new',
        label: '在新窗口打开',
        icon: 'external',
        action: () => {
          if (!openNewTab(src)) notify('error', '无法打开新窗口', '浏览器拦截了新标签页，请允许本站打开新窗口后重试。', 3200)
        }
      },
      {
        id: 'zoom-image',
        label: '全屏查看',
        icon: 'maximize',
        action: () => zoomImage(img, gallery, src)
      },
      {
        id: 'copy-image',
        label: '复制图片地址',
        icon: 'copy',
        action: () => copyWithFeedback(prettyUrl(src), '图片地址已复制', '图片地址已放进剪贴板。')
      }
    ]
    // 非灯箱图片（例如头像）点击只会跳转链接，不提供会误导的全屏项
    if (!gallery) items.splice(2, 1)
    return { kind: 'image', items }
  }

  const generalGroup = () => {
    const dark = isDark()
    const items = [
      {
        id: 'random-post',
        label: '随便逛逛',
        icon: 'shuffle',
        action: openRandomPost
      },
      {
        id: 'archive',
        label: '文章归档',
        icon: 'archive',
        action: () => {
          const target = META.archive || '/archives/'
          if (window.btf && typeof window.btf.pjaxTo === 'function') window.btf.pjaxTo(target)
          else window.location.href = target
        }
      },
      {
        id: 'toggle-theme',
        label: dark ? '切换为浅色' : '切换为深色',
        icon: dark ? 'sun' : 'moon',
        action: toggleTheme
      }
    ]
    if (document.getElementById('translateLink')) {
      items.push({
        id: 'translate',
        label: '繁简转换',
        icon: 'language',
        action: triggerTranslate
      })
    }
    const reading = document.body.classList.contains('read-mode')
    const exitRead = document.querySelector('.exit-readmode')
    const readButton = document.getElementById('readmode')
    if ((reading && exitRead) || readButton) {
      items.push({
        id: 'read-mode',
        label: reading ? '退出阅读模式' : '阅读模式',
        icon: 'book',
        action: () => {
          if (reading && exitRead) exitRead.click()
          else if (readButton) readButton.click()
        }
      })
    }
    if (document.getElementById('console-button')) {
      items.push({
        id: 'open-console',
        label: '打开中控台',
        icon: 'sliders',
        action: () => {
          const panel = document.getElementById('lumina-console')
          if (!panel || !panel.classList.contains('is-open')) {
            document.getElementById('console-button').click()
          }
        }
      })
    }
    return { kind: 'general', items }
  }

  const buildGroups = target => {
    const groups = [quickGroup()]
    const editable = editableFrom(target)
    const selection = selectedTextFrom(editable)
    const snapshot = editable
      ? {
          start: typeof editable.selectionStart === 'number' ? editable.selectionStart : editable.value.length,
          end: typeof editable.selectionEnd === 'number' ? editable.selectionEnd : editable.value.length
        }
      : null
    const img = target.closest('img')
    const anchor = target.closest('a[href]')
    const link = anchor ? linkGroup(anchor, img) : null
    const selectionActions = selectionGroup(selection)
    const contextual = [
      selectionActions,
      editGroup(editable, snapshot && snapshot.start, snapshot && snapshot.end)
    ]
    contextual.forEach(group => {
      if (group && group.items.length) groups.push(group)
    })
    if (link && link.items.length) groups.push(link)
    if (img) {
      const image = imageGroup(img)
      if (image && image.items.length) groups.push(image)
    }
    // 选中文字时「站内搜索」已经在选区操作里，页面组不再重复显示
    groups.push(pageGroup(!selectionActions))
    const general = generalGroup()
    if (general.items.length) groups.push(general)
    return groups
  }

  /* ---------- 菜单渲染与定位 ---------- */

  const buildMenu = groups => {
    menu.textContent = ''
    groups.forEach(group => {
      const section = document.createElement('div')
      section.className = 'btf-rm__group btf-rm__group--' + group.kind
      section.setAttribute('role', 'group')
      group.items.forEach(item => {
        const quick = group.kind === 'quick'
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'btf-rm__item' + (quick ? ' btf-rm__item--icon' : '')
        button.dataset.action = item.id
        button.setAttribute('role', 'menuitem')
        button.setAttribute('aria-label', item.label)
        if (item.id === 'copyright') button.setAttribute('aria-haspopup', 'dialog')
        button.title = item.label
        const icon = document.createElement('span')
        icon.className = 'btf-rm__icon'
        icon.setAttribute('aria-hidden', 'true')
        icon.innerHTML = ICONS[item.icon] || ''
        button.appendChild(icon)
        if (!quick) {
          const label = document.createElement('span')
          label.className = 'btf-rm__label'
          label.textContent = item.label
          button.appendChild(label)
        }
        button.addEventListener('click', event => {
          event.preventDefault()
          event.stopPropagation()
          runItem(item)
        })
        section.appendChild(button)
      })
      menu.appendChild(section)
    })
    menu.dataset.context = groups.map(group => group.kind).join(' ')
  }

  const runItem = item => {
    const action = item.action
    closeMenu()
    window.setTimeout(() => {
      try {
        const result = action()
        if (result && typeof result.then === 'function') {
          result.catch(error => {
            console.error('[right-menu]', error)
            notify('error', '操作没有完成', '刚才那一步遇到了一点问题，请再试一次。', 3000)
          })
        }
      } catch (error) {
        console.error('[right-menu]', error)
        notify('error', '操作没有完成', '刚才那一步遇到了一点问题，请再试一次。', 3000)
      }
    }, 0)
  }

  const closeMenu = (options = {}) => {
    if (!menu || !isOpen) return
    isOpen = false
    const previous = lastFocused
    lastFocused = null
    menu.classList.remove('is-open')
    if (options.restoreFocus && previous && typeof previous.focus === 'function' && document.contains(previous)) {
      previous.focus({ preventScroll: true })
    } else if (menu.contains(document.activeElement)) {
      document.activeElement.blur()
    }
    window.clearTimeout(closeTimer)
    closeTimer = window.setTimeout(() => {
      if (!isOpen && menu) {
        menu.hidden = true
        menu.textContent = ''
      }
    }, 180)
  }

  const openMenu = (event, groups, target) => {
    buildMenu(groups)
    window.clearTimeout(closeTimer)
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    menu.hidden = false
    menu.classList.remove('is-open')
    menu.style.left = '0px'
    menu.style.top = '0px'
    const width = menu.offsetWidth
    const height = menu.offsetHeight
    const pad = 10
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight

    let x = event.clientX
    let y = event.clientY
    // 键盘菜单键 / Shift+F10 触发时没有鼠标坐标，贴着目标元素弹出
    if (event.button === 0 && event.clientX === 0 && event.clientY === 0 && target && typeof target.getBoundingClientRect === 'function') {
      const rect = target.getBoundingClientRect()
      x = rect.left + 16
      y = rect.bottom + 2
    }

    let flipX = false
    let flipY = false
    if (x + width > viewportWidth - pad) {
      x -= width
      flipX = true
    }
    if (y + height > viewportHeight - pad) {
      y -= height
      flipY = true
    }
    x = Math.max(pad, Math.min(x, viewportWidth - width - pad))
    y = Math.max(pad, Math.min(y, viewportHeight - height - pad))
    menu.style.left = Math.round(x) + 'px'
    menu.style.top = Math.round(y) + 'px'
    menu.style.transformOrigin = `${flipX ? 'right' : 'left'} ${flipY ? 'bottom' : 'top'}`
    isOpen = true
    menu.focus({ preventScroll: true })
    window.requestAnimationFrame(() => {
      if (isOpen) menu.classList.add('is-open')
    })
  }

  /* ---------- 全局事件 ---------- */

  const onContextMenu = event => {
    if (event.ctrlKey || event.metaKey) return
    if (typeof event.pointerType === 'string' && event.pointerType === 'touch') return
    // 版权弹窗在浏览器顶层，右键菜单无法盖到它上面；弹窗打开时交还原生菜单
    const modal = document.getElementById('btf-copyright-dialog')
    if (modal && modal.open) return
    const rawTarget = event.target
    const target = rawTarget instanceof Element ? rawTarget : rawTarget && rawTarget.parentElement
    if (!target || typeof target.closest !== 'function') return
    if (menu && menu.contains(target)) return
    const groups = buildGroups(target)
    if (!groups.length) return
    event.preventDefault()
    event.stopPropagation()
    openMenu(event, groups, target)
  }

  const onKeyDown = event => {
    if (!isOpen || !menu) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeMenu({ restoreFocus: true })
      return
    }
    if (event.key === 'Tab') {
      closeMenu()
      return
    }
    const items = Array.from(menu.querySelectorAll('.btf-rm__item'))
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = current === -1 ? (step === 1 ? 0 : items.length - 1) : (current + step + items.length) % items.length
      items[next].focus()
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      event.stopPropagation()
      const edge = event.key === 'Home' ? items[0] : items[items.length - 1]
      if (edge) edge.focus()
    }
  }

  const bindGlobalEvents = () => {
    document.addEventListener('contextmenu', onContextMenu)
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('pointerdown', event => {
      if (!isOpen || !menu) return
      if (event.target instanceof Node && menu.contains(event.target)) return
      closeMenu()
    }, true)
    window.addEventListener('wheel', event => {
      if (!isOpen || !menu) return
      if (event.target instanceof Node && menu.contains(event.target)) return
      closeMenu()
    }, { passive: true, capture: true })
    const onScroll = event => {
      if (!isOpen || !menu) return
      if (event.target instanceof Node && menu.contains(event.target)) return
      closeMenu()
    }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', () => closeMenu(), { passive: true })
    window.addEventListener('blur', () => closeMenu())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) closeMenu()
    })
    document.addEventListener('pjax:send', () => {
      closeMenu()
      closeCopyrightDialog()
    })
  }

  const boot = () => {
    if (!document.body || menu) return
    menu = document.createElement('div')
    menu.id = MENU_ID
    menu.className = 'btf-rm'
    menu.setAttribute('role', 'menu')
    menu.setAttribute('aria-label', '页面快捷菜单')
    menu.tabIndex = -1
    menu.hidden = true
    menu.addEventListener('pointerdown', event => event.stopPropagation())
    menu.addEventListener('click', event => event.stopPropagation())
    document.body.appendChild(menu)
    bindGlobalEvents()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true })
  } else {
    boot()
  }
})()
