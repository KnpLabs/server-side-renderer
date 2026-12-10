import { resolveDuration } from './utils'

// jobCompletedHandler :: (Logger, RequestRegistry) -> Function
// The job itself is already gone from Redis (see DEFAULT_JOB_OPTIONS), so
// everything comes from the event and the request registry.
export default (logger, requestRegistry) => (jobId, result) => {
  if (!requestRegistry.has(jobId)) {
    return
  }

  const { req, queuedAt } = requestRegistry.get(jobId)

  requestRegistry.complete(jobId, JSON.parse(result))

  logger.info(`${jobId} ${req.query.url} 200 ${resolveDuration(queuedAt)}`)
}
