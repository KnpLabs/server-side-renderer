import createQueue, { createQueueEvents, logQueueErrors, pingRedis } from '../queue'
import createRequestRegistry from './requestRegistry'
import initHttpServer from './http-server'
import initManager from './initManager'

jest.mock('../queue')
jest.mock('./requestRegistry')
jest.mock('./http-server')

const configuration = {
  queue: {
    redis_dsn: 'redis://redis:6379',
  },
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

const createQueueEventsMock = () => ({
  on: jest.fn(),
  close: jest.fn(),
})

describe('manager :: initManager', () => {
  it(`initializes a manager`, async () => {
    createRequestRegistry.mockReturnValueOnce(createRequestRegistryMock())

    const queueMock = {
      close: jest.fn(),
    }
    createQueue.mockReturnValueOnce(queueMock)

    const queueEventsMock = createQueueEventsMock()
    createQueueEvents.mockReturnValueOnce(queueEventsMock)

    const httpServerMock = createHttpServerMock()
    initHttpServer.mockImplementationOnce(() => httpServerMock)

    const manager = initManager(configuration, loggerMock)

    expect(manager).toStrictEqual({
      isHealthy: expect.any(Function),
      shutdown: expect.any(Function),
    })
    expect(createQueue).toHaveBeenCalledWith('redis://redis:6379')
    expect(createQueueEvents).toHaveBeenCalledWith('redis://redis:6379')
    expect(logQueueErrors).toHaveBeenCalledWith(loggerMock, queueMock)
    expect(logQueueErrors).toHaveBeenCalledWith(loggerMock, queueEventsMock)
    expect(queueEventsMock.on).toHaveBeenCalledTimes(2)
    expect(queueEventsMock.on).toHaveBeenNthCalledWith(1, 'completed', expect.any(Function))
    expect(queueEventsMock.on).toHaveBeenNthCalledWith(2, 'failed', expect.any(Function))
    expect(initHttpServer).toHaveBeenCalledTimes(1)
    expect(initHttpServer).toHaveBeenCalledWith(configuration, loggerMock, queueMock, expect.any(Object))

    expect(queueMock.close).toHaveBeenCalledTimes(0)
    expect(queueEventsMock.close).toHaveBeenCalledTimes(0)
    expect(httpServerMock.close).toHaveBeenCalledTimes(0)

    await manager.shutdown()

    expect(queueMock.close).toHaveBeenCalledTimes(1)
    expect(queueEventsMock.close).toHaveBeenCalledTimes(1)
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
      getJob: jest.fn(jobId => Promise.resolve(jobs[jobId])),
      close: jest.fn(),
    }
    createQueue.mockReturnValueOnce(queueMock)
    createQueueEvents.mockReturnValueOnce(createQueueEventsMock())

    const httpServerMock = createHttpServerMock()
    initHttpServer.mockImplementationOnce(() => httpServerMock)

    await initManager(configuration, loggerMock).shutdown()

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
      close: jest.fn(),
    }
    createQueue.mockReturnValueOnce(queueMock)
    createQueueEvents.mockReturnValueOnce(createQueueEventsMock())
    initHttpServer.mockImplementationOnce(createHttpServerMock)

    await initManager(configuration, loggerMock).shutdown()

    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('late-job', 503)
    expect(requestRegistryMock.fail.mock.invocationCallOrder[0])
      .toBeGreaterThan(queueMock.close.mock.invocationCallOrder[0])
  })

  it.each([true, false])(`is healthy when the http server listens and Redis answers (%s)`, async redisAnswers => {
    createRequestRegistry.mockReturnValueOnce(createRequestRegistryMock())

    const queueMock = {}
    createQueue.mockReturnValueOnce(queueMock)
    createQueueEvents.mockReturnValueOnce(createQueueEventsMock())
    initHttpServer.mockImplementationOnce(() => ({ ...createHttpServerMock(), listening: true }))
    pingRedis.mockResolvedValueOnce(redisAnswers)

    const { isHealthy } = initManager(configuration, loggerMock)

    await expect(isHealthy()).resolves.toBe(redisAnswers)
    expect(pingRedis).toHaveBeenCalledWith(queueMock)
  })

  it(`is unhealthy when the http server does not listen`, async () => {
    createRequestRegistry.mockReturnValueOnce(createRequestRegistryMock())
    createQueue.mockReturnValueOnce({})
    createQueueEvents.mockReturnValueOnce(createQueueEventsMock())
    initHttpServer.mockImplementationOnce(() => ({ ...createHttpServerMock(), listening: false }))

    const { isHealthy } = initManager(configuration, loggerMock)

    await expect(isHealthy()).resolves.toBe(false)
    expect(pingRedis).not.toHaveBeenCalled()
  })
})
