import browserRequestHandler from './browserRequestHandler'
import getBrowserProvider from './browserProvider'
import render from './renderer'

jest.mock('./browserRequestHandler', () => jest.fn().mockImplementation(() => () => {}))
jest.mock('./browserProvider')

const flushPromises = () => new Promise(resolve => setImmediate(resolve))

beforeEach(() => {
  browserRequestHandler.mockClear()
  getBrowserProvider.mockClear()
})

describe('worker :: renderer', () => {
  it(`renders a page`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
        },
      },
    }

    const postRenderScriptMock = () => {}
    const scriptProviderMock = {
      get: jest.fn(() => postRenderScriptMock),
    }

    const browserCleanupMock = jest.fn()

    const pageMock = {
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      goto: jest.fn(),
      content: jest.fn(() => Promise.resolve('My page content')),
      evaluate: jest.fn(),
    }

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: () => Promise.resolve(pageMock),
      }),
      cleanup: browserCleanupMock,
    }))

    expect(await render(configuration, {}, scriptProviderMock)('https://nginx/dynamic.html')).toBe('My page content')
    expect(scriptProviderMock.get).toHaveBeenCalledTimes(1)
    expect(scriptProviderMock.get).toHaveBeenNthCalledWith(1, 'postRender')
    expect(pageMock.setRequestInterception).toHaveBeenCalledTimes(1)
    expect(pageMock.setRequestInterception).toHaveBeenCalledWith(true)
    expect(pageMock.on).toHaveBeenCalledTimes(5)
    expect(pageMock.on).toHaveBeenNthCalledWith(1, 'request', expect.any(Function))
    expect(pageMock.on).toHaveBeenNthCalledWith(2, 'error', expect.any(Function))
    expect(pageMock.on).toHaveBeenNthCalledWith(3, 'pageerror', expect.any(Function))
    expect(pageMock.on).toHaveBeenNthCalledWith(4, 'requestfailed', expect.any(Function))
    expect(pageMock.on).toHaveBeenNthCalledWith(5, 'console', expect.any(Function))
    expect(pageMock.goto).toHaveBeenCalledTimes(1)
    expect(pageMock.goto).toHaveBeenCalledWith('https://nginx/dynamic.html', {
      waitUntil: 'networkidle0',
      timeout: 20000,
    })
    expect(pageMock.evaluate).toHaveBeenCalledTimes(1)
    expect(pageMock.evaluate).toHaveBeenNthCalledWith(1, postRenderScriptMock)
    expect(browserCleanupMock).toHaveBeenCalledTimes(1)
  })

  it(`renders a page without post render script`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
        },
      },
    }

    const scriptProviderMock = {
      get: jest.fn(() => null),
    }
    const pageMock = {
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      goto: jest.fn(),
      content: jest.fn(() => Promise.resolve('My page content')),
      evaluate: jest.fn(),
    }

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: () => Promise.resolve(pageMock),
      }),
      cleanup: jest.fn(),
    }))

    expect(await render(configuration, {}, scriptProviderMock)('https://nginx/static.html')).toBe('My page content')
    expect(scriptProviderMock.get).toHaveBeenCalledWith('postRender')
    expect(pageMock.evaluate).not.toHaveBeenCalled()
  })

  it(`takes a base64 encoded full page screenshot when the format is png`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
        },
      },
    }

    const scriptProviderMock = {
      get: jest.fn(() => null),
    }
    const pageMock = {
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      goto: jest.fn(),
      content: jest.fn(),
      screenshot: jest.fn(() => Promise.resolve('iVBORw0KGgo=')),
      evaluate: jest.fn(),
    }

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: () => Promise.resolve(pageMock),
      }),
      cleanup: jest.fn(),
    }))

    expect(await render(configuration, {}, scriptProviderMock)('https://nginx/static.html', 'png')).toBe('iVBORw0KGgo=')
    expect(pageMock.screenshot).toHaveBeenCalledWith({ type: 'png', fullPage: true, encoding: 'base64' })
    expect(pageMock.content).not.toHaveBeenCalled()
  })

  it(`prints a base64 encoded pdf when the format is pdf`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
        },
      },
    }

    const scriptProviderMock = {
      get: jest.fn(() => null),
    }
    const pageMock = {
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      goto: jest.fn(),
      content: jest.fn(),
      pdf: jest.fn(() => Promise.resolve(new Uint8Array(Buffer.from('%PDF-')))),
      evaluate: jest.fn(),
    }

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: () => Promise.resolve(pageMock),
      }),
      cleanup: jest.fn(),
    }))

    expect(await render(configuration, {}, scriptProviderMock)('https://nginx/static.html', 'pdf')).toBe('JVBERi0=')
    expect(pageMock.pdf).toHaveBeenCalledWith({ printBackground: true, preferCSSPageSize: true })
    expect(pageMock.content).not.toHaveBeenCalled()
  })

  it(`waits for browser cleanup before resolving the render`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
        },
      },
    }

    const scriptProviderMock = {
      get: jest.fn(() => () => {}),
    }
    const pageMock = {
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      goto: jest.fn(),
      content: jest.fn(() => Promise.resolve('My page content')),
      evaluate: jest.fn(),
    }
    let cleanupResolve
    const cleanupPromise = new Promise(resolve => {
      cleanupResolve = resolve
    })
    const browserCleanupMock = jest.fn(() => cleanupPromise)

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: () => Promise.resolve(pageMock),
      }),
      cleanup: browserCleanupMock,
    }))

    const renderPromise = render(configuration, {}, scriptProviderMock)('https://nginx/dynamic.html')
    let renderFinished = false
    renderPromise.then(() => {
      renderFinished = true
    })

    await flushPromises()

    expect(browserCleanupMock).toHaveBeenCalledTimes(1)
    expect(renderFinished).toBe(false)

    cleanupResolve()

    await expect(renderPromise).resolves.toBe('My page content')
    expect(renderFinished).toBe(true)
  })

  it(`uses the configured page load wait condition`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
          chrome: {
            page_load_wait_until: 'networkidle2',
          },
        },
      },
    }

    const scriptProviderMock = {
      get: jest.fn(() => () => {}),
    }
    const browserCleanupMock = jest.fn()
    const pageMock = {
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      goto: jest.fn(),
      content: jest.fn(() => Promise.resolve('My page content')),
      evaluate: jest.fn(),
    }

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: () => Promise.resolve(pageMock),
      }),
      cleanup: browserCleanupMock,
    }))

    await render(configuration, {}, scriptProviderMock)('https://nginx/dynamic.html')

    expect(pageMock.goto).toHaveBeenCalledWith('https://nginx/dynamic.html', {
      waitUntil: 'networkidle2',
      timeout: 20000,
    })
  })

  it(`throws an expection when an error occurs`, async () => {
    const configuration = {
      worker: {
        renderer: {
          timeout: 20000,
          authorized_request_domains: [
            '*',
          ],
          authorized_request_resources: [
            '*',
          ],
          redirections: [],
        },
      },
    }

    const loggerMock = {
      error: () => {},
    }

    const browserCleanupMock = jest.fn()

    getBrowserProvider.mockReturnValueOnce(({
      getInstance: () => Promise.resolve({
        newPage: jest.fn().mockRejectedValue(new Error('My error')),
      }),
      cleanup: browserCleanupMock,
    }))

    await expect(render(configuration, loggerMock)('https://nginx/dynamic.html')).rejects.toEqual(new Error('My error'))
    expect(browserCleanupMock).toHaveBeenCalledTimes(1)
  })
})
