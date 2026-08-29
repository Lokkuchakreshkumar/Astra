/**
 * Bounded retry with exponential backoff + jitter.
 * Idempotency rule: callers decide via `shouldRetry`; non-idempotent
 * operations must never be wrapped in withRetry.
 */
export class RetryExhaustedError extends Error {
  constructor(attempts, cause) {
    super(`Retry exhausted after ${attempts} attempt(s): ${cause?.message ?? cause}`);
    this.code = "RETRY_EXHAUSTED";
    this.attempts = attempts;
    this.cause = cause;
  }
}

const defaultShouldRetry = (err) =>
  ["PROVIDER_TIMEOUT", "PROVIDER_RATE_LIMITED", "PROVIDER_UNAVAILABLE", "SANDBOX_BUSY"].includes(
    err?.code
  );

/**
 * @param {() => Promise<any>} fn
 * @param {object} opts
 * @param {number} opts.retries max retries AFTER the first attempt (default 2)
 * @param {number} opts.baseMs  initial backoff (default 250ms)
 * @param {number} opts.maxMs   backoff cap (default 4000ms)
 * @param {(err) => boolean} opts.shouldRetry
 * @param {(ms) => Promise<void>} opts.sleep  injectable for tests
 * @param {(err, attempt, delayMs) => void} opts.onRetry
 */
export async function withRetry(fn, opts = {}) {
  const {
    retries = 2,
    baseMs = 250,
    maxMs = 4000,
    shouldRetry = defaultShouldRetry,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    onRetry,
  } = opts;

  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !shouldRetry(err)) {
        if (attempt > 0 && shouldRetry(err)) throw new RetryExhaustedError(attempt + 1, err);
        throw err;
      }
      attempt += 1;
      const backoff = Math.min(maxMs, baseMs * 2 ** (attempt - 1));
      const delay = Math.floor(backoff * (0.5 + Math.random() * 0.5)); // jitter
      onRetry?.(err, attempt, delay);
      await sleep(delay);
    }
  }
}
