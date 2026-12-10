import createRequestRegistry from './requestRegistry'
import initHttpServer from './http-server'
import initManager from './initManager'

jest.mock('./requestRegistry')
jest.mock('./http-server')

const configuration = {
  manager: {
    http_server: {
      port: 8080,
      host: '0.0.0.0',
    },
  },
}

const loggerMock = {
  debug: jest.fn(),
}

// The first ids() call lists the requests pending when the shutdown starts,
// the second one those that came in while it was running.
const createRequestRegistryMock = (pendingIds = [], lateIds = []) => ({
  ids: jest.fn()
    .mockReturnValueOnce(pendingIds)
    .mockReturnValueOnce(lateIds),
  fail: jest.fn(),
})

const createHttpServerMock = () => ({
  close: jest.fn(callback => callback()),
})

const createJobMock = remove => ({
  remove: jest.fn(remove),
})

describe('manager :: initManager', () => {
  it(`initializes a manager`, async () => {
    createRequestRegistry.mockReturnValueOnce(createRequestRegistryMock())

    const queueMock = {
      on: jest.fn(),
      close: jest.fn(),
    }

    const httpServerMock = createHttpServerMock()
    initHttpServer.mockImplementationOnce(() => httpServerMock)

    const gracefulShutdownManagerFunction = initManager(configuration, loggerMock, queueMock)

    expect(gracefulShutdownManagerFunction).toEqual(expect.any(Function))
    expect(queueMock.on).toHaveBeenCalledTimes(2)
    expect(queueMock.on).toHaveBeenNthCalledWith(1, 'global:completed', expect.any(Function))
    expect(queueMock.on).toHaveBeenNthCalledWith(2, 'global:failed', expect.any(Function))
    expect(initHttpServer).toHaveBeenCalledTimes(1)

    expect(queueMock.close).toHaveBeenCalledTimes(0)
    expect(httpServerMock.close).toHaveBeenCalledTimes(0)

    await gracefulShutdownManagerFunction()

    expect(queueMock.close).toHaveBeenCalledTimes(1)
    expect(httpServerMock.close).toHaveBeenCalledTimes(1)
  })

  it(`aborts pending requests and removes their jobs on shutdown`, async () => {
    const requestRegistryMock = createRequestRegistryMock(['waiting-job', 'active-job', 'unknown-job'])
    createRequestRegistry.mockReturnValueOnce(requestRegistryMock)

    const waitingJob = createJobMock(() => Promise.resolve())
    const activeJob = createJobMock(() => Promise.reject(new Error('Could not remove job active-job')))
    const jobs = {
      'waiting-job': waitingJob,
      'active-job': activeJob,
    }

    const queueMock = {
      on: jest.fn(),
      getJob: jest.fn(jobId => Promise.resolve(jobs[jobId] ?? null)),
      close: jest.fn(),
    }
    const httpServerMock = createHttpServerMock()
    initHttpServer.mockImplementationOnce(() => httpServerMock)

    await initManager(configuration, loggerMock, queueMock)()

    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(3)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('waiting-job', 503)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('active-job', 503)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('unknown-job', 503)
    expect(waitingJob.remove).toHaveBeenCalledTimes(1)
    expect(activeJob.remove).toHaveBeenCalledTimes(1)
    expect(loggerMock.debug).toHaveBeenCalledWith(
      'Job "active-job" left in the queue on shutdown: Could not remove job active-job',
    )
    expect(queueMock.close).toHaveBeenCalledTimes(1)

    const [closeOrder] = queueMock.close.mock.invocationCallOrder
    expect(httpServerMock.close.mock.invocationCallOrder[0]).toBeLessThan(queueMock.getJob.mock.invocationCallOrder[0])
    expect(waitingJob.remove.mock.invocationCallOrder[0]).toBeLessThan(closeOrder)
    expect(activeJob.remove.mock.invocationCallOrder[0]).toBeLessThan(closeOrder)
  })

  it(`aborts the requests that came in during the shutdown`, async () => {
    const requestRegistryMock = createRequestRegistryMock([], ['late-job'])
    createRequestRegistry.mockReturnValueOnce(requestRegistryMock)

    const queueMock = {
      on: jest.fn(),
      close: jest.fn(),
    }
    initHttpServer.mockImplementationOnce(createHttpServerMock)

    await initManager(configuration, loggerMock, queueMock)()

    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('late-job', 503)
    expect(requestRegistryMock.fail.mock.invocationCallOrder[0])
      .toBeGreaterThan(queueMock.close.mock.invocationCallOrder[0])
  })
})
