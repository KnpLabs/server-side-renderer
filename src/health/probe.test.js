import http from 'node:http'
import probe from './probe'

const listen = async handler => {
  const server = http.createServer(handler)

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))

  return server
}

const close = server => {
  server.closeAllConnections()

  return new Promise(resolve => server.close(resolve))
}

describe('health :: probe', () => {
  it.each([
    [200, true],
    [503, false],
  ])(`reports a health server answering %s as healthy (%s)`, async (statusCode, expected) => {
    const requestedUrls = []
    const server = await listen((req, res) => {
      requestedUrls.push(req.url)
      res.writeHead(statusCode).end()
    })

    await expect(probe(server.address().port, 1000)).resolves.toBe(expected)
    expect(requestedUrls).toStrictEqual(['/health'])

    await close(server)
  })

  it(`reports an unreachable health server as unhealthy`, async () => {
    const server = await listen(() => {})
    const { port } = server.address()
    await close(server)

    await expect(probe(port, 1000)).resolves.toBe(false)
  })

  it(`reports a health server answering after the timeout as unhealthy`, async () => {
    const server = await listen(() => {})

    await expect(probe(server.address().port, 50)).resolves.toBe(false)

    await close(server)
  })
})
