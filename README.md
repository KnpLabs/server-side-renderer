Server-side-renderer
======================================================

| Branch    | Status | Release | Licence |
| --------- | ------ | ------- | ------- |
| `master`  | [![Push](https://github.com/KnpLabs/server-side-renderer/actions/workflows/on-push.yaml/badge.svg?branch=master)](https://github.com/KnpLabs/server-side-renderer/actions/workflows/on-push.yaml?query=branch%3Amaster) | ![GitHub release (latest by date)](https://img.shields.io/github/v/release/knplabs/server-side-renderer) | ![GitHub](https://img.shields.io/github/license/knplabs/server-side-renderer)

## Description

Docker image to server side render dynamic html pages using a browser.

This service exposes a web-service that lets you request the dynamic html
pages rendering, or a screenshot or a PDF of them. Html pages are rendered using a
headless browser (at the moment only Chrome is supported).

This service is scalable and you can add as many replicas as you want in order
to support a high number of requests. Every replica manages one request at a
time and, if all the replicas are busy the following requests will be queued
and processed sequentially.

Every replica can be configured to be a manager, a worker or both (see the
[configuration](#configuration) section to find out how to configure them).

> Rendering a page runs a whole browser: we strongly recommend to put an HTTP
cache in front of this service, so the same page isn't rendered again and
again (see [HTTP cache](#http-cache)).

### Manager

Managers are responsible to expose the web-service to let other services
request page renderings. They are adding requests to the Redis queue and
waiting for them to complete before returning the response to the client.

Jobs are deleted from Redis as soon as they complete or fail, so the queue
doesn't grow when a manager crashes. When a manager stops gracefully it answers
its pending requests with a `503` and removes the jobs no worker took yet.
Jobs left waiting by a crashed manager are dropped without rendering when a
worker picks them up after `QUEUE_JOB_STALE_TIMEOUT`, so they stay in Redis as
long as no worker runs.

The queue lives under the `bullmq:` Redis key prefix since 2.0. Replicas of 1.x
(Bull, `bull:` prefix) never pick up its jobs, so a rolling update from 1.x
works as long as every version keeps at least one worker running: each version
renders the jobs its own managers queued.

### Workers

Workers are responsible to render requested pages regularly polling for
available jobs in the Redis queue.

## Requirements

1. Docker >= 20.10.10: older versions block a system call the image needs to start threads
2. A Redis server
3. Docker Compose v2 (the `docker compose` command), only for the compose examples and the local environment

## How to use it

In the examples below, replace `x.y.z` with the version you want to run: see
the [server-side-renderer releases](https://github.com/KnpLabs/server-side-renderer/releases)
(image tags keep their `v` prefix) and the [Redis image tags](https://hub.docker.com/_/redis/tags).

### Basic usage

Run:

```bash
docker run --name my-server-side-renderer -e "QUEUE_REDIS_DSN=redis://my-redis-host:6379" -p 80:8080 -d knplabs/server-side-renderer:vx.y.z
```

After that you should be able to access the service via `http://localhost/render?url=https://your-website.com/your-dynamic-page`.

The `/render` endpoint takes the following query parameters:

| Parameter | Required | Description |
| --------- | -------- | ----------- |
| `url`     | yes      | The page to render. |
| `format`  | no       | `html` (default) returns the rendered HTML. `png` returns a full page screenshot as `image/png`, or a `422` when the page is too tall for Chrome to capture. `pdf` returns the page printed as `application/pdf`, with its backgrounds and the page size set by its CSS (`@page`), Letter otherwise. |

### Docker Compose usage

Create a `compose.yaml` file with the following content:

```yaml
services:
  manager:
    image: knplabs/server-side-renderer:vx.y.z
    depends_on:
      - redis
    environment:
      - QUEUE_REDIS_DSN=redis://redis:6379
    ports:
      - "80:8080"

  redis:
    image: redis:x.y.z
```

Run:

```bash
docker compose up -d
```

After that you should be able to access the service via `http://localhost/render?url=https://your-website.com/your-dynamic-page`.

### Scaling

Every worker renders one page at a time, in a Chrome instance it starts for
that page and closes right after. The number of workers is therefore the
number of pages rendered in parallel, and every busy worker needs the CPU and
memory of one Chrome. Managers only queue the requests and wait for their
results, so they need few resources.

To scale, run the managers and the workers as separate services sharing the
same Redis. Create a `compose.yaml` file with the following content:

```yaml
services:
  manager:
    image: knplabs/server-side-renderer:vx.y.z
    depends_on:
      - redis
    environment:
      - QUEUE_REDIS_DSN=redis://redis:6379
      - MANAGER_ENABLED=1
      - WORKER_ENABLED=0
    ports:
      - "80:8080"

  worker:
    image: knplabs/server-side-renderer:vx.y.z
    depends_on:
      - redis
    environment:
      - QUEUE_REDIS_DSN=redis://redis:6379
      - MANAGER_ENABLED=0
      - WORKER_ENABLED=1

  redis:
    image: redis:x.y.z
```

Start it with 4 workers:

```bash
docker compose up -d --scale worker=4
```

After that you should be able to access the service via `http://localhost/render?url=https://your-website.com/your-dynamic-page`.

`--scale` sets the total number of replicas, not the number to add: run the
same command with another number to scale up or down. Workers publish no
port, so any number of them can run on the same host.

Requests beyond the number of free workers wait in the queue. Size the workers
with these two settings in mind:

- `QUEUE_JOB_STALE_TIMEOUT` (default 10 seconds): a request that waits longer
  than this in the queue fails with a `504`, without being rendered. If this
  happens under load, add workers.
- `QUEUE_JOB_TIMEOUT` (default 30 seconds): how long a render can take once a
  worker took it, after which the request fails with a `504`. Keep it above
  `WORKER_RENDERER_TIMEOUT` (default 20 seconds).

Managers can be scaled as well, for availability. Each manager answers only
the requests it received, so they need a load balancer in front of them: the
[HTTP cache](#http-cache) example below does both.

### HTTP cache

Rendering a page costs a whole Chrome run, and the service sets no cache
headers on the pages it returns. Put an HTTP cache in front of the managers
(nginx, Varnish, a CDN…) so the same page isn't rendered again and again.

Here is an example with nginx, which keeps every rendered page for 10 minutes
and spreads the requests over several managers. Create a `nginx.conf` file:

```nginx
proxy_cache_path /var/cache/nginx/renders levels=1:2 keys_zone=renders:10m max_size=1g inactive=1h use_temp_path=off;

server {
    listen 80;

    location /render {
        proxy_pass http://manager:8080;

        proxy_cache renders;
        proxy_cache_key $request_uri;
        proxy_cache_valid 200 10m;

        # Identical requests wait for a single render instead of each starting
        # their own. Keep the timeout above the longest a render request can
        # take: QUEUE_JOB_STALE_TIMEOUT + QUEUE_JOB_TIMEOUT.
        proxy_cache_lock on;
        proxy_cache_lock_timeout 40s;

        # Serve the previous render while a fresh one is made, or when
        # rendering fails.
        proxy_cache_use_stale updating error timeout http_500 http_502 http_503 http_504;
        proxy_cache_background_update on;

        add_header X-Cache-Status $upstream_cache_status;
    }
}
```

And a `compose.yaml` file:

```yaml
services:
  cache:
    image: nginx:x.y.z
    depends_on:
      - manager
    ports:
      - "80:80"
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro

  manager:
    image: knplabs/server-side-renderer:vx.y.z
    depends_on:
      - redis
    environment:
      - QUEUE_REDIS_DSN=redis://redis:6379
      - MANAGER_ENABLED=1
      - WORKER_ENABLED=0

  worker:
    image: knplabs/server-side-renderer:vx.y.z
    depends_on:
      - redis
    environment:
      - QUEUE_REDIS_DSN=redis://redis:6379
      - MANAGER_ENABLED=0
      - WORKER_ENABLED=1

  redis:
    image: redis:x.y.z
```

Start it with 2 managers and 4 workers:

```bash
docker compose up -d --scale manager=2 --scale worker=4
```

Only 200 responses are cached, and the `X-Cache-Status` response header tells
whether a page came from the cache (`HIT`) or was rendered (`MISS`). nginx
looks up the managers when it starts: restart the `cache` service after
changing the number of managers.

### Health check

Every replica, whatever its roles, serves `GET /health` on port `8081`
(`HEALTH_HTTP_SERVER_PORT`). It answers `200` when each enabled role is
healthy and `503` otherwise, with the status of each role, e.g.
`{"manager":"ok","worker":"unhealthy"}`:

- manager: its web-server accepts connections and Redis answers a `PING`
  within 2 seconds;
- worker: it takes jobs from the queue and Redis answers a `PING` within 2
  seconds.

The image's `HEALTHCHECK` calls this endpoint every 30 seconds, from inside the
container, so the port doesn't need to be published. After 3 failed checks in a
row the container is marked `unhealthy`, and Docker Swarm replaces it. Docker
Compose only reports it in `docker compose ps`, it doesn't restart it.

While Redis is unreachable every replica is unhealthy, so Swarm keeps replacing
them until Redis is back.

## Configuration

Service configuration is entirely done via environment variables.

| Environment variable                           | Mandatory | Description                                                                                                  |
| ---------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| `LOG_LEVEL`                                    |           | Sets the log level. Accepted values are `DEBUG`, `INFO`, `WARN`, `ERROR`. Default `INFO`.                    |
|                                                |           |                                                                                                              |
| `QUEUE_REDIS_DSN`                              |     *     | Redis queue DSN.                                                                                             |
| `QUEUE_JOB_STALE_TIMEOUT`                      |           | Defines how many milliseconds a job can stay in the queue without being picked by a worker. Default `10000`. |
| `QUEUE_JOB_TIMEOUT`                            |           | Defines how many milliseconds a job can take to complete after being picked by a worker. Default `30000`.    |
|                                                |           |                                                                                                              |
| `HEALTH_HTTP_SERVER_PORT`                      |           | Health check web-server port (see [Health check](#health-check)). Default `8081`.                            |
|                                                |           |                                                                                                              |
| `MANAGER_ENABLED`                              |           | Enables or disables the manager role. Accepted values are `0` (false) and `1` (true). Default `1`.           |
| `MANAGER_HTTP_SERVER_HOST`                     |           | Manager's web-server host. Default `0.0.0.0`.                                                                |
| `MANAGER_HTTP_SERVER_PORT`                     |           | Manager's web-server port. Default `8080`.                                                                   |
|                                                |           |                                                                                                              |
| `WORKER_ENABLED`                               |           | Enables or disables the worker role. Accepted values are `0` (false) and `1` (true). Default `1`.            |
| `WORKER_RENDERER_TIMEOUT`                      |           | Defines how many milliseconds the browser can take to render the requested page. Default `20000`.            |
| `WORKER_RENDERER_AUTHORIZED_REQUEST_DOMAINS`   |           | Defines a comma separated list of renderer's authorized request domains. This feature can be used to block some unwanted requests (for security or for performance reason) made by the dynamic html page you requested to render (wildcards are supported). Default `*` which means that all domains are allowed. |
| `WORKER_RENDERER_AUTHORIZED_REQUEST_RESOURCES` |           | Defines a comma separated list of renderer's authorized request resource types. Accepted values are `document`, `stylesheet`, `image`, `media`, `font`, `script`, `texttrack`, `xhr`, `fetch`, `eventsource`, `websocket`, `manifest`, `other`. Default `*` which means that all resource types are allowed. |
| `WORKER_RENDERER_REDIRECTIONS`                 |           | Defines a comma separated list of `from\|to` pairs. Every request made by the rendered page whose url starts with `from` is sent to the same url starting with `to` instead (e.g. `https://www.example.com\|http://internal-proxy`, to reach a site through the internal network). `from` is matched case-insensitively as a regular expression. Default empty (no redirection). |
| `WORKER_RENDERER_CHROME_OPTIONS`               |           | Defines a comma separated list of Chrome renderer's options. Accepted values are listed [here](https://peter.sh/experiments/chromium-command-line-switches). Default `--disable-dev-shm-usage, --disable-gpu, --disable-setuid-sandbox, --disable-software-rasterizer, --headless, --no-sandbox, --safebrowsing-disable-auto-update, --use-gl=disabled`. |
| `WORKER_RENDERER_CHROME_PAGE_LOAD_WAIT_UNTIL`  |           | Defines Puppeteer's page load wait condition. Accepted values are `load`, `domcontentloaded`, `networkidle0` and `networkidle2`; any other value prevents the service from starting. Default `networkidle0` keeps the historical behavior. `networkidle2`, `load` or `domcontentloaded` can reduce render time for pages with long-lived requests, but may return before late async content is rendered. |

`--disable-dev-shm-usage` keeps the historical Chrome default. It can move Chrome shared-memory files to disk and increase I/O wait on hosts where `/dev/shm` is available and correctly sized; remove it from `WORKER_RENDERER_CHROME_OPTIONS` only after validating the runtime container/host shared-memory setup.

You also have the possibility to run a post render script which is executed by the browser instance after the page has finished rendering and before returning the html content to the client.
This is optional: the image ships no post render script, so none runs by default.
To run your own, mount a file assigning a function to the `script` variable at `/app/scripts/postRender.js` (see [scripts/postRender.example.js](/scripts/postRender.example.js), and [compose.test.yaml](/compose.test.yaml) with [fixtures/scripts/postRender.js](/fixtures/scripts/postRender.js)).

## Setup a local environment

There is a `.env.dist` at the root directory that can be copied into `.env`.
It's up to you to edit these env vars according to your local environment.

**Note**: the `make dev` command will copy the `.env.dist` file into `.env` if it does not exist.

### Start the local environment

```sh
$ make dev
```

This command will build the docker images, install the dependencies and start
the containers.

### Run tests

```sh
$ make test
```

This command will run unit and end to end tests.

## Available make targets

| Command              | Description                                                                          |
| -------------------- | -------------------------------------------------------------------------------------|
| `dev`                | Builds and starts the stack (Combination of `cp-env`, `install-deps`, `start`)       |
| `cp-env`             | Copies the `.env.dist` file into `.env` if it does not exist                         |
| `start`              | Starts the Docker Compose stack                                                      |
| `stop`               | Stops the Docker Compose stack                                                       |
| `install-deps`       | Installs the npm dependencies                                                        |
|                      |                                                                                      |
| `test`               | Runs the tests (unit + end to end)                                                   |
|                      |                                                                                      |
| `lint-dockerfiles`   | Runs the Dockerfile's linter                                                         |
| `lint-js`            | Runs the JavaScript's linter                                                         |
| `fix-js`             | Fixes JavaScript code styles issues                                                  |
|                      |                                                                                      |
| `build`              | Builds the Docker image (image tag required)                                         |
| `push`               | Pushes the Docker image on DockerHub (image tag required)                            |
| `push-latest`        | Pushes the Docker image with latest tag (image tag required)                         |

## Maintainers

Everyone is welcome to contribute to this repository. Please be sure to check
the [contributing guidelines](https://github.com/KnpLabs/server-side-renderer/blob/master/CONTRIBUTING.md)
before opening an issue or a pull request.

The following people maintain and can merge into this library:
 - [@hlegay](https://github.com/hlegay)
 - [@EVDW](https://github.com/EVDW)
