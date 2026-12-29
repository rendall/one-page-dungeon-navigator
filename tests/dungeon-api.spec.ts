jest.mock("playwright-core", () => ({}))
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createHandler } = require("../netlify/functions/dungeon")

const request = (seed: string, tags = "") => ({ httpMethod: "GET", queryStringParameters: { seed, tags } })

test("rejects invalid requests before launching a browser", async () => {
  const generate = jest.fn()
  const handler = createHandler(generate)
  expect((await handler({ httpMethod: "POST" })).statusCode).toBe(405)
  for (const event of [
    request("0"),
    request("2147483647"),
    request("1.2"),
    request("1", "x&y"),
    request("1", "a".repeat(201)),
  ]) {
    const response = await handler(event)
    expect(response.statusCode).toBe(400)
    expect(response.headers["Cache-Control"]).toBe("no-store")
  }
  expect(generate).not.toHaveBeenCalled()
})

test("shares in-flight and cached results only for the same seed and tags", async () => {
  const generate = jest.fn().mockResolvedValue({ svg: "<svg/>", dungeon: { seed: 1 } })
  const handler = createHandler(generate)
  const first = handler(request("1", "small,wet"))
  const second = handler(request("1", "small,wet"))
  expect((await handler(request("2"))).statusCode).toBe(503)
  const result = await first
  expect(result.statusCode).toBe(200)
  expect(result.headers["Netlify-CDN-Cache-Control"]).toBe("public, durable, s-maxage=7776000")
  expect(result.headers["Netlify-Vary"]).toBe("query=seed|tags")
  expect(await second).toEqual(result)
  expect(await handler(request("1", "small,wet"))).toEqual(result)
  expect(generate).toHaveBeenCalledTimes(1)
  await handler(request("1", "small"))
  expect(generate).toHaveBeenLastCalledWith("1", "small", request("1", "small"))
  expect(generate).toHaveBeenCalledTimes(2)
})

test("a failed export can be retried", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => undefined)
  try {
    const handler = createHandler(jest.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValue({}))
    const failure = await handler(request("1"))
    expect(failure.statusCode).toBe(502)
    expect(failure.headers["Cache-Control"]).toBe("no-store")
    expect((await handler(request("1"))).statusCode).toBe(200)
  } finally {
    log.mockRestore()
  }
})
