import Features from '../../sections/Features'
import Hero from '../../sections/Hero'
import { defineShowcases } from '../define'
import { bold, elegant } from './features.shots'
import { hero } from './hero.shots'
import { featuresTrailer, heroTrailer } from './trailer.shots'

const featureTargets = {
  header: { selector: 'header' },
  insights: { selector: 'article', index: 0 },
  tasks: { selector: 'article', index: 1 },
  sync: { selector: 'article', index: 2 },
}

const heroTargets = {
  headline: { selector: 'h1' },
  illustration: { selector: '.illustration' },
  cta: { selector: '.cta' },
}

/**
 * Every section that can be filmed, by `?showcase=<id>`. One entry per showcase, and every setting
 * lives in its entry: a change to one showcase never touches another. Add one: an entry here + a
 * shots file. defineShowcases stops with an error if an id is used twice.
 */
export const showcases = defineShowcases({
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
    targets: heroTargets,
    // Headline, illustration and button are not cards: one blur layer with a sharp hole follows the focus.
    dofStyle: 'layer',
    plan: hero,
  },
  'features-trailer': {
    Section: Features,
    background: '#0d0e12',
    tone: 'dark',
    worldWidth: 1440,
    targets: featureTargets,
    slots: ['insights', 'tasks', 'sync'],
    plan: featuresTrailer,
  },
  'hero-trailer': {
    Section: Hero,
    background: '#f4f2ec',
    tone: 'light',
    worldWidth: 1440,
    targets: heroTargets,
    plan: heroTrailer,
  },
})
