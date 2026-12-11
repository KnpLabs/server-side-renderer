import { LEVEL_INFO, levels as validLogLevels } from './logger'

const DEFAULT_WORKER_RENDERER_CHROME_OPTIONS = [
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--disable-setuid-sandbox',
  '--disable-software-rasterizer',
  '--headless',
  '--no-sandbox',
  '--safebrowsing-disable-auto-update',
  '--use-gl=disabled',
]
const DEFAULT_WORKER_RENDERER_CHROME_PAGE_LOAD_WAIT_UNTIL = 'networkidle0'
const VALID_CHROME_PAGE_LOAD_WAIT_UNTIL_VALUES = ['load', 'domcontentloaded', 'networkidle0', 'networkidle2']

const isDefined = value => value != null && value !== ''

const isLogConfigurationValid = configuration => validLogLevels.includes(configuration.log.level)

const isQueueConfigurationValid = configuration => isDefined(configuration.queue.redis_dsn)

const isWorkerConfigurationValid = configuration => configuration.worker.renderer.redirections
  .every(({ from, to }) => isDefined(from) && isDefined(to))

const isPageLoadWaitUntilValid = configuration => VALID_CHROME_PAGE_LOAD_WAIT_UNTIL_VALUES.includes(
  configuration.worker.renderer.chrome.page_load_wait_until,
)

const validate = configuration => isLogConfigurationValid(configuration)
  && isQueueConfigurationValid(configuration)
  && isWorkerConfigurationValid(configuration)
  && isPageLoadWaitUntilValid(configuration)

const stringToArray = (separator, value) => value
  .split(separator)
  .map(item => item.trim())
  .filter(item => item !== '')

const commaSeparatedStringToArray = value => stringToArray(',', value)

const pipeSeparatedStringToArray = value => stringToArray('|', value)

const generate = () => ({
  log: {
    level: process.env.LOG_LEVEL ?? LEVEL_INFO,
  },
  health: {
    http_server: {
      port: Number(process.env.HEALTH_HTTP_SERVER_PORT ?? 8081),
    },
  },
  queue: {
    redis_dsn: process.env.QUEUE_REDIS_DSN,
    job: {
      stale_timeout: Number(process.env.QUEUE_JOB_STALE_TIMEOUT ?? 10000),
      timeout: Number(process.env.QUEUE_JOB_TIMEOUT ?? 30000),
    },
  },
  manager: {
    enabled: 1 === Number(process.env.MANAGER_ENABLED ?? 1),
    http_server: {
      host: process.env.MANAGER_HTTP_SERVER_HOST ?? '0.0.0.0',
      port: Number(process.env.MANAGER_HTTP_SERVER_PORT ?? 8080),
    },
  },
  worker: {
    enabled: 1 === Number(process.env.WORKER_ENABLED ?? 1),
    renderer: {
      timeout: Number(process.env.WORKER_RENDERER_TIMEOUT ?? 20000),
      authorized_request_domains: commaSeparatedStringToArray(
        process.env.WORKER_RENDERER_AUTHORIZED_REQUEST_DOMAINS ?? '*',
      ),
      authorized_request_resources: commaSeparatedStringToArray(
        process.env.WORKER_RENDERER_AUTHORIZED_REQUEST_RESOURCES ?? '*',
      ),
      redirections: commaSeparatedStringToArray(process.env.WORKER_RENDERER_REDIRECTIONS ?? '')
        .map(pipeSeparatedStringToArray)
        .map(([from, to]) => ({ from, to })),
      chrome: {
        options: commaSeparatedStringToArray(
          process.env.WORKER_RENDERER_CHROME_OPTIONS
          ?? DEFAULT_WORKER_RENDERER_CHROME_OPTIONS.join(','),
        ),
        page_load_wait_until: process.env.WORKER_RENDERER_CHROME_PAGE_LOAD_WAIT_UNTIL
          ?? DEFAULT_WORKER_RENDERER_CHROME_PAGE_LOAD_WAIT_UNTIL,
      },
    },
  },
})

export default () => {
  const configuration = generate()

  if (!validate(configuration)) {
    throw new Error('Invalid configuration.')
  }

  return configuration
}
