import jobFailedHandler from './jobFailedHandler'

const createRequestRegistryMock = () => ({
  has: jest.fn(() => true),
  get: jest.fn(() => ({
    req: { query: { url: 'http://nginx/static.html' } },
    queuedAt: Date.now() - 1000,
  })),
  fail: jest.fn(),
})

describe('manager :: queue :: jobFailedHandler', () => {
  it(`completes an unsuccessful job`, () => {
    const loggerMock = {
      error: jest.fn(),
    }
    const requestRegistryMock = createRequestRegistryMock()

    jobFailedHandler(loggerMock, requestRegistryMock)({ jobId: 'job-id', failedReason: 'job-error' })

    expect(requestRegistryMock.has).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.has).toHaveBeenCalledWith('job-id')
    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('job-id', 500)
    expect(loggerMock.error).toHaveBeenCalledTimes(1)
    expect(loggerMock.error).toHaveBeenCalledWith(expect.stringMatching(/^job-id http:\/\/nginx\/static\.html 500 \d+(\.\d+)? job-error$/))
  })

  it(`completes a timed out job`, () => {
    const loggerMock = {
      error: jest.fn(),
    }
    const requestRegistryMock = createRequestRegistryMock()

    jobFailedHandler(loggerMock, requestRegistryMock)({ jobId: 'job-id', failedReason: 'job-timeout-error' })

    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('job-id', 504)
    expect(loggerMock.error).toHaveBeenCalledWith(expect.stringMatching(/^job-id http:\/\/nginx\/static\.html 504 /))
  })

  it(`completes a job whose page is too large for a screenshot`, () => {
    const loggerMock = {
      error: jest.fn(),
    }
    const requestRegistryMock = createRequestRegistryMock()

    jobFailedHandler(loggerMock, requestRegistryMock)({
      jobId: 'job-id',
      failedReason: 'Protocol error (Page.captureScreenshot): Page is too large.',
    })

    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.fail).toHaveBeenCalledWith('job-id', 422)
    expect(loggerMock.error).toHaveBeenCalledWith(expect.stringMatching(/^job-id http:\/\/nginx\/static\.html 422 /))
  })

  it(`skips an unsuccessful job completion if it's not present in the request queue`, () => {
    const requestRegistryMock = {
      has: jest.fn(() => false),
      fail: jest.fn(),
    }

    jobFailedHandler({}, requestRegistryMock)({ jobId: 'job-id', failedReason: 'job-error' })

    expect(requestRegistryMock.has).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.has).toHaveBeenCalledWith('job-id')
    expect(requestRegistryMock.fail).toHaveBeenCalledTimes(0)
  })
})
