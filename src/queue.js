import Bull from 'bull'

/**
 * @type Queue = Bull.Queue
 */

export const DEFAULT_QUEUE_OPTIONS = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
}

export const DEFAULT_JOB_OPTIONS = {
  attempts: 1,
  // Finished jobs are deleted from Redis right away, whether or not the
  // manager that queued them is still alive: their result or error reaches
  // the managers through the global queue events.
  removeOnComplete: true,
  removeOnFail: true,
}

// createQueue :: (String, Object) -> Queue
export default (redisDsn, options = {}) => new Bull('request-queue', redisDsn, { ...DEFAULT_QUEUE_OPTIONS, ...options })
