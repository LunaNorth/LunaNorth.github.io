/* 中控台：外观（浅色 / 深色 / 跟随系统）、主题色、字体
 *
 * 数据和「首帧生效」的逻辑在构建期注入（scripts/lumina-console.js），
 * 这里只负责把面板画出来、把交互接上。
 */

(() => {
  const CONSOLE = window.LUMINA_CONSOLE
  if (!CONSOLE) return

  const { presets, fonts, state, defaults, applyAccent, applyFonts, applyAppearance, save } = CONSOLE

  const button = document.getElementById('console-button')
  if (!button) return

  const ICONS = {
    light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
    system: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8.5 20h7M12 16.5V20"/></svg>'
  }

  const APPEARANCES = [
    { key: 'light', label: '浅色' },
    { key: 'dark', label: '深色' },
    { key: 'system', label: '跟随系统' }
  ]

  const FONT_OPTIONS = [
    { key: 'default', label: '系统默认' },
    { key: 'harmonyos', label: 'HarmonyOS' },
    { key: 'wenkai', label: '霞鹜文楷' }
  ]

  const TITLE_OPTIONS = [{ key: 'follow', label: '跟随正文' }].concat(FONT_OPTIONS)

  const el = (tag, className, html) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (html != null) node.innerHTML = html
    return node
  }

  // ---------- 面板骨架 ----------
  // 遮罩：点它关闭面板，同时让弹窗和页面内容脱开
  const mask = el('div', 'lumina-console-mask')
  mask.setAttribute('aria-hidden', 'true')
  document.body.appendChild(mask)

  const panel = el('div', 'lumina-console')
  panel.setAttribute('aria-hidden', 'true')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', '中控台')

  const head = el('div', 'lumina-console__head')
  head.appendChild(el('span', 'lumina-console__title', '中控台'))
  const closeBtn = el('button', 'lumina-console__close', '&times;')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', '关闭中控台')
  head.appendChild(closeBtn)
  panel.appendChild(head)

  const section = (icon, title) => {
    const box = el('section', 'lumina-console__section')
    const heading = el('h3', 'lumina-console__heading')
    heading.appendChild(el('span', 'lumina-console__heading-icon', icon))
    heading.appendChild(el('span', 'lumina-console__heading-text', title))
    box.appendChild(heading)
    return box
  }

  // 外观
  const appearanceSection = section(ICONS.system, '外观')
  const appearanceBox = el('div', 'lumina-console__appearance')
  APPEARANCES.forEach(item => {
    const btn = el('button', 'lumina-console__seg', `${ICONS[item.key]}<span>${item.label}</span>`)
    btn.type = 'button'
    btn.dataset.mode = item.key
    appearanceBox.appendChild(btn)
  })
  appearanceSection.appendChild(appearanceBox)
  panel.appendChild(appearanceSection)

  // 主题色
  const accentSection = section('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4v16"/><path d="M4.5 9h15M4.5 15h15"/></svg>', '主题色')
  // 这句「默认 XXX」跟 _config.butterfly.yml 里的 console.accent 保持一致
  const accentHint = el('span', 'lumina-console__hint-inline', `默认 ${(defaults && defaults.accentName) || presets[0].name}`)
  accentSection.querySelector('.lumina-console__heading').appendChild(accentHint)
  const palette = el('div', 'lumina-console__palette')
  presets.forEach(preset => {
    const btn = el('button', 'lumina-console__color')
    btn.type = 'button'
    btn.dataset.key = preset.key
    const swatch = el('span', 'lumina-console__swatch')
    swatch.appendChild(el('i', null, '')).style.background = preset.light
    swatch.appendChild(el('i', null, '')).style.background = preset.dark
    btn.appendChild(swatch)
    btn.appendChild(el('span', 'lumina-console__color-name', preset.name))
    btn.appendChild(el('span', 'lumina-console__color-sub', preset.sub))
    palette.appendChild(btn)
  })
  accentSection.appendChild(palette)
  panel.appendChild(accentSection)

  // 字体
  const fontSection = section('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M12 6v13M9 19h6"/></svg>', '字体')

  const fontRow = (label, options, group) => {
    const row = el('div', 'lumina-console__font-row')
    row.appendChild(el('span', 'lumina-console__font-label', label))
    const pills = el('div', 'lumina-console__pills')
    options.forEach(option => {
      const btn = el('button', 'lumina-console__pill', option.label)
      btn.type = 'button'
      btn.dataset.group = group
      btn.dataset.key = option.key
      pills.appendChild(btn)
    })
    row.appendChild(pills)
    return row
  }

  const fontRows = el('div', 'lumina-console__font-grid')
  fontRows.appendChild(fontRow('正文字体', FONT_OPTIONS, 'bodyFont'))
  fontRows.appendChild(fontRow('标题字体', TITLE_OPTIONS, 'titleFont'))
  fontSection.appendChild(fontRows)
  fontSection.appendChild(el('p', 'lumina-console__note', '也可以在页首配置 <code>font.preset</code> 和 <code>font.title_preset</code>。'))
  panel.appendChild(fontSection)

  document.body.appendChild(panel)

  // ---------- 状态同步 ----------
  const markActive = (selector, attr, value) => {
    panel.querySelectorAll(selector).forEach(node => {
      node.classList.toggle('is-active', node.dataset[attr] === value)
    })
  }

  const sync = () => {
    markActive('.lumina-console__seg', 'mode', state.appearance)
    markActive('.lumina-console__color', 'key', state.accent)
    panel.querySelectorAll('.lumina-console__pill[data-group="bodyFont"]').forEach(node => {
      node.classList.toggle('is-active', node.dataset.key === state.bodyFont)
    })
    panel.querySelectorAll('.lumina-console__pill[data-group="titleFont"]').forEach(node => {
      node.classList.toggle('is-active', node.dataset.key === state.titleFont)
    })
  }

  // ---------- 交互 ----------
  const open = () => {
    mask.classList.add('is-open')
    panel.classList.add('is-open')
    panel.setAttribute('aria-hidden', 'false')
    button.classList.add('is-active')
    document.documentElement.classList.add('lumina-console-open')
  }

  const close = () => {
    mask.classList.remove('is-open')
    panel.classList.remove('is-open')
    panel.setAttribute('aria-hidden', 'true')
    button.classList.remove('is-active')
    document.documentElement.classList.remove('lumina-console-open')
  }

  const toggle = () => {
    panel.classList.contains('is-open') ? close() : open()
  }

  button.addEventListener('click', event => {
    event.stopPropagation()
    toggle()
  })

  closeBtn.addEventListener('click', close)

  mask.addEventListener('click', close)

  panel.addEventListener('click', event => {
    const seg = event.target.closest('.lumina-console__seg')
    if (seg) {
      const mode = seg.dataset.mode
      applyAppearance(mode)
      save({ appearance: mode })
      sync()
      return
    }

    const color = event.target.closest('.lumina-console__color')
    if (color) {
      const key = color.dataset.key
      applyAccent(key)
      save({ accent: key })
      sync()
      return
    }

    const pill = event.target.closest('.lumina-console__pill')
    if (pill) {
      const group = pill.dataset.group
      const key = pill.dataset.key
      if (group === 'bodyFont') {
        save({ bodyFont: key })
      } else {
        save({ titleFont: key })
      }
      applyFonts()
      sync()
    }
  })

  document.addEventListener('click', event => {
    if (!panel.classList.contains('is-open')) return
    if (panel.contains(event.target) || button.contains(event.target)) return
    close()
  })

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') close()
  })

  // 主题右下角那颗「日间 / 夜间」按钮也要跟中控台的状态对上，
  // 否则用户从那里切了模式，中控台还停在旧的选择上。
  const themeToggle = document.getElementById('darkmode')
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      setTimeout(() => {
        const mode = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
        save({ appearance: mode })
        sync()
      }, 0)
    })
  }

  // 首帧脚本在发现「用户从主题按钮手动切了模式」时也会派发这个事件
  window.addEventListener('lumina-console:state', sync)

  sync()
})()
