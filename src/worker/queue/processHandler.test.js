import processHandler from './processHandler'
import render from '../renderers/chrome'

jest.mock('../renderers/chrome')

beforeEach(() => {
  render.mockClear()
})

describe('worker :: queue :: processHandler', () => {
  it(`processes a job`, () => {
    const configuration = {
      queue: {
        job: {
          stale_timeout: 10000,
        },
      },
    }

    const rendererMock = jest.fn(() => Promise.resolve('My content'))
    render.mockImplementationOnce(() => rendererMock)

    const loggerMock = {
      debug: () => {},
    }

    const jobMock = {
      id: 'my-job-id',
      data: {
        queuedAt: Date.now(),
        url: 'http://nginx/dynamic.html',
        format: 'html',
      },
    }

    expect(processHandler(configuration, loggerMock, {})(jobMock))  // eslint-disable-line jest/valid-expect
      .resolves.toBe('My content')
    expect(render).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledWith(configuration, loggerMock, {})
    expect(rendererMock).toHaveBeenCalledTimes(1)
    expect(rendererMock).toHaveBeenCalledWith('http://nginx/dynamic.html', 'html')
  })

  it(`throws an exception when the job takes longer than its timeout`, async () => {
    jest.useFakeTimers()

    const configuration = {
      queue: {
        job: {
          stale_timeout: 10000,
        },
      },
    }

    render.mockImplementationOnce(() => () => new Promise(() => {}))

    const jobMock = {
      id: 'my-job-id',
      data: {
        queuedAt: Date.now(),
        url: 'http://nginx/dynamic.html',
        format: 'html',
        timeout: 30000,
      },
    }

    await Promise.all([
      expect(processHandler(configuration, { debug: () => {} }, {})(jobMock)).rejects.toEqual(
        new Error('Job "my-job-id" with url "http://nginx/dynamic.html" timed out after 30000 milliseconds.'),
      ),
      jest.advanceTimersByTimeAsync(30000),
    ])

    jest.useRealTimers()
  })

  it(`resolves a job rendered within its timeout`, async () => {
    jest.useFakeTimers()

    const configuration = {
      queue: {
        job: {
          stale_timeout: 10000,
        },
      },
    }

    render.mockImplementationOnce(() => () => Promise.resolve('My content'))

    const jobMock = {
      id: 'my-job-id',
      data: {
        queuedAt: Date.now(),
        url: 'http://nginx/dynamic.html',
        format: 'html',
        timeout: 30000,
      },
    }

    await expect(processHandler(configuration, { debug: () => {} }, {})(jobMock)).resolves.toBe('My content')
    expect(jest.getTimerCount()).toBe(0)

    jest.useRealTimers()
  })

  it(`throws an exception when the job is expired`, () => {
    const configuration = {
      queue: {
        job: {
          stale_timeout: 10000,
        },
      },
    }

    const jobMock = {
      id: 'my-job-id',
      data: {
        queuedAt: Date.now() - 20000,
        url: 'http://nginx/dynamic.html',
      },
    }

    expect(processHandler(configuration, {})(jobMock)) // eslint-disable-line jest/valid-expect
      .rejects.toEqual(
        new Error('Job "my-job-id" with url "http://nginx/dynamic.html" timed out."'),
      )
    expect(render).toHaveBeenCalledTimes(0)
  })
})
