/* 中控台：总览仪表盘 + 外观设置
 *
 * 状态与「首帧生效」的逻辑由构建期注入（scripts/lumina-console.js），
 * 站点数据也在同一处生成（window.LUMINA_CONSOLE.site），
 * 这里只负责把面板画出来、把交互接上。
 */

(() => {
  const CONSOLE = window.LUMINA_CONSOLE
  if (!CONSOLE) return

  const {
    presets,
    fonts,
    state,
    defaults,
    isDark,
    applyAccent,
    applyFonts,
    applyAppearance,
    applyHeadingStyle,
    applyDarkPattern,
    save
  } = CONSOLE

  const site = CONSOLE.site || {}
  const stats = site.stats || {}
  const posts = Array.isArray(site.posts) ? site.posts : []
  const categories = Array.isArray(site.categories) ? site.categories : []
  const tags = Array.isArray(site.tags) ? site.tags : []
  const links = site.links || {}
  const HEATMAP_WEEKS = Math.max(1, Number(site.heatmapWeeks) || 26)
  const NOTE_TEXT = String(site.motto || '春煦景明 · 记录生活与成长，愿这里的文字对你有帮助。').trim()

  const button = document.getElementById('console-button')
  if (!button) return

  // ---------- 图标 ----------
  const svg = (content, extraClass) =>
    `<svg class="lumina-console__icon${extraClass ? ' ' + extraClass : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`

  const ICONS = {
    sliders: svg('<path d="M4 7h8"/><path d="M16 7h4"/><circle cx="14" cy="7" r="2"/><path d="M4 17h4"/><path d="M12 17h8"/><circle cx="10" cy="17" r="2"/>'),
    display: svg('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>'),
    palette: svg('<path d="M12 3a9 9 0 0 0 0 18h1.5a1.5 1.5 0 0 0 0-3H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 21 9.5 6.5 6.5 0 0 0 14.5 3H12Z"/><circle cx="7.5" cy="10" r="1"/><circle cx="10" cy="6.5" r="1"/><circle cx="14" cy="6.5" r="1"/>'),
    image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>'),
    type: svg('<path d="M5 6h14M12 6v13M9 19h6"/>'),
    heading: svg('<path d="M5 5v14"/><path d="M19 5v14"/><path d="M5 12h14"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'),
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>'),
    system: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18"/>'),
    check: svg('<path d="m5 12 4.5 4.5L19 7"/>').replace('stroke-width="1.8"', 'stroke-width="2.2"'),
    dashboard: svg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>'),
    refresh: svg('<path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.4"/><path d="M4 4v4.4h4.4"/><path d="M4 13a8 8 0 0 0 14.3 4.3L20 15.6"/><path d="M20 20v-4.4h-4.4"/>'),
    close: svg('<path d="m6 6 12 12"/><path d="m18 6-12 12"/>'),
    arrow: svg('<path d="M5 12h13"/><path d="m12 6 6 6-6 6"/>'),
    calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M3 10h18"/>'),
    article: svg('<path d="M6 3h9l4 4v14H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="m14 3 5 5"/><path d="M8.5 13h7"/><path d="M8.5 17h5"/>'),
    tag: svg('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2"/>'),
    folder: svg('<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h5l2 2.5h8A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'),
    pen: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
    sparkles: svg('<path d="M12 3.5 13.7 8.3 18.5 10 13.7 11.7 12 16.5 10.3 11.7 5.5 10 10.3 8.3Z"/><path d="m18.5 15.5.9 2.5 2.6.9-2.6.9-.9 2.5-.9-2.5-2.6-.9 2.6-.9Z"/>'),
    cube: svg('<path d="M12 2.7 19.74 7v10L12 21.3 4.26 17V7Z"/><path d="M4.26 7 12 11.3 19.74 7"/><path d="M12 11.3v10"/>'),
    feather: svg('<path d="M20.2 3.8c-2.2-2.2-6.6-.8-9.6 2.2L5 11.6V19h7.4l5.6-5.6c3-3 4.4-7.4 2.2-9.6Z"/><path d="M16 8 2 22"/><path d="M17.5 15H9"/>')
  }

  // ---------- 文本与格式 ----------
  const pad2 = value => String(value).padStart(2, '0')

  const escapeHtml = value =>
    String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const escapeAttr = escapeHtml

  const formatMonthDay = timestamp => {
    if (!timestamp) return ''
    const date = new Date(timestamp)
    if (Number.isNaN(date.getTime())) return ''
    return `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}`
  }

  const formatUpdated = timestamp => {
    const date = new Date(timestamp || Date.now())
    if (Number.isNaN(date.getTime())) return ''
    return `更新于 ${pad2(date.getMonth() + 1)}/${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  }

  const formatWords = count => {
    if (!count || !Number.isFinite(count)) return '—'
    if (count >= 10000) {
      const value = (count / 10000).toFixed(1).replace(/\.0$/, '')
      return `${value} 万字`
    }
    return `${Math.round(count).toLocaleString('zh-CN')} 字`
  }

  const formatRuntimeDays = start => {
    if (!start) return '—'
    const days = Math.max(0, Math.floor((Date.now() - start) / 86400000))
    return `${days} 天`
  }

  const greeting = () => {
    const hour = new Date().getHours()
    if (hour < 5) return '夜深了'
    if (hour < 11) return '上午好'
    if (hour < 14) return '中午好'
    if (hour < 18) return '下午好'
    return '晚上好'
  }

  const dayKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

  const getHeatmapRange = () => {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const monday = new Date(today)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    const start = new Date(monday)
    start.setDate(start.getDate() - (HEATMAP_WEEKS - 1) * 7)
    const end = new Date(today)
    end.setHours(23, 59, 59, 999)
    return { start, end }
  }

  // ---------- 面板骨架 ----------
  const METRICS = [
    { key: 'posts', label: '文章总数', icon: ICONS.article },
    { key: 'categories', label: '文章分类', icon: ICONS.folder },
    { key: 'tags', label: '文章标签', icon: ICONS.tag },
    { key: 'runtime', label: '运行天数', icon: ICONS.clock },
    { key: 'words', label: '累计字数', icon: ICONS.pen }
  ]

  const metricHtml = METRICS.map(metric => `
    <span class="lumina-console__metric" data-cp-metric-item="${metric.key}">
      <span class="lumina-console__metric-icon">${metric.icon}</span>
      <span class="lumina-console__metric-label">${metric.label}</span>
      <strong class="lumina-console__metric-value" data-cp-metric="${metric.key}">—</strong>
    </span>
  `).join('')

  const APPEARANCES = [
    { key: 'light', label: '浅色', icon: ICONS.sun },
    { key: 'dark', label: '深色', icon: ICONS.moon },
    { key: 'system', label: '跟随系统', icon: ICONS.system }
  ]

  const HEADING_OPTIONS = [
    { key: 'savor', label: 'Savor 配色', icon: ICONS.sparkles, title: '多彩标题：六级固定配色 + 点阵标识' },
    { key: 'accent', label: '强调色', icon: ICONS.type, title: 'h1–h6 统一使用站点强调色，跟随主题色自动变化' },
    { key: 'ribbon', label: '色块标签', icon: ICONS.tag, title: 'h1–h3 圆角色块 + 通栏底线，h4–h6 使用强调色文字' }
  ]

  const appearanceHtml = APPEARANCES.map(item => `
    <button type="button" data-mode="${item.key}" role="checkbox" aria-checked="false">
      ${item.icon}
      <span>${item.label}</span>
    </button>
  `).join('')

  const paletteHtml = presets.map(preset => `
    <button
      type="button"
      class="lumina-console__palette"
      role="radio"
      aria-checked="false"
      data-palette="${escapeAttr(preset.key)}"
      title="${escapeAttr(`${preset.name} · ${preset.sub || ''}`)}"
    >
      <i
        class="lumina-console__palette-dot"
        style="--cp-dot-light:${escapeAttr(preset.light)};--cp-dot-dark:${escapeAttr(preset.dark)}"
        aria-hidden="true"
      ></i>
      <span>${escapeHtml(preset.name)}</span>
    </button>
  `).join('')

  const headingHtml = HEADING_OPTIONS.map(option => `
    <button type="button" data-heading-style="${option.key}" role="radio" aria-checked="false" title="${escapeAttr(option.title)}">
      ${option.icon}
      <span>${option.label}</span>
    </button>
  `).join('')

  const fontButtons = Object.keys(fonts).map(key => `
    <button type="button" data-font="${escapeAttr(key)}" aria-pressed="false">${escapeHtml(fonts[key].label)}</button>
  `).join('')

  const titleFontButtons = `
    <button type="button" data-title-font="follow" aria-pressed="false">跟随正文</button>
    ${Object.keys(fonts).map(key => `
      <button type="button" data-title-font="${escapeAttr(key)}" aria-pressed="false">${escapeHtml(fonts[key].label)}</button>
    `).join('')}
  `

  const hasDarkPattern = !!(defaults && defaults.hasDarkPattern && site.darkPattern && site.darkPattern.available)
  const patternThumb = (site.darkPattern && site.darkPattern.thumb) || ''
  const defaultDarkLabel = defaults && defaults.darkStyle === 'normal' ? '正常暗色' : '线稿暗色'

  const darkBgSection = hasDarkPattern ? `
    <section class="lumina-console__section lumina-console__section--wide lumina-console__section--darkbg">
      <div class="lumina-console__section-title">
        ${ICONS.moon}
        <span>暗色模式</span>
        <em>仅深色模式下生效 · 默认 ${defaultDarkLabel}</em>
      </div>
      <div class="lumina-console__dark" role="radiogroup" aria-label="暗色模式风格">
        <button
          type="button"
          class="lumina-console__dark-choice"
          data-bg-choice="pattern"
          role="radio"
          aria-checked="false"
          title="定制线稿暗色：中性深灰底 + 手绘线稿纹理"
        >
          <span class="lumina-console__dark-preview lumina-console__dark-preview--pattern" style="background-image:url('${escapeAttr(patternThumb)}')" aria-hidden="true">
            <span class="lumina-console__dark-badge">本站定制</span>
            <span class="lumina-console__dark-check">${ICONS.check}</span>
          </span>
          <span class="lumina-console__dark-info">
            <span class="lumina-console__dark-head">
              <span class="lumina-console__dark-name">线稿暗色</span>
              <span class="lumina-console__dark-sub">深灰底 · 手绘线稿</span>
            </span>
            <span class="lumina-console__dark-desc">中性深灰底上平铺手绘线稿纹理，柔和透气，更有本站自己的辨识度。</span>
          </span>
        </button>
        <button
          type="button"
          class="lumina-console__dark-choice"
          data-bg-choice="normal"
          role="radio"
          aria-checked="false"
          title="正常暗色：纯深色底，不铺任何背景图"
        >
          <span class="lumina-console__dark-preview lumina-console__dark-preview--normal" aria-hidden="true">
            <span class="lumina-console__dark-scene">
              <span class="lumina-console__dark-scene-nav"></span>
              <span class="lumina-console__dark-scene-card">
                <span class="lumina-console__dark-scene-title"></span>
                <span class="lumina-console__dark-scene-line"></span>
                <span class="lumina-console__dark-scene-line lumina-console__dark-scene-line--short"></span>
              </span>
            </span>
            <span class="lumina-console__dark-badge">标准</span>
            <span class="lumina-console__dark-check">${ICONS.check}</span>
          </span>
          <span class="lumina-console__dark-info">
            <span class="lumina-console__dark-head">
              <span class="lumina-console__dark-name">正常暗色</span>
              <span class="lumina-console__dark-sub">纯深色 · 无背景图</span>
            </span>
            <span class="lumina-console__dark-desc">干净的纯深色底配深色卡片，不铺任何背景图，专注阅读、沉浸耐看。</span>
          </span>
        </button>
      </div>
      <p class="lumina-console__dark-hint">「线稿暗色」是本站定制的暗色风格，「正常暗色」不加载背景图、只保留纯深色底与主题色高亮。两种风格只影响深色模式，浅色模式保持不变；选择会保存在本机，下次访问自动恢复。</p>
    </section>
  ` : ''

  const root = document.createElement('div')
  root.id = 'lumina-console'
  root.className = 'lumina-console'
  root.setAttribute('aria-hidden', 'true')
  root.style.setProperty('--cp-weeks', String(HEATMAP_WEEKS))
  root.innerHTML = `
    <div class="lumina-console__mask" data-cp-close aria-hidden="true"></div>
    <section class="lumina-console__dialog" role="dialog" aria-modal="true" aria-label="中控台">
      <div class="lumina-console__body">
        <div class="lumina-console__view lumina-console__view--overview" data-cp-view="overview">
          <section class="lumina-console__metrics" aria-label="站点数据">
            ${metricHtml}
            <span class="lumina-console__motto" aria-label="${escapeAttr(NOTE_TEXT)}">
              <span class="lumina-console__greeting" data-cp-greeting></span>
              <span class="lumina-console__typing" data-cp-typing aria-hidden="true"></span>
            </span>
            <span class="lumina-console__updated" data-cp-updated></span>
          </section>

          <div class="lumina-console__dashboard">
            <div class="lumina-console__col lumina-console__col--main">
              <section class="lumina-console__card lumina-console__heatmap-card">
                <header class="lumina-console__card-head">
                  <span class="lumina-console__card-title">
                    ${ICONS.calendar}<span>发布热力图</span>
                  </span>
                  <a class="lumina-console__more" href="${escapeAttr(links.archives || '/archives/')}" title="查看全部文章" aria-label="查看全部文章">
                    ${ICONS.arrow}
                  </a>
                </header>
                <div class="lumina-console__heatmap" data-cp-heatmap></div>
              </section>

              <section class="lumina-console__card lumina-console__posts-card">
                <header class="lumina-console__card-head">
                  <span class="lumina-console__card-title">
                    ${ICONS.article}<span>最近文章</span>
                  </span>
                  <a class="lumina-console__more" href="${escapeAttr(links.archives || '/archives/')}" title="查看全部文章" aria-label="查看全部文章">
                    ${ICONS.arrow}
                  </a>
                </header>
                <ul class="lumina-console__post-list lumina-console__scroll" data-cp-posts></ul>
              </section>
            </div>

            <div class="lumina-console__col">
              <section class="lumina-console__card lumina-console__cats-card">
                <header class="lumina-console__card-head">
                  <span class="lumina-console__card-title">
                    ${ICONS.folder}<span>文章分类</span>
                  </span>
                  <a class="lumina-console__more" href="${escapeAttr(links.categories || '/categories/')}" title="查看全部分类" aria-label="查看全部分类">
                    ${ICONS.arrow}
                  </a>
                </header>
                <ul class="lumina-console__cat-list lumina-console__scroll" data-cp-categories></ul>
              </section>

              <section class="lumina-console__card lumina-console__tags-card">
                <header class="lumina-console__card-head">
                  <span class="lumina-console__card-title">
                    ${ICONS.tag}<span>标签云</span>
                  </span>
                  <div class="lumina-console__card-tools">
                    <span class="lumina-console__count" data-cp-tag-count>—</span>
                    <a class="lumina-console__more" href="${escapeAttr(links.tags || '/tags/')}" title="查看全部标签" aria-label="查看全部标签">
                      ${ICONS.arrow}
                    </a>
                  </div>
                </header>
                <div class="lumina-console__tag-cloud lumina-console__scroll" data-cp-tags></div>
              </section>
            </div>
          </div>
        </div>

        <div class="lumina-console__view lumina-console__view--settings" data-cp-view="settings" hidden>
          <div class="lumina-console__settings-grid">
            <section class="lumina-console__section lumina-console__section--appearance">
              <div class="lumina-console__section-title">
                ${ICONS.display}
                <span>外观</span>
              </div>
              <div class="lumina-console__modes lumina-console__modes--appearance" role="group" aria-label="外观模式">
                ${appearanceHtml}
              </div>
            </section>

            <section class="lumina-console__section lumina-console__section--palette">
              <div class="lumina-console__section-title">
                ${ICONS.palette}
                <span>主题色</span>
                <em>默认 ${escapeHtml((defaults && defaults.accentName) || presets[0].name)}</em>
              </div>
              <div class="lumina-console__palettes" role="radiogroup" aria-label="主题色预设">
                ${paletteHtml}
              </div>
            </section>

            <section class="lumina-console__section lumina-console__section--heading">
              <div class="lumina-console__section-title">
                ${ICONS.heading}
                <span>文章标题</span>
                <em>默认 ${escapeHtml((defaults && defaults.headingDefaultName) || 'Savor 配色')}</em>
              </div>
              <div class="lumina-console__modes lumina-console__modes--heading" role="radiogroup" aria-label="文章标题样式">
                ${headingHtml}
              </div>
            </section>

            <section class="lumina-console__section lumina-console__section--wide lumina-console__section--font">
              <div class="lumina-console__section-title">
                ${ICONS.type}
                <span>字体</span>
                <em>默认 ${escapeHtml((defaults && defaults.bodyFontName) || '系统默认')}</em>
              </div>
              <div class="lumina-console__font">
                <div class="lumina-console__font-row">
                  <span class="lumina-console__font-label">正文字体</span>
                  <div class="lumina-console__font-options">${fontButtons}</div>
                </div>
                <div class="lumina-console__font-row">
                  <span class="lumina-console__font-label">标题字体</span>
                  <div class="lumina-console__font-options">${titleFontButtons}</div>
                </div>
              </div>
            </section>

            ${darkBgSection}

            <div class="lumina-console__settings-foot">
              <span>设置会保存在本地，下次访问自动恢复</span>
              <button type="button" data-cp-reset>恢复全部默认</button>
            </div>
          </div>
        </div>
      </div>

      <nav class="lumina-console__dock" aria-label="中控台快捷操作">
        <div class="lumina-console__dock-group">
          <button type="button" class="lumina-console__dock-btn" data-cp-action="random" title="随机一篇文章" aria-label="随机一篇文章">${ICONS.cube}</button>
          <a class="lumina-console__dock-btn" data-cp-link href="${escapeAttr(links.lumina || '/lumina/')}" title="去轻语看看" aria-label="去轻语看看">${ICONS.feather}</a>
        </div>
        <span class="lumina-console__dock-sep" aria-hidden="true"></span>
        <div class="lumina-console__dock-group">
          <button type="button" class="lumina-console__dock-btn" data-cp-mode-toggle title="切换深色" aria-label="切换深色">${ICONS.moon}</button>
          <button type="button" class="lumina-console__dock-btn is-active" data-cp-view-btn="overview" title="总览" aria-label="总览" aria-pressed="true">${ICONS.dashboard}</button>
          <button type="button" class="lumina-console__dock-btn" data-cp-view-btn="settings" title="外观设置" aria-label="外观设置" aria-pressed="false">${ICONS.sliders}</button>
          <button type="button" class="lumina-console__dock-btn" data-cp-refresh title="刷新数据" aria-label="刷新数据">${ICONS.refresh}</button>
        </div>
        <span class="lumina-console__dock-sep" aria-hidden="true"></span>
        <div class="lumina-console__dock-group">
          <button type="button" class="lumina-console__dock-btn lumina-console__close" data-cp-close title="关闭中控台" aria-label="关闭中控台">${ICONS.close}</button>
        </div>
      </nav>
    </section>
  `
  document.body.appendChild(root)

  const bodyEl = root.querySelector('.lumina-console__body')
  const maskEl = root.querySelector('.lumina-console__mask')

  // ---------- 总览：数据渲染 ----------
  let lastUpdated = Number(site.updatedAt) || Date.now()

  const setMetric = (key, value) => {
    const node = root.querySelector(`[data-cp-metric="${key}"]`)
    if (node) node.textContent = value
  }

  const renderMetrics = () => {
    setMetric('posts', `${stats.posts != null ? stats.posts : posts.length} 篇`)
    setMetric('categories', `${stats.categories != null ? stats.categories : categories.length} 个`)
    setMetric('tags', `${stats.tags != null ? stats.tags : tags.length} 个`)
    setMetric('runtime', formatRuntimeDays(stats.runtimeStart))

    const wordsItem = root.querySelector('[data-cp-metric-item="words"]')
    if (stats.totalWords == null) {
      if (wordsItem) wordsItem.hidden = true
    } else {
      if (wordsItem) wordsItem.hidden = false
      setMetric('words', formatWords(stats.totalWords))
    }

    const updated = root.querySelector('[data-cp-updated]')
    if (updated) updated.textContent = formatUpdated(lastUpdated)
  }

  const renderHeatmap = () => {
    const container = root.querySelector('[data-cp-heatmap]')
    if (!container) return

    const { start, end } = getHeatmapRange()
    const counts = new Map()
    posts.forEach(post => {
      if (!post.date) return
      const date = new Date(post.date)
      if (Number.isNaN(date.getTime())) return
      const key = dayKey(date)
      counts.set(key, (counts.get(key) || 0) + 1)
    })

    const cells = []
    const months = []
    let lastMonth = -1
    let lastLabelColumn = -3

    for (let column = 0; column < HEATMAP_WEEKS; column += 1) {
      const columnDate = new Date(start)
      columnDate.setDate(start.getDate() + column * 7)

      const month = columnDate.getMonth()
      if (month !== lastMonth) {
        if (column === 0 || column - lastLabelColumn >= 2) {
          months.push(`<span class="lumina-console__heatmap-month" style="grid-column:${column + 1}">${month + 1}月</span>`)
          lastLabelColumn = column
        }
        lastMonth = month
      }

      for (let row = 0; row < 7; row += 1) {
        const date = new Date(start)
        date.setDate(start.getDate() + column * 7 + row)
        const future = date.getTime() > end.getTime()
        const count = future ? 0 : (counts.get(dayKey(date)) || 0)
        const level = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4
        const title = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} · ${count} 篇`
        cells.push(`<span class="lumina-console__heatmap-cell${future ? ' is-future' : ''}" data-level="${level}" title="${title}"></span>`)
      }
    }

    const total = posts.filter(post => post.date >= start.getTime() && post.date <= end.getTime()).length
    const weekdays = ['一', '', '三', '', '五', '', '']
      .map(label => `<span>${label}</span>`)
      .join('')
    const scale = [0, 1, 2, 3, 4]
      .map(level => `<span class="lumina-console__heatmap-cell" data-level="${level}"></span>`)
      .join('')

    container.innerHTML = `
      <div class="lumina-console__heatmap-body">
        <div class="lumina-console__heatmap-weekdays" aria-hidden="true">${weekdays}</div>
        <div class="lumina-console__heatmap-chart">
          <div class="lumina-console__heatmap-months" aria-hidden="true">${months.join('')}</div>
          <div class="lumina-console__heatmap-grid" role="img" aria-label="近 ${HEATMAP_WEEKS} 周发布热力图">${cells.join('')}</div>
        </div>
      </div>
      <div class="lumina-console__heatmap-legend">
        <span class="lumina-console__heatmap-total">近 ${HEATMAP_WEEKS} 周 · ${total} 篇</span>
        <div class="lumina-console__heatmap-scale" aria-hidden="true"><span>少</span>${scale}<span>多</span></div>
      </div>
    `
  }

  const renderPosts = () => {
    const container = root.querySelector('[data-cp-posts]')
    if (!container) return
    const items = posts.slice(0, 8)
    if (!items.length) {
      container.innerHTML = '<li class="lumina-console__empty-item">暂时还没有文章</li>'
      return
    }
    container.innerHTML = items.map(post => `
      <li class="lumina-console__post-item">
        <a class="lumina-console__post-link" href="${escapeAttr(post.href)}" title="${escapeAttr(post.title)}">
          <span class="lumina-console__post-title">${escapeHtml(post.title)}</span>
          <time class="lumina-console__post-date">${escapeHtml(formatMonthDay(post.date))}</time>
        </a>
      </li>
    `).join('')
  }

  const renderCategories = () => {
    const container = root.querySelector('[data-cp-categories]')
    if (!container) return
    if (!categories.length) {
      container.innerHTML = '<li class="lumina-console__empty-item">暂时还没有分类</li>'
      return
    }
    const max = Math.max(1, ...categories.map(item => item.count))
    container.innerHTML = categories.map(item => {
      const width = item.count > 0 ? Math.max(10, Math.round((item.count / max) * 100)) : 0
      return `
        <li class="lumina-console__cat-item">
          <a class="lumina-console__cat-link" href="${escapeAttr(item.href)}" title="${escapeAttr(`${item.name} · ${item.count} 篇`)}">
            <span class="lumina-console__cat-name">${escapeHtml(item.name)}</span>
            <span class="lumina-console__cat-track" aria-hidden="true"><i style="width:${width}%"></i></span>
            <span class="lumina-console__cat-count">${item.count}</span>
          </a>
        </li>
      `
    }).join('')
  }

  const renderTags = () => {
    const container = root.querySelector('[data-cp-tags]')
    const countEl = root.querySelector('[data-cp-tag-count]')
    if (countEl) countEl.textContent = tags.length ? `${tags.length} 个` : '暂无'
    if (!container) return
    if (!tags.length) {
      container.innerHTML = '<span class="lumina-console__empty-item">暂时还没有标签</span>'
      return
    }
    const max = Math.max(1, ...tags.map(item => item.count))
    container.innerHTML = tags.map(item => {
      const ratio = item.count / max
      const weight = ratio >= 0.75 ? 'hot' : ratio >= 0.4 ? 'warm' : 'cool'
      return `
        <a class="lumina-console__tag" data-weight="${weight}" href="${escapeAttr(item.href)}" title="${escapeAttr(`${item.name} · ${item.count} 篇`)}">
          <span class="lumina-console__tag-name">${escapeHtml(item.name)}</span>
          <span class="lumina-console__tag-count">${item.count}</span>
        </a>
      `
    }).join('')
  }

  const renderOverview = () => {
    renderMetrics()
    renderHeatmap()
    renderPosts()
    renderCategories()
    renderTags()
  }

  // ---------- 打字机题签 ----------
  let noteToken = 0
  let noteTimer = null

  const playNote = () => {
    const target = root.querySelector('[data-cp-typing]')
    const greet = root.querySelector('[data-cp-greeting]')
    if (greet) greet.textContent = greeting()
    if (!target) return

    noteToken += 1
    const token = noteToken
    if (noteTimer !== null) {
      window.clearTimeout(noteTimer)
      noteTimer = null
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      target.textContent = NOTE_TEXT
      target.classList.remove('is-typing')
      return
    }

    const characters = Array.from(NOTE_TEXT)
    target.textContent = ''
    target.classList.add('is-typing')

    let index = 0
    const schedule = (callback, delay) => {
      noteTimer = window.setTimeout(() => {
        if (token !== noteToken) return
        callback()
      }, delay)
    }
    const tick = () => {
      index += 1
      target.textContent = characters.slice(0, index).join('')
      if (index < characters.length) {
        schedule(tick, 34)
        return
      }
      schedule(() => target.classList.remove('is-typing'), 1800)
    }
    schedule(tick, 420)
  }

  // ---------- 状态同步 ----------
  const toggleActive = (node, active) => {
    node.classList.toggle('is-active', active)
    if (node.hasAttribute('aria-pressed')) node.setAttribute('aria-pressed', active ? 'true' : 'false')
    if (node.hasAttribute('aria-checked')) node.setAttribute('aria-checked', active ? 'true' : 'false')
  }

  const sync = () => {
    root.querySelectorAll('[data-mode]').forEach(node => toggleActive(node, node.dataset.mode === state.appearance))
    root.querySelectorAll('[data-palette]').forEach(node => toggleActive(node, node.dataset.palette === state.accent))
    root.querySelectorAll('[data-heading-style]').forEach(node => toggleActive(node, node.dataset.headingStyle === state.headingStyle))
    root.querySelectorAll('[data-font]').forEach(node => toggleActive(node, node.dataset.font === state.bodyFont))
    root.querySelectorAll('[data-title-font]').forEach(node => toggleActive(node, node.dataset.titleFont === state.titleFont))
    const darkChoice = state.darkPattern === false ? 'normal' : 'pattern'
    root.querySelectorAll('[data-bg-choice]').forEach(node => toggleActive(node, node.dataset.bgChoice === darkChoice))

    const modeToggle = root.querySelector('[data-cp-mode-toggle]')
    if (modeToggle) {
      const dark = isDark()
      modeToggle.innerHTML = dark ? ICONS.sun : ICONS.moon
      const label = dark ? '切换浅色' : '切换深色'
      modeToggle.title = label
      modeToggle.setAttribute('aria-label', label)
    }
  }

  let currentView = 'overview'
  const setView = view => {
    currentView = view === 'settings' ? 'settings' : 'overview'
    root.querySelectorAll('[data-cp-view]').forEach(section => {
      const active = section.dataset.cpView === currentView
      section.hidden = !active
      section.classList.toggle('is-active', active)
    })
    root.querySelectorAll('[data-cp-view-btn]').forEach(btn => {
      const active = btn.dataset.cpViewBtn === currentView
      toggleActive(btn, active)
    })
    if (bodyEl) bodyEl.scrollTop = 0
  }

  // ---------- 打开 / 关闭 ----------
  let lastFocused = null
  let releaseTimer = null

  const open = () => {
    if (releaseTimer !== null) {
      window.clearTimeout(releaseTimer)
      releaseTimer = null
    }
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // 滚动条宽度补偿：打开后页面会锁滚动、滚动条随之收起，视口因此宽出滚动条那几像素。
    // 先把它量出来写进 --lumina-console-sbw，CSS 再给 body / 固定导航 / 右侧悬浮栏 /
    // 对话框各补回同样的宽度 —— 打开期间整页布局与开关前完全一致，关闭时补偿撤掉与
    // 滚动条回来在同一帧抵消，不会出现「关闭后整体向左弹一下」。
    // （叠加式滚动条 / 移动端量到 0，本来就没有位移，补偿自然也是 0。）
    const docEl = document.documentElement
    const scrollbarWidth = Math.max(0, window.innerWidth - docEl.clientWidth)
    docEl.style.setProperty('--lumina-console-sbw', `${scrollbarWidth}px`)
    sync()
    renderOverview()
    setView('overview')
    root.classList.add('is-open')
    root.setAttribute('aria-hidden', 'false')
    button.classList.add('is-active')
    document.documentElement.classList.add('lumina-console-open')
    playNote()
    window.setTimeout(() => {
      const closeBtn = root.querySelector('.lumina-console__close')
      if (closeBtn) closeBtn.focus({ preventScroll: true })
    }, 80)
  }

  const close = () => {
    if (!root.classList.contains('is-open')) return
    root.classList.remove('is-open')
    root.setAttribute('aria-hidden', 'true')
    button.classList.remove('is-active')
    // html 上的 lumina-console-open 多留一小会儿（与面板淡出时长一致）：
    // 顶部导航靠它把 z-index 压在正在淡出的面板之上；立刻撤掉的话导航会先掉回
    // 面板底下，被还没淡完的磨砂遮罩糊一下再露出来，关闭时也会闪。
    if (releaseTimer !== null) window.clearTimeout(releaseTimer)
    releaseTimer = window.setTimeout(() => {
      releaseTimer = null
      if (!root.classList.contains('is-open')) {
        document.documentElement.classList.remove('lumina-console-open')
      }
    }, 300)
    noteToken += 1
    if (noteTimer !== null) {
      window.clearTimeout(noteTimer)
      noteTimer = null
    }
    const typing = root.querySelector('[data-cp-typing]')
    if (typing) typing.classList.remove('is-typing')
    if (lastFocused && lastFocused.isConnected) {
      lastFocused.focus({ preventScroll: true })
    }
    lastFocused = null
  }

  const toggle = () => {
    root.classList.contains('is-open') ? close() : open()
  }

  button.addEventListener('click', event => {
    event.stopPropagation()
    toggle()
  })

  // ---------- 设置动作 ----------
  const applySetting = (type, value) => {
    if (type === 'appearance') {
      applyAppearance(value)
      save({ appearance: value })
    } else if (type === 'accent') {
      applyAccent(value)
      save({ accent: value })
    } else if (type === 'bodyFont') {
      state.bodyFont = value
      save({ bodyFont: value })
      applyFonts()
    } else if (type === 'titleFont') {
      state.titleFont = value
      save({ titleFont: value })
      applyFonts()
    } else if (type === 'headingStyle') {
      applyHeadingStyle(value)
      save({ headingStyle: value })
    } else if (type === 'darkPattern') {
      const enabled = value === 'pattern'
      state.darkPattern = enabled
      save({ darkPattern: enabled })
      applyDarkPattern(enabled)
    }
    sync()
  }

  const resetAll = () => {
    const patch = {
      appearance: defaults.appearance,
      accent: defaults.accent,
      bodyFont: defaults.bodyFont,
      titleFont: defaults.titleFont,
      headingStyle: defaults.headingStyle,
      darkPattern: defaults.darkPattern
    }
    applyAppearance(patch.appearance)
    applyAccent(patch.accent)
    save(patch)
    applyFonts()
    applyHeadingStyle(patch.headingStyle)
    applyDarkPattern(patch.darkPattern)
    sync()
    window.requestAnimationFrame(sync)
  }

  const randomPost = () => {
    const candidates = posts.filter(post => post.random !== false)
    if (!candidates.length) return
    const current = window.location.pathname
    const pool = candidates.length > 1 ? candidates.filter(post => post.href !== current) : candidates
    const target = pool[Math.floor(Math.random() * pool.length)] || candidates[0]
    if (!target || !target.href) return
    close()
    if (window.btf && typeof window.btf.pjaxTo === 'function') window.btf.pjaxTo(target.href)
    else window.location.href = target.href
  }

  let refreshing = false
  const refreshData = () => {
    if (refreshing) return
    const refreshBtn = root.querySelector('[data-cp-refresh]')
    refreshing = true
    if (refreshBtn) {
      refreshBtn.classList.add('is-spinning')
      refreshBtn.setAttribute('disabled', 'disabled')
    }
    window.setTimeout(() => {
      lastUpdated = Date.now()
      renderOverview()
      refreshing = false
      if (refreshBtn) {
        refreshBtn.classList.remove('is-spinning')
        refreshBtn.removeAttribute('disabled')
      }
    }, 520)
  }

  // ---------- 交互 ----------
  root.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const target = event.target

    if (target.closest('[data-cp-close]')) {
      close()
      return
    }

    if (target.closest('[data-cp-link]')) {
      close()
      return
    }

    const viewButton = target.closest('[data-cp-view-btn]')
    if (viewButton && viewButton.dataset.cpViewBtn) {
      setView(viewButton.dataset.cpViewBtn)
      return
    }

    if (target.closest('[data-cp-refresh]')) {
      refreshData()
      return
    }

    if (target.closest('[data-cp-mode-toggle]')) {
      applySetting('appearance', isDark() ? 'light' : 'dark')
      window.requestAnimationFrame(sync)
      return
    }

    const actionButton = target.closest('[data-cp-action]')
    if (actionButton && actionButton.dataset.cpAction === 'random') {
      randomPost()
      return
    }

    const modeButton = target.closest('[data-mode]')
    if (modeButton && modeButton.dataset.mode) {
      applySetting('appearance', modeButton.dataset.mode)
      return
    }

    const paletteButton = target.closest('[data-palette]')
    if (paletteButton && paletteButton.dataset.palette) {
      applySetting('accent', paletteButton.dataset.palette)
      return
    }

    // 只匹配按钮：<html> 上的 data-heading-style 是当前标题模式，不能当成点击目标
    const headingButton = target.closest('button[data-heading-style]')
    if (headingButton && headingButton.dataset.headingStyle) {
      applySetting('headingStyle', headingButton.dataset.headingStyle)
      return
    }

    const fontButton = target.closest('[data-font]')
    if (fontButton && fontButton.dataset.font) {
      applySetting('bodyFont', fontButton.dataset.font)
      return
    }

    const titleFontButton = target.closest('[data-title-font]')
    if (titleFontButton && titleFontButton.dataset.titleFont) {
      applySetting('titleFont', titleFontButton.dataset.titleFont)
      return
    }

    const bgButton = target.closest('[data-bg-choice]')
    if (bgButton && bgButton.dataset.bgChoice) {
      applySetting('darkPattern', bgButton.dataset.bgChoice)
      return
    }

    if (target.closest('[data-cp-reset]')) {
      resetAll()
    }
  })

  // 点遮罩空白处关闭
  maskEl.addEventListener('click', close)

  document.addEventListener('keydown', event => {
    if (!root.classList.contains('is-open')) return

    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }

    if (event.key !== 'Tab') return
    const focusable = Array.from(
      root.querySelectorAll('button:not([disabled]):not([hidden]), a[href], [tabindex]:not([tabindex="-1"])')
    ).filter(element => element.offsetParent !== null)
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement
    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  })

  // 主题右下角那颗「日间 / 夜间」按钮也要跟中控台的状态对上
  const themeToggle = document.getElementById('darkmode')
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      window.setTimeout(() => {
        const mode = isDark() ? 'dark' : 'light'
        save({ appearance: mode })
        sync()
      }, 0)
    })
  }

  window.addEventListener('lumina-console:state', sync)

  // 首次渲染：面板还没打开也先把内容填好，打开时不会看到空壳
  renderOverview()
  sync()
})()
