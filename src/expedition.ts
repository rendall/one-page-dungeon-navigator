const messages = [
  "Consulting the cartographer…",
  "Charting the forgotten passages…",
  "Hiding ancient treasures…",
  "Awakening the inhabitants…",
  "Lighting your torch…",
  "Listening for footsteps…",
  "This dungeon lies deeper than expected…",
]

export async function prepareExpedition<T>(
  load: (signal: AbortSignal) => Promise<T>,
  controller: AbortController
): Promise<T | null> {
  const panel = document.getElementById("expedition")
  const message = document.getElementById("expedition-message")
  const bar = document.getElementById("expedition-fill")
  const back = document.getElementById("expedition-back")
  const cancel = () => controller.abort()
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") cancel()
  }

  let messageTimer: number
  let index = 0
  back.addEventListener("click", cancel)
  document.addEventListener("keydown", onKey)

  // Skip the loading screen for fast cache hits.
  const show = window.setTimeout(() => {
    message.textContent = messages[0]
    panel.hidden = false
    document.getElementById("expedition-title").focus({ preventScroll: true })
    messageTimer = window.setInterval(() => {
      message.textContent = messages[++index]
      if (index === messages.length - 1) window.clearInterval(messageTimer)
    }, 3000)
  }, 180)

  function cleanup() {
    window.clearTimeout(show)
    window.clearInterval(messageTimer)
    back.removeEventListener("click", cancel)
    document.removeEventListener("keydown", onKey)
    panel.hidden = true
  }
  // Release the shared panel before a history navigation starts the next load.
  controller.signal.addEventListener("abort", cleanup, { once: true })
  try {
    const files = await load(controller.signal)
    window.clearInterval(messageTimer)
    if (!panel.hidden && !controller.signal.aborted && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await bar.animate([{ transform: getComputedStyle(bar).transform }, { transform: "scaleX(1)" }], {
        duration: 220,
        easing: "ease-out",
      }).finished
    }
    return controller.signal.aborted ? null : files
  } catch (error) {
    if (controller.signal.aborted) return null
    throw error
  } finally {
    controller.signal.removeEventListener("abort", cleanup)
    if (!controller.signal.aborted) cleanup()
  }
}
