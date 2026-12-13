/**
 * Quantaly Hardware-Aware Hybrid AI Router (v3.0)
 * Detects client hardware (WebGPU, RAM, CPU cores) and performs Tier-0 0ms client-side
 * toxicity screening before escalating to Tier-2 Cloud LLM routes.
 */

export type AiExecutionTier = 'tier0-deterministic' | 'tier1-webgpu-local' | 'tier2-cloud-api';

export interface DeviceAiProfile {
  tier: AiExecutionTier;
  hasWebGpu: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number;
  label: string;
}

const CLIENT_TOXICITY_REGEX =
  /\b(bullismo|insulto|offensivo|idiota|stupido|cretino|scemo|ammazza|muori|deficiente|coglione|vaffanculo)\b/i;

export async function detectDeviceAiCapability(): Promise<DeviceAiProfile> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      tier: 'tier2-cloud-api',
      hasWebGpu: false,
      deviceMemoryGb: null,
      hardwareConcurrency: 4,
      label: 'Cloud Serverless (SSR)',
    };
  }

  const nav = navigator as Navigator & {
    gpu?: { requestAdapter?: () => Promise<unknown | null> };
    deviceMemory?: number;
  };

  const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const hardwareConcurrency = navigator.hardwareConcurrency || 4;
  let hasWebGpu = false;

  if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
    try {
      const adapter = await nav.gpu.requestAdapter();
      hasWebGpu = Boolean(adapter);
    } catch {
      hasWebGpu = false;
    }
  }

  // Only route to local WebGPU LLM when GPU + sufficient memory (>= 6 GB) are available
  if (hasWebGpu && (deviceMemoryGb === null || deviceMemoryGb >= 6)) {
    return {
      tier: 'tier1-webgpu-local',
      hasWebGpu: true,
      deviceMemoryGb,
      hardwareConcurrency,
      label: 'Ibrido WebGPU On-Device + Cloud',
    };
  }

  return {
    tier: 'tier2-cloud-api',
    hasWebGpu,
    deviceMemoryGb,
    hardwareConcurrency,
    label: 'Tier-0 Locale + Cloud Serverless',
  };
}

/**
 * 0ms client-side Tier-0 moderation pre-check.
 * Avoids hitting cloud LLM APIs when an obvious classroom policy violation is detected locally.
 */
export function precheckToxicityLocal(text: string): {
  flagged: boolean;
  reason: string;
} {
  if (CLIENT_TOXICITY_REGEX.test(text)) {
    return {
      flagged: true,
      reason: 'Linguaggio non conforme al regolamento scolastico rilevato localmente (0ms).',
    };
  }
  return { flagged: false, reason: '' };
}
