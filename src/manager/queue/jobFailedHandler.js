import { resolveDuration } from './utils'

const resolveStatusCodeFromError = error => {
  if (/timeout|timed out/i.test(error)) {
    return 504
  }

  // Chrome cannot take a full page screenshot of a page this tall.
  if (/page is too large/i.test(error)) {
    return 422
  }

  return 500
}

// The job itself is already gone from Redis (see DEFAULT_JOB_OPTIONS), so
// everything comes from the event and the request registry.
export default (logger, requestRegistry) => ({ jobId, failedReason }) => {
  if (!requestRegistry.has(jobId)) {
    return
  }

  const { req, queuedAt } = requestRegistry.get(jobId)
  const status = resolveStatusCodeFromError(failedReason)

  requestRegistry.fail(jobId, status)

  logger.error(`${jobId} ${req.query.url} ${status} ${resolveDuration(queuedAt)} ${failedReason}`)
}
