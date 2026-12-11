import createConfiguration from './configuration'
import probe from './health/probe'

// Run by the Docker HEALTHCHECK, which gives up after 5 seconds.
const PROBE_TIMEOUT = 4000

const { health } = createConfiguration()

probe(health.http_server.port, PROBE_TIMEOUT).then(healthy => process.exit(healthy ? 0 : 1))
