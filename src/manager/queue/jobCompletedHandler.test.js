import jobCompletedHandler from './jobCompletedHandler'

describe('manager :: queue :: jobCompletedHandler', () => {
  it(`completes a job`, () => {
    const loggerMock = {
      info: jest.fn(),
    }

    const requestRegistryMock = {
      has: jest.fn(() => true),
      get: jest.fn(() => ({
        req: { query: { url: 'http://nginx/static.html' } },
        queuedAt: Date.now() - 1000,
      })),
      complete: jest.fn(),
    }

    jobCompletedHandler(loggerMock, requestRegistryMock)('job-id', '"job-result"')

    expect(requestRegistryMock.has).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.has).toHaveBeenCalledWith('job-id')
    expect(requestRegistryMock.complete).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.complete).toHaveBeenCalledWith('job-id', 'job-result')
    expect(loggerMock.info).toHaveBeenCalledTimes(1)
    expect(loggerMock.info).toHaveBeenCalledWith(expect.stringMatching(/^job-id http:\/\/nginx\/static\.html 200 \d+(\.\d+)?$/))
  })

  it(`skips a job completion if it's not present in the request queue`, () => {
    const requestRegistryMock = {
      has: jest.fn(() => false),
      complete: jest.fn(),
    }

    jobCompletedHandler({}, requestRegistryMock)('job-id', 'job-result')

    expect(requestRegistryMock.has).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.has).toHaveBeenCalledWith('job-id')
    expect(requestRegistryMock.complete).toHaveBeenCalledTimes(0)
  })
})
