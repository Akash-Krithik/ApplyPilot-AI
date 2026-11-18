import type { PortalAdapter } from "./portal.interface";
import { naukriAdapter } from "./naukri.adapter";

/**
 * Portal registry — the single lookup the worker uses to resolve an adapter by
 * portal name. Register new portals here as they're implemented.
 */
const adapters: PortalAdapter[] = [naukriAdapter];

const byPortal = new Map(adapters.map((a) => [a.portal, a]));

export function getAdapter(portal: string): PortalAdapter | undefined {
  return byPortal.get(portal);
}

export function enabledPortals(): string[] {
  return adapters.filter((a) => a.isEnabled()).map((a) => a.portal);
}
