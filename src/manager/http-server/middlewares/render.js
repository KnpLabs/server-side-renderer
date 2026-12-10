import { DEFAULT_JOB_OPTIONS } from '../../../queue'
import { formatException } from '../../../logger'
import { isNil } from 'ramda'

// queueRender :: (Configuration, Logger, Queue, RequestRegistry) -> (Request, Response, Next) -> Promise
const queueRender = (configuration, logger, queue, requestRegistry) => async (req, res, next) => {
  const jobId = requestRegistry.add(req, res, next)

  try {
    const job = await queue.add({
      url: req.query.url,
      queuedAt: Date.now(),
    }, {
      ...DEFAULT_JOB_OPTIONS,
      timeout: configuration.queue.job.timeout,
      jobId,
    })

    // The request was answered while Redis was storing the job, because the
    // manager is shutting down: nobody waits for this render anymore. A job a
    // worker already finished is gone, so failing to remove it is fine.
    if (!requestRegistry.has(jobId)) {
      await job.remove().catch(() => {})
    }
  } catch (error) {
    logger.error(`Could not queue the render of url "${req.query.url}".`, formatException(error))
    requestRegistry.fail(jobId)
  }
}

// default :: (Configuration, Logger, Queue, RequestRegistry) -> Express.app -> Express.app
export default (configuration, logger, queue, requestRegistry) => app =>
  app.get('/render', (req, res, next) => {
    logger.debug(`Render request for url "${req.query.url}" started.`)

    if (isNil(req.query?.url)) {
      return res.status(400).end('Missing url query parameter.')
    }

    return queueRender(configuration, logger, queue, requestRegistry)(req, res, next)
  })
