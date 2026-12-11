import initApp from './app'
import initHealthServer from './health'
import initManager from './manager'
import initWorker from './worker'
import setupProcessHandlers from './processHandlers'

jest.mock('./health')
jest.mock('./manager')
jest.mock('./worker')
jest.mock('./processHandlers')

const createRoleMock = () => ({
  isHealthy: jest.fn(),
  shutdown: jest.fn(),
})

const createHealthServerMock = () => ({
  close: jest.fn(callback => callback()),
})

beforeEach(() => {
  initManager.mockImplementation(createRoleMock)
  initWorker.mockImplementation(createRoleMock)
  initHealthServer.mockImplementation(createHealthServerMock)
})

describe('app', () => {
  it(`initializes the app (manager + worker)`, () => {
    const configuration = {
      manager: {
        enabled: 1,
      },
      worker: {
        enabled: 1,
      },
    }
    const logger = {}

    initApp(configuration, logger)

    expect(initManager).toHaveBeenCalledTimes(1)
    expect(initManager).toHaveBeenCalledWith(configuration, logger)
    expect(initWorker).toHaveBeenCalledTimes(1)
    expect(initWorker).toHaveBeenCalledWith(configuration, logger)
    expect(initHealthServer).toHaveBeenCalledTimes(1)
    expect(initHealthServer).toHaveBeenCalledWith(configuration, logger, {
      manager: initManager.mock.results[0].value.isHealthy,
      worker: initWorker.mock.results[0].value.isHealthy,
    })
    expect(setupProcessHandlers).toHaveBeenCalledTimes(1)
  })

  it(`initializes the app (manager only)`, () => {
    const configuration = {
      manager: {
        enabled: 1,
      },
      worker: {
        enabled: 0,
      },
    }
    const logger = {}

    initApp(configuration, logger)

    expect(initManager).toHaveBeenCalledTimes(1)
    expect(initManager).toHaveBeenCalledWith(configuration, logger)
    expect(initWorker).toHaveBeenCalledTimes(0)
    expect(initHealthServer).toHaveBeenCalledWith(configuration, logger, {
      manager: initManager.mock.results[0].value.isHealthy,
    })
    expect(setupProcessHandlers).toHaveBeenCalledTimes(1)
  })

  it(`initializes the app (worker only)`, () => {
    const configuration = {
      manager: {
        enabled: 0,
      },
      worker: {
        enabled: 1,
      },
    }
    const logger = {}

    initApp(configuration, logger)

    expect(initManager).toHaveBeenCalledTimes(0)
    expect(initWorker).toHaveBeenCalledTimes(1)
    expect(initWorker).toHaveBeenCalledWith(configuration, logger)
    expect(initHealthServer).toHaveBeenCalledWith(configuration, logger, {
      worker: initWorker.mock.results[0].value.isHealthy,
    })
    expect(setupProcessHandlers).toHaveBeenCalledTimes(1)
  })

  it(`shuts the manager down before the worker, then the health server`, async () => {
    const configuration = {
      manager: {
        enabled: 1,
      },
      worker: {
        enabled: 1,
      },
    }

    initApp(configuration, {})

    const [[, shutdownFunction]] = setupProcessHandlers.mock.calls
    await shutdownFunction()

    const { shutdown: shutdownManager } = initManager.mock.results[0].value
    const { shutdown: shutdownWorker } = initWorker.mock.results[0].value
    const { close: closeHealthServer } = initHealthServer.mock.results[0].value

    expect(shutdownManager).toHaveBeenCalledTimes(1)
    expect(shutdownWorker).toHaveBeenCalledTimes(1)
    expect(closeHealthServer).toHaveBeenCalledTimes(1)
    expect(shutdownManager.mock.invocationCallOrder[0])
      .toBeLessThan(shutdownWorker.mock.invocationCallOrder[0])
    expect(shutdownWorker.mock.invocationCallOrder[0])
      .toBeLessThan(closeHealthServer.mock.invocationCallOrder[0])
  })

  it(`shuts down only the enabled role`, async () => {
    const configuration = {
      manager: {
        enabled: 0,
      },
      worker: {
        enabled: 1,
      },
    }

    initApp(configuration, {})

    const [[, shutdownFunction]] = setupProcessHandlers.mock.calls
    await shutdownFunction()

    expect(initWorker.mock.results[0].value.shutdown).toHaveBeenCalledTimes(1)
    expect(initHealthServer.mock.results[0].value.close).toHaveBeenCalledTimes(1)
  })
})
