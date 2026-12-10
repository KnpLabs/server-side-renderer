import { resolveDuration } from './utils'

const resolveStatusCodeFromError = error => /timeout|timed out/i.test(error) ? 504 : 500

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
