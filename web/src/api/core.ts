import { requestJson, requestVoid } from "./core-request";
import type {
	AdminUser,
	AuthUser,
	CodexStatusResponse,
	LlmProviderHealthResult,
	LlmSettingsResponse,
	RuntimeSettingsResponse,
	RuntimeSettingsUpdate,
} from "./core-types";
import {
	normalizeRuntimeSettingsResponse,
	type RuntimeSettingsResponseInput,
} from "./runtime-settings";

export type { ApiErrorBody } from "./core-request";
export {
	ApiRequestError,
	isApiRequestError,
	requestJson,
	requestText,
	requestVoid,
	UNAUTHORIZED_EVENT_NAME,
} from "./core-request";
export type * from "./core-types";
export {
	normalizeRuntimeSettingsResponse,
	RUNTIME_ISOLATION_REQUIRED_SETTING_KEYS,
} from "./runtime-settings";

export async function fetchRuntimeSettings(): Promise<RuntimeSettingsResponse> {
	const settings = await requestJson<RuntimeSettingsResponseInput>(
		"/api/settings/runtime",
	);
	return normalizeRuntimeSettingsResponse(settings);
}

export async function updateRuntimeSettings(
	settings: RuntimeSettingsUpdate,
): Promise<RuntimeSettingsResponse> {
	const updated = await requestJson<RuntimeSettingsResponseInput>(
		"/api/settings/runtime",
		{
			method: "PUT",
			body: settings,
		},
	);
	return normalizeRuntimeSettingsResponse(updated);
}

export async function generateDastAuthEncryptionKey(
	settings: RuntimeSettingsUpdate,
): Promise<RuntimeSettingsResponse> {
	const updated = await requestJson<RuntimeSettingsResponseInput>(
		"/api/settings/runtime/dast-auth-key/generate",
		{
			method: "POST",
			body: settings,
		},
	);
	return normalizeRuntimeSettingsResponse(updated);
}

export async function autoConfigureRuntimeIsolation(): Promise<RuntimeSettingsResponse> {
	const updated = await requestJson<RuntimeSettingsResponseInput>(
		"/api/settings/runtime/isolation/auto-configure",
		{ method: "POST" },
	);
	return normalizeRuntimeSettingsResponse(updated);
}

export async function fetchLlmSettings(): Promise<LlmSettingsResponse> {
	return requestJson("/api/settings/llm");
}

export async function updateLlmSettings(
	settings: Pick<LlmSettingsResponse, "providerEndpoints" | "taskRoutes">,
): Promise<LlmSettingsResponse> {
	return requestJson("/api/settings/llm", {
		method: "PUT",
		body: settings,
	});
}

export async function checkLlmProviderHealth(
	providerEndpointId: string,
): Promise<LlmProviderHealthResult> {
	return requestJson(
		`/api/settings/llm/provider-endpoints/${encodeURIComponent(providerEndpointId)}/health`,
		{ method: "POST" },
	);
}

export async function fetchCodexStatus(): Promise<CodexStatusResponse> {
	return requestJson("/api/settings/llm/codex/status");
}

export async function login(params: {
	email: string;
	password: string;
}): Promise<{ user: AuthUser }> {
	return requestJson("/api/auth/login", {
		method: "POST",
		body: params,
	});
}

export async function logout(): Promise<void> {
	await requestVoid("/api/auth/logout", {
		method: "POST",
	});
}

export async function fetchMe(): Promise<AuthUser> {
	const response = await requestJson<{ user: AuthUser }>("/api/auth/me");
	return response.user;
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
	const response = await requestJson<{ items: AdminUser[] }>(
		"/api/admin/users",
	);
	return response.items;
}

export async function createAdminUser(params: {
	email: string;
	displayName: string;
	role: "admin" | "member";
	initialPassword: string;
}): Promise<AdminUser> {
	const response = await requestJson<{ user: AdminUser }>("/api/admin/users", {
		method: "POST",
		body: params,
	});
	return response.user;
}

export async function updateAdminUser(
	userId: string,
	params: { displayName?: string; role?: "admin" | "member" },
): Promise<AdminUser> {
	const response = await requestJson<{ user: AdminUser }>(
		`/api/admin/users/${userId}`,
		{
			method: "PATCH",
			body: params,
		},
	);
	return response.user;
}

export async function disableAdminUser(userId: string): Promise<AdminUser> {
	const response = await requestJson<{ user: AdminUser }>(
		`/api/admin/users/${userId}/disable`,
		{
			method: "POST",
		},
	);
	return response.user;
}

export async function enableAdminUser(userId: string): Promise<AdminUser> {
	const response = await requestJson<{ user: AdminUser }>(
		`/api/admin/users/${userId}/enable`,
		{
			method: "POST",
		},
	);
	return response.user;
}

export async function resetAdminUserPassword(
	userId: string,
	newPassword: string,
): Promise<void> {
	await requestVoid(`/api/admin/users/${userId}/reset-password`, {
		method: "POST",
		body: { newPassword },
	});
}
