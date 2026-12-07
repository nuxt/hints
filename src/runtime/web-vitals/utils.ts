import { createHintsLogger } from '../logger'

export const logger = createHintsLogger('webVitals')

export enum ImagePerformanceIssueType {
  LazyAttrOnLCPElement,
  ImgFormat,
  FetchPriorityMissingOnLCPElement,
  HeightWidthMissingOnLCPElement,
  LoadingTooLong,
  PreloadMissingOnLCPElement,
}

type LazyAttrOnLCPElementDetails = {
  type: ImagePerformanceIssueType.LazyAttrOnLCPElement
}
type ImgFormatDetails = {
  type: ImagePerformanceIssueType.ImgFormat
}
type FetchPriorityMissingOnLCPElementDetails = {
  type: ImagePerformanceIssueType.FetchPriorityMissingOnLCPElement
}
type HeightWidthMissingOnLCPElementDetails = {
  type: ImagePerformanceIssueType.HeightWidthMissingOnLCPElement
}
type LoadingTooLongDetails = {
  type: ImagePerformanceIssueType.LoadingTooLong
}
type PreloadMissingOnLCPElementDetails = {
  type: ImagePerformanceIssueType.PreloadMissingOnLCPElement
}
export type ImagePerformanceIssueDetails = LazyAttrOnLCPElementDetails | ImgFormatDetails | FetchPriorityMissingOnLCPElementDetails | HeightWidthMissingOnLCPElementDetails | LoadingTooLongDetails | PreloadMissingOnLCPElementDetails

export enum CLSIssueType {
  LayoutShiftTooBig,
}

type LayoutShiftTooBigDetails = {
  type: CLSIssueType.LayoutShiftTooBig
}
export type CLSIssueDetails = LayoutShiftTooBigDetails

const IMAGE_FORMATS = ['avif', 'jpg', 'jpeg', 'png', 'webp']

function toAbsoluteUrl(url: string | null): string | undefined {
  if (!url) return undefined
  try {
    return new URL(url, document.baseURI).href
  }
  catch {
    return undefined
  }
}

function getSrcsetUrls(srcset: string): string[] {
  const urls: string[] = []
  let position = 0

  while (position < srcset.length) {
    while (position < srcset.length && /[\s,]/.test(srcset[position]!)) {
      position++
    }

    const start = position
    while (position < srcset.length && !/\s/.test(srcset[position]!)) {
      position++
    }

    const url = srcset.slice(start, position)
    if (url.endsWith(',')) {
      const trimmed = url.replace(/,+$/, '')
      if (trimmed) urls.push(trimmed)
      continue
    }
    if (url) urls.push(url)

    while (position < srcset.length && srcset[position] !== ',') {
      position++
    }
  }

  return urls
}

function hasImageFormat(src: string): boolean {
  let pathname: string
  try {
    pathname = new URL(src, window.location.href).pathname
  }
  catch {
    pathname = src
  }
  return IMAGE_FORMATS.some(format => pathname.includes(format))
}

export function isElementPreloaded(element: HTMLImageElement): boolean {
  const preloadedUrls = new Set(
    [element.currentSrc, element.src]
      .map(toAbsoluteUrl)
      .filter((url): url is string => !!url),
  )

  return Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="image"]'))
    .some((link) => {
      const href = toAbsoluteUrl(link.getAttribute('href'))
      if (href && preloadedUrls.has(href)) {
        return true
      }

      const imagesrcset = link.getAttribute('imagesrcset')
      return !!imagesrcset && getSrcsetUrls(imagesrcset).some(url => preloadedUrls.has(toAbsoluteUrl(url) ?? ''))
    })
}

export function isImageElement(element: unknown): element is HTMLImageElement {
  return element instanceof Element && element.tagName === 'IMG'
}

function isIgnoredDomain(src: string, ignoreDomains: string[]): boolean {
  if (ignoreDomains.length === 0) return false
  try {
    const url = new URL(src)
    return ignoreDomains.some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`))
  }
  catch {
    return false
  }
}

export function reportLcpImageIssues(
  element: HTMLImageElement,
  options: { ignoreDomains: string[], isServerRendered: boolean },
): void {
  const src = element.currentSrc || element.src
  if (isIgnoredDomain(src, options.ignoreDomains)) {
    return
  }

  if (element.getAttribute('loading') === 'lazy') {
    logger.warn(
      '[performance] LCP Element should not have `loading="lazy"` \n\n Learn more: https://web.dev/optimize-lcp/#optimize-the-priority-the-resource-is-given',
      element,
    )
  }
  if (hasImageFormat(src)) {
    if (
      !src.includes('webp')
      && !src.includes('avif')
    ) {
      logger.warn(
        '[performance] LCP Element can be served in a next gen format like `webp` or `avif` \n\n Learn more: https://web.dev/choose-the-right-image-format/ \n\n Use: https://image.nuxt.com/usage/nuxt-img#format',
        element,
      )
    }
  }
  if (element.fetchPriority !== 'high') {
    logger.warn(
      '[performance] LCP Element can have `fetchPriority="high"` to load as soon as possible \n\n Learn more: https://web.dev/optimize-lcp/#optimize-the-priority-the-resource-is-given',
      element,
    )
  }
  if (
    !element.hasAttribute('width')
    || !element.hasAttribute('height')
  ) {
    logger.warn(
      '[performance] Images should have `width` and `height` sizes set  \n\n Learn more: https://web.dev/optimize-cls/#images-without-dimensions \n\n Use: https://image.nuxt.com/usage/nuxt-img#width-height',
      element,
    )
  }

  if (!options.isServerRendered && !isElementPreloaded(element)) {
    logger.warn(
      '[performance] LCP Element can be preloaded in `head` to improve load time \n\n Learn more: https://web.dev/optimize-lcp/#optimize-when-the-resource-is-discovered \n\n Use: https://image.nuxt.com/usage/nuxt-img#preload',
      element,
    )
  }
}

interface LcpMetricLike {
  rating: string
  entries: readonly { element?: Element | null }[]
}

export function reportLcpMetric(
  metric: LcpMetricLike,
  options: {
    ignoreDomains: string[]
    imagesInInitialHtml: WeakSet<Element>
    onMetric?: () => void
  },
): void {
  if (metric.rating !== 'good') {
    options.onMetric?.()
  }

  for (const entry of metric.entries) {
    if (!isImageElement(entry.element)) {
      continue
    }

    reportLcpImageIssues(entry.element, {
      ignoreDomains: options.ignoreDomains,
      isServerRendered: options.imagesInInitialHtml.has(entry.element),
    })
  }
}
