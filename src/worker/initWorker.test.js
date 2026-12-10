import { createWorker, logQueueErrors, pingRedis } from '../queue'
import initWorker from './initWorker'

jest.mock('../queue')

const configuration = {
  queue: {
    redis_dsn: 'redis://redis:6379',
  },
}

const loggerMock = {
  debug: () => {},
}

describe('worker :: initWorker', () => {
  it(`initializes a worker`, async () => {
    const workerMock = {
      close: jest.fn(),
    }
    createWorker.mockReturnValueOnce(workerMock)

    const worker = initWorker(configuration, loggerMock)

    expect(worker).toStrictEqual({
      isHealthy: expect.any(Function),
      shutdown: expect.any(Function),
    })
    expect(createWorker).toHaveBeenCalledTimes(1)
    expect(createWorker).toHaveBeenCalledWith('redis://redis:6379', expect.any(Function))
    expect(logQueueErrors).toHaveBeenCalledWith(loggerMock, workerMock)

    expect(workerMock.close).toHaveBeenCalledTimes(0)

    await worker.shutdown()

    expect(workerMock.close).toHaveBeenCalledTimes(1)
  })

  it.each([true, false])(`is healthy when the worker runs and Redis answers (%s)`, async redisAnswers => {
    const workerMock = {
      isRunning: () => true,
    }
    createWorker.mockReturnValueOnce(workerMock)
    pingRedis.mockResolvedValueOnce(redisAnswers)

    const { isHealthy } = initWorker(configuration, loggerMock)

    await expect(isHealthy()).resolves.toBe(redisAnswers)
    expect(pingRedis).toHaveBeenCalledWith(workerMock)
  })

  it(`is unhealthy when the worker does not run`, async () => {
    createWorker.mockReturnValueOnce({
      isRunning: () => false,
    })

    const { isHealthy } = initWorker(configuration, loggerMock)

    await expect(isHealthy()).resolves.toBe(false)
    expect(pingRedis).not.toHaveBeenCalled()
  })
})
