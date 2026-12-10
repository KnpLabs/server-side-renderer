import createScriptProvider from './scriptProvider'
import queueProcessHandler from './queue/processHandler'

export default (configuration, logger, queue) => {
  logger.debug('Initializing worker.')

  queue.process(1, queueProcessHandler(configuration, logger, createScriptProvider()))

  logger.debug('Worker initialized.')

  // Returns a function to be used to gracefully shutdown the worker
  return async () => {
    logger.debug('Gracefully shutting down worker')

    await queue.close()
  }
}
