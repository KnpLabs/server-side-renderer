import createConfiguration from './configuration'
import createLogger from './logger'
import initApp from './app'

const configuration = createConfiguration()

const logger = createLogger(configuration.log.level, console)

initApp(configuration, logger)
