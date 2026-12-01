import project from '../../showcase.config.json'

/**
 * The project's showcase settings, shared with scripts/render.mjs: one file, showcase.config.json at
 * the project root (written by the skill's install script). If this kit folder is not two levels below
 * the root, the import path above is adjusted at install.
 */
export type ShowcaseProjectConfig = {
  /** This kit's folder, from the project root. */
  folder: string
  /** URL parameter that opens a showcase: `?<param>=<id>`. */
  param: string
  /** Window property render.mjs drives the showcase through. */
  handle: string
  /** Where render.mjs writes videos, from the project root. */
  out: string
}

export const config: ShowcaseProjectConfig = {
  folder: 'src/showcase',
  param: 'showcase',
  handle: '__showcase',
  out: 'recordings/showcase',
  ...(project as Partial<ShowcaseProjectConfig>),
}
