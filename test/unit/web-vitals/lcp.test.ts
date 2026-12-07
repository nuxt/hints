// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isElementPreloaded, logger, reportLcpImageIssues, reportLcpMetric } from '../../../src/runtime/web-vitals/utils'

vi.mock('../../../src/runtime/core/features', () => ({
  isFeatureLogsEnabled: () => true,
}))

function createImage(attributes: Record<string, string>): HTMLImageElement {
  const image = document.createElement('img')
  for (const [name, value] of Object.entries(attributes)) {
    image.setAttribute(name, value)
  }
  document.body.appendChild(image)
  return image
}

function absolute(path: string): string {
  return new URL(path, document.baseURI).href
}

describe('isElementPreloaded', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  it('matches a preload with a relative href against an absolute image src', () => {
    document.head.innerHTML = '<link rel="preload" as="image" href="/hero.jpg">'
    const image = createImage({ src: '/hero.jpg' })

    expect(image.src).toBe(absolute('/hero.jpg'))
    expect(isElementPreloaded(image)).toBe(true)
  })

  it('matches an image preload that uses imagesrcset without href', () => {
    document.head.innerHTML = '<link rel="preload" as="image" imagesrcset="/hero-1x.jpg 1x, /hero-2x.jpg 2x">'
    const image = createImage({
      src: '/hero.jpg',
      srcset: '/hero-1x.jpg 1x, /hero-2x.jpg 2x',
    })
    Object.defineProperty(image, 'currentSrc', { value: absolute('/hero-2x.jpg') })

    expect(() => isElementPreloaded(image)).not.toThrow()
    expect(isElementPreloaded(image)).toBe(true)
  })

  it('keeps commas inside imagesrcset URLs', () => {
    document.head.innerHTML = '<link rel="preload" as="image" imagesrcset="/_ipx/f_webp,w_800/hero.jpg 1x, /_ipx/f_webp,w_1600/hero.jpg 2x">'
    const image = createImage({ src: '/hero.jpg' })
    Object.defineProperty(image, 'currentSrc', { value: absolute('/_ipx/f_webp,w_800/hero.jpg') })

    expect(isElementPreloaded(image)).toBe(true)
  })

  it('matches a descriptorless imagesrcset candidate', () => {
    document.head.innerHTML = '<link rel="preload" as="image" imagesrcset="/hero-1x.jpg, /hero-2x.jpg 2x">'
    const image = createImage({ src: '/hero-1x.jpg' })
    Object.defineProperty(image, 'currentSrc', { value: absolute('/hero-2x.jpg') })

    expect(isElementPreloaded(image)).toBe(true)
  })

  it('does not match a preload for a different image', () => {
    document.head.innerHTML = '<link rel="preload" as="image" href="/other.jpg">'
    const image = createImage({ src: '/hero.jpg' })

    expect(isElementPreloaded(image)).toBe(false)
  })

  it('does not match a preload without href or imagesrcset', () => {
    document.head.innerHTML = '<link rel="preload" as="image">'
    const image = createImage({ src: '/hero.jpg' })

    expect(isElementPreloaded(image)).toBe(false)
  })
})

describe('reportLcpImageIssues', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    warn.mockClear()
  })

  function createHealthyImage(attributes: Record<string, string> = {}): HTMLImageElement {
    const image = createImage({
      src: '/hero.webp',
      width: '1200',
      height: '800',
      ...attributes,
    })
    image.fetchPriority = 'high'
    return image
  }

  it('reports a lazy LCP image that was in the initial HTML', () => {
    const image = createHealthyImage({ loading: 'lazy' })

    reportLcpImageIssues(image, {
      ignoreDomains: [],
      isServerRendered: true,
    })

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('loading="lazy"'), image)
  })

  it('does not suggest a preload for an image already in the initial HTML', () => {
    reportLcpImageIssues(createHealthyImage(), {
      ignoreDomains: [],
      isServerRendered: true,
    })

    expect(warn).not.toHaveBeenCalled()
  })

  it('suggests a preload for a client-rendered LCP image without one', () => {
    const image = createHealthyImage()

    reportLcpImageIssues(image, {
      ignoreDomains: [],
      isServerRendered: false,
    })

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('can be preloaded'), image)
  })

  it('does not suggest a preload when a relative preload already exists', () => {
    document.head.innerHTML = '<link rel="preload" as="image" href="/hero.webp">'

    reportLcpImageIssues(createHealthyImage(), {
      ignoreDomains: [],
      isServerRendered: false,
    })

    expect(warn).not.toHaveBeenCalled()
  })

  it('uses currentSrc for the next-gen format check', () => {
    const image = createHealthyImage({ src: '/hero.jpg' })
    Object.defineProperty(image, 'currentSrc', { value: absolute('/hero.webp') })

    reportLcpImageIssues(image, {
      ignoreDomains: [],
      isServerRendered: true,
    })

    expect(warn).not.toHaveBeenCalled()
  })

  it('skips images on ignored domains', () => {
    reportLcpImageIssues(createHealthyImage({ src: 'https://cdn.example.com/hero.jpg', loading: 'lazy' }), {
      ignoreDomains: ['example.com'],
      isServerRendered: true,
    })

    expect(warn).not.toHaveBeenCalled()
  })
})

describe('reportLcpMetric', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    warn.mockClear()
  })

  function createMetric(rating: string, element: Element) {
    return { rating, entries: [{ element }] }
  }

  it('runs the structural checks for an LCP rated good', () => {
    const image = createImage({ src: '/hero.webp', loading: 'lazy' })
    const onMetric = vi.fn()

    reportLcpMetric(createMetric('good', image), {
      ignoreDomains: [],
      imagesInInitialHtml: new WeakSet([image]),
      onMetric,
    })

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('loading="lazy"'), image)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('fetchPriority="high"'), image)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('`width` and `height`'), image)
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('can be preloaded'), image)
    expect(onMetric).not.toHaveBeenCalled()

    warn.mockClear()
    reportLcpMetric(createMetric('good', image), {
      ignoreDomains: [],
      imagesInInitialHtml: new WeakSet(),
      onMetric,
    })

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('can be preloaded'), image)
  })

  it('reports the metric itself when the rating is not good', () => {
    const image = createImage({ src: '/hero.webp' })
    const metric = createMetric('needs-improvement', image)
    const onMetric = vi.fn()

    reportLcpMetric(metric, {
      ignoreDomains: [],
      imagesInInitialHtml: new WeakSet([image]),
      onMetric,
    })

    expect(onMetric).toHaveBeenCalled()
  })
})
