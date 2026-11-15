// =============================================================================
// Global Circuit Breaker for Automatic LeetCode Calls (Step 3)
// =============================================================================
// After 3 consecutive LeetCode failures, make no automatic LeetCode call from
// any request for 15 minutes. State is persisted in SystemSetting (or in-memory
// fallback when database is unavailable/in tests).
// User-initiated features (Import by #, 24h sync) are never blocked by this breaker.
// =============================================================================

import { prisma } from "@/lib/prisma";

const CIRCUIT_BREAKER_KEY = "leetcode_circuit_breaker";
const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

interface CircuitBreakerState {
  consecutiveFailures: number;
  openUntil: string | null; // ISO string or null
  lastFailureMessage?: string | null;
}

// In-memory fallback (used in test mode or before DB migration)
let inMemoryState: CircuitBreakerState = {
  consecutiveFailures: 0,
  openUntil: null,
};

export function resetCircuitBreakerForTesting(): void {
  inMemoryState = {
    consecutiveFailures: 0,
    openUntil: null,
  };
}

/**
 * Checks whether the global circuit breaker is currently open (blocking automatic calls).
 */
export async function isGlobalCircuitBreakerOpen(): Promise<boolean> {
  const state = await loadCircuitBreakerState();
  if (!state.openUntil) return false;

  const openUntilTime = new Date(state.openUntil).getTime();
  if (Date.now() < openUntilTime) {
    return true;
  }

  // Cooldown has expired, auto-heal to half-open
  return false;
}

/**
 * Records a failure for an automatic LeetCode call.
 * If consecutive failures reaches 3, opens the circuit breaker for 15 minutes.
 */
export async function recordCircuitBreakerFailure(errorMessage: string): Promise<void> {
  const state = await loadCircuitBreakerState();
  state.consecutiveFailures += 1;
  state.lastFailureMessage = errorMessage.slice(0, 300);

  if (state.consecutiveFailures >= FAILURE_THRESHOLD) {
    state.openUntil = new Date(Date.now() + COOLDOWN_MS).toISOString();
  }

  await saveCircuitBreakerState(state);
}

/**
 * Records a successful automatic LeetCode call, resetting failure count.
 */
export async function recordCircuitBreakerSuccess(): Promise<void> {
  const state: CircuitBreakerState = {
    consecutiveFailures: 0,
    openUntil: null,
    lastFailureMessage: null,
  };
  await saveCircuitBreakerState(state);
}

async function loadCircuitBreakerState(): Promise<CircuitBreakerState> {
  const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

  if (isTest || !prisma.systemSetting?.findUnique) {
    return { ...inMemoryState };
  }

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: CIRCUIT_BREAKER_KEY },
    });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as CircuitBreakerState;
      return parsed;
    }
  } catch {
    // fallback to in-memory
  }

  return { ...inMemoryState };
}

async function saveCircuitBreakerState(state: CircuitBreakerState): Promise<void> {
  inMemoryState = { ...state };
  const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

  if (!isTest && prisma.systemSetting?.upsert) {
    try {
      await prisma.systemSetting.upsert({
        where: { key: CIRCUIT_BREAKER_KEY },
        update: { value: JSON.stringify(state) },
        create: {
          key: CIRCUIT_BREAKER_KEY,
          value: JSON.stringify(state),
        },
      });
    } catch {
      // ignore
    }
  }
}
