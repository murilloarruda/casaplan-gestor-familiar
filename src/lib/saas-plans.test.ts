import { describe, it, expect } from 'vitest';
import { computeEffectivePlan, sanitizeFamilySegment } from './saas-plans';

describe('SaaS Multi-Tenant Security & Plans', () => {
  it('sanitizes family segments against path traversal', () => {
    expect(sanitizeFamilySegment('fam-default')).toBe('fam-default');
    expect(sanitizeFamilySegment('../../etc/passwd')).toBe('etcpasswd');
    expect(sanitizeFamilySegment('')).toBe('fam-default');
    expect(sanitizeFamilySegment('fam_123-abc')).toBe('fam_123-abc');
  });

  it('keeps lifetime and active plans active regardless of trial date', () => {
    expect(
      computeEffectivePlan({
        plan_code: 'casa_pro',
        subscription_status: 'lifetime',
        trial_ends_at: '2020-01-01T00:00:00Z',
      })
    ).toEqual({ effectiveCode: 'casa_pro', trialExpired: false });

    expect(
      computeEffectivePlan({
        plan_code: 'casa',
        subscription_status: 'active',
      })
    ).toEqual({ effectiveCode: 'casa', trialExpired: false });
  });

  it('grants casa_pro during valid 14-day trial and falls back to free after expiration', () => {
    const now = new Date('2026-12-29T12:00:00Z');
    expect(
      computeEffectivePlan({
        plan_code: 'casa_pro',
        subscription_status: 'trialing',
        trial_ends_at: '2027-01-10T12:00:00Z',
        now,
      })
    ).toEqual({ effectiveCode: 'casa_pro', trialExpired: false });

    expect(
      computeEffectivePlan({
        plan_code: 'casa_pro',
        subscription_status: 'trialing',
        trial_ends_at: '2026-12-28T12:00:00Z',
        now,
      })
    ).toEqual({ effectiveCode: 'free', trialExpired: true });
  });

  it('downgrades canceled and past_due subscriptions to free', () => {
    expect(
      computeEffectivePlan({ plan_code: 'casa_pro', subscription_status: 'canceled' }).effectiveCode
    ).toBe('free');
    expect(
      computeEffectivePlan({ plan_code: 'casa', subscription_status: 'past_due' }).effectiveCode
    ).toBe('free');
  });
});
