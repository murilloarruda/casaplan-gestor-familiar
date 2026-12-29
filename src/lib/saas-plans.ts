export type PlanCode = 'free' | 'casa' | 'casa_pro';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'lifetime';

export function sanitizeFamilySegment(familyId: string | null | undefined): string {
  return String(familyId || 'fam-default').replace(/[^a-zA-Z0-9_-]/g, '') || 'fam-default';
}

export function computeEffectivePlan(input: {
  plan_code?: PlanCode;
  subscription_status?: SubscriptionStatus;
  trial_ends_at?: string | Date | null;
  now?: Date;
}): { effectiveCode: PlanCode; trialExpired: boolean } {
  const rawPlan: PlanCode = input.plan_code || 'casa_pro';
  const status: SubscriptionStatus = input.subscription_status || 'trialing';
  const nowMs = (input.now || new Date()).getTime();

  if (status === 'lifetime' || status === 'active') {
    return { effectiveCode: rawPlan, trialExpired: false };
  }

  const trialExpired =
    status === 'trialing' &&
    Boolean(input.trial_ends_at) &&
    new Date(input.trial_ends_at as string | Date).getTime() < nowMs;

  if (status === 'canceled' || status === 'past_due' || trialExpired) {
    return { effectiveCode: 'free', trialExpired };
  }

  return { effectiveCode: rawPlan, trialExpired: false };
}
