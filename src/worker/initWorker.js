import { createWorker, logQueueErrors } from '../queue'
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

  // Returns a function to be used to gracefully shutdown the worker
  return async () => {
    logger.debug('Gracefully shutting down worker')

    await worker.close()
  }
}
