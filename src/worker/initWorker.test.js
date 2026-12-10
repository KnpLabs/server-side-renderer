import { createWorker, logQueueErrors } from '../queue'
import initWorker from './initWorker'

jest.mock('../queue')

describe('worker :: initWorker', () => {
  it(`initializes a worker`, async () => {
    const configuration = {
      queue: {
        redis_dsn: 'redis://redis:6379',
      },
    }
    const loggerMock = {
      debug: () => {},
    }
    const workerMock = {
      close: jest.fn(),
    }
    createWorker.mockReturnValueOnce(workerMock)

    const gracefulShutdownWorkerFunction = initWorker(configuration, loggerMock)

    expect(gracefulShutdownWorkerFunction).toEqual(expect.any(Function))
    expect(createWorker).toHaveBeenCalledTimes(1)
    expect(createWorker).toHaveBeenCalledWith('redis://redis:6379', expect.any(Function))
    expect(logQueueErrors).toHaveBeenCalledWith(loggerMock, workerMock)

    expect(workerMock.close).toHaveBeenCalledTimes(0)

    await gracefulShutdownWorkerFunction()

    expect(workerMock.close).toHaveBeenCalledTimes(1)
  })
})
