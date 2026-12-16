import { useEffect, useRef } from 'react';
import { pullAreaPlan, pullAreaPlanStamp, pushAreaPlan } from './areaPlanCloud';
import { savePlan, wipedBy, restoreOver } from './areaPlanSyncCore';

// Keeps the area plan the same on every device, without Realtime:
//  - edits are saved to the cloud a couple of seconds after the last change
//    (and immediately when the app is hidden);
//  - when the app opens or comes back to the foreground, the latest cloud
//    copy is loaded, unless this device still has edits that haven't been
//    uploaded yet (those win, since they were just made here).
// Saving never overwrites a newer cloud copy (the MCP, the nightly job or another device may have written IRIS notes, ticked
// blocks or moved things): when the cloud changed in between, both copies are merged (see areaPlanMerge.js) and the merge is saved.
// If the cloud has no plan yet, this device's plan becomes the first copy.
// A device that never synced always takes the cloud copy when there is one (what it had is kept aside in this browser).
// If the cloud ever comes back without the school data and most blocks, it is treated as damaged and this device puts its own back.

const META_KEY = 'el_boceto_area_plan_sync_v1';
const ASIDE_KEY = 'el_boceto_area_plan_aside_v1'; // what a device had before it was replaced or had to rescue the cloud
const keepAside = (why, plan) => { try { localStorage.setItem(ASIDE_KEY, JSON.stringify({ why, t: new Date().toISOString(), plan })); } catch (e) { console.error('Error keeping a copy of the plan:', e); } };
const BASE_KEY = 'el_boceto_area_plan_base_v1'; // the plan as this device last agreed it with the cloud (common ancestor for merging)
const PUSH_DELAY_MS = 2000;

function loadMeta() {
  try {
    return { lastSeenCloud: null, dirty: false, ...JSON.parse(localStorage.getItem(META_KEY)) };
  } catch {
    return { lastSeenCloud: null, dirty: false };
  }
}

function loadBase() {
  try { return JSON.parse(localStorage.getItem(BASE_KEY)); } catch { return null; }
}

function saveBase(plan) {
  try { localStorage.setItem(BASE_KEY, JSON.stringify(plan)); } catch (e) { console.error('Error saving area plan base:', e); }
}

function saveMeta(meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch (e) {
    console.error('Error saving area plan sync state:', e);
  }
}

export function useAreaPlanSync(user, plan, setPlan) {
  const userId = user?.id;
  const meta = useRef(loadMeta());
  const baseRef = useRef(loadBase());
  const setBase = (p) => { baseRef.current = p; saveBase(p); };
  const planRef = useRef(plan);
  const lastPlan = useRef(plan);
  const skipNext = useRef(false); // the change that just came from the cloud isn't an edit
  const busy = useRef(false);
  const timer = useRef(null);
  const pushRef = useRef(() => {});
  planRef.current = plan;

  pushRef.current = async () => {
    if (!userId || busy.current || !meta.current.dirty) return;
    busy.current = true;
    const snapshot = planRef.current;
    try {
      const r = await savePlan({
        plan: snapshot, expected: meta.current.lastSeenCloud, base: baseRef.current,
        api: { push: (p, expected) => pushAreaPlan(userId, p, expected), pull: () => pullAreaPlan(userId) }
      });
      if (r.status === 'adopt') {
        keepAside('first-sync', snapshot);
        meta.current.lastSeenCloud = r.cloudUpdatedAt;
        meta.current.dirty = false;
        setBase(r.plan);
        saveMeta(meta.current);
        skipNext.current = true;
        setPlan(r.plan);
      } else if (r.status === 'pushed') {
        meta.current.lastSeenCloud = r.updatedAt;
        setBase(snapshot);
        // Edits made while the request was in flight keep the plan dirty.
        if (planRef.current === snapshot) meta.current.dirty = false;
        saveMeta(meta.current);
      } else if (r.status === 'merged' && planRef.current === snapshot) {
        // The cloud had newer content: keep the merge and save it next (the plan effect schedules that).
        meta.current.lastSeenCloud = r.cloudUpdatedAt;
        meta.current.dirty = true;
        saveMeta(meta.current);
        setPlan(r.plan);
      }
      // (merged but edited meanwhile: nothing is applied; the next save finds the same conflict and merges again)
    } catch (e) {
      console.error('Error guardando el plan por áreas:', e);
    } finally {
      busy.current = false;
    }
    if (meta.current.dirty) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => pushRef.current(), PUSH_DELAY_MS);
    }
  };

  // Local edits -> mark dirty and save soon.
  useEffect(() => {
    if (plan === lastPlan.current) return;
    lastPlan.current = plan;
    if (skipNext.current) { skipNext.current = false; return; }
    meta.current.dirty = true;
    saveMeta(meta.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => pushRef.current(), PUSH_DELAY_MS);
  }, [plan]);

  // Open / foreground -> load the latest copy; hidden -> save right away.
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;

    const pull = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        // Nothing new up there since this device last looked: no need to download the whole plan again.
        const seen = meta.current.lastSeenCloud;
        if (seen && await pullAreaPlanStamp(userId) === seen) return;
        const cloud = await pullAreaPlan(userId);
        if (cancelled) return;
        if (!cloud) {
          // Nothing in the cloud yet: this device's plan is the first copy.
          meta.current.dirty = true;
          saveMeta(meta.current);
        } else if (wipedBy(planRef.current, cloud.plan)) {
          // The cloud was damaged and this device still has everything: put it back.
          keepAside('rescue', planRef.current);
          meta.current.lastSeenCloud = cloud.updatedAt;
          meta.current.dirty = true;
          setBase(cloud.plan);
          saveMeta(meta.current);
          setPlan(restoreOver(planRef.current, cloud.plan));
        } else if (meta.current.lastSeenCloud === null) {
          // First sync of this device: the cloud copy is the real one.
          keepAside('first-sync', planRef.current);
          meta.current.lastSeenCloud = cloud.updatedAt;
          meta.current.dirty = false;
          setBase(cloud.plan);
          saveMeta(meta.current);
          skipNext.current = true;
          setPlan(cloud.plan);
        } else if (cloud.updatedAt !== meta.current.lastSeenCloud && !meta.current.dirty) {
          skipNext.current = true;
          setPlan(cloud.plan);
          setBase(cloud.plan);
          meta.current.lastSeenCloud = cloud.updatedAt;
          saveMeta(meta.current);
        }
      } catch (e) {
        console.error('Error cargando el plan por áreas:', e);
      } finally {
        busy.current = false;
        pushRef.current();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        pull();
      } else {
        clearTimeout(timer.current);
        pushRef.current();
      }
    };

    pull();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', pull);
    window.addEventListener('pagehide', onVisibility);
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', pull);
      window.removeEventListener('pagehide', onVisibility);
    };
  }, [userId, setPlan]);
}
