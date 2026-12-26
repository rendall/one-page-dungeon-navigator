/** The SVG starts at the middle of the viewport, so resizing preserves the
 * player's offset. Only the avatar determines where home is, never map edges. */
export function createMapView(surface: HTMLElement, svg: SVGElement, recenter: HTMLElement) {
  const avatar = svg.querySelector("#avatar")
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  let homeX = 0
  let homeY = 0
  let drag: { id: number; x: number; y: number } | undefined

  function position(x: number, y: number) {
    svg.style.transform = `translate(${x}px, ${y}px)`
    recenter.hidden = Math.hypot(x - homeX, y - homeY) < 1
  }

  function startDrag(event: PointerEvent) {
    if (drag || !event.isPrimary || event.button !== 0) return
    surface.setPointerCapture(event.pointerId)
    surface.classList.add("dragging")
    // A drag can interrupt a transition. Pick up the map where it is on screen.
    const { m41: x, m42: y } = new DOMMatrixReadOnly(getComputedStyle(svg).transform)
    svg.classList.remove("recentering")
    position(x, y)
    drag = { id: event.pointerId, x: x - event.clientX, y: y - event.clientY }
  }

  function pan(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return
    position(drag.x + event.clientX, drag.y + event.clientY)
  }

  function stopDrag() {
    if (!drag) return
    if (surface.hasPointerCapture(drag.id)) surface.releasePointerCapture(drag.id)
    surface.classList.remove("dragging")
    drag = undefined
  }

  function endDrag(event: PointerEvent) {
    if (event.pointerId === drag?.id) stopDrag()
  }

  function center(animate = true) {
    stopDrag()
    const map = svg.getBoundingClientRect()
    const player = avatar.getBoundingClientRect()
    const view = surface.getBoundingClientRect()
    const x = player.left + player.width / 2
    const y = player.top + player.height / 2
    homeX = map.left - x
    homeY = map.top - y
    // Skip long flights across empty space when the player panned far away.
    const nearby =
      Math.abs(x - view.left - view.width / 2) <= view.width && Math.abs(y - view.top - view.height / 2) <= view.height
    svg.classList.toggle("recentering", animate && nearby)
    position(homeX, homeY)
  }

  surface.addEventListener("pointerdown", startDrag, options)
  surface.addEventListener("pointermove", pan, options)
  surface.addEventListener("pointerup", endDrag, options)
  surface.addEventListener("pointercancel", endDrag, options)
  surface.addEventListener("lostpointercapture", endDrag, options)
  window.addEventListener("blur", stopDrag, options)
  recenter.addEventListener("click", () => center(), options)

  function dispose() {
    stopDrag()
    listeners.abort()
    recenter.hidden = true
  }

  return { center, dispose }
}
