import initHealthServer from './health'
import initManager from './manager'
import initWorker from './worker'
import setupProcessHandlers from './processHandlers'

export default (configuration, logger) => {
  const manager = configuration.manager.enabled ? initManager(configuration, logger) : null
  const worker = configuration.worker.enabled ? initWorker(configuration, logger) : null

  // Only the enabled roles are checked.
  const healthChecks = Object.fromEntries(
    Object.entries({ manager, worker })
      .filter(([, role]) => null !== role)
      .map(([name, role]) => [name, role.isHealthy]),
  )

  const healthServer = initHealthServer(configuration, logger, healthChecks)

  // The manager goes first: it answers its pending requests and removes their
  // jobs from the queue, while the worker waits for its current render.
  setupProcessHandlers(logger, async () => {
    await manager?.shutdown()
    await worker?.shutdown()
    await new Promise(resolve => healthServer.close(resolve))
  })
}
