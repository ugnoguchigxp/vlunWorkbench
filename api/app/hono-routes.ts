import type { Hono } from "hono";
import { requireAdmin, requireAuth } from "../middleware/auth";
import {
	loadRuntimeIsolationProviderFactory,
	runtimeIsolationSettingsFromAppEnv,
} from "../modules/runtime-isolation/runtime-isolation-runtime-config";
import { createAdminUsersRoute } from "../routes/admin-users.route";
import { createAuthRoute } from "../routes/auth.route";
import { createHealthRoute } from "../routes/health.route";
import { createSettingsRoute } from "../routes/settings.route";

import type { AppRuntime } from "./hono-runtime";

type RuntimeIsolationJanitorRuntime = {
	dbConnection: Pick<AppRuntime["dbConnection"], "db">;
	runtimeBundleLeaseJanitor: Pick<
		AppRuntime["runtimeBundleLeaseJanitor"],
		"start"
	>;
	dynamicBundleLeaseJanitor: Pick<
		AppRuntime["dynamicBundleLeaseJanitor"],
		"start"
	>;
};

export async function startRuntimeIsolationJanitorsIfConfigured(
	runtime: RuntimeIsolationJanitorRuntime,
	env: AppRuntime["env"],
): Promise<void> {
	const providerFactory = loadRuntimeIsolationProviderFactory({
		db: runtime.dbConnection.db,
		settings: runtimeIsolationSettingsFromAppEnv(env),
	});
	if (!providerFactory) return;
	await runtime.runtimeBundleLeaseJanitor.start?.();
	await runtime.dynamicBundleLeaseJanitor.start?.();
}

export function registerApplicationRoutes(
	app: Hono,
	runtime: AppRuntime,
): void {
	app.route(
		"/api/health",
		createHealthRoute({
			env: runtime.env,
			dbConnection: runtime.dbConnection,
		}),
	);
	app.use(
		"/api/auth/me",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.route(
		"/api/auth",
		createAuthRoute({
			authService: runtime.authService,
			env: runtime.env,
		}),
	);
	app.use(
		"/api/settings/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/settings",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/projects/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/projects",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/scan-profiles/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/scan-profiles",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/scans/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/scans",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/scan-reports/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/scan-reports",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/findings/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/findings",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/reproduction-runs/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/reproduction-runs",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/dynamic-runs/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/dynamic-runs",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/dast-runs/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/dast-runs",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/diagnostic-reports/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/diagnostic-reports",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/finding-reviews/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/finding-reviews",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/finding-decisions/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/finding-decisions",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use(
		"/api/admin/*",
		requireAuth({
			env: runtime.env,
			authService: runtime.authService,
		}),
	);
	app.use("/api/admin/*", requireAdmin());
	app.route(
		"/api/admin",
		createAdminUsersRoute({
			authService: runtime.authService,
		}),
	);
	app.route(
		"/api/settings",
		createSettingsRoute({
			settingsRepository: runtime.settingsRepository,
			llmSettingsRepository: runtime.llmSettingsRepository,
			runtimeEnv: runtime.env,
			onRuntimeSettingsUpdated: async (env) =>
				await startRuntimeIsolationJanitorsIfConfigured(runtime, env),
		}),
	);
}
