/* ==========================================================================
   代码块自动换行 · 行号对齐
   --------------------------------------------------------------------------
   样式部分在 /css/code-wrap.css：它让长代码行在卡片内自动折行。

   Hexo highlight.js 的行号不是「每行一个表格行」，而是左右两个独立单元格：
     td.gutter > pre > span.line + br + span.line + …
     td.code   > pre > code.hljs（同样用 <br> 分行）
   左侧的行号列并不知道右侧某一行折成了几行；如果不处理，第一处折行之后的
   所有行号都会往上错位。所以这里把代码按逻辑行包成独立的块：
     span.code-wrap-line（display:block，折行高度由浏览器自然撑开）
   再把左侧每个行号放进定高的块里，高度 = 对应逻辑行的实际高度，
   这样每一行（含折行后的续行）都能和左边的行号对齐。

   只改 DOM 结构，不动文字内容：复制按钮读取的 innerText 仍然是原来的代码。
   兼容亮 / 暗 / 思源风格代码块、高度折叠（code-expand-btn）、PJAX 切页、
   加密文章解锁；没有行号表格的代码块不需要处理，交给 CSS 折行即可。
   ========================================================================== */

(() => {
  'use strict'

  if (window.__btfCodeWrap) return
  window.__btfCodeWrap = true

  const LINE_CLASS = 'code-wrap-line'
  const GUTTER_CLASS = 'code-wrap-gutter-line'
  const PROCESSED = 'codeWrapped'
  const wrappedNodes = []

  const isBr = node => node && node.nodeType === 1 && node.tagName === 'BR'
  const isEmptyNode = node =>
    (node.nodeType === 3 && !node.nodeValue.trim()) || node.nodeType === 8 || node.nodeType === 4

  const getGutterNumbers = gutterPre => {
    const lineEls = Array.from(gutterPre.querySelectorAll('.line'))
    if (lineEls.length) return lineEls.map(el => el.textContent)
    return gutterPre.textContent.replace(/\s+$/, '').split(/\r?\n/)
  }

  const hasNestedBr = codeEl => {
    const brs = codeEl.querySelectorAll('br')
    for (let i = 0; i < brs.length; i += 1) {
      if (brs[i].parentElement !== codeEl) return true
    }
    return false
  }

  // 按「直接子级的 <br>」把代码拆成逻辑行，再逐行包成块。
  // 返回逻辑行数量；失败返回 0（保持原 DOM 不动）。
  const wrapCodeLines = codeEl => {
    if (hasNestedBr(codeEl)) return 0

    const parts = [[]]
    Array.from(codeEl.childNodes).forEach(node => {
      if (isBr(node)) {
        parts.push([])
        return
      }
      parts[parts.length - 1].push(node)
    })

    // Hexo 在最后一行结束后也会补一个 <br>，拆出来会多一个空尾巴
    while (parts.length > 1) {
      const last = parts[parts.length - 1]
      if (last.every(isEmptyNode)) parts.pop()
      else break
    }

    if (!parts.length) return 0

    const fragment = document.createDocumentFragment()
    parts.forEach(nodes => {
      const line = document.createElement('span')
      line.className = LINE_CLASS
      nodes.forEach(node => line.appendChild(node))
      fragment.appendChild(line)
    })

    codeEl.textContent = ''
    codeEl.appendChild(fragment)
    return parts.length
  }

  const buildGutterLines = (gutterPre, numbers) => {
    const existing = Array.from(gutterPre.querySelectorAll('.' + GUTTER_CLASS))
    if (existing.length === numbers.length) return existing

    const fragment = document.createDocumentFragment()
    const lines = numbers.map(text => {
      const line = document.createElement('span')
      line.className = GUTTER_CLASS
      line.textContent = text
      fragment.appendChild(line)
      return line
    })
    gutterPre.textContent = ''
    gutterPre.appendChild(fragment)
    return lines
  }

  const syncGutterHeights = (codeEl, gutterLines) => {
    if (!codeEl.isConnected || !gutterLines.length) return
    const codeLines = codeEl.children
    for (let i = 0; i < gutterLines.length; i += 1) {
      const codeLine = codeLines[i]
      const height = codeLine ? codeLine.getBoundingClientRect().height : 0
      const value = (Math.round(height * 100) / 100).toFixed(2) + 'px'
      if (gutterLines[i].style.height !== value) gutterLines[i].style.height = value
    }
  }

  const processFigure = figure => {
    if (!figure || figure.dataset[PROCESSED]) return

    const table = figure.querySelector(':scope > table')
    if (!table) return
    const gutterCell = table.querySelector('td.gutter')
    const codeCell = table.querySelector('td.code')
    if (!gutterCell || !codeCell) return

    const gutterPre = gutterCell.querySelector('pre')
    const codePre = codeCell.querySelector('pre')
    if (!gutterPre || !codePre) return

    const codeEl = codePre.querySelector('code') || codePre
    if (hasNestedBr(codeEl)) return

    const numbers = getGutterNumbers(gutterPre)
    const lineCount = wrapCodeLines(codeEl)
    if (!lineCount) return

    // 行号与逻辑行一一对应；万一渲染结果数量有出入，按逻辑行补齐 / 截断
    while (numbers.length < lineCount) numbers.push(String(numbers.length + 1))
    if (numbers.length > lineCount) numbers.length = lineCount

    const gutterLines = buildGutterLines(gutterPre, numbers)

    // 行高（px）取代码元素的计算值：空逻辑行靠它撑出一行高度
    const computed = window.getComputedStyle(codeEl)
    let lineHeight = computed.lineHeight
    if (!lineHeight || lineHeight === 'normal') {
      lineHeight = (parseFloat(computed.fontSize) || 14) * 1.6 + 'px'
    }
    codeEl.style.setProperty('--code-wrap-line-height', lineHeight)
    gutterPre.style.setProperty('--code-wrap-gutter-lh', lineHeight)
    gutterLines.forEach(line => {
      // 内联行高与代码行保持一致，数字才贴在该逻辑行的首行上
      line.style.lineHeight = lineHeight
    })

    figure.dataset[PROCESSED] = '1'
    const record = { codeEl, gutterLines }
    wrappedNodes.push(record)

    const sync = () => syncGutterHeights(codeEl, gutterLines)
    sync()
    const scheduleSync = () => {
      if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(sync)
      else window.setTimeout(sync, 16)
    }
    scheduleSync()
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleSync, () => {})

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(scheduleSync)
      observer.observe(codeEl)
      record.observer = observer
    }
  }

  const processAll = root => {
    const scope = root && root.querySelectorAll ? root : document
    scope.querySelectorAll('#article-container figure.highlight, .container figure.highlight').forEach(processFigure)
  }

  let resizeTimer = null
  window.addEventListener('resize', () => {
    if (resizeTimer) window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      wrappedNodes.forEach(record => {
        if (record.codeEl.isConnected) syncGutterHeights(record.codeEl, record.gutterLines)
      })
    }, 120)
  }, { passive: true })

  const boot = () => processAll(document)

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true })
  } else {
    boot()
  }

  document.addEventListener('pjax:complete', () => window.requestAnimationFrame(() => processAll(document)))
  window.addEventListener('hexo-blog-decrypt', () => window.setTimeout(() => processAll(document), 60))
  window.addEventListener('load', () => window.setTimeout(() => processAll(document), 80))
})()
