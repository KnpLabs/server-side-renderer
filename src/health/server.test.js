import fetch from 'node-fetch'
import initHealthServer from './server'

const configuration = {
  health: {
    http_server: {
      // Any free port.
      port: 0,
    },
  },
}

describe('health :: server', () => {
  let server
  let loggerMock

  const start = async checks => {
    server = initHealthServer(configuration, loggerMock, checks)

    await new Promise(resolve => server.once('listening', resolve))

    return `http://127.0.0.1:${server.address().port}`
  }

  beforeEach(() => {
    loggerMock = {
      debug: jest.fn(),
      warn: jest.fn(),
    }
  })

  afterEach(() => new Promise(resolve => server.close(resolve)))

  it(`reports a healthy replica`, async () => {
    const url = await start({
      manager: () => Promise.resolve(true),
      worker: () => Promise.resolve(true),
    })

    const res = await fetch(`${url}/health`)

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/json')
    await expect(res.json()).resolves.toStrictEqual({ manager: 'ok', worker: 'ok' })
    expect(loggerMock.warn).not.toHaveBeenCalled()
  })

  it(`reports an unhealthy role`, async () => {
    const url = await start({
      manager: () => Promise.resolve(true),
      worker: () => Promise.resolve(false),
    })

    const res = await fetch(`${url}/health`)

    expect(res.status).toBe(503)
    await expect(res.json()).resolves.toStrictEqual({ manager: 'ok', worker: 'unhealthy' })
    expect(loggerMock.warn).toHaveBeenCalledWith('Health check failed.', '{"manager":"ok","worker":"unhealthy"}')
  })

  it(`reports a role whose check throws as unhealthy`, async () => {
    const url = await start({
      manager: () => Promise.reject(new Error('Connection is closed.')),
    })

    const res = await fetch(`${url}/health?verbose=1`)

    expect(res.status).toBe(503)
    await expect(res.json()).resolves.toStrictEqual({ manager: 'unhealthy' })
  })

  it.each([
    ['GET', '/render'],
    ['POST', '/health'],
  ])(`answers %s %s with a 404`, async (method, path) => {
    const url = await start({
      manager: () => Promise.resolve(true),
    })

    const res = await fetch(`${url}${path}`, { method })

    expect(res.status).toBe(404)
  })
})
