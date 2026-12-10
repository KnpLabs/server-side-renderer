import http from 'node:http'

const STATUS_OK = 'ok'
const STATUS_UNHEALTHY = 'unhealthy'

const runCheck = async isHealthy => {
  try {
    return await isHealthy() ? STATUS_OK : STATUS_UNHEALTHY
  } catch {
    return STATUS_UNHEALTHY
  }
}

// Runs the health check of every enabled role, e.g. { manager: 'ok', worker: 'unhealthy' }.
const checkHealth = async checks => Object.fromEntries(await Promise.all(
  Object.entries(checks).map(async ([role, isHealthy]) => [role, await runCheck(isHealthy)]),
))

const sendJson = (res, statusCode, body) => res
  .writeHead(statusCode, { 'Content-Type': 'application/json' })
  .end(JSON.stringify(body))

// Serves GET /health on its own port, whatever the roles of the replica, so
// the Docker HEALTHCHECK works for worker only replicas too.
export default (configuration, logger, checks) => {
  const server = http.createServer(async (req, res) => {
    if ('GET' !== req.method || '/health' !== req.url.split('?')[0]) {
      return sendJson(res, 404, { error: 'Not found.' })
    }

    const report = await checkHealth(checks)
    const healthy = Object.values(report).every(status => STATUS_OK === status)

    if (!healthy) {
      logger.warn('Health check failed.', JSON.stringify(report))
    }

    return sendJson(res, healthy ? 200 : 503, report)
  })

  return server.listen(
    configuration.health.http_server.port,
    () => logger.debug('Health http server started.'),
  )
}
