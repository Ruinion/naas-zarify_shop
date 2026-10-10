/**
 * The state register could not be asked: no API key, timeout, network error,
 * quota exhausted or an unexpected answer. Callers degrade to manual entry
 * (unverified) instead of failing the sign-up.
 */
export class RegistryUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegistryUnavailableError';
  }
}

/** How long one register request may take before we give up on it. */
export const REGISTRY_TIMEOUT_MS = 6000;
