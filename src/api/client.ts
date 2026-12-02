import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type HealthResponse = components['schemas']['HealthResponse'];
export type DependencyHealth = components['schemas']['DependencyHealth'];
export type ServiceStatus = components['schemas']['ServiceStatus'];
export type StorageHealth = components['schemas']['StorageHealth'];

export function getApiBaseUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return (envUrl && envUrl.trim().length > 0 ? envUrl : 'http://127.0.0.1:8080').replace(/\/+$/, '');
}

export function createVeinryClient(baseUrl = getApiBaseUrl()) {
  return createClient<paths>({ baseUrl });
}

export const apiClient = createVeinryClient();

export async function fetchSystemHealth(client = apiClient): Promise<HealthResponse> {
  const result = await client.GET('/api/v1/health');
  if (result.data) {
    return result.data;
  }
  const status = (result.response as Response).status;
  const reason = result.error ? JSON.stringify(result.error) : `HTTP ${status}`;
  throw new Error(`Failed to fetch core health: ${reason}`);
}
