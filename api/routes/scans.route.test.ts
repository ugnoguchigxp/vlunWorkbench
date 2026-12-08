import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../modules/auth/errors";
import { createScansRoute } from "./scans.route";

describe("Scans Route", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	const mockProjectRepo = {
		findById: vi.fn().mockImplementation(async (id: string) => {
			if (id === "p-1") {
				return { id: "p-1", name: "Project 1", ownerUserId: "user-123" };
			}
			return null;
		}),
	};

	const mockScanRepo = {
		findById: vi.fn().mockImplementation(async (id: string) => {
			if (id === "s-1") {
				return {
					id: "s-1",
					projectId: "p-1",
					profile: "baseline",
					status: "completed",
					startedAt: new Date("2026-08-28T00:00:00.000Z"),
					completedAt: new Date("2026-08-28T00:01:00.000Z"),
					createdAt: new Date("2026-08-28T00:00:00.000Z"),
				};
			}
			return null;
		}),
		listScanRunsByProject: vi.fn().mockResolvedValue([{ id: "s-1", status: "completed" }]),
		listScanEvents: vi.fn().mockResolvedValue([{ id: "e-1", eventType: "scan.started" }]),
	};

	const mockArtifactRepo = {
		listScannerArtifacts: vi.fn().mockResolvedValue([{ id: "a-1", kind: "raw_result" }]),
	};
	const mockArtifactStorage = {
		verifyArtifact: vi.fn().mockResolvedValue(true),
		readTextArtifact: vi.fn().mockResolvedValue('{"ok":true}'),
	};

	const mockFindingRepo = {
		listFindings: vi.fn().mockResolvedValue([{ id: "f-1", ruleId: "rule-1" }]),
		listFindingsPage: vi.fn().mockResolvedValue({
			items: [{ id: "f-1", ruleId: "rule-1" }],
			nextCursor: null,
		}),
	};

	const mockDecisionRepo = {
		findLatestDecisionForFinding: vi
			.fn()
			.mockResolvedValue({ id: "d-1", decision: "needs_fix" }),
		findLatestDecisionsForFindings: vi
			.fn()
			.mockResolvedValue(
				new Map([["f-1", { id: "d-1", decision: "needs_fix" }]]),
			),
	};
	const mockFindingReviewRepo = {
		findLatestReview: vi
			.fn()
			.mockResolvedValue({ id: "r-1", status: "completed" }),
		findLatestReviewsForFindings: vi
			.fn()
			.mockResolvedValue(
				new Map([["f-1", { id: "r-1", status: "completed" }]]),
			),
	};
	const mockScanReportRepo = {
		listReportsForScan: vi.fn().mockResolvedValue([]),
		findById: vi.fn().mockResolvedValue({
			id: "report-1",
			scanRunId: "s-1",
			format: "markdown",
			title: "Filtered Report",
			status: "queued",
			artifactId: null,
		}),
		createReport: vi.fn().mockResolvedValue({
			id: "report-1",
			scanRunId: "s-1",
			format: "markdown",
			title: "Filtered Report",
			status: "running",
			artifactId: null,
		}),
		updateReportStatus: vi.fn().mockResolvedValue({
			id: "report-1",
			status: "failed",
			artifactId: null,
		}),
	};
	const mockScanReviewRepo = {
		listReviews: vi.fn().mockResolvedValue([]),
		findById: vi.fn().mockResolvedValue({
			id: "scan-review-1",
			scanRunId: "s-1",
			status: "running",
		}),
	};
	const mockScanReviewRunner = {
		start: vi.fn().mockResolvedValue({
			reviewId: "scan-review-1",
			status: "running",
			completion: new Promise(() => {}),
		}),
	};
	const mockImprovementRequestRunner = {
		start: vi.fn().mockResolvedValue({
			reviewId: "scan-review-1",
			status: "running",
			completion: new Promise(() => {}),
		}),
	};
	const mockScanDiagnosticRepo = {
		listForScan: vi.fn().mockResolvedValue([
			{
				id: "diagnostic-1",
				scanRunId: "s-1",
				status: "completed",
				readiness: "ready",
			},
		]),
		findById: vi.fn().mockResolvedValue({
			id: "diagnostic-1",
			scanRunId: "s-1",
			status: "queued",
			readiness: null,
		}),
	};
	const mockScanDiagnosticRunner = {
		retry: vi.fn().mockResolvedValue({
			diagnosticRunId: "diagnostic-1",
			status: "queued",
			completion: new Promise(() => {}),
		}),
	};
	const mockAssessmentRepository = {
		listCoverageResults: vi.fn().mockResolvedValue([]),
	};
	const mockScanReportRunner = {
		start: vi.fn().mockResolvedValue({
			reportId: "report-1",
			status: "queued",
			completion: new Promise(() => {}),
		}),
	};
	const mockScanSupervisor = {
		cancel: vi.fn().mockResolvedValue({ cancelled: true }),
	};
	const mockScanDeletionService = {
		deleteOwnedScan: vi.fn().mockResolvedValue({
			deletedScanRunId: "s-1",
			deletedAt: new Date("2026-08-20T00:00:00.000Z"),
			artifactCleanup: "queued",
		}),
	};

	const app = new Hono();
	app.use("*", async (c, next) => {
		c.set("authUser", { userId: "user-123", email: "user@example.com", role: "member" });
		await next();
	});
	app.onError((err, c) => {
		if (err instanceof HttpError) {
			return c.json({ message: err.message }, err.status as any);
		}
		return c.json({ message: err.message }, 500);
	});
	app.route(
		"/",
		createScansRoute({
			scanRepository: mockScanRepo as any,
			projectRepository: mockProjectRepo as any,
			artifactRepository: mockArtifactRepo as any,
			findingRepository: mockFindingRepo as any,
			decisionRepository: mockDecisionRepo as any,
			findingReviewRepository: mockFindingReviewRepo as any,
			scanReportRepository: mockScanReportRepo as any,
			scanReviewRepository: mockScanReviewRepo as any,
			scanDiagnosticRepository: mockScanDiagnosticRepo as any,
			assessmentRepository: mockAssessmentRepository as any,
			scanReviewRunner: mockScanReviewRunner as any,
			improvementRequestRunner: mockImprovementRequestRunner as any,
			scanReportRunner: mockScanReportRunner as any,
			scanDiagnosticRunner: mockScanDiagnosticRunner as any,
			artifactStorage: mockArtifactStorage as any,
			db: {} as any,
			scanSupervisor: mockScanSupervisor as any,
			scanDeletionService: mockScanDeletionService,
		}),
	);

	it("GET /?projectId=p-1 returns scans list", async () => {
		const res = await app.request("/?projectId=p-1");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.scans.length).toBe(1);
	});

	it("GET /:scanRunId returns scan details", async () => {
		const res = await app.request("/s-1");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.scan.id).toBe("s-1");
	});

	it("DELETE /:scanRunId delegates deletion with the authenticated owner", async () => {
		mockScanDeletionService.deleteOwnedScan.mockClear();
		const res = await app.request("/s-1", { method: "DELETE" });

		expect(res.status).toBe(200);
		expect(mockScanDeletionService.deleteOwnedScan).toHaveBeenCalledWith({
			scanRunId: "s-1",
			userId: "user-123",
		});
		expect(await res.json()).toMatchObject({
			deletedScanRunId: "s-1",
			artifactCleanup: "queued",
		});
	});

	it("GET /:scanRunId/events returns events list", async () => {
		const res = await app.request("/s-1/events");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.events.length).toBe(1);
	});

	it("POST /:scanRunId/cancel delegates only after ownership succeeds", async () => {
		const res = await app.request("/s-1/cancel", { method: "POST" });
		expect(res.status).toBe(200);
		expect(mockScanSupervisor.cancel).toHaveBeenCalledWith("s-1");
	});

	it("GET /:scanRunId/artifacts returns artifacts list", async () => {
		const res = await app.request("/s-1/artifacts");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.artifacts.length).toBe(1);
	});

	it("downloads through storageKey rather than the legacy display path", async () => {
		mockArtifactRepo.listScannerArtifacts.mockResolvedValueOnce([
			{
				id: "a-download",
				kind: "raw_result",
				format: "json",
				path: "legacy/result.json",
				storageKey: "s-1/owners/tool-run/t-1/raw/result.json",
				sha256: "a".repeat(64),
				sizeBytes: 11,
			},
		]);
		mockArtifactStorage.verifyArtifact.mockClear();
		mockArtifactStorage.readTextArtifact.mockClear();
		const res = await app.request("/s-1/artifacts/a-download/download");
		expect(res.status).toBe(200);
		expect(mockArtifactStorage.verifyArtifact).toHaveBeenCalledWith(
			"s-1/owners/tool-run/t-1/raw/result.json",
			expect.anything(),
			expect.anything(),
		);
		expect(mockArtifactStorage.readTextArtifact).toHaveBeenCalledWith(
			"s-1/owners/tool-run/t-1/raw/result.json",
		);
	});

	it("GET /:scanRunId/findings returns findings list", async () => {
		const res = await app.request("/s-1/findings");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.findings.length).toBe(1);
		expect(body.findings[0].latestDecision).toMatchObject({ id: "d-1" });
		expect(body.findings[0].latestReview).toMatchObject({ id: "r-1" });
		expect(mockFindingRepo.listFindingsPage).toHaveBeenCalledWith("s-1", {
			limit: 100,
		});
		expect(mockDecisionRepo.findLatestDecisionsForFindings).toHaveBeenCalledWith([
			"f-1",
		]);
		expect(mockFindingReviewRepo.findLatestReviewsForFindings).toHaveBeenCalledWith([
			"f-1",
		]);
	});

	it("downloads every stored finding as one TOML-like text attachment", async () => {
		mockFindingRepo.listFindingsPage.mockClear();
		mockFindingRepo.listFindingsPage
			.mockResolvedValueOnce({
				items: [
					{
						id: "f-1",
						sourceTool: "Semgrep",
						ruleId: "rule-1",
						title: "First finding",
						description: "Scanner output one",
						severity: "high",
						confidence: "static",
						status: "open",
						primaryLocation: { path: "src/one.ts", startLine: 10 },
						fingerprint: "fingerprint-1",
						metadata: { scanner: "semgrep" },
						createdAt: new Date("2026-08-28T00:00:05.000Z"),
						updatedAt: new Date("2026-08-28T00:00:05.000Z"),
					},
				],
				nextCursor: "f-1",
			})
			.mockResolvedValueOnce({
				items: [
					{
						id: "f-2",
						sourceTool: "Trivy",
						ruleId: "CVE-2026-0001",
						title: "Second finding",
						description: "Scanner output two",
						severity: "critical",
						confidence: "static",
						status: "open",
						primaryLocation: null,
						fingerprint: "fingerprint-2",
						metadata: {},
						createdAt: new Date("2026-08-28T00:00:06.000Z"),
						updatedAt: new Date("2026-08-28T00:00:06.000Z"),
					},
				],
				nextCursor: null,
			});

		const res = await app.request("/s-1/findings/download");
		const text = await res.text();

		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
		expect(res.headers.get("content-disposition")).toBe(
			'attachment; filename="scan-results-s-1.txt"',
		);
		expect(text).toContain("finding_count = 2");
		expect(text.match(/\[\[findings\]\]/g)).toHaveLength(2);
		expect(text).toContain('source_tool = "Semgrep"');
		expect(text).toContain('source_tool = "Trivy"');
		expect(text).not.toContain("latestDecision");
		expect(text).not.toContain("latestReview");
		expect(mockFindingRepo.listFindingsPage).toHaveBeenNthCalledWith(1, "s-1", {
			limit: 100,
		});
		expect(mockFindingRepo.listFindingsPage).toHaveBeenNthCalledWith(2, "s-1", {
			limit: 100,
			cursor: "f-1",
		});
	});

	it("checks scan ownership before exporting findings", async () => {
		mockFindingRepo.listFindingsPage.mockClear();
		const res = await app.request("/missing/findings/download");

		expect(res.status).toBe(404);
		expect(mockFindingRepo.listFindingsPage).not.toHaveBeenCalled();
	});

	it("GET /:scanRunId/findings rejects an invalid pagination cursor", async () => {
		mockFindingRepo.listFindingsPage.mockRejectedValueOnce(
			new Error("FINDING_CURSOR_INVALID"),
		);
		const res = await app.request("/s-1/findings?cursor=missing");
		expect(res.status).toBe(400);
		expect(await res.json()).toMatchObject({
			message: "Invalid finding cursor",
		});
	});

	it("GET /:scanRunId/summary returns scan summary", async () => {
		// Mock the module function
		const summaryModule = await import("../modules/scans/summary-builder");
		vi.spyOn(summaryModule, "buildScanRunSummary").mockResolvedValue({
			scanRunId: "s-1",
			profileId: "baseline",
			profileOutcome: "completed",
			tools: [],
			totals: { findingCount: 0, artifactCount: 0, reviewedFindingCount: 0, decidedFindingCount: 0 }
		});

		const res = await app.request("/s-1/summary");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.summary.scanRunId).toBe("s-1");
	});

	it("GET /:scanRunId/groups returns grouped findings", async () => {
		// Mock the module function
		const groupingModule = await import("../modules/scans/findings/grouping-builder");
		vi.spyOn(groupingModule, "buildGroupedFindings").mockResolvedValue({
			groups: []
		});

		const res = await app.request("/s-1/groups");
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.groups).toHaveLength(0);
	});

	it("rejects malformed review JSON before starting a review", async () => {
		mockScanReviewRunner.start.mockClear();
		const response = await app.request("/s-1/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
		expect(response.status).toBe(400);
		expect(mockScanReviewRunner.start).not.toHaveBeenCalled();
	});

	it("POST /:scanRunId/reviews returns 202 without waiting for LLM completion", async () => {
		mockScanReviewRunner.start.mockClear();
		const res = await app.request("/s-1/reviews", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ findingFilter: "all" }),
		});

		expect(res.status).toBe(202);
		expect(mockScanReviewRunner.start).toHaveBeenCalledWith(
			"s-1",
			expect.objectContaining({
				task: "scan_review",
				createdByUserId: "user-123",
				findingFilter: "all",
			}),
		);
		expect(await res.json()).toMatchObject({
			review: { id: "scan-review-1", status: "running" },
			result: {
				ok: true,
				reviewId: "scan-review-1",
				status: "running",
			},
		});
	});

	it("POST /:scanRunId/improvement-requests starts an all-finding instruction job", async () => {
		mockImprovementRequestRunner.start.mockClear();
		const res = await app.request("/s-1/improvement-requests", {
			method: "POST",
		});

		expect(res.status).toBe(202);
		expect(mockImprovementRequestRunner.start).toHaveBeenCalledWith("s-1", {
			createdByUserId: "user-123",
		});
		expect(await res.json()).toMatchObject({
			review: { id: "scan-review-1", status: "running" },
			result: {
				ok: true,
				reviewId: "scan-review-1",
				status: "running",
			},
		});
	});

	it("GET /:scanRunId/diagnostics returns automated pipeline state", async () => {
		const res = await app.request("/s-1/diagnostics");

		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			diagnostics: [{ id: "diagnostic-1", readiness: "ready" }],
		});
	});

	it("POST /:scanRunId/diagnostics/retry schedules the failed stage", async () => {
		mockScanDiagnosticRunner.retry.mockClear();
		const res = await app.request("/s-1/diagnostics/retry", {
			method: "POST",
		});

		expect(res.status).toBe(202);
		expect(mockScanDiagnosticRunner.retry).toHaveBeenCalledWith("s-1");
		expect(await res.json()).toMatchObject({
			diagnostic: { id: "diagnostic-1", status: "queued" },
		});
	});

	it("POST /:scanRunId/reports normalizes report generation to the full set", async () => {
		mockScanReportRunner.start.mockClear();

		const res = await app.request("/s-1/reports", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				format: "markdown",
				title: "Filtered Report",
				includeFalsePositives: false,
				includeDeferred: false,
				includeUndecided: false,
				summaryMode: "deterministic",
			}),
		});

		expect(res.status).toBe(202);
		expect(mockScanReportRunner.start).toHaveBeenCalledWith({
			scanRunId: "s-1",
			title: "Filtered Report",
			summaryMode: "deterministic",
			generatedByUserId: "user-123",
		});
		expect(await res.json()).toMatchObject({
			report: { id: "report-1", status: "queued" },
		});
	});
});
