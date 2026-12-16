
# Thanks for contributing!

:+1: First of all, thanks for contributing! The team is happy to help if you
have any questions. :feet:
The following is a set of guidelines for contributing to the server-side-renderer
repository, which is hosted by the [KNP Labs Organization](https://github.com/KnpLabs)
on GitHub. These are mostly guidelines, not rules. Use your best judgment, and feel free to propose
changes to this document opening a pull request. :shipit:

## Code of Conduct

This project and everyone participating in it is governed by the following
[Code of Conduct](https://github.com/KnpLabs/server-side-renderer/blob/master/CODE_OF_CONDUCT.md).
By participating, you are expected to uphold this code.

## Reporting a bug

#### Before submitting a bug
- Verify that you are using the latest server-side-renderer version;
- Double-check the [documentation](https://github.com/KnpLabs/server-side-renderer/blob/master/README.md)
to see if you're not misusing the library;
- Check if the issue has already been reported. If it has, and the issue is still
open, add a comment to the existing issue instead of opening a new one.

#### How to submit a (good) bug report
To report a server-side-renderer bug please open a [GitHub issue](https://github.com/KnpLabs/server-side-renderer/issues)
following the rules below.

- Use a clear and descriptive title for the issue to identify the problem;
- Describe the steps needed to reproduce the bug including a code example when
possible;
- Give as much detail as possible about your environment (version, configuration, context, ...);

## Suggesting enhancements

To suggest enhancements please open a [GitHub issue](https://github.com/KnpLabs/server-side-renderer/issues)
following the rules below.

- Use a clear and descriptive title for the issue to identify the problem;
- Provide a step-by-step description of the suggested enhancement in as many
details as possible;
- Explain why this enhancement would be useful with one or more use cases;

## Contributing to the code

A pull request, is the best way to provide a bug fix or to propose enhancements to this repository.

When submitting a pull request please be sure to follow the same rules described
above in [Reporting a bug](#reporting-a-bug) and [Suggesting enhancements](#suggesting-enhancements)
sections depending on the nature of your change.

> Before starting to work on a large change please open an issue to ask the
maintainers if they are fine with it (no one likes to work for nothing!).

1. Fork the repository
2. Once the repository has been forked clone it locally
```
git clone git@github.com:USERNAME/server-side-renderer.git
```
3. Create a new branch
```
git checkout -b BRANCH_NAME master
```
4. Code!!!
5. Add/Update tests (if needed, see [Test policy](#test-policy))
6. Update documentation (if needed)
7. Run the tests and make sure that they are passing
```
make test
```
8. Fix code style issues
```
make fix-js
```
9. Squash your commits
10. Rebase your branch on master and fix merge conflicts
11. Open the pull request

## Test policy

Both suites run with Jest, through `make test` locally and on every pull
request in the CI.

| Level      | Where                                     | What it covers |
| ---------- | ----------------------------------------- | -------------- |
| Unit       | `*.test.js`, next to the file they test   | The logic of one module: configuration parsing, job handling, error cases, request filtering... BullMQ and Puppeteer are mocked, so these tests need neither Redis nor Chrome. |
| End to end | `src/e2e.test.js`                         | What a client of the service sees: HTTP statuses, content types and rendered pages, plus the clean-up of orphan jobs in Redis. The requests go through a real manager, worker, Redis and Chrome, and render the pages of `fixtures/nginx/html`. The services are described in `compose.test.yaml`. |

When changing the code:

- a new module or a new branch in the logic comes with unit tests;
- a new endpoint, query parameter, output format or response status comes with
  an end to end test, and unit tests for its error cases;
- a bug fix comes with a test that fails without the fix, at the lowest level
  able to reproduce it.

There is no integration level in between: what depends on the real behaviour of
Redis or Chrome is tested end to end.
