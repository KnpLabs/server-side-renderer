const resolveRequestDomain = req => req.url().match(/^(https?:\/\/)?(?<host>[^/]+)/).groups.host

const isMatchingDomain = (input, value) => new RegExp(`^${value.replace('*', '.*')}$`, 'i').test(input)

const isRequestDomainAuthorized = (authorizedRequestDomains, req) => {
  const domain = resolveRequestDomain(req)

  return authorizedRequestDomains.some(value => isMatchingDomain(domain, value))
}

const isMatchingResourceType = (input, value) => value === '*' || value === input

const isRequestResourceAuthorized = (authorizedRequestResources, req) => {
  const resourceType = req.resourceType()

  return authorizedRequestResources.some(value => isMatchingResourceType(resourceType, value))
}

const getRedirection = (redirections, req) => redirections.find(
  ({ from }) => new RegExp(`^${from}`, 'i').test(req.url()),
)

const allowRequest = (logger, redirections, req) => {
  const redirection = getRedirection(redirections, req)

  if (redirection == null) {
    return req.continue()
  }

  const redirectedUrl = req.url().replace(new RegExp(`^${redirection.from}`, 'i'), redirection.to)
  logger.debug(`Redirecting "${req.url()}" to ${redirectedUrl}`)

  return req.continue({ url: redirectedUrl })
}

const blockRequest = (logger, reason, req) =>
  logger.debug(`Abort request ${req.url()} because of non authorized ${reason}.`) || req.abort()

export default (configuration, logger) => {
  const {
    authorized_request_domains: authorizedRequestDomains,
    authorized_request_resources: authorizedRequestResources,
    redirections,
  } = configuration.worker.renderer

  return req => {
    if (!isRequestDomainAuthorized(authorizedRequestDomains, req)) {
      return blockRequest(logger, 'domain', req)
    }

    if (!isRequestResourceAuthorized(authorizedRequestResources, req)) {
      return blockRequest(logger, 'resource type', req)
    }

    return allowRequest(logger, redirections, req)
  }
}
