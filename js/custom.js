(() => {
  const HEADER_SELECTOR = '.post #page-header.post-bg:not(.not-top-img)'
  const CACHE_KEY = 'btf-post-header-color'
  const CACHE_TTL = 12 * 60 * 60 * 1000

  const rgbToHex = ([r, g, b], factor = 1) =>
    `#${[r, g, b]
      .map(value => Math.max(0, Math.min(255, Math.floor(value * factor))).toString(16).padStart(2, '0'))
      .join('')}`

  const normalizeHex = value => {
    if (!value) return null
    const hex = value.startsWith('#') ? value : `#${value}`
    return /^#[0-9a-f]{6}$/i.test(hex) ? hex : null
  }

  const readCache = () => {
    try {
      return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}
    } catch (error) {
      return {}
    }
  }

  const getCachedColor = source => {
    const item = readCache()[source]
    if (!item || (item.expiration && item.expiration <= Date.now())) return null
    return item.value
  }

  const cacheColor = (source, color) => {
    try {
      const cache = readCache()
      cache[source] = { value: color, expiration: Date.now() + CACHE_TTL }
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
    } catch (error) {
      // The header still works when localStorage is unavailable.
    }
  }

  const getAverageColor = image => {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const color = [0, 0, 0]
    let count = 0

    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] < 128) continue
      color[0] += pixels[index]
      color[1] += pixels[index + 1]
      color[2] += pixels[index + 2]
      count++
    }

    return count ? color.map(value => Math.round(value / count)) : null
  }

  const extractColor = source => new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.addEventListener('load', () => {
      try {
        const dominant = window.ColorThief?.getColorSync(image)
        const rgb = dominant ? dominant.array() : getAverageColor(image)
        if (!rgb) throw new Error('Unable to read cover color')
        resolve(rgbToHex(rgb, 0.8))
      } catch (error) {
        reject(error)
      }
    }, { once: true })
    image.addEventListener('error', () => reject(new Error(`Unable to load ${source}`)), { once: true })
    image.src = source
  })

  // 统一写 / 清根节点的封面色变量。
  // --btf-cover-theme 给圆钮、选中色、导航图标做底色；
  // --btf-on-cover 是「亮底上的文字色」，没有封面色时被清除，
  // CSS 那边会回落到深色，避免主题黄底配浅字。
  const setRootCover = color => {
    const root = document.documentElement
    const normalized = normalizeHex(color)
    if (!normalized) {
      root.style.removeProperty('--btf-cover-theme')
      root.style.removeProperty('--btf-on-cover')
      return
    }
    root.style.setProperty('--btf-cover-theme', normalized)
    root.style.setProperty('--btf-on-cover', 'var(--btf-font-color)')
  }

  const clampNumber = (value, min, max) => Math.min(max, Math.max(min, value))

  const rgbToHsl = (r, g, b) => {
    const red = r / 255
    const green = g / 255
    const blue = b / 255
    const max = Math.max(red, green, blue)
    const min = Math.min(red, green, blue)
    const lightness = (max + min) / 2
    const delta = max - min
    let hue = 0
    let saturation = 0

    if (delta) {
      saturation = lightness > 0.5
        ? delta / (2 - max - min)
        : delta / (max + min)
      if (max === red) hue = ((green - blue) / delta + (green < blue ? 6 : 0)) * 60
      else if (max === green) hue = ((blue - red) / delta + 2) * 60
      else hue = ((red - green) / delta + 4) * 60
    }

    return [hue, saturation, lightness]
  }

  const hslToHex = (hue, saturation, lightness) => {
    const normalizedHue = ((hue % 360) + 360) % 360
    const sat = clampNumber(saturation, 0, 1)
    const light = clampNumber(lightness, 0, 1)
    const chroma = (1 - Math.abs(2 * light - 1)) * sat
    const x = chroma * (1 - Math.abs(((normalizedHue / 60) % 2) - 1))
    const offset = light - chroma / 2
    let red = 0
    let green = 0
    let blue = 0

    if (normalizedHue < 60) [red, green, blue] = [chroma, x, 0]
    else if (normalizedHue < 120) [red, green, blue] = [x, chroma, 0]
    else if (normalizedHue < 180) [red, green, blue] = [0, chroma, x]
    else if (normalizedHue < 240) [red, green, blue] = [0, x, chroma]
    else if (normalizedHue < 300) [red, green, blue] = [x, 0, chroma]
    else [red, green, blue] = [chroma, 0, x]

    const toHex = value =>
      Math.round((value + offset) * 255).toString(16).padStart(2, '0')
    return `#${toHex(red)}${toHex(green)}${toHex(blue)}`
  }

  // 文章页资料卡配色：对齐 Lumina 的 profilePaletteFromTheme，
  // 直接把题头主色当作卡片主色，再派生同色系的深色与辅色；
  // 首页轮播仍由 swiper_init.js 按当前封面取色。
  const profilePaletteFromTheme = value => {
    const color = normalizeHex(String(value || '').trim())
    if (!color) return null
    const [red, green, blue] = color.match(/[0-9a-f]{2}/gi).map(part => parseInt(part, 16))
    const [hue, saturation, lightness] = rgbToHsl(red, green, blue)
    const softSaturation = clampNumber(saturation, 0.18, 0.36)
    return {
      accent: color,
      deep: hslToHex(
        hue,
        clampNumber(softSaturation * 0.95, 0.18, 0.34),
        clampNumber(lightness - 0.09, 0.34, 0.56)
      ),
      secondary: hslToHex(
        (hue + 26) % 360,
        clampNumber(softSaturation * 0.95, 0.18, 0.34),
        clampNumber(lightness + 0.03, 0.54, 0.66)
      )
    }
  }

  const applyPostProfileColor = value => {
    const palette = profilePaletteFromTheme(value)
    const card = document.querySelector('.lumina-profile-card')
    if (!palette || !card) return
    card.style.setProperty('--lumina-profile-accent', palette.accent)
    card.style.setProperty('--lumina-profile-deep', palette.deep)
    card.style.setProperty('--lumina-profile-secondary', palette.secondary)
  }

  const cssColorToHex = value => {
    if (!value) return null
    const direct = normalizeHex(value)
    if (direct) return direct

    const rgbMatch = value.match(/^rgba?\(([^)]+)\)$/i)
    if (rgbMatch) {
      const channels = rgbMatch[1].split(/[\s,/]+/).filter(Boolean).map(Number)
      if (
        channels.length >= 3 &&
        channels.slice(0, 3).every(Number.isFinite) &&
        (channels.length < 4 || channels[3] !== 0)
      ) {
        return rgbToHex(channels.slice(0, 3))
      }
    }

    const colorMatch = value.match(/^color\(srgb\s+([^)]+)\)$/i)
    if (colorMatch) {
      const channels = colorMatch[1].split(/[\s/]+/).filter(Boolean).map(Number)
      if (
        channels.length >= 3 &&
        channels.slice(0, 3).every(Number.isFinite) &&
        (channels.length < 4 || channels[3] !== 0)
      ) {
        return rgbToHex(channels.slice(0, 3).map(channel => channel * 255))
      }
    }

    return null
  }

  const readHeaderFallbackColor = header => {
    try {
      const raw = window.getComputedStyle(header).getPropertyValue('--btf-header-theme').trim()
      if (raw) {
        const direct = cssColorToHex(raw)
        if (direct) return direct
        const probe = document.createElement('span')
        probe.style.display = 'none'
        probe.style.color = raw
        if (probe.style.color) {
          document.body.appendChild(probe)
          const resolved = window.getComputedStyle(probe).color
          probe.remove()
          const fromVar = cssColorToHex(resolved)
          if (fromVar) return fromVar
        }
      }
    } catch (error) {
      // 读取不到兜底色时保留卡片默认配色。
    }

    try {
      return cssColorToHex(window.getComputedStyle(header, '::before').backgroundColor)
    } catch (error) {
      return null
    }
  }

  const applyHeaderColor = (header, value) => {
    const color = normalizeHex(value)
    if (!color) {
      header.style.removeProperty('--btf-header-theme')
      header.style.removeProperty('--btf-header-theme-op')
      header.style.removeProperty('--btf-header-theme-op-deep')
      header.style.removeProperty('--btf-nav-hover-text')
      setRootCover(null)
      applyPostProfileColor(readHeaderFallbackColor(header))
      return
    }

    const [r, g, b] = color.match(/[0-9a-f]{2}/gi).map(part => parseInt(part, 16))
    const brightness = Math.round((r * 299 + g * 587 + b * 114) / 1000)
    const adjusted = brightness < 125
      ? rgbToHex([Math.min(r + 50, 255), Math.min(g + 50, 255), Math.min(b + 50, 255)])
      : color

    // 悬停时的文字色：除「接近白」的封面色之外，一律用白字。
    // 阈值定在 200 而不是 150：150 这一档会把浅蓝、浅绿这种仍在中等明度的
    // 封面色判成「亮底」，翻成深字，结果白底黑字一样反差不足还显脏
    // （MvvmLight 那篇的浅蓝封面就是 151，正好卡在线上）。
    // 只有亮度 200 以上（接近白 / 米白）才用深字，那种底白字会真的看不见。
    const [ar, ag, ab] = adjusted.match(/[0-9a-f]{2}/gi).map(part => parseInt(part, 16))
    const tintBrightness = Math.round((ar * 299 + ag * 587 + ab * 114) / 1000)
    header.style.setProperty('--btf-nav-hover-text', tintBrightness >= 200 ? '#1b1c20' : '#ffffff')

    header.style.setProperty('--btf-header-theme', adjusted)
    header.style.setProperty('--btf-header-theme-op', `${adjusted}23`)
    header.style.setProperty('--btf-header-theme-op-deep', `${adjusted}dd`)
    setRootCover(adjusted)
    applyPostProfileColor(adjusted)
  }

  // 首页（以及其它带头图的页面）：从 #page-header 的 background-image 里
  // 取出图片地址，走和文章封面完全相同的取色 / 缓存流程。
  // 这样首页圆钮也能跟着头图主色走，而不是回落成主题黄。
  const initIndexCover = () => {
    const header = document.getElementById('page-header')
    const inline = header && header.getAttribute('style')
    const match = inline && /url\((['"]?)([^'")]+)\1\)/.exec(inline)
    const source = match && match[2]
    if (!source) {
      setRootCover(null)
      return
    }

    const cached = getCachedColor(source)
    if (cached) {
      setRootCover(cached)
      return
    }

    extractColor(source)
      .then(color => {
        const current = document.getElementById('page-header')
        const currentInline = current && current.getAttribute('style')
        // pjax 切页后可能已经不是同一张头图了，别写错颜色
        if (!currentInline || currentInline.indexOf(source) === -1) return
        cacheColor(source, color)
        setRootCover(color)
      })
      .catch(() => setRootCover(null))
  }

  const initHeaderColor = () => {
    const header = document.querySelector(HEADER_SELECTOR)
    if (!header) {
      // 非文章页：首页用 index_img 头图取色；没有头图的页面会清掉封面色
      initIndexCover()
      return
    }

    const cover = header.querySelector('#post-cover')
    const source = cover?.currentSrc || cover?.src
    if (!source) {
      applyHeaderColor(header, null)
      return
    }

    // 缓存键用未经解析的 src（与页头注入的键一致），
    // 这样首帧就能直接命中缓存，不必等图片加载完再取色。
    const cacheKey = cover.getAttribute('src') || source
    const cached = getCachedColor(cacheKey) || (cacheKey !== source ? getCachedColor(source) : null)
    if (cached) {
      applyHeaderColor(header, cached)
      return
    }

    applyPostProfileColor(readHeaderFallbackColor(header))
    extractColor(source)
      .then(color => {
        cacheColor(cacheKey, color)
        const currentHeader = document.querySelector(HEADER_SELECTOR)
        const currentCover = currentHeader?.querySelector('#post-cover')
        if (!currentHeader || !currentCover || (currentCover.getAttribute('src') || currentCover.src) !== cacheKey) return
        applyHeaderColor(currentHeader, color)
      })
      .catch(() => {
        const currentHeader = document.querySelector(HEADER_SELECTOR)
        if (currentHeader) applyHeaderColor(currentHeader, null)
      })
  }

  const initCoverTilt = () => {
    const cover = document.querySelector(`${HEADER_SELECTOR} .post-cover-aside`)
    const canTilt = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!cover || !canTilt || reduceMotion) return

    const updateTilt = event => {
      const rect = cover.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height
      const rotateX = (0.5 - y) * 10
      const rotateY = (x - 0.5) * 10

      cover.style.setProperty('--post-cover-rotate-x', `${rotateX.toFixed(2)}deg`)
      cover.style.setProperty('--post-cover-rotate-y', `${rotateY.toFixed(2)}deg`)
      cover.style.setProperty('--post-cover-img-x', `${(-rotateY).toFixed(2)}px`)
      cover.style.setProperty('--post-cover-img-y', `${rotateX.toFixed(2)}px`)
    }

    const resetTilt = () => {
      cover.style.setProperty('--post-cover-rotate-x', '0deg')
      cover.style.setProperty('--post-cover-rotate-y', '0deg')
      cover.style.setProperty('--post-cover-img-x', '0px')
      cover.style.setProperty('--post-cover-img-y', '0px')
    }

    cover.addEventListener('pointerenter', updateTilt)
    cover.addEventListener('pointermove', updateTilt)
    cover.addEventListener('pointerleave', resetTilt)
    cover.addEventListener('pointercancel', resetTilt)
  }

  /* ---------- 资料卡指针柔光 ----------
     和首页轮播图（swiper_init.js 的 setupGlow）同款：
     指针在卡片上移动时，把位置写成卡片上的 --lumina-glow-x / --lumina-glow-y，
     剩下的内部柔光 + 边缘光束都交给 custom.css「4.26」的样式。
     光层只在指针设备 + 未开启「减少动态效果」时显示；触屏不挂载。 */
  const initProfileGlow = () => {
    const cards = document.querySelectorAll('#aside-content .lumina-profile-card')
    if (!cards.length) return

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const enabled = () => finePointer.matches && !reducedMotion.matches

    cards.forEach(card => {
      if (card.dataset.btfProfileGlow === '1') return
      card.dataset.btfProfileGlow = '1'

      let glow = card.querySelector(':scope > .lumina-profile-glow')
      if (!glow) {
        glow = document.createElement('span')
        glow.className = 'lumina-profile-glow'
        glow.setAttribute('aria-hidden', 'true')
        card.insertBefore(glow, card.firstChild)
      }

      let frame = 0
      let lastX = 0
      let lastY = 0

      const paint = () => {
        frame = 0
        const rect = card.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        const x = Math.min(1, Math.max(0, (lastX - rect.left) / rect.width))
        const y = Math.min(1, Math.max(0, (lastY - rect.top) / rect.height))
        card.style.setProperty('--lumina-glow-x', `${(x * 100).toFixed(2)}%`)
        card.style.setProperty('--lumina-glow-y', `${(y * 100).toFixed(2)}%`)
      }

      const hide = () => {
        if (frame) {
          window.cancelAnimationFrame(frame)
          frame = 0
        }
        card.classList.remove('is-glow-active')
      }

      card.addEventListener('pointermove', event => {
        if (!enabled() || event.pointerType === 'touch') return
        lastX = event.clientX
        lastY = event.clientY
        card.classList.add('is-glow-active')
        if (!frame) frame = window.requestAnimationFrame(paint)
      })
      card.addEventListener('pointerleave', hide)
      card.addEventListener('pointercancel', hide)

      const syncPreference = () => {
        if (!enabled()) hide()
      }
      if (finePointer.addEventListener) finePointer.addEventListener('change', syncPreference)
      if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', syncPreference)
    })
  }

  const initNavMenu = () => {
    const nav = document.getElementById('nav')
    // Butterfly 把文章标题放在 #blog-info 内（overflow:hidden），
    // 这里提升到 #nav 下，才能像 Solitude #page-name 一样居中显示。
    const pageTitle = document.querySelector('#nav #blog-info .nav-page-title')
    if (nav && pageTitle && pageTitle.parentElement !== nav) {
      nav.appendChild(pageTitle)
    }

    // 对齐 Solitude #page-name：点击文章标题胶囊回到顶部，而不是跳回首页。
    const titleLink = document.querySelector('#nav > .nav-page-title')
    if (titleLink && !titleLink.dataset.btfTotopBound) {
      titleLink.dataset.btfTotopBound = 'true'
      titleLink.addEventListener('click', event => {
        event.preventDefault()
        if (window.btf?.scrollToDest) window.btf.scrollToDest(0, 500)
        else window.scrollTo({ top: 0, behavior: 'smooth' })
      })
      titleLink.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        titleLink.click()
      })
    }
  }

  const initNavButtons = () => {
    const randomButton = document.querySelector('#random-post-button > .site-page')
    if (randomButton && !randomButton.dataset.btfRandomBound) {
      randomButton.dataset.btfRandomBound = 'true'
      randomButton.addEventListener('click', event => {
        event.preventDefault()
        let posts = []
        try {
          posts = JSON.parse(randomButton.dataset.randomPosts || '[]')
        } catch (error) {
          posts = []
        }
        if (!posts.length) return
        const target = posts[Math.floor(Math.random() * posts.length)]
        if (window.btf?.pjaxTo) window.btf.pjaxTo(target)
        else window.location.href = target
      })
    }

    const totop = document.getElementById('nav-totop')
    const totopBtn = totop?.querySelector('.totopbtn')
    const percent = totop?.querySelector('#percent')
    if (!totop || !totopBtn || totop.dataset.btfTotopBound) return
    totop.dataset.btfTotopBound = 'true'

    totopBtn.addEventListener('click', event => {
      event.preventDefault()
      if (window.btf?.scrollToDest) window.btf.scrollToDest(0, 500)
      else window.scrollTo({ top: 0, behavior: 'smooth' })
    })

    const updateTotop = () => {
      const docEl = document.documentElement
      const scrollTop = window.scrollY || docEl.scrollTop
      const total = Math.max(
        document.body.scrollHeight,
        docEl.scrollHeight,
        document.body.offsetHeight,
        docEl.offsetHeight,
        document.body.clientHeight,
        docEl.clientHeight
      ) - docEl.clientHeight
      const value = total > 0 ? Math.round((scrollTop / total) * 100) : 0
      const isNearEnd = total - scrollTop < 100
      totop.classList.toggle('long', isNearEnd || value > 90)
      if (percent) {
        percent.textContent = isNearEnd || value > 90
          ? (totop.dataset.backToTop || '返回顶部')
          : value
      }
    }

    window.addEventListener('scroll', updateTotop, { passive: true })
    window.addEventListener('resize', updateTotop)
    updateTotop()
  }

  const initNavTooltip = () => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    let tooltip = document.querySelector('.btf-tooltip')
    if (!tooltip) {
      tooltip = document.createElement('div')
      tooltip.className = 'btf-tooltip'
      tooltip.setAttribute('role', 'tooltip')
      document.body.appendChild(tooltip)
    }

    const hide = () => {
      tooltip.style.opacity = '0'
      tooltip.style.visibility = 'hidden'
    }

    const show = target => {
      const text = target.getAttribute('heotip')
      if (!text) return
      tooltip.textContent = text
      tooltip.style.visibility = 'hidden'
      tooltip.style.opacity = '0'
      tooltip.style.left = '0px'
      tooltip.style.top = '0px'
      tooltip.style.display = 'block'

      const rect = target.getBoundingClientRect()
      const tipRect = tooltip.getBoundingClientRect()
      const gap = 10
      const edge = 12
      const left = Math.max(
        edge,
        Math.min(rect.left + (rect.width - tipRect.width) / 2, window.innerWidth - tipRect.width - edge)
      )
      const top = rect.bottom + gap + tipRect.height > window.innerHeight - edge
        ? Math.max(edge, rect.top - tipRect.height - gap)
        : rect.bottom + gap

      tooltip.style.left = `${Math.round(left)}px`
      tooltip.style.top = `${Math.round(top)}px`
      tooltip.style.visibility = 'visible'
      tooltip.style.opacity = '1'
    }

    document.querySelectorAll('#nav [heotip]').forEach(element => {
      if (element.dataset.btfTooltipBound) return
      element.dataset.btfTooltipBound = 'true'
      element.addEventListener('mouseenter', () => show(element))
      element.addEventListener('mouseleave', hide)
      element.addEventListener('focus', () => show(element))
      element.addEventListener('blur', hide)
    })

    document.querySelectorAll('#nav [role="button"][tabindex]').forEach(element => {
      if (element.dataset.btfKeyBound) return
      element.dataset.btfKeyBound = 'true'
      element.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        element.click()
      })
    })

    window.addEventListener('scroll', hide, { passive: true })
  }

  /* ---------- 页脚「本站已运行」计时 ----------
     数据来自 _config.butterfly.yml 的 aside.card_webinfo.runtime_date，
     格式为 MM/DD/YYYY HH:mm:ss（与侧边栏「运行时间」同源）。 */
  const FOOTER_RUNTIME_ID = 'footer-runtimeshow'
  let footerRuntimeTimer = null

  const parsePublishDate = raw => {
    const text = String(raw || '').trim()
    if (!text) return null
    const matched = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2}):(\d{1,2}))?$/)
    if (matched) {
      const [, month, day, year, hour = 0, minute = 0, second = 0] = matched
      return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second))
    }
    const date = new Date(text.replace(/-/g, '/'))
    return Number.isNaN(date.getTime()) ? null : date
  }

  const formatRuntime = start => {
    const seconds = Math.max(0, Math.floor((Date.now() - start.getTime()) / 1000))
    const years = Math.floor(seconds / (365 * 24 * 3600))
    const days = Math.floor(seconds / (24 * 3600)) % 365
    const hours = Math.floor(seconds / 3600) % 24
    const minutes = Math.floor(seconds / 60) % 60
    const rest = seconds % 60
    const pad = value => String(value).padStart(2, '0')
    const parts = []
    if (years > 0) parts.push(`${years} 年`)
    parts.push(`${days} 天`, `${pad(hours)} 时`, `${pad(minutes)} 分`, `${pad(rest)} 秒`)
    return parts.join(' ')
  }

  const initFooterRuntime = () => {
    const element = document.getElementById(FOOTER_RUNTIME_ID)
    if (!element) return
    const start = parsePublishDate(element.dataset.publishDate)
    if (!start) return
    const render = () => {
      element.textContent = formatRuntime(start)
    }
    render()
    if (footerRuntimeTimer) clearInterval(footerRuntimeTimer)
    footerRuntimeTimer = setInterval(render, 1000)
  }

  const init = () => {
    initHeaderColor()
    initCoverTilt()
    initProfileGlow()
    initNavMenu()
    initNavButtons()
    initNavTooltip()
    initFooterRuntime()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true })
  } else {
    init()
  }

  document.addEventListener('pjax:complete', init)
})()
