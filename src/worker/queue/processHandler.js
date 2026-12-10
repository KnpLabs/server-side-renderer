import render from '../renderers/chrome'

const isJobExpired = (configuration, job) =>
  Date.now() - job.data.queuedAt > configuration.queue.job.stale_timeout

// Fails the job once it runs longer than the timeout its manager set. The
// render itself goes on until the renderer's own timeout stops it.
const withTimeout = (job, promise) => {
  const { timeout } = job.data

  if (!timeout) {
    return promise
  }

  let timer

  const timedOut = new Promise((resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Job "${job.id}" with url "${job.data.url}" timed out after ${timeout} milliseconds.`)),
      timeout,
    )
  })

  return Promise.race([promise, timedOut]).finally(() => clearTimeout(timer))
}

export default (configuration, logger, scriptProvider) => async job => {
  if (isJobExpired(configuration, job)) {
    throw new Error(`Job "${job.id}" with url "${job.data.url}" timed out."`)
  }

  logger.debug(`Processing job "${job.id}" with url "${job.data.url}".`)

  return await withTimeout(job, render(configuration, logger, scriptProvider)(job.data.url, job.data.format))
}
