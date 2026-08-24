export type RequestLock = { active: boolean };

export async function runSingleFlight<T>(lock: RequestLock, request: () => Promise<T>): Promise<T | undefined> {
  if (lock.active) return undefined;
  lock.active = true;
  try { return await request(); } finally { lock.active = false; }
}
