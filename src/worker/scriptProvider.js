import { __, includes, isNil, pipe } from 'ramda'
import fs from 'fs'
import path from 'path'
import vm from 'vm'

/**
 * @type ScriptProvider = {
 *     get :: String -> Function|null,
 * }
 */

export const POST_RENDER_SCRIPT_KEY = 'postRender'
const VALID_SCRIPT_KEYS = [POST_RENDER_SCRIPT_KEY]

// isScriptKeyValid :: String -> Boolean
const isScriptKeyValid = includes(__, VALID_SCRIPT_KEYS)

// resolveScriptPath :: String -> String
const resolveScriptPath = key => path.join(process.cwd(), `scripts/${key}.js`)

// readScriptContent :: String -> String|null
const readScriptContent = scriptPath => {
  try {
    return fs.readFileSync(scriptPath, { encoding: 'utf8', flag: 'r' })
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null
    }

    throw error
  }
}

// evaluateScript :: String -> Function
const evaluateScript = scriptContent => {
  const context = vm.createContext({ script: null })

  new vm.Script(scriptContent).runInContext(context)

  if (typeof context.script !== 'function') {
    throw new Error(`The script provided doesn't set the script variable as a valid function.`)
  }

  return context.script
}

// resolveScript :: String -> Function|null
// A missing script, the default, means there is no post render step.
const resolveScript = pipe(
  resolveScriptPath,
  readScriptContent,
  scriptContent => isNil(scriptContent) ? null : evaluateScript(scriptContent),
)

// createScriptProvider :: () -> ScriptProvider
export default () => ({
  _scripts: {},

  get: function (key) {
    if (!isScriptKeyValid(key)) {
      throw new Error(`Non supported script key. "${key}" provided but expected one of ${VALID_SCRIPT_KEYS.join(', ')}.`)
    }

    // eslint-disable-next-line no-prototype-builtins
    if (!this._scripts.hasOwnProperty(key)) {
      this._scripts[key] = resolveScript(key)
    }

    return this._scripts[key]
  },
})
