import { config } from './config'

/**
 * The showcase id from the URL (`?showcase=<id>`, or the parameter in showcase.config.json), or null.
 * Light on purpose: the entry file imports it, the showcase itself is loaded lazily.
 */
export function showcaseIdFromUrl(search = window.location.search) {
  return new URLSearchParams(search).get(config.param)
}
