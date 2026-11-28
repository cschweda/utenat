import utenat from '~~/utenat.config'

interface Spot { node: Text, from: number, to: number }

const NOT_TEXT = '.sd, .sd-row, .speaker-row, button, .gap, rt, rp'
const WORD = /[\p{L}\p{N}’'\-]/u

/** The word at a point on the screen, if it is in a line of the text. */
function wordAt(root: HTMLElement, x: number, y: number): Spot | undefined {
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node, offset: number } | null, caretRangeFromPoint?: (x: number, y: number) => Range | null }
  const p = d.caretPositionFromPoint?.(x, y)
  const r = p ? undefined : d.caretRangeFromPoint?.(x, y)
  const node = p?.offsetNode ?? r?.startContainer
  let at = p?.offset ?? r?.startOffset ?? 0
  if (!(node instanceof Text) || !root.contains(node) || node.parentElement!.closest(NOT_TEXT) || !node.parentElement!.closest('[data-line]')) return undefined
  const t = node.data
  if (at > 0 && (at >= t.length || !WORD.test(t[at]!)) && WORD.test(t[at - 1]!)) at--
  let from = at
  let to = at
  while (from > 0 && WORD.test(t[from - 1]!)) from--
  while (to < t.length && WORD.test(t[to]!)) to++
  return to > from ? { node, from, to } : undefined
}
/** The first and last words of a printed line. */
function lineEnds(line: Element): [Spot, Spot] | undefined {
  const w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let n = w.nextNode(); n; n = w.nextNode()) if ((n as Text).data.trim() && !n.parentElement!.closest(NOT_TEXT)) nodes.push(n as Text)
  const a = nodes[0]
  const b = nodes[nodes.length - 1]
  return a && b ? [{ node: a, from: 0, to: a.length }, { node: b, from: 0, to: b.length }] : undefined
}

/**
 * Highlighting with a finger. A drag down the line numbers takes whole lines, at any time. In
 * Highlight mode a drag across the text takes exactly the words it crosses, or two taps take
 * everything from one word to the other (for anyone who cannot drag). Both make an ordinary
 * selection, so everything that works on a selection works on it.
 */
export function useTouchSelect(root: Ref<HTMLElement | undefined>) {
  const cfg = utenat.touch
  const on = ref(false)
  const step = ref<'first' | 'last'>('first')
  let drag: { id: number, x: number, y: number, moved: boolean, lines: boolean } | undefined
  let anchor: [Spot, Spot] | undefined
  let frame = 0

  function select(a: [Spot, Spot], b: [Spot, Spot]) {
    const before = (x: Spot, y: Spot) => {
      if (x.node === y.node) return x.from <= y.from
      return !!(x.node.compareDocumentPosition(y.node) & Node.DOCUMENT_POSITION_FOLLOWING)
    }
    const first = before(a[0], b[0]) ? a[0] : b[0]
    const last = before(a[1], b[1]) ? b[1] : a[1]
    if (!first.node.isConnected || !last.node.isConnected) return
    window.getSelection()?.setBaseAndExtent(first.node, first.from, last.node, last.to)
  }
  function spotAt(x: number, y: number): [Spot, Spot] | undefined {
    const el = root.value
    if (!el) return undefined
    const w = wordAt(el, x, y)
    if (w) return [w, w]
    // Beside or between the words: the line there, its start or its end by which side.
    const box = el.getBoundingClientRect()
    const line = document.elementFromPoint(Math.min(box.right - 24, Math.max(box.left + 48, x)), y)?.closest('[data-line]')
    const ends = line && el.contains(line) ? lineEnds(line) : undefined
    if (!ends) return undefined
    const r = document.createRange()
    r.setStart(ends[1].node, 0)
    r.setEnd(ends[1].node, ends[1].to)
    return x > r.getBoundingClientRect().left ? [ends[1], ends[1]] : [ends[0], ends[0]]
  }
  function lineAt(y: number): [Spot, Spot] | undefined {
    const el = root.value
    if (!el) return undefined
    const box = el.getBoundingClientRect()
    for (const x of [box.left + 12, box.left + box.width / 2, box.left + 60]) {
      const line = document.elementFromPoint(x, y)?.closest('[data-line]')
      if (line && el.contains(line)) return lineEnds(line)
    }
    return undefined
  }
  function extend() {
    if (!drag || !anchor) return
    const to = drag.lines ? lineAt(drag.y) : spotAt(drag.x, drag.y)
    if (to) select(anchor, to)
  }
  /** Near the top or the strip at the bottom, the page scrolls under the finger. */
  function scroll() {
    frame = 0
    if (!drag?.moved) return
    const strip = document.querySelector<HTMLElement>('.strip')
    const bottom = strip?.offsetParent ? strip.getBoundingClientRect().top : window.innerHeight
    const over = drag.y < cfg.edge ? drag.y - cfg.edge : drag.y > bottom - cfg.edge ? drag.y - (bottom - cfg.edge) : 0
    if (over) {
      window.scrollBy({ top: Math.max(-1, Math.min(1, over / cfg.edge)) * cfg.speed, behavior: 'instant' })
      extend()
    }
    frame = requestAnimationFrame(scroll)
  }
  function end() {
    drag = undefined
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  function leave() {
    on.value = false
    step.value = 'first'
    anchor = undefined
    end()
  }
  const number = (t: EventTarget | null) => (t instanceof Element ? t.closest('.lineno, .pn') : null)
  const control = (t: EventTarget | null) => t instanceof Element && !!t.closest('button, a, input')

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse') return
    if (!e.isPrimary) return end() // a second finger: a pinch, not a highlight
    const n = number(e.target)
    if (!n && (!on.value || control(e.target))) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, lines: !!n }
    if (n) {
      const line = n.closest('[data-line]')
      anchor = (line && lineEnds(line)) ?? undefined
    }
    else if (step.value === 'first') anchor = spotAt(e.clientX, e.clientY)
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < cfg.moveThreshold) return
      drag.moved = true
      // A drag begins afresh, even after a first tap.
      if (!drag.lines && step.value === 'last') anchor = spotAt(drag.x, drag.y)
      try {
        root.value?.setPointerCapture(e.pointerId)
      }
      catch { /* the touch has just ended */ }
      frame ||= requestAnimationFrame(scroll)
    }
    drag.x = e.clientX
    drag.y = e.clientY
    extend()
  }
  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const d = drag
    if (d.moved) {
      extend()
      end()
      leave()
      // The press that ends a drag is not a press on what is under it.
      // Only in the text: a quick press on the bar that has just appeared counts.
      const swallow = (c: Event) => {
        if (!(c.target instanceof Node) || !root.value?.contains(c.target)) return
        c.preventDefault()
        c.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 350)
      return
    }
    end()
    if (d.lines) {
      anchor = undefined
      return // a tap on a number opens its menu
    }
    const here = spotAt(d.x, d.y)
    if (!here) return
    if (step.value === 'first') {
      anchor = here
      step.value = 'last'
      select(here, here)
      e.stopPropagation() // not finished: the bar waits for the last word
    }
    else if (anchor) {
      select(anchor, here)
      leave()
    }
  }
  function cancel(e: PointerEvent) {
    if (drag && e.pointerId === drag.id) end()
  }
  /** While highlighting, the browser's own long-press selection and tap are kept out of the way. */
  function touch(e: TouchEvent) {
    if (e.touches.length === 1 && on.value && !control(e.target)) e.preventDefault()
  }
  function menu(e: Event) {
    if (drag) e.preventDefault()
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape' && on.value) leave()
  }
  watch(root, (el, _old, clean) => {
    if (!el) return
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('touchstart', touch, { passive: false })
    el.addEventListener('contextmenu', menu)
    clean(() => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('touchstart', touch)
      el.removeEventListener('contextmenu', menu)
      end()
    })
  }, { immediate: true })
  watch([on, root], () => root.value?.classList.toggle('highlighting', on.value))
  onMounted(() => document.addEventListener('keydown', key))
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', key)
    leave()
  })

  return {
    on: readonly(on),
    hint: computed(() => (!on.value ? '' : step.value === 'first' ? 'Drag across the words, or tap the first one.' : 'Now tap the last word.')),
    toggle() {
      if (on.value) return leave()
      window.getSelection()?.removeAllRanges()
      on.value = true
      step.value = 'first'
    },
    leave,
  }
}
