import createQueue, { createQueueEvents, logQueueErrors, pingRedis } from '../queue'
import createRequestRegistry from './requestRegistry'
import initHttpServer from './http-server'
import queueJobCompletedHandler from './queue/jobCompletedHandler'
import queueJobFailedHandler from './queue/jobFailedHandler'

const SERVICE_UNAVAILABLE = 503

// Answers the requests still waiting for a render and removes their jobs from
// the queue, so no worker renders a page nobody waits for anymore. A job a
// worker already took is locked and can't be removed: it is deleted from
// Redis once finished (see DEFAULT_JOB_OPTIONS).
const abortPendingRequests = (logger, queue, requestRegistry) => Promise.all(
  requestRegistry.ids().map(async jobId => {
    requestRegistry.fail(jobId, SERVICE_UNAVAILABLE)

    try {
      const job = await queue.getJob(jobId)

      await job?.remove()
    } catch (error) {
      logger.debug(`Job "${jobId}" left in the queue on shutdown: ${error.message}`)
    }
  }),
)

export default (configuration, logger) => {
  logger.debug('Initializing manager.')

  const requestRegistry = createRequestRegistry()

  const queue = createQueue(configuration.queue.redis_dsn)
  const queueEvents = createQueueEvents(configuration.queue.redis_dsn)

  logQueueErrors(logger, queue)
  logQueueErrors(logger, queueEvents)

  queueEvents.on('completed', queueJobCompletedHandler(logger, requestRegistry))
  queueEvents.on('failed', queueJobFailedHandler(logger, requestRegistry))

  const httpServer = initHttpServer(configuration, logger, queue, requestRegistry)

  logger.debug('Manager initialized.')

  // Healthy while the http server accepts connections and Redis answers.
  const isHealthy = async () => httpServer.listening && await pingRedis(queue)

  // Gracefully shuts the manager down.
  const shutdown = async () => {
    logger.debug('Gracefully shutting down manager')

    // Stop accepting connections first, so no new request comes in while the
    // pending ones are aborted.
    const httpServerClosed = new Promise(resolve => httpServer.close(resolve))

    await abortPendingRequests(logger, queue, requestRegistry)
    await Promise.all([queueEvents.close(), queue.close()])

    // A request that came in meanwhile on a kept-alive connection has no queue
    // left to render it.
    requestRegistry.ids().forEach(jobId => requestRegistry.fail(jobId, SERVICE_UNAVAILABLE))

    await httpServerClosed
  }

  return { isHealthy, shutdown }
}
