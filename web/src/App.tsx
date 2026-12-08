import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
	type AuthUser,
	fetchMe,
	login,
	logout,
	UNAUTHORIZED_EVENT_NAME,
} from "./api";
import { AppHeader } from "./app-header";
import { LoginDomainSection } from "./domains/auth/login-domain";
const ProjectsDomainSection = lazy(() =>
	import("./domains/projects/projects-domain").then((module) => ({
		default: module.ProjectsDomainSection,
	})),
);
const ScansDomainSection = lazy(() =>
	import("./domains/scans/scans-domain").then((module) => ({
		default: module.ScansDomainSection,
	})),
);

const SettingsPanel = lazy(() =>
	import("./settings-panel").then((module) => ({
		default: module.SettingsPanel,
	})),
);
const AdminUserManagementPanel = lazy(() =>
	import("./admin-user-management").then((module) => ({
		default: module.AdminUserManagementPanel,
	})),
);

export type AppViewId = "scans" | "projects" | "settings" | "admin";

type AppProps = {
	view: AppViewId;
};

type AppHealth = {
	status: string;
	service: string;
};

const isUnauthorizedError = (error: unknown): boolean =>
	error instanceof Error &&
	(error.message === "Unauthorized" || error.message.includes("401"));

export function App({ view }: AppProps) {
	const navigate = useNavigate();
	const [busy, setBusy] = useState(false);
	const [errorText, setErrorText] = useState<string | null>(null);
	const [authUser, setAuthUser] = useState<AuthUser | null>(null);
	const [authLoading, setAuthLoading] = useState(true);

	const [appHealth, setAppHealth] = useState<AppHealth | null>(null);
	const [settingsDirty, setSettingsDirty] = useState(false);

	useEffect(() => {
		void (async () => {
			try {
				setErrorText(null);
				const me = await fetchMe();
				setAuthUser(me);
			} catch (error) {
				if (!isUnauthorizedError(error)) {
					setErrorText(
						error instanceof Error ? error.message : "Failed to load app.",
					);
				}
			} finally {
				setAuthLoading(false);
			}
		})();
	}, []);

	useEffect(() => {
		if (view !== "settings" || !authUser) return;
		const controller = new AbortController();
		void fetch("/api/health", { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) return;
				const health = (await response.json()) as AppHealth;
				if (!controller.signal.aborted) setAppHealth(health);
			})
			.catch(() => {
				if (!controller.signal.aborted) setAppHealth(null);
			});
		return () => controller.abort();
	}, [authUser, view]);

	useEffect(() => {
		if (view === "admin" && authUser?.role !== "admin") {
			void navigate({ to: "/settings", replace: true });
		}
	}, [authUser?.role, navigate, view]);

	useEffect(() => {
		const onUnauthorized = () => {
			setAuthUser(null);
			setErrorText("Session expired. Please login again.");
		};
		window.addEventListener(UNAUTHORIZED_EVENT_NAME, onUnauthorized);
		return () => {
			window.removeEventListener(UNAUTHORIZED_EVENT_NAME, onUnauthorized);
		};
	}, []);

	const withBusy = useCallback(
		async (task: () => Promise<void>): Promise<boolean> => {
			setBusy(true);
			setErrorText(null);
			try {
				await task();
				return true;
			} catch (error) {
				if (isUnauthorizedError(error)) {
					setAuthUser(null);
					setErrorText("Session expired. Please login again.");
				} else {
					setErrorText(
						error instanceof Error ? error.message : "Operation failed.",
					);
				}
				return false;
			} finally {
				setBusy(false);
			}
		},
		[],
	);

	const handleLogin = async ({
		email,
		password,
	}: {
		email: string;
		password: string;
	}): Promise<boolean> => {
		if (!email || !password) return false;
		return await withBusy(async () => {
			const response = await login({ email, password });
			setAuthUser(response.user);
		});
	};

	const handleLogout = async () => {
		if (
			settingsDirty &&
			!window.confirm("未保存の変更があります。ログアウトしますか？")
		)
			return;
		await withBusy(async () => {
			await logout();
			setAuthUser(null);
			setSettingsDirty(false);
			await navigate({ to: "/scans", search: {} });
		});
	};

	return (
		<div className="app-root">
			<AppHeader
				active={view}
				authUser={authUser}
				busy={busy}
				onLogout={() => void handleLogout()}
			/>

			{errorText ? <div className="status error">{errorText}</div> : null}

			{authLoading ? (
				<main className="layout columns-1">
					<section className="panel">
						<div className="tree-info">Loading session...</div>
					</section>
				</main>
			) : null}

			<LoginDomainSection
				active={!authLoading && !authUser}
				busy={busy}
				onLogin={handleLogin}
			/>

			{authUser ? (
				<Suspense
					fallback={
						<main className="layout columns-1">
							<section className="panel">Loading view...</section>
						</main>
					}
				>
					{view === "projects" ? (
						<ProjectsDomainSection
							active
							busy={busy}
							runWithBusy={withBusy}
							setErrorText={setErrorText}
						/>
					) : null}
					{view === "scans" ? (
						<ScansDomainSection
							active
							busy={busy}
							runWithBusy={withBusy}
							setErrorText={setErrorText}
						/>
					) : null}
					{view === "settings" ? (
						<SettingsPanel
							isAdmin={authUser.role === "admin"}
							appHealth={appHealth}
							onDirtyChange={setSettingsDirty}
						/>
					) : null}
					{authUser.role === "admin" && view === "admin" ? (
						<AdminUserManagementPanel
							busy={busy}
							runWithBusy={withBusy}
							setErrorText={setErrorText}
						/>
					) : null}
				</Suspense>
			) : null}
		</div>
	);
}
