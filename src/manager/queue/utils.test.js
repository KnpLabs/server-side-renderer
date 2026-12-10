import * as utils from './utils'

describe('manager :: queue :: utils', () => {
  it(`resolves the duration since a timestamp`, () => {
    jest.spyOn(global.Date, 'now').mockImplementationOnce(() =>
      new Date('2021-06-03T14:00:01.000Z').valueOf(),
    )

    expect(utils.resolveDuration(new Date('2021-06-03T14:00:00.000Z').valueOf())).toBe(1)
  })
})
