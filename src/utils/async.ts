/** @param signal Rejects with its reason as soon as it is aborted. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
  });
}

export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Runs a task again after each of the delays, until it succeeds.
 * @param isRetryable Errors that would only repeat themselves are thrown right away.
 * @param signal Stops waiting for the next attempt.
 */
export async function retry<T>(task: () => Promise<T>, delays: number[], isRetryable: (e: unknown) => boolean = () => true, signal?: AbortSignal): Promise<T> {
  for (const delay of delays) {
    try {
      return await task();
    } catch (e) {
      if (!isRetryable(e)) throw e;
      await sleep(delay, signal);
    }
  }
  return task();
}
