type Registry = Record<string, object | undefined>;

/**
 * Extend a CONFIG registry that core defines as a self-replacing getter (CONFIG.Canvas.visionModes and
 * detectionModes need canvas classes, so core builds them on first read). The getter is wrapped, not read early.
 */
export function extendLazyConfig(owner: Record<string, unknown>, key: string, extend: (registry: Registry) => void): void {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key) as { get?: (this: unknown) => unknown } | undefined;
  const originalGet = descriptor?.get;
  if (!originalGet) {
    extend(owner[key] as Registry);
    return;
  }
  Object.defineProperty(owner, key, {
    configurable: true,
    enumerable: true,
    get(this: unknown) {
      // The core getter replaces itself with a plain value property; extend that value once.
      const registry = originalGet.call(this) as Registry;
      extend(registry);
      return registry;
    },
  });
}
