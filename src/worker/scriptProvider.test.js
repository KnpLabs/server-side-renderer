import createScriptProvider from './scriptProvider'
import fs from 'fs'

jest.mock('fs')

const throwNotFound = () => {
  throw Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' })
}

beforeEach(() => {
  fs.readFileSync.mockReset()
})

describe('worker :: scriptProvider', () => {
  it(`throws an exception when requesting a non supported script`, () => {
    const scriptProvider = createScriptProvider()

    expect(() => scriptProvider.get('nonSupportedScript')).toThrowErrorMatchingSnapshot()
  })

  it(`throws an exception when the script content is invalid`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('notTheRightVariable = () => {};')

    expect(() => scriptProvider.get('postRender')).toThrowErrorMatchingSnapshot()
  })

  it(`throws an exception when the script variable is not a function`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('script = "not a function";')

    expect(() => scriptProvider.get('postRender')).toThrow(`The script provided doesn't set the script variable as a valid function.`)
  })

  it(`throws an exception when the script variable is set to null`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('script = null;')

    expect(() => scriptProvider.get('postRender')).toThrow(`The script provided doesn't set the script variable as a valid function.`)
  })

  it(`throws an exception when the script is declared as a lexical binding`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('const script = () => {};')

    expect(() => scriptProvider.get('postRender')).toThrow(`The script provided doesn't set the script variable as a valid function.`)
  })

  it(`throws an exception when the script file is empty`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('')

    expect(() => scriptProvider.get('postRender')).toThrow(`The script provided doesn't set the script variable as a valid function.`)
  })

  it(`returns the postRender script`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('script = () => {};')

    expect(scriptProvider.get('postRender')).toEqual(expect.any(Function))
  })

  it(`returns an async postRender script`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockReturnValueOnce('script = async function () { await window.__ssr__.postRender() }')

    expect(scriptProvider.get('postRender')).toEqual(expect.any(Function))
  })

  it(`returns no script when the script file does not exist`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockImplementationOnce(throwNotFound)

    expect(scriptProvider.get('postRender')).toBeNull()
  })

  it(`rethrows other errors raised while reading the script file`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockImplementationOnce(() => {
      throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
    })

    expect(() => scriptProvider.get('postRender')).toThrow('EACCES: permission denied')
  })

  it(`looks for a missing script only once`, () => {
    const scriptProvider = createScriptProvider()

    fs.readFileSync.mockImplementationOnce(throwNotFound)

    scriptProvider.get('postRender')
    scriptProvider.get('postRender')

    expect(fs.readFileSync).toHaveBeenCalledTimes(1)
  })
})
