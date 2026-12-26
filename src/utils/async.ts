export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
 */
export async function retry<T>(task: () => Promise<T>, delays: number[], isRetryable: (e: unknown) => boolean = () => true): Promise<T> {
  for (const delay of delays) {
    try {
      return await task();
    } catch (e) {
      if (!isRetryable(e)) throw e;
      await sleep(delay);
    }
  }
  return task();
}
