import Features from '../../sections/Features'
import Hero from '../../sections/Hero'
import type { StageConfig } from '../types'
import { bold, elegant } from './features.shots'
import { hero } from './hero.shots'

const featureTargets = {
  header: { selector: 'header' },
  insights: { selector: 'article', index: 0 },
  tasks: { selector: 'article', index: 1 },
  sync: { selector: 'article', index: 2 },
}

/**
 * Every section that can be filmed, by `?stage=<id>`. One entry per stage, and every setting lives in
 * its entry: a change to one stage never touches another. Add a stage: an entry here + a shots file.
 */
export const stages: Record<string, StageConfig> = {
  'features-elegant': {
    Section: Features,
    background: '#0d0e12',
    tone: 'dark',
    worldWidth: 1440,
    targets: featureTargets,
    slots: ['insights', 'tasks', 'sync'],
    plan: elegant,
  },
  'features-bold': {
    Section: Features,
    background: '#0d0e12',
    tone: 'dark',
    worldWidth: 1440,
    targets: featureTargets,
    slots: ['insights', 'tasks', 'sync'],
    plan: bold,
  },
  hero: {
    Section: Hero,
    background: '#f4f2ec',
    tone: 'light',
    worldWidth: 1440,
    targets: {
      headline: { selector: 'h1' },
      illustration: { selector: '.illustration' },
      cta: { selector: '.cta' },
    },
    // Headline, illustration and button are not cards: one blur layer with a sharp hole follows the focus.
    dofStyle: 'layer',
    plan: hero,
  },
}
