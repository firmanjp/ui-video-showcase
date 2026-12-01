import { defineShowcases } from '../define'
// import Pricing from '../../sections/Pricing'
// import { plan as pricingPlan } from './pricing.shots'

/**
 * Every section that can be filmed, by `?showcase=<id>` (the parameter name is in
 * showcase.config.json). One entry per showcase, and every setting lives in its entry: a change to one
 * showcase never touches another. Add one: an entry here + a shots file (start from the skill's
 * templates/example.shots.ts). defineShowcases stops with an error if an id is used twice.
 */
export const showcases = defineShowcases({
  // pricing: {
  //   Section: Pricing,
  //   background: '#0b0b0c',
  //   tone: 'dark',
  //   worldWidth: 1440,
  //   targets: {
  //     header: { selector: 'header' },
  //     basic: { selector: 'article', index: 0 },
  //     pro: { selector: 'article', index: 1 },
  //     team: { selector: 'article', index: 2 },
  //   },
  //   slots: ['basic', 'pro', 'team'],
  //   plan: pricingPlan,
  // },
})
