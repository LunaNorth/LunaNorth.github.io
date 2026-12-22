/**
 * 公告卡片「与你相伴」模式（#love-note）
 *
 * 数据来自 source/_data/love.yml，计算逻辑放在浏览器端：
 *   - 按上海时区的“今天”计算，访客在其它时区也不会差一天
 *   - 起始日算第 1 天
 *   - 下一纪念节点取「下一个整百天」与「下一个周年」中更近的那个
 */
;(function () {
  'use strict'

  var TIME_ZONE = 'Asia/Shanghai'
  var DAY = 86400000
  var ANNIVERSARY_NAMES = [
    '',
    '一周年',
    '两周年',
    '三周年',
    '四周年',
    '五周年',
    '六周年',
    '七周年',
    '八周年',
    '九周年',
    '十周年'
  ]
  var timer = null

  function shanghaiToday () {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date())
      var map = {}

      parts.forEach(function (part) {
        map[part.type] = part.value
      })

      return Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day))
    } catch (error) {
      var now = new Date()
      return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    }
  }

  function parseYmd (value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim())
    if (!match) return null

    var year = Number(match[1])
    var month = Number(match[2])
    var day = Number(match[3])
    var stamp = Date.UTC(year, month - 1, day)
    var check = new Date(stamp)

    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null
    }

    return stamp
  }

  function diffDays (from, to) {
    return Math.round((to - from) / DAY)
  }

  function addDays (stamp, days) {
    return stamp + days * DAY
  }

  function anniversaryStamp (start, years) {
    var origin = new Date(start)
    var year = origin.getUTCFullYear() + years
    var month = origin.getUTCMonth()
    var day = origin.getUTCDate()
    var lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

    return Date.UTC(year, month, Math.min(day, lastDay))
  }

  function anniversaryName (years) {
    return ANNIVERSARY_NAMES[years] || years + ' 周年'
  }

  function formatDots (stamp) {
    var date = new Date(stamp)
    var month = String(date.getUTCMonth() + 1).padStart(2, '0')
    var day = String(date.getUTCDate()).padStart(2, '0')
    return date.getUTCFullYear() + '.' + month + '.' + day
  }

  function nextMilestone (start, today) {
    var elapsed = Math.max(0, diffDays(start, today))
    var nextHundredDay = (Math.floor(elapsed / 100) + 1) * 100
    var dayMilestone = {
      type: 'days',
      date: addDays(start, nextHundredDay - 1),
      day: nextHundredDay,
      label: '第 ' + nextHundredDay + ' 天'
    }

    var startYear = new Date(start).getUTCFullYear()
    var todayYear = new Date(today).getUTCFullYear()
    var years = Math.max(1, todayYear - startYear)
    var anniversaryDate = anniversaryStamp(start, years)

    while (anniversaryDate < today) {
      years += 1
      anniversaryDate = anniversaryStamp(start, years)
    }

    var yearMilestone = {
      type: 'anniversary',
      date: anniversaryDate,
      years: years,
      label: anniversaryName(years)
    }

    if (yearMilestone.date < dayMilestone.date) return yearMilestone
    if (dayMilestone.date < yearMilestone.date) return dayMilestone
    return yearMilestone
  }

  function setText (id, value) {
    var el = document.getElementById(id)
    if (el) el.textContent = value
  }

  function renderLoveNote (note) {
    var start = parseYmd(note.dataset.start)
    if (start === null) return

    var today = shanghaiToday()
    var prefixEl = document.getElementById('love-days-prefix')
    var nextLabelEl = document.getElementById('love-next-label')
    var remainPrefixEl = document.getElementById('love-remain-prefix')
    var remainDaysEl = document.getElementById('love-remain-days')
    var remainUnitEl = document.getElementById('love-remain-unit')

    if (today < start) {
      var wait = diffDays(today, start)
      if (prefixEl) prefixEl.textContent = '距开始还有'
      setText('love-days', wait)
      setText('love-days-unit', '天')
      if (nextLabelEl) nextLabelEl.textContent = '故事从 ' + formatDots(start) + ' 开始'
      if (remainPrefixEl) remainPrefixEl.textContent = '还有'
      if (remainDaysEl) remainDaysEl.textContent = wait
      if (remainUnitEl) remainUnitEl.textContent = '天'
      return
    }

    var elapsed = diffDays(start, today)
    var milestone = nextMilestone(start, today)
    var remaining = diffDays(today, milestone.date)

    if (prefixEl) prefixEl.textContent = '相伴的第'
    setText('love-days', elapsed + 1)
    setText('love-days-unit', '天')

    if (remaining === 0) {
      if (nextLabelEl) nextLabelEl.textContent = '今天 · ' + milestone.label
      if (remainPrefixEl) remainPrefixEl.textContent = ''
      if (remainDaysEl) remainDaysEl.textContent = '就是今天'
      if (remainUnitEl) remainUnitEl.textContent = ''
      if (remainDaysEl) remainDaysEl.parentElement.classList.add('is-today')
    } else {
      if (nextLabelEl) nextLabelEl.textContent = '下一站 · ' + milestone.label
      if (remainPrefixEl) remainPrefixEl.textContent = '还有'
      if (remainDaysEl) remainDaysEl.textContent = remaining
      if (remainUnitEl) remainUnitEl.textContent = '天'
      if (remainDaysEl) remainDaysEl.parentElement.classList.remove('is-today')
    }
  }

  function render () {
    document.querySelectorAll('#love-note').forEach(renderLoveNote)
  }

  function init () {
    if (!document.getElementById('love-note')) return

    render()
    if (!timer) timer = setInterval(render, 60000)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }

  document.addEventListener('pjax:complete', init)
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) render()
  })
})()
