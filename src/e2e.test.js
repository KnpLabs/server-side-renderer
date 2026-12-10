import createQueue, { DEFAULT_JOB_OPTIONS, JOB_NAME } from './queue'
import fetch from 'node-fetch'

const trimStringForComparison = str => str.replace(/^[\s]+|[\s]+$/gm, '').replace(/\n/g, '')

const waitForJobRemoval = async (queue, jobId, timeout = 10000) => {
  const deadline = Date.now() + timeout

  while (await queue.getJob(jobId)) {
    if (Date.now() > deadline) {
      throw new Error(`Job "${jobId}" is still in the queue.`)
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

// Jobs queued straight into Redis, as if their manager had crashed: no
// manager knows them, so only the queue itself can clean them up.
describe('e2e :: orphan jobs', () => {
  let queue

  beforeAll(() => {
    queue = createQueue('redis://redis:6379')
  })

  afterAll(() => queue.close())

  it(`asserts that a rendered orphan job is removed from the queue`, async () => {
    const job = await queue.add(JOB_NAME, { url: 'http://nginx/static.html', queuedAt: Date.now() }, DEFAULT_JOB_OPTIONS)

    await expect(waitForJobRemoval(queue, job.id)).resolves.toBeUndefined()
  }, 15000)

  it(`asserts that a stale orphan job is removed from the queue`, async () => {
    const job = await queue.add(JOB_NAME, { url: 'http://nginx/static.html', queuedAt: Date.now() - 60000 }, DEFAULT_JOB_OPTIONS)

    await expect(waitForJobRemoval(queue, job.id)).resolves.toBeUndefined()
  }, 15000)
})

describe('e2e :: health', () => {
  it.each([
    ['manager', { manager: 'ok' }],
    ['worker', { worker: 'ok' }],
  ])(`asserts that the %s replica is healthy`, async (host, report) => {
    const res = await fetch(`http://${host}:8081/health`)

    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toStrictEqual(report)
  })
})

describe('e2e :: render', () => {
  it(`asserts that a static page is rendered`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html`)
    const content = await res.text()

    expect(res.status).toBe(200)
    expect(trimStringForComparison(content)).toBe(trimStringForComparison(`
            <!DOCTYPE html>
            <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>A static HTML page</title>
                </head>
                <body>
                    <h1>A static HTML page</h1>
                </body>
            </html>
        `))
  })

  it(`asserts that a static page with post render script is rendered`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/post-render-script.html`)
    const content = await res.text()

    expect(res.status).toBe(200)
    expect(trimStringForComparison(content)).toBe(trimStringForComparison(`
            <!DOCTYPE html>
            <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>A static HTML page (post render script)</title>
                </head>
                <body>
                    <h1>A static HTML page (post render script)</h1>
                    <p>This element has been created by the post render script.</p>
                </body>
            </html>
        `))
  })

  it(`asserts that a page is rendered untouched without post render script`, async () => {
    const res = await fetch(`http://manager-default-script:8080/render?url=http://nginx/post-render-script.html`)
    const content = await res.text()

    expect(res.status).toBe(200)
    expect(trimStringForComparison(content)).toBe(trimStringForComparison(`
            <!DOCTYPE html>
            <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>A static HTML page (post render script)</title>
                </head>
                <body>
                    <h1>A static HTML page (post render script)</h1>
                </body>
            </html>
        `))
  })

  it(`asserts that a dynamic page is rendered`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/dynamic.html`)
    const content = await res.text()

    expect(res.status).toBe(200)
    expect(trimStringForComparison(content)).toBe(trimStringForComparison(`
            <!DOCTYPE html>
            <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>A dynamic HTML page</title>
                </head>
                <body>
                    <h1>A dynamic HTML page</h1>
                    <script>
                        window.onload = event => {
                            fetch('/dynamic.json')
                                .then(response => response.json())
                                .then(data => {
                                    const newParagraph = document.createElement("p");
                                    const newContent = document.createTextNode(data.content);
                                    newParagraph.appendChild(newContent);

                                    document.body.append(newParagraph)
                                });
                        };
                    </script>
                    <p>Some dynamic content.</p>
                </body>
            </html>
        `))
  })

  it(`asserts that a dynamic page with redirections is rendered`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/redirection.html`)
    const content = await res.text()

    expect(res.status).toBe(200)
    expect(trimStringForComparison(content)).toBe(trimStringForComparison(`
            <!DOCTYPE html>
            <html lang="en">
                <head>
                    <meta charset="utf-8">
                    <title>A dynamic HTML page (redirections)</title>
                </head>
                <body>
                    <h1>A dynamic HTML page (redirections)</h1>
                    <script>
                        window.onload = event => {
                            fetch('http://external-nginx/dynamic.json')
                                .then(response => response.json())
                                .then(data => {
                                    const newParagraph = document.createElement("p");
                                    const newContent = document.createTextNode(data.content);
                                    newParagraph.appendChild(newContent);

                                    document.body.append(newParagraph)
                                });
                        };
                    </script>
                    <p>Some dynamic content.</p>
                </body>
            </html>
        `))
  })

  it(`asserts that a bad request is returned when url query parameter is missing`, async () => {
    const res = await fetch(`http://manager:8080/render`)

    expect(res.status).toBe(400)
  })

  it(`asserts that a screenshot is returned when the png format is requested`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html&format=png`)
    const content = Buffer.from(await res.arrayBuffer())

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(content.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  })

  it(`asserts that an unprocessable entity is returned when the page is too large for a screenshot`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/tall.html&format=png`)

    expect(res.status).toBe(422)
  })

  it(`asserts that a pdf is returned when the pdf format is requested`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html&format=pdf`)
    const content = Buffer.from(await res.arrayBuffer())

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(content.subarray(0, 5).toString()).toBe('%PDF-')
  })

  it(`asserts that a bad request is returned when the format is not supported`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html&format=gif`)

    expect(res.status).toBe(400)
  })
})

describe('e2e :: not found', () => {
  it(`asserts that the request returns a 404 response`, async () => {
    const res = await fetch(`http://manager:8080/non-existing-endpoint`)

    expect(res.status).toBe(404)
  })
})

describe('e2e :: method not supported', () => {
  it(`asserts that a OPTIONS request returns a 405 response`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html`, { method: 'OPTIONS' })

    expect(res.status).toBe(405)
  })

  it(`asserts that a POST request returns a 405 response`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html`, { method: 'POST' })

    expect(res.status).toBe(405)
  })

  it(`asserts that a PUT request returns a 405 response`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html`, { method: 'PUT' })

    expect(res.status).toBe(405)
  })

  it(`asserts that a PATCH request returns a 405 response`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html`, { method: 'PATCH' })

    expect(res.status).toBe(405)
  })

  it(`asserts that a DELETE request returns a 405 response`, async () => {
    const res = await fetch(`http://manager:8080/render?url=http://nginx/static.html`, { method: 'DELETE' })

    expect(res.status).toBe(405)
  })
})
