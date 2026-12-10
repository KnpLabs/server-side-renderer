import { BINARY_FORMATS } from '../../formats'
import { resolveDuration } from './utils'

// The job itself is already gone from Redis (see DEFAULT_JOB_OPTIONS), so
// everything comes from the event and the request registry.
export default (logger, requestRegistry) => (jobId, result) => {
  if (!requestRegistry.has(jobId)) {
    return
  }

  const { req, res, queuedAt } = requestRegistry.get(jobId)
  const content = JSON.parse(result)

  if (BINARY_FORMATS.includes(req.query.format)) {
    res.type(req.query.format)
    requestRegistry.complete(jobId, Buffer.from(content, 'base64'))
  } else {
    requestRegistry.complete(jobId, content)
  }

  logger.info(`${jobId} ${req.query.url} 200 ${resolveDuration(queuedAt)}`)
}
