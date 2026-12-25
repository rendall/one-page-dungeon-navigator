/** A turn accepts one command. Retire every input listener as soon as one wins. */
export function getNextInput(
  keyboard: Document,
  controls: NodeListOf<HTMLElement>,
  game?: AbortSignal
): Promise<string> {
  return new Promise((resolve, reject) => {
    game?.throwIfAborted()
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    game?.addEventListener(
      "abort",
      () => {
        listeners.abort()
        reject(game.reason)
      },
      options
    )
    const finish = (command: string) => {
      listeners.abort()
      resolve(command)
    }

    keyboard.addEventListener(
      "keydown",
      (event) => {
        const key = event.key.toLowerCase()
        if (key === "tab" || event.altKey || event.ctrlKey || event.metaKey) return
        if (key === "enter" || key === " ") {
          const focused = Array.from(controls).find((control) => control === keyboard.activeElement)
          if (focused) {
            event.preventDefault()
            finish(focused.dataset.command)
          }
        } else if (/^[a-z#?1-9]$/.test(key) || key.startsWith("arrow")) finish(key)
        else event.preventDefault()
      },
      options
    )

    controls.forEach((control) => {
      control.addEventListener(
        "click",
        (event) => {
          event.preventDefault()
          finish(control.dataset.command)
        },
        options
      )
    })
  })
}
