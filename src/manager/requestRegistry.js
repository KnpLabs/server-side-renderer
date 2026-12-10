import { v4 as uuidv4 } from 'uuid'

/**
 * @type RegisteredRequest = {
 *     req :: Request,
 *     res :: Response,
 *     next :: Next,
 *     queuedAt :: Integer,
 * }
 *
 * @type RequestRegistry = {
 *     has :: String -> Boolean,
 *     get :: String -> RegisteredRequest|undefined,
 *     ids :: () -> [String],
 *     add :: (Request, Response, Next) -> String,
 *     complete :: (String, String) -> _,
 *     fail :: (String, String) -> _,
 * }
 */

// createRequestRegistry :: () -> RequestRegistry
export default () => ({
  _requests: {},

  has: function (id) {
    // eslint-disable-next-line no-prototype-builtins
    return this._requests.hasOwnProperty(id)
  },

  get: function (id) {
    return this._requests[id]
  },

  ids: function () {
    return Object.keys(this._requests)
  },

  add: function (req, res, next) {
    const id = uuidv4()

    this._requests[id] = { req, res, next, queuedAt: Date.now() }

    return id
  },

  complete: function (id, result, status = 200) {
    if (this.has(id)) {
      this._requests[id].res.status(status).send(result)
      delete this._requests[id]
    }
  },

  fail: function (id, status = 500) {
    if (this.has(id)) {
      this._requests[id].res.status(status).end()
      delete this._requests[id]
    }
  },
})
