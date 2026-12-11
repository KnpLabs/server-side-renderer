// Resolves to whether the health server of the replica answers with a
// success status within the timeout.
export default async (port, timeout) => {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(timeout) })

    return res.ok
  } catch {
    return false
  }
}
