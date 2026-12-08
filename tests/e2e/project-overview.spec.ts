import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "./test";

async function signIn(page: Page, url: string) {
	await page.goto(url);
	await page.getByLabel("Email").fill("admin-e2e@example.com");
	await page.getByLabel("Password").fill("E2eAdminPassword!42");
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
}

test("projects use registered paths and scan history and preserve direct links after sign-in", async ({
	page,
}) => {
	const retiredRequests: string[] = [];
	page.on("request", (request) => {
		const pathname = new URL(request.url()).pathname;
		if (
			pathname.startsWith("/api/") &&
			(/\/api\/(chat|search|agentic-search|sources)\b/.test(pathname) ||
				pathname.includes("/intelligence"))
		) {
			retiredRequests.push(pathname);
		}
	});
	await signIn(page, "/");
	await expect(page).toHaveURL(/\/scans$/);

	const navigation = page.getByRole("navigation", { name: "Primary" });
	await expect(
		navigation.getByRole("link", { name: /^(Chat|Knowledge|Search)$/ }),
	).toHaveCount(0);
	await navigation.getByRole("link", { name: "Projects" }).click();

	const fixture = path.resolve(".tmp/e2e/projects/fixture-project-overview");
	await page.getByRole("button", { name: "Register", exact: true }).click();
	await page.getByLabel("Repository Path").fill(fixture);
	const registered = page.waitForResponse(
		(response) =>
			response.request().method() === "POST" &&
			new URL(response.url()).pathname === "/api/projects",
	);
	await page
		.locator("form.project-register-grid")
		.getByRole("button", { name: "Register", exact: true })
		.click();
	const registration = await registered;
	expect(registration.status()).toBe(201);
	const { project } = (await registration.json()) as {
		project: { id: string; name: string };
	};

	await expect(
		page.getByRole("heading", { name: project.name, exact: true }),
	).toBeVisible();
	await expect(page.getByText("スキャン履歴はありません。")).toBeVisible();
	await expect(
		page.getByText("スキャン対象として利用可能", { exact: true }),
	).toBeVisible();

	const projectsUrl = new URL(page.url()).pathname;
	await page.route(`**/api/scans?projectId=${project.id}`, (route) =>
		route.fulfill({
			status: 503,
			json: { message: "Fixture history unavailable" },
		}),
	);
	await page.reload();
	await expect(page.getByRole("alert")).toHaveText(
		"プロジェクト情報を読み込めませんでした。",
	);
	await page.unroute(`**/api/scans?projectId=${project.id}`);
	await page.getByRole("button", { name: "再読込" }).click();
	await expect(page.getByText("スキャン履歴はありません。")).toBeVisible();

	await page.getByRole("button", { name: "Logout" }).click();
	await expect(page.getByLabel("Email")).toBeVisible();
	await signIn(page, `${projectsUrl}/intelligence`);
	await expect(page).toHaveURL(new RegExp(`${projectsUrl}$`));
	await expect(
		page.getByRole("heading", { name: project.name, exact: true }),
	).toBeVisible();
	const accessibility = await new AxeBuilder({ page })
		.withTags(["wcag2a", "wcag2aa"])
		.analyze();
	expect(
		accessibility.violations.filter(
			(item) => item.impact === "serious" || item.impact === "critical",
		),
	).toEqual([]);

	await page.getByRole("link", { name: "Scansを開く" }).click();
	await expect(page).toHaveURL(new RegExp(`/scans\\?projectId=${project.id}$`));
	const profile = page.getByLabel("スキャンプロファイル", { exact: true });
	await expect(profile).toHaveValue("source-assurance");
	await page
		.getByRole("combobox", { name: "Scan target", exact: true })
		.selectOption("working_tree");
	await expect(profile).toHaveValue("change-gate");
	await page
		.getByRole("combobox", { name: "Scan target", exact: true })
		.selectOption("full");
	await expect(profile).toHaveValue("source-assurance");
	await expect(
		page.getByRole("button", { name: "スキャンを開始", exact: true }),
	).toBeEnabled();

	const secondRegistration = await page.request.post("/api/projects", {
		data: { repoPath: fixture + "-other", defaultBranch: "main" },
	});
	expect(secondRegistration.status()).toBe(201);
	const { project: other } = (await secondRegistration.json()) as {
		project: { name: string };
	};
	const pending = Promise.withResolvers<void>();
	await page.route("**/api/projects/" + project.id, async (route) => {
		const response = await route.fetch();
		await pending.promise;
		await route.fulfill({ response });
	});
	try {
		await navigation.getByRole("link", { name: "Projects" }).click();
		await page
			.getByRole("link", { name: project.name + "を開く", exact: true })
			.click();
		await expect(page.getByRole("status")).toHaveText(
			"プロジェクト情報を読み込んでいます…",
		);
		await navigation.getByRole("link", { name: "Projects" }).click();
		await page
			.getByRole("link", { name: other.name + "を開く", exact: true })
			.click();
		await expect(
			page.getByRole("heading", { name: other.name, exact: true }),
		).toBeVisible();
	} finally {
		pending.resolve();
		await page.unrouteAll({ behavior: "wait" });
	}
	await expect(
		page.getByRole("heading", { name: other.name, exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("heading", { name: project.name, exact: true }),
	).toHaveCount(0);
	expect(retiredRequests).toEqual([]);
});

test("retired authenticated routes return 404 and the browser redirects to Scans", async ({
	page,
}) => {
	await signIn(page, "/chat");
	for (const link of ["/chat", "/knowledge", "/search"]) {
		await page.goto(link);
		await expect(page).toHaveURL(/\/scans$/);
	}
	for (const url of [
		"/api/projects/intelligence-summaries",
		"/api/projects/retired-identifier/intelligence",
		"/api/scans/retired-identifier/intelligence/export",
		"/api/sources/health",
		"/api/chat/conversations",
		"/api/artifacts/retired-identifier",
		"/api/settings/system-context",
	]) {
		const response = await page.request.get(url);
		expect(response.status(), url).toBe(404);
	}
	for (const url of ["/api/search", "/api/agentic-search"]) {
		const response = await page.request.post(url, {
			data: { query: "fixture" },
		});
		expect(response.status(), url).toBe(404);
	}
});
