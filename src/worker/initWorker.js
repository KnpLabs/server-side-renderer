import { createWorker, logQueueErrors, pingRedis } from '../queue'
import createScriptProvider from './scriptProvider'
import queueProcessHandler from './queue/processHandler'

export default (configuration, logger) => {
  logger.debug('Initializing worker.')

  const worker = createWorker(
    configuration.queue.redis_dsn,
    queueProcessHandler(configuration, logger, createScriptProvider()),
  )

  logQueueErrors(logger, worker)

  logger.debug('Worker initialized.')

  // Healthy while the worker takes jobs from the queue and Redis answers.
  const isHealthy = async () => worker.isRunning() && await pingRedis(worker)

  // Gracefully shuts the worker down.
  const shutdown = async () => {
    logger.debug('Gracefully shutting down worker')

    await worker.close()
  }

  return { isHealthy, shutdown }
}
