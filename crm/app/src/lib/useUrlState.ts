// useUrlState — query-param-backed state for list screens.
//
// PROJECT STANDARD (see docs/URL_STATE_CONVENTION.md): on any list screen the
// URL is the source of truth for view / filters / search / sort / page. This
// makes the app refresh-safe, shareable, deep-linkable, and back/forward
// correct — matching how the leading CRMs (Salesforce, HubSpot, Pipedrive…)
// model list state. Record identity stays in the path (e.g. /contacts/:id);
// orthogonal list state rides in query params (e.g. ?view=grid&status=Hot).
//
// Returns the live URLSearchParams and a single `update(patch)` that merges a
// set of params in one history-safe write. Pass a default value (null / '' /
// []) and it's dropped from the URL, keeping links clean. Writes use `replace`
// by default so tweaking a filter or typing in search doesn't flood history;
// pass { replace: false } for a change you want as its own history entry.
import { useSearchParams } from 'react-router-dom';

type ParamValue = string | string[] | number | null | undefined;

export function useUrlState() {
  const [sp, setSp] = useSearchParams();
  const update = (patch: Record<string, ParamValue>, opts: { replace?: boolean } = {}) => {
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        const isEmpty = v == null || v === '' || (Array.isArray(v) && v.length === 0);
        if (isEmpty) next.delete(k);
        else next.set(k, Array.isArray(v) ? v.join(',') : String(v));
      }
      return next;
    }, { replace: opts.replace !== false });
  };
  return { sp, update };
}
