import { getEventListeners } from "node:events"
import { getNextInput } from "../src/turnInput"

function setup() {
  const keyboard = new EventTarget() as Document
  const controls = ["1", "attack 2"].map((command) =>
    Object.assign(new EventTarget(), { dataset: { command } })
  ) as unknown as NodeListOf<HTMLElement>
  const press = (key: string) =>
    keyboard.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key }))
  const expectListeners = (count: number) => {
    expect(getEventListeners(keyboard, "keydown")).toHaveLength(count)
    controls.forEach((control) => expect(getEventListeners(control, "click")).toHaveLength(count))
  }
  return { keyboard, controls, press, expectListeners }
}

test("ignored keys keep the same turn active without multiplying listeners", async () => {
  const { keyboard, controls, press, expectListeners } = setup()
  const input = getNextInput(keyboard, controls)
  for (const key of ["Shift", "Control", "Escape"]) {
    expect(press(key)).toBe(false)
    expectListeners(1)
  }
  press("ArrowUp")
  expectListeners(0)
  expect(await input).toBe("arrowup")
})

test("alternating clicks and keys releases all listeners before the next turn", async () => {
  const { keyboard, controls, press, expectListeners } = setup()
  for (let turn = 0; turn < 30; turn++) {
    const input = getNextInput(keyboard, controls)
    expectListeners(1)
    if (turn % 2) press("X")
    else controls[1].dispatchEvent(new Event("click"))
    expectListeners(0)
    expect(await input).toBe(turn % 2 ? "x" : "attack 2")
  }
})

test.each(["Enter", " "])("Tab and %s select the focused interaction", async (key) => {
  const { keyboard, controls, press, expectListeners } = setup()
  controls[1].dataset.command = "use 17"
  const input = getNextInput(keyboard, controls)
  expect(press("Tab")).toBe(true)
  expectListeners(1)
  Object.defineProperty(keyboard, "activeElement", { value: controls[1] })
  expect(press(key)).toBe(false)
  expect(await input).toBe("use 17")
  expectListeners(0)
})

test("leaving via browser history retires pending controls and ignores browser shortcuts", async () => {
  const { keyboard, controls, expectListeners } = setup()
  const controller = new AbortController()
  const input = getNextInput(keyboard, controls, controller.signal)
  keyboard.dispatchEvent(Object.assign(new Event("keydown"), { key: "ArrowLeft", altKey: true }))
  expectListeners(1)
  controller.abort()
  expectListeners(0)
  await expect(input).rejects.toMatchObject({ name: "AbortError" })
})
