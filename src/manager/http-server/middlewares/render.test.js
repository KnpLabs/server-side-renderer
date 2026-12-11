import attachRenderMiddleware from './render'

const configuration = {
  queue: {
    job: {
      timeout: 30000,
    },
  },
}

const createLoggerMock = () => ({
  debug: jest.fn(),
  error: jest.fn(),
})

const createResponseMock = () => {
  const res = {
    status: jest.fn(() => res),
    end: jest.fn(() => res),
  }

  return res
}

const resolveRenderHandler = (logger, queue, requestRegistry) => {
  const app = { get: jest.fn() }

  attachRenderMiddleware(configuration, logger, queue, requestRegistry)(app)

  return app.get.mock.calls[0][1]
}

describe('manager :: http-server :: middlewares :: render', () => {
  it(`answers a bad request when the url is missing`, async () => {
    const queueMock = { add: jest.fn() }
    const requestRegistryMock = { add: jest.fn() }
    const res = createResponseMock()

    await resolveRenderHandler(createLoggerMock(), queueMock, requestRegistryMock)({ query: {} }, res, () => {})

    expect(res.status).toHaveBeenCalledWith(400)
    expect(requestRegistryMock.add).not.toHaveBeenCalled()
    expect(queueMock.add).not.toHaveBeenCalled()
  })

  it(`answers a bad request when the format is not supported`, async () => {
    const queueMock = { add: jest.fn() }
    const requestRegistryMock = { add: jest.fn() }
    const res = createResponseMock()

    await resolveRenderHandler(createLoggerMock(), queueMock, requestRegistryMock)(
      { query: { url: 'http://nginx/static.html', format: 'gif' } },
      res,
      () => {},
    )

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.end).toHaveBeenCalledWith('Unsupported format "gif". Expected one of html, png, pdf.')
    expect(requestRegistryMock.add).not.toHaveBeenCalled()
    expect(queueMock.add).not.toHaveBeenCalled()
  })

  it(`queues a png job when the png format is requested`, async () => {
    const queueMock = { add: jest.fn(() => Promise.resolve({ remove: jest.fn() })) }
    const requestRegistryMock = {
      add: jest.fn(() => 'job-id'),
      has: jest.fn(() => true),
    }

    await resolveRenderHandler(createLoggerMock(), queueMock, requestRegistryMock)(
      { query: { url: 'http://nginx/static.html', format: 'png' } },
      createResponseMock(),
      () => {},
    )

    expect(queueMock.add).toHaveBeenCalledWith(
      'render',
      { url: 'http://nginx/static.html', format: 'png', queuedAt: expect.any(Number), timeout: 30000 },
      expect.objectContaining({ jobId: 'job-id' }),
    )
  })

  it(`registers the request and queues a self-removing job`, async () => {
    const jobMock = { remove: jest.fn() }
    const queueMock = { add: jest.fn(() => Promise.resolve(jobMock)) }
    const requestRegistryMock = {
      add: jest.fn(() => 'job-id'),
      has: jest.fn(() => true),
    }
    const req = { query: { url: 'http://nginx/static.html' } }

    await resolveRenderHandler(createLoggerMock(), queueMock, requestRegistryMock)(req, createResponseMock(), () => {})

    expect(requestRegistryMock.add).toHaveBeenCalledWith(req, expect.any(Object), expect.any(Function))
    expect(queueMock.add).toHaveBeenCalledWith(
      'render',
      { url: 'http://nginx/static.html', format: 'html', queuedAt: expect.any(Number), timeout: 30000 },
      expect.objectContaining({ jobId: 'job-id', removeOnComplete: true, removeOnFail: true }),
    )
    expect(jobMock.remove).not.toHaveBeenCalled()
  })

  it(`removes the job when the request was aborted while the job was being queued`, async () => {
    const jobMock = { remove: jest.fn(() => Promise.reject(new Error('Could not remove job job-id'))) }
    const queueMock = { add: jest.fn(() => Promise.resolve(jobMock)) }
    const requestRegistryMock = {
      add: jest.fn(() => 'job-id'),
      has: jest.fn(() => false),
      fail: jest.fn(),
    }
    const loggerMock = createLoggerMock()

    await resolveRenderHandler(loggerMock, queueMock, requestRegistryMock)(
      { query: { url: 'http://nginx/static.html' } },
      createResponseMock(),
      () => {},
    )

    expect(jobMock.remove).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.fail).not.toHaveBeenCalled()
    expect(loggerMock.error).not.toHaveBeenCalled()
  })

  it(`fails the request when the job can't be queued`, async () => {
    const queueMock = { add: jest.fn(() => Promise.reject(new Error('Connection is closed.'))) }
    const requestRegistryMock = {
      add: jest.fn(() => 'job-id'),
      fail: jest.fn(),
    }
    const loggerMock = createLoggerMock()

    await resolveRenderHandler(loggerMock, queueMock, requestRegistryMock)(
      { query: { url: 'http://nginx/static.html' } },
      createResponseMock(),
      () => {},
    )

    expect(requestRegistryMock.fail).toHaveBeenCalledWith('job-id')
    expect(loggerMock.error).toHaveBeenCalledWith(
      'Could not queue the render of url "http://nginx/static.html".',
      expect.anything(),
    )
  })
})
