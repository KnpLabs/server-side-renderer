import { Queue, QueueEvents, Worker } from 'bullmq'
import createQueue, { createQueueEvents, createWorker, logQueueErrors, pingRedis } from './queue'

jest.mock('bullmq')

const createQueueBaseMock = clientMock => ({
  getBackend: () => ({ client: Promise.resolve(clientMock) }),
})

describe('queue', () => {
  it(`creates a queue with default options`, () => {
    const queue = createQueue('redis://redis:6379')

    expect(queue).toBe(Queue.mock.instances[0])
    expect(Queue).toHaveBeenCalledTimes(1)
    expect(Queue).toHaveBeenCalledWith('request-queue', {
      prefix: 'bullmq',
      connection: { url: 'redis://redis:6379', enableReadyCheck: false },
    })
  })

  it(`creates a queue with specified options`, () => {
    createQueue('redis://redis:6379', { myOption: 'myOptionValue' })

    expect(Queue).toHaveBeenCalledTimes(1)
    expect(Queue).toHaveBeenCalledWith('request-queue', {
      prefix: 'bullmq',
      connection: { url: 'redis://redis:6379', enableReadyCheck: false, myOption: 'myOptionValue' },
    })
  })

  it(`creates the queue events`, () => {
    const queueEvents = createQueueEvents('redis://redis:6379')

    expect(queueEvents).toBe(QueueEvents.mock.instances[0])
    expect(QueueEvents).toHaveBeenCalledTimes(1)
    expect(QueueEvents).toHaveBeenCalledWith('request-queue', {
      prefix: 'bullmq',
      connection: { url: 'redis://redis:6379', enableReadyCheck: false },
    })
  })

  it(`creates a worker processing one job at a time`, () => {
    const processor = () => {}
    const worker = createWorker('redis://redis:6379', processor)

    expect(worker).toBe(Worker.mock.instances[0])
    expect(Worker).toHaveBeenCalledTimes(1)
    expect(Worker).toHaveBeenCalledWith('request-queue', processor, {
      prefix: 'bullmq',
      connection: { url: 'redis://redis:6379', enableReadyCheck: false },
      concurrency: 1,
    })
  })

  it(`logs the queue errors`, () => {
    const emitterMock = { on: jest.fn() }
    const loggerMock = { error: jest.fn() }

    logQueueErrors(loggerMock, emitterMock)

    expect(emitterMock.on).toHaveBeenCalledWith('error', expect.any(Function))

    const [[, onError]] = emitterMock.on.mock.calls
    onError(new Error('Connection is closed.'))

    expect(loggerMock.error).toHaveBeenCalledWith('Queue error.', expect.stringContaining('Connection is closed.'))
  })

  it(`pings Redis through the connection of a queue`, async () => {
    const clientMock = { ping: jest.fn(() => Promise.resolve('PONG')) }

    await expect(pingRedis(createQueueBaseMock(clientMock))).resolves.toBe(true)
    expect(clientMock.ping).toHaveBeenCalledTimes(1)
  })

  it(`reports a failed Redis ping`, async () => {
    const clientMock = { ping: () => Promise.reject(new Error('Connection is closed.')) }

    await expect(pingRedis(createQueueBaseMock(clientMock))).resolves.toBe(false)
  })

  it(`reports a Redis ping on a closed connection as failed`, async () => {
    const queueBaseMock = {
      getBackend: () => {
        throw new Error('Connection is closed.')
      },
    }

    await expect(pingRedis(queueBaseMock)).resolves.toBe(false)
  })

  it(`gives up a Redis ping after the timeout`, async () => {
    const clientMock = { ping: () => new Promise(() => {}) }

    await expect(pingRedis(createQueueBaseMock(clientMock), 10)).resolves.toBe(false)
  })
})
