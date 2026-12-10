import { Queue, QueueEvents, Worker } from 'bullmq'
import { formatException } from './logger'

const QUEUE_NAME = 'request-queue'

// Bull, used up to 1.x, keeps the same queue under the default "bull" prefix
// with an incompatible job format. A prefix of its own keeps both versions
// apart during a rolling update: each one only renders the jobs it queued.
const QUEUE_PREFIX = 'bullmq'

const REDIS_PING_TIMEOUT = 2000

export const JOB_NAME = 'render'

export const DEFAULT_CONNECTION_OPTIONS = {
  enableReadyCheck: false,
}

export const DEFAULT_JOB_OPTIONS = {
  attempts: 1,
  // Finished jobs are deleted from Redis right away, whether or not the
  // manager that queued them is still alive: their result or error reaches
  // the managers through the queue events.
  removeOnComplete: true,
  removeOnFail: true,
}

const resolveConnection = (redisDsn, options) => ({ url: redisDsn, ...DEFAULT_CONNECTION_OPTIONS, ...options })

// Without a listener, an "error" event (a lost Redis connection for instance)
// would crash the process.
export const logQueueErrors = (logger, emitter) => emitter.on(
  'error',
  error => logger.error('Queue error.', formatException(error)),
)

export const createQueueEvents = (redisDsn, options = {}) => new QueueEvents(QUEUE_NAME, {
  prefix: QUEUE_PREFIX,
  connection: resolveConnection(redisDsn, options),
})

export const createWorker = (redisDsn, processor, options = {}) => new Worker(QUEUE_NAME, processor, {
  prefix: QUEUE_PREFIX,
  connection: resolveConnection(redisDsn, options),
  concurrency: 1,
})

export default (redisDsn, options = {}) => new Queue(QUEUE_NAME, {
  prefix: QUEUE_PREFIX,
  connection: resolveConnection(redisDsn, options),
})

const ping = async queueBase => {
  const client = await queueBase.getBackend().client

  return client.ping()
}

// Resolves to whether Redis answers a PING sent through the connection of a
// queue, queue events or worker. While Redis is unreachable a command waits
// for the reconnection, so the ping gives up after the timeout.
export const pingRedis = async (queueBase, timeout = REDIS_PING_TIMEOUT) => {
  let timer

  const timedOut = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`Redis did not answer within ${timeout} milliseconds.`)), timeout)
  })

  try {
    await Promise.race([ping(queueBase), timedOut])

    return true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
