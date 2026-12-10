import { T, always, cond, test } from 'ramda'
import { resolveDuration } from './utils'

// resolveStatusCodeFromError :: String -> Integer
const resolveStatusCodeFromError = cond([
  [error => test(/timeout/i, error), always(504)],
  [error => test(/timed out/i, error), always(504)],
  [T, always(500)],
])

// jobFailedHandler :: (Logger, RequestRegistry) -> Function
// The job itself is already gone from Redis (see DEFAULT_JOB_OPTIONS), so
// everything comes from the event and the request registry.
export default (logger, requestRegistry) => (jobId, error) => {
  if (!requestRegistry.has(jobId)) {
    return
  }

  const { req, queuedAt } = requestRegistry.get(jobId)
  const status = resolveStatusCodeFromError(error)

  requestRegistry.fail(jobId, status)

  logger.error(`${jobId} ${req.query.url} ${status} ${resolveDuration(queuedAt)} ${error}`)
}
