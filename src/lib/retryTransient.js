// Production D1 sometimes answers 500 for a few seconds ("D1 DB is overloaded",
// seen on 2026-12-24 during a site build). The same read works a moment later, so
// GET requests repeat it themselves before the visitor sees an error screen.
export const TRANSIENT_RETRY_DELAYS_MS = [1500, 5000]

export function isTransientError(error) {
  if (!error) return false
  if (Number(error.status) >= 500) return true
  if (error.kind === 'network' || error.kind === 'server') return true
  // fetch() rejects with TypeError when the connection drops. A timeout is not
  // repeated: the visitor has already waited for the whole deadline.
  return error.name === 'TypeError'
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Only for reads: `run` is called again as is. */
export async function retryTransient(run, {
  delays = TRANSIENT_RETRY_DELAYS_MS,
  sleep = defaultSleep,
  random = Math.random,
} = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run()
    } catch (error) {
      if (attempt >= delays.length || !isTransientError(error)) throw error
      // Jitter keeps every open tab from coming back at the same instant.
      await sleep(delays[attempt] * (1 + random() * 0.3))
    }
  }
}
