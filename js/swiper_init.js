// 首页置顶轮播：Swiper 初始化 + 与右侧资料卡等高 + 指针柔光
// 沿用本地化版的容错：库晚到 / 容器未挂载 / pjax 重渲染时自动重试，
// 同一容器只初始化一次，不会重复绑定事件。
;(function () {
    var retry = 0
    var activeSlider = null
    var heightFrame = 0
    var heightCard = null
    var heightObserver = null

    /* ---------- 轮播封面配色 → 资料卡 ----------
       算法移植自 Lumina 主题 src/scripts/profile-palette.ts：
       按色相对封面像素聚类，取主色与色相相距较远的次色，
       再压到较低饱和度 / 中间明度，避免直接使用封面原色过艳，
       也避免蓝色海面与暖色沙滩被 RGB 平均成橄榄绿。 */
    var PROFILE_FALLBACK_PALETTES = [
        { accent: '#688ab1', deep: '#577698', secondary: '#76b0bc' },
        { accent: '#77a65e', deep: '#658952', secondary: '#6db0ab' },
        { accent: '#b59169', deep: '#987852', secondary: '#ba8578' },
        { accent: '#8f74b4', deep: '#705794', secondary: '#bd7fbd' },
        { accent: '#b67288', deep: '#96546a', secondary: '#bf957d' },
        { accent: '#5d9fac', deep: '#4f828c', secondary: '#74b49f' }
    ]
    var profilePaletteCache = new Map()
    var profileColorRequest = 0

    function clampNumber (value, min, max) {
        return Math.min(max, Math.max(min, value))
    }

    function rgbToHsl (r, g, b) {
        var rn = r / 255
        var gn = g / 255
        var bn = b / 255
        var max = Math.max(rn, gn, bn)
        var min = Math.min(rn, gn, bn)
        var l = (max + min) / 2
        var d = max - min
        var h = 0
        var s = 0
        if (d) {
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
            if (max === rn) h = ((gn - bn) / d + (bn > gn ? 6 : 0)) * 60
            else if (max === gn) h = ((bn - rn) / d + 2) * 60
            else h = ((rn - gn) / d + 4) * 60
        }
        return [h, s, l]
    }

    function hslToHex (h, s, l) {
        var hue = ((h % 360) + 360) % 360
        var sat = clampNumber(s, 0, 1)
        var light = clampNumber(l, 0, 1)
        var c = (1 - Math.abs(2 * light - 1)) * sat
        var x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
        var m = light - c / 2
        var r = 0
        var g = 0
        var b = 0
        if (hue < 60) {
            r = c
            g = x
        } else if (hue < 120) {
            r = x
            g = c
        } else if (hue < 180) {
            g = c
            b = x
        } else if (hue < 240) {
            g = x
            b = c
        } else if (hue < 300) {
            r = x
            b = c
        } else {
            r = c
            b = x
        }
        var toHex = function (value) {
            return Math.round((value + m) * 255).toString(16).padStart(2, '0')
        }
        return '#' + toHex(r) + toHex(g) + toHex(b)
    }

    function hueDistance (first, second) {
        var difference = Math.abs(first - second) % 360
        return Math.min(difference, 360 - difference)
    }

    function buildProfilePalette (primary, secondary) {
        var accentSaturation = clampNumber(
            Math.max(primary.saturation * 0.62, 0.22),
            0.22,
            0.32
        )
        var accentLightness = clampNumber(
            0.52 + (primary.value - 0.8) * 0.1,
            0.5,
            0.58
        )
        return {
            accent: hslToHex(primary.hue, accentSaturation, accentLightness),
            deep: hslToHex(
                primary.hue,
                clampNumber(accentSaturation * 0.88, 0.2, 0.3),
                clampNumber(accentLightness - 0.08, 0.42, 0.5)
            ),
            secondary: hslToHex(
                secondary.hue,
                clampNumber(Math.max(secondary.saturation * 0.62, 0.22), 0.22, 0.34),
                clampNumber(0.56 + (secondary.value - 0.78) * 0.08, 0.52, 0.62)
            )
        }
    }

    function extractCoverPalette (src) {
        if (!src) return Promise.resolve(null)
        if (profilePaletteCache.has(src)) {
            return Promise.resolve(profilePaletteCache.get(src) || null)
        }

        return new Promise(function (resolve) {
            var image = new Image()
            image.crossOrigin = 'anonymous'
            image.decoding = 'async'
            var settled = false
            var finish = function (palette) {
                if (settled) return
                settled = true
                profilePaletteCache.set(src, palette)
                resolve(palette)
            }

            image.onload = function () {
                try {
                    var size = 48
                    var canvas = document.createElement('canvas')
                    canvas.width = size
                    canvas.height = size
                    var ctx = canvas.getContext('2d', { willReadFrequently: true })
                    if (!ctx) {
                        finish(null)
                        return
                    }
                    ctx.drawImage(image, 0, 0, size, size)
                    var data = ctx.getImageData(0, 0, size, size).data
                    var buckets = new Array(12)

                    for (var i = 0; i < data.length; i += 4) {
                        if (data[i + 3] < 128) continue
                        var pr = data[i]
                        var pg = data[i + 1]
                        var pb = data[i + 2]
                        var max = Math.max(pr, pg, pb)
                        var min = Math.min(pr, pg, pb)
                        // 跳过接近纯白的高光与纯黑阴影，按饱和度 / 中间调加权
                        if (max > 245 && min > 215) continue
                        if (max < 30) continue
                        var saturation = max ? (max - min) / max : 0
                        if (saturation < 0.1) continue
                        var hue = rgbToHsl(pr, pg, pb)[0]
                        var value = max / 255
                        var pixelWeight =
                            Math.pow(saturation, 1.2) *
                            (0.35 + 0.65 * Math.max(0, 1 - Math.abs(value - 0.62) * 1.25))
                        if (!pixelWeight) continue
                        var bucketIndex = Math.floor(hue / 30) % 12
                        var bucket = buckets[bucketIndex] || {
                            weight: 0,
                            red: 0,
                            green: 0,
                            blue: 0
                        }
                        bucket.weight += pixelWeight
                        bucket.red += pr * pixelWeight
                        bucket.green += pg * pixelWeight
                        bucket.blue += pb * pixelWeight
                        buckets[bucketIndex] = bucket
                    }

                    var stops = []
                    for (var bi = 0; bi < buckets.length; bi += 1) {
                        var current = buckets[bi]
                        if (!current || !current.weight) continue
                        var red = current.red / current.weight
                        var green = current.green / current.weight
                        var blue = current.blue / current.weight
                        var bMax = Math.max(red, green, blue)
                        var bMin = Math.min(red, green, blue)
                        stops.push({
                            hue: rgbToHsl(red, green, blue)[0],
                            saturation: bMax ? (bMax - bMin) / bMax : 0,
                            value: bMax / 255,
                            weight: current.weight
                        })
                    }
                    if (!stops.length) {
                        finish(null)
                        return
                    }
                    stops.sort(function (first, second) {
                        return second.weight - first.weight
                    })

                    var primary = stops[0]
                    var secondary = null
                    for (var si = 0; si < stops.length; si += 1) {
                        var stop = stops[si]
                        if (
                            hueDistance(stop.hue, primary.hue) >= 48 &&
                            stop.weight >= primary.weight * 0.08
                        ) {
                            secondary = stop
                            break
                        }
                    }
                    if (!secondary && stops[1] && stops[1].weight >= primary.weight * 0.08) {
                        secondary = stops[1]
                    }
                    finish(buildProfilePalette(primary, secondary || {
                        hue: (primary.hue + 22) % 360,
                        saturation: primary.saturation,
                        value: primary.value,
                        weight: 0
                    }))
                } catch (error) {
                    finish(null)
                }
            }
            image.onerror = function () {
                finish(null)
            }
            image.src = src
        })
    }

    function applyAmbientColor (palette) {
        if (!document.body) return
        document.body.style.setProperty('--lumina-ambient-accent', palette.accent)
        document.body.style.setProperty('--lumina-ambient-secondary', palette.secondary)
    }

    function applyProfileColor (palette) {
        applyAmbientColor(palette)
        var card = document.querySelector('.lumina-profile-card')
        if (!card) return
        card.style.setProperty('--lumina-profile-accent', palette.accent)
        card.style.setProperty('--lumina-profile-deep', palette.deep)
        card.style.setProperty('--lumina-profile-secondary', palette.secondary)
    }

    function refreshProfileColor (swiper) {
        if (!swiper || !swiper.el) return
        var slider = swiper.el
        var slides = slider.querySelectorAll('.swiper-slide:not(.swiper-slide-duplicate)')
        if (!slides.length) return
        var index = typeof swiper.realIndex === 'number' ? swiper.realIndex : 0
        // slideChange 触发时 DOM 上的激活类可能还是上一张，这里按 realIndex 精确映射
        var slide = slides[index] || slides[0]
        if (!slide) return
        var image = slide.querySelector('.lumina-pinned-cover img')
        if (!image) return
        var src = (image.getAttribute('src') || '').trim() || image.src || ''
        if (!src) return

        var request = ++profileColorRequest
        var fallback = PROFILE_FALLBACK_PALETTES[index % PROFILE_FALLBACK_PALETTES.length]
        applyProfileColor(fallback)
        extractCoverPalette(src).then(function (palette) {
            if (request !== profileColorRequest) return
            if (typeof swiper.realIndex === 'number' && swiper.realIndex !== index) return
            if (!slide.isConnected) return
            applyProfileColor(palette || fallback)
        }).catch(function () {})
    }

    function applySliderHeight () {
        heightFrame = 0
        var slider = activeSlider
        if (!slider || !slider.isConnected) return
        // 窄屏时侧栏会掉到正文下方，交还给 CSS 的响应式高度
        if (!window.matchMedia('(min-width: 901px)').matches) {
            slider.style.removeProperty('height')
            return
        }
        if (!heightCard || !heightCard.isConnected) {
            heightCard = document.querySelector('.lumina-profile-card')
        }
        if (!heightCard) {
            slider.style.removeProperty('height')
            return
        }
        var height = Math.max(260, Math.ceil(heightCard.getBoundingClientRect().height))
        slider.style.height = height + 'px'
    }

    function queueSliderHeight () {
        if (heightFrame) return
        heightFrame = window.requestAnimationFrame(applySliderHeight)
    }

    window.addEventListener('resize', queueSliderHeight, { passive: true })
    if (typeof ResizeObserver !== 'undefined') {
        heightObserver = new ResizeObserver(queueSliderHeight)
    }

    function observeSliderHeight (slider) {
        activeSlider = slider
        heightCard = document.querySelector('.lumina-profile-card')
        if (heightObserver) {
            heightObserver.disconnect()
            if (heightCard) heightObserver.observe(heightCard)
        }
        applySliderHeight()
        window.setTimeout(applySliderHeight, 300)
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(applySliderHeight, function () {})
        }
    }

    function setupGlow (host) {
        if (host.dataset.pointerGlowReady === 'true') return
        host.dataset.pointerGlowReady = 'true'

        var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
        var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
        var frame = 0
        var lastX = 0
        var lastY = 0

        var enabled = function () {
            return finePointer.matches && !reducedMotion.matches
        }

        var paint = function () {
            frame = 0
            var rect = host.getBoundingClientRect()
            if (!rect.width || !rect.height) return
            var x = Math.min(1, Math.max(0, (lastX - rect.left) / rect.width))
            var y = Math.min(1, Math.max(0, (lastY - rect.top) / rect.height))
            host.style.setProperty('--lumina-glow-x', (x * 100).toFixed(2) + '%')
            host.style.setProperty('--lumina-glow-y', (y * 100).toFixed(2) + '%')
        }

        var hide = function () {
            if (frame) {
                window.cancelAnimationFrame(frame)
                frame = 0
            }
            host.classList.remove('is-glow-active')
        }

        host.addEventListener('pointermove', function (event) {
            if (!enabled() || event.pointerType === 'touch') return
            lastX = event.clientX
            lastY = event.clientY
            host.classList.add('is-glow-active')
            if (!frame) frame = window.requestAnimationFrame(paint)
        })
        host.addEventListener('pointerleave', hide)
        host.addEventListener('pointercancel', hide)

        var syncPreference = function () {
            if (!enabled()) hide()
        }
        if (finePointer.addEventListener) finePointer.addEventListener('change', syncPreference)
        if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', syncPreference)
    }

    function init () {
        if (typeof Swiper === 'undefined') {
            // 前 20 次每 200ms 快速重试，之后转 1s 慢速持续重试（库晚到也能补上）
            retry++
            return setTimeout(init, retry <= 20 ? 200 : 1000)
        }

        var el = document.querySelector('.blog-slider')
        if (!el) {
            retry++
            return setTimeout(init, retry <= 20 ? 200 : 1000)
        }
        if (el.dataset.swiperReady === '1') return

        var slideCount = el.querySelectorAll('.swiper-slide').length
        var hasMultiple = slideCount > 1
        // 由 _config.yml 的 swiper.autoplay 控制；关闭后仍保留循环与所有手动切换方式
        var autoplayEnabled = hasMultiple && el.dataset.autoplay !== 'false'
        var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        var options = {
            passiveListeners: true,
            effect: 'fade',
            fadeEffect: { crossFade: true },
            speed: reducedMotion ? 0 : 500,
            loop: hasMultiple,
            autoplay: autoplayEnabled
                ? { delay: 3000, disableOnInteraction: false }
                : false,
            mousewheel: hasMultiple
        }
        if (hasMultiple) {
            var pagination = el.querySelector('.blog-slider__pagination')
            if (pagination) {
                options.pagination = {
                    el: pagination,
                    clickable: true
                }
            }
        }

        var swiper = new Swiper(el, options)
        el.dataset.swiperReady = '1'
        refreshProfileColor(swiper)

        if (hasMultiple) {
            swiper.on('slideChange', function () {
                refreshProfileColor(swiper)
            })

            var prev = el.querySelector('.lumina-pinned-arrow-prev')
            var next = el.querySelector('.lumina-pinned-arrow-next')
            if (prev) {
                prev.addEventListener('click', function () {
                    if (!swiper.animating) swiper.slidePrev()
                })
            }
            if (next) {
                next.addEventListener('click', function () {
                    if (!swiper.animating) swiper.slideNext()
                })
            }

            if (autoplayEnabled) {
                el.addEventListener('mouseenter', function () {
                    if (swiper.autoplay) swiper.autoplay.stop()
                })
                el.addEventListener('mouseleave', function () {
                    if (swiper.autoplay) swiper.autoplay.start()
                })
            }
        }

        setupGlow(el)
        observeSliderHeight(el)
    }

    init()

    document.addEventListener('pjax:complete', function () {
        retry = 0
        setTimeout(init, 300)
    })
})()
