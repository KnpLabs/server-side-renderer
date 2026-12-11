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

    jobCompletedHandler(loggerMock, requestRegistryMock)({ jobId: 'job-id', returnvalue: 'job-result' })

    expect(requestRegistryMock.has).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.has).toHaveBeenCalledWith('job-id')
    expect(requestRegistryMock.complete).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.complete).toHaveBeenCalledWith('job-id', 'job-result')
    expect(loggerMock.info).toHaveBeenCalledTimes(1)
    expect(loggerMock.info).toHaveBeenCalledWith(expect.stringMatching(/^job-id http:\/\/nginx\/static\.html 200 \d+(\.\d+)?$/))
  })

  it(`completes a png job with the decoded image`, () => {
    const resMock = { type: jest.fn() }
    const requestRegistryMock = {
      has: jest.fn(() => true),
      get: jest.fn(() => ({
        req: { query: { url: 'http://nginx/static.html', format: 'png' } },
        res: resMock,
        queuedAt: Date.now() - 1000,
      })),
      complete: jest.fn(),
    }

    jobCompletedHandler({ info: jest.fn() }, requestRegistryMock)({ jobId: 'job-id', returnvalue: 'aW1hZ2U=' })

    expect(resMock.type).toHaveBeenCalledWith('png')
    expect(requestRegistryMock.complete).toHaveBeenCalledWith('job-id', Buffer.from('image'))
  })

  it(`completes a pdf job with the decoded document`, () => {
    const resMock = { type: jest.fn() }
    const requestRegistryMock = {
      has: jest.fn(() => true),
      get: jest.fn(() => ({
        req: { query: { url: 'http://nginx/static.html', format: 'pdf' } },
        res: resMock,
        queuedAt: Date.now() - 1000,
      })),
      complete: jest.fn(),
    }

    jobCompletedHandler({ info: jest.fn() }, requestRegistryMock)({ jobId: 'job-id', returnvalue: 'JVBERi0=' })

    expect(resMock.type).toHaveBeenCalledWith('pdf')
    expect(requestRegistryMock.complete).toHaveBeenCalledWith('job-id', Buffer.from('%PDF-'))
  })

  it(`skips a job completion if it's not present in the request queue`, () => {
    const requestRegistryMock = {
      has: jest.fn(() => false),
      complete: jest.fn(),
    }

    jobCompletedHandler({}, requestRegistryMock)({ jobId: 'job-id', returnvalue: 'job-result' })

    expect(requestRegistryMock.has).toHaveBeenCalledTimes(1)
    expect(requestRegistryMock.has).toHaveBeenCalledWith('job-id')
    expect(requestRegistryMock.complete).toHaveBeenCalledTimes(0)
  })
})
