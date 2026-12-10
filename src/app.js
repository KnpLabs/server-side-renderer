import initManager from './manager'
import initWorker from './worker'
import setupProcessHandlers from './processHandlers'

export default (configuration, logger, queue) => {
  // A disabled part gets an empty graceful shutdown function.
  const shutdownManager = configuration.manager.enabled ? initManager(configuration, logger, queue) : () => {}
  const shutdownWorker = configuration.worker.enabled ? initWorker(configuration, logger, queue) : () => {}

  // The manager goes first: it removes its pending jobs from the queue, which
  // the worker closes.
  setupProcessHandlers(logger, async () => {
    await shutdownManager()
    await shutdownWorker()
  })
}
