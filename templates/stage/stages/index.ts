import type { StageConfig } from '../types'
// import Pricing from '../../sections/Pricing'
// import { plan as pricingPlan } from './pricing.shots'

/**
 * Every section that can be filmed, by `?stage=<id>`. One entry per stage, and every setting lives in
 * its entry: a change to one stage never touches another. Add a stage: an entry here + a shots file.
 */
export const stages: Record<string, StageConfig> = {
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
}
