import initManager from './manager'
import initWorker from './worker'
import setupProcessHandlers from './processHandlers'

export default (configuration, logger) => {
  // A disabled part gets an empty graceful shutdown function.
  const shutdownManager = configuration.manager.enabled ? initManager(configuration, logger) : () => {}
  const shutdownWorker = configuration.worker.enabled ? initWorker(configuration, logger) : () => {}

  // The manager goes first: it answers its pending requests and removes their
  // jobs from the queue, while the worker waits for its current render.
  setupProcessHandlers(logger, async () => {
    await shutdownManager()
    await shutdownWorker()
  })
}
