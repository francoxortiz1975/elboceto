// The save step of the plan sync, with the cloud calls passed in so it can be tested without a network.
//   api.push(plan, expected) -> { ok: true, updatedAt } | { ok: false, conflict: true }   (expected = the cloud version we last saw)
//   api.pull()               -> { plan, updatedAt } | null
// A save never overwrites a newer cloud copy: if the cloud changed meanwhile (IRIS notes, a block ticked by the MCP, the nightly
// job), the two copies are merged and the merged plan is what the device keeps and saves next.

import { mergePlans } from './areaPlanMerge';

// A cloud copy that lost whole parts of this device's plan (the school data and most of the blocks) was overwritten by
// mistake: nothing in the app removes them. The device that still has them must keep them and put them back.
export function wipedBy(mine, cloud) {
  const courses = (p) => ((p && p.school && p.school.courses) || []).length;
  return courses(mine) > 0 && courses(cloud) === 0 && ((cloud && cloud.items) || []).length < ((mine && mine.items) || []).length / 2;
}
export const restoreOver = (mine, cloud) => ({ ...mine, ...(cloud && cloud.mac ? { mac: cloud.mac } : {}) });

export async function savePlan({ plan, expected, base, api }) {
  // A device that never synced must never write over a plan that already exists: it takes the cloud one.
  if (!expected) {
    const existing = await api.pull();
    if (existing) {
      if (wipedBy(plan, existing.plan)) return { status: 'merged', plan: restoreOver(plan, existing.plan), cloudPlan: existing.plan, cloudUpdatedAt: existing.updatedAt };
      return { status: 'adopt', plan: existing.plan, cloudUpdatedAt: existing.updatedAt };
    }
  }
  const r = await api.push(plan, expected);
  if (r.ok) return { status: 'pushed', updatedAt: r.updatedAt };
  const cloud = await api.pull();
  if (!cloud) {
    // the row is gone: write it again
    const again = await api.push(plan, null);
    return again.ok ? { status: 'pushed', updatedAt: again.updatedAt } : { status: 'failed' };
  }
  const merged = wipedBy(plan, cloud.plan) ? restoreOver(plan, cloud.plan) : mergePlans(base, plan, cloud.plan);
  return { status: 'merged', plan: merged, cloudPlan: cloud.plan, cloudUpdatedAt: cloud.updatedAt };
}
