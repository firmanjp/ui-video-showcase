import Hero from '../../sections/Hero'
import { defineShowcases } from '../define'
import { plan as heroPlan } from './hero.shots'

export const showcases = defineShowcases({
  hero: {
    Section: Hero,
    background: '#0b0d10',
    tone: 'dark',
    worldWidth: 1440,
    targets: {
      nodes: { selector: '.hero-nodes' },
      badge: { selector: '.hero-badge' },
    },
    // The visuals start when the camera lands on the node row.
    section: { delay: 'arrival' },
    plan: heroPlan,
  },
})
