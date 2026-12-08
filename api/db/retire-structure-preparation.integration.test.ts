import { expect, test } from "bun:test";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Hono } from "hono";
import { HttpError } from "../modules/auth/errors";
import { FindingDecisionRepository } from "../modules/decisions/finding-decision-repository";
import { ArtifactStorage } from "../modules/scans/execution/lifecycle/artifact-storage";
import { ScanDeletionService } from "../modules/scans/execution/lifecycle/scan-deletion-service";
import { buildMarkdownReport } from "../modules/scans/reporting/report-builder";
import { ScanReportRepository } from "../modules/scans/reporting/report-repository";
import { ReportViewStateRepository } from "../modules/scans/reporting/report-view-state-repository";
import {
	ArtifactRepository,
	FindingRepository,
	ProjectRepository,
	ScanRepository,
} from "../modules/scans/repositories";
import {
	createDatabaseBackup,
	verifyDatabaseBackup,
} from "../operations/database-backup";
import { createScanReportsRoute } from "../routes/scan-reports.route";
import { createScansRoute } from "../routes/scans.route";
import {
	closeTestDbConnection,
	createWritableTestDbConnection,
} from "./testing/connection";
import { migrateTestDatabase } from "./testing/migrate";
import { getSqliteWriterClient } from "./writer/client";

const migration = "0041_retire_structure_preparation.sql";

for (const source of [
	{ version: "v1.0.0", lastMigration: "0028_finding_pagination_index.sql" },
	{
		version: "implementation baseline",
		lastMigration: "0040_scan_launch_attempts.sql",
	},
]) {
	test("upgrades and verifies scanner history from " +
		source.version, async () => {
		const root = await mkdtemp(
			path.join(os.tmpdir(), "vw-structure-retirement-"),
		);
		try {
			const original = path.join(root, "old.sqlite");
			const backup = path.join(root, "backup.sqlite");
			const restored = path.join(root, "restored.sqlite");
			const migrationsDirectory = path.resolve("drizzle");
			const oldMigrations = (await readdir(migrationsDirectory))
				.filter((name) => name.endsWith(".sql") && name <= source.lastMigration)
				.sort();
			expect(oldMigrations.at(-1)).toBe(source.lastMigration);
			const writer = getSqliteWriterClient(original);
			try {
				for (const name of oldMigrations) {
					await writer.applyMigration(
						name,
						await readFile(path.join(migrationsDirectory, name), "utf8"),
					);
				}
			} finally {
				await writer.close({ shutdownIfOwned: true });
			}
			const old = createWritableTestDbConnection(original);
			const oldArtifacts = path.join(root, "old-artifacts");
			try {
				old.sqlite.exec(
					"INSERT INTO users(id, email, password_hash, display_name) VALUES ('owner', 'fixture@example.invalid', 'fixture', 'Fixture');" +
						"INSERT INTO projects(id, owner_user_id, name, repo_path) VALUES ('p', 'owner', 'Fixture', '/fixture');" +
						"INSERT INTO scan_runs(id, project_id, profile, status, metadata) VALUES " +
						"('scan', 'p', 'baseline', 'completed', '{\"source\":\"static-intelligence-prepare\"}')," +
						"('active', 'p', 'baseline', 'running', '{}')," +
						"('ambiguous', 'p', 'static-intelligence-structure-v1', 'queued', '{}')," +
						"('structure-1', 'p', 'static-intelligence-structure-v1', 'queued', '{\"source\":\"static-intelligence-prepare\"}')," +
						"('structure-2', 'p', 'static-intelligence-structure-v1', 'running', '{\"source\":\"static-intelligence-prepare\"}')," +
						"('structure-3', 'p', 'static-intelligence-structure-v1', 'completed', '{\"source\":\"static-intelligence-prepare\"}');" +
						"INSERT INTO findings(id, scan_run_id, project_id, source_tool, rule_id, title, description, severity, fingerprint) " +
						"VALUES ('finding', 'scan', 'p', 'fixture', 'fixture-rule', 'Fixture finding', 'Fixture description', 'low', 'fixture-fingerprint');" +
						"INSERT INTO finding_reviews(id, finding_id, provider, model, status, confidence_adjustment) " +
						"VALUES ('review', 'finding', 'fixture', 'fixture-model', 'completed', 'unchanged');" +
						"INSERT INTO static_intelligence_prepare_jobs(id, project_id, canonical_project_path, source_fingerprint, status, stage, scan_run_id) " +
						"VALUES ('legacy-job', 'p', '/fixture', 'fixture-tree', 'requested', 'checking_freshness', 'scan');",
				);
				const storage = new ArtifactStorage(oldArtifacts);
				const insert = old.sqlite.prepare(
					"INSERT INTO scan_artifacts(id, scan_run_id, kind, format, path, sha256, size_bytes, metadata) VALUES (?, 'scan', ?, ?, ?, ?, ?, ?)",
				);
				for (const [id, kind, format, contents, meta] of [
					["raw", "raw_result", "text", "Original scanner evidence\n", "{}"],
					[
						"report",
						"report",
						"markdown",
						"# Original report with historical structure reference\n",
						'{"reportId":"saved"}',
					],
					["retired-code", "code_structure_snapshot", "json", "{}", "{}"],
					["retired-project", "project_structure_snapshot", "json", "{}", "{}"],
					["retired-export", "static_intelligence_export", "json", "{}", "{}"],
				]) {
					const artifact = await storage.saveTextArtifact(
						"scan",
						"evidence",
						contents,
						id,
					);
					insert.run(
						id,
						kind,
						format,
						artifact.path,
						artifact.sha256,
						artifact.sizeBytes,
						meta,
					);
				}
				old.sqlite.exec(
					"INSERT INTO scan_reports(id, scan_run_id, artifact_id, format, title, status) " +
						"VALUES ('saved', 'scan', 'report', 'markdown', 'Saved Report', 'completed')",
				);
			} finally {
				await closeTestDbConnection(old);
			}
			await createDatabaseBackup(original, backup);
			expect((await verifyDatabaseBackup(backup)).checksummedMigrations).toBe(
				oldMigrations.length,
			);
			const restoredArtifacts = path.join(root, "restored-artifacts");
			await cp(oldArtifacts, restoredArtifacts, { recursive: true });
			await cp(backup, restored);
			await migrateTestDatabase(restored);
			const verification = await verifyDatabaseBackup(restored);
			const migrationFiles = (await readdir(migrationsDirectory))
				.filter((name) => name.endsWith(".sql"))
				.sort();
			expect(migrationFiles).toContain(migration);
			expect(verification.checksummedMigrations).toBe(migrationFiles.length);

			const connection = createWritableTestDbConnection(restored);
			try {
				const { db, sqlite } = connection;
				const scanRepository = new ScanRepository(db);
				const projectRepository = new ProjectRepository(db);
				const artifactRepository = new ArtifactRepository(db);
				const findingRepository = new FindingRepository(db);
				const artifactStorage = new ArtifactStorage(restoredArtifacts);
				const scanReportRepository = new ScanReportRepository(db);
				expect(sqlite.query("PRAGMA foreign_key_check").all()).toEqual([]);
				for (const id of ["structure-1", "structure-2", "structure-3"]) {
					expect(await scanRepository.findById(id)).toBeNull();
					const archived = await scanRepository.findById(id, {
						includeRetiredStructure: true,
					});
					expect(archived?.status).toBe(
						id === "structure-3" ? "completed" : "cancelled",
					);
					expect(archived?.metadata?.source).toBe(
						"static-intelligence-prepare",
					);
				}
				expect((await scanRepository.findById("ambiguous"))?.status).toBe(
					"queued",
				);
				expect(() =>
					sqlite.run("DELETE FROM scan_runs WHERE id = 'active'"),
				).toThrow("scan_has_active_work");
				expect(() => sqlite.run("DELETE FROM projects WHERE id = 'p'")).toThrow(
					"project_has_active_work",
				);
				expect(
					(await artifactRepository.listArtifacts("scan"))
						.map((artifact) => artifact.id)
						.sort(),
				).toEqual([
					"raw",
					"report",
					"retired-code",
					"retired-export",
					"retired-project",
				]);

				const app = new Hono();
				app.use("*", async (c, next) => {
					c.set("authUser", {
						userId: "owner",
						email: "fixture@example.invalid",
						role: "member",
					});
					await next();
				});
				app.onError((error, c) => {
					if (error instanceof HttpError)
						return c.json(
							{ message: error.message },
							error.status as 403 | 404 | 409,
						);
					throw error;
				});
				const deps = {
					db,
					scanRepository,
					projectRepository,
					artifactRepository,
					artifactStorage,
					scanReportRepository,
				};
				const queuedCleanup: string[] = [];
				app.route(
					"/scans",
					createScansRoute({
						...deps,
						findingRepository,
						decisionRepository: new FindingDecisionRepository(db),
						scanDeletionService: new ScanDeletionService({
							db,
							scanRepository,
							projectRepository,
							cleanupRunner: {
								enqueue: (id) => {
									queuedCleanup.push(id);
								},
							},
						}),
					}),
				);
				app.route(
					"/scan-reports",
					createScanReportsRoute({
						...deps,
						reportViewStateRepository: new ReportViewStateRepository(db),
					}),
				);

				const list = await app.request("/scans?projectId=p");
				expect(list.status).toBe(200);
				expect(
					(await list.json()).scans
						.map((scan: { id: string }) => scan.id)
						.sort(),
				).toEqual(["active", "ambiguous", "scan"]);
				expect((await app.request("/scans/structure-1")).status).toBe(404);
				expect((await app.request("/scans/structure-1/summary")).status).toBe(
					404,
				);
				expect(
					(
						await app.request("/scans/structure-1/reports", {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: "{}",
						})
					).status,
				).toBe(404);
				expect((await app.request("/scans/scan/findings")).status).toBe(200);
				const artifacts = await app.request("/scans/scan/artifacts");
				expect(artifacts.status).toBe(200);
				expect(
					(await artifacts.json()).artifacts
						.map((artifact: { id: string }) => artifact.id)
						.sort(),
				).toEqual(["raw", "report"]);
				const normal = await app.request("/scans/scan/artifacts/raw/download");
				expect(normal.status).toBe(200);
				expect(await normal.text()).toBe("Original scanner evidence\n");
				for (const id of [
					"retired-code",
					"retired-export",
					"retired-project",
				]) {
					expect(
						(await app.request("/scans/scan/artifacts/" + id + "/download"))
							.status,
					).toBe(404);
				}
				const saved = await app.request("/scan-reports/saved/download");
				expect(saved.status).toBe(200);
				expect(await saved.text()).toBe(
					"# Original report with historical structure reference\n",
				);
				const regenerated = await buildMarkdownReport(db, "scan", {
					includeFalsePositives: true,
					includeDeferred: true,
					includeUndecided: true,
				});
				expect(regenerated).toContain("Fixture finding");
				expect(regenerated).toContain("Review ID: review");
				expect(regenerated).toContain("raw_result");
				expect(regenerated).not.toMatch(
					/code_structure_snapshot|project_structure_snapshot|static_intelligence_export/,
				);
				expect(
					(await app.request("/scans/active", { method: "DELETE" })).status,
				).toBe(409);
				expect(
					(await app.request("/scans/scan", { method: "DELETE" })).status,
				).toBe(200);
				expect(queuedCleanup).toEqual(["scan-run:scan"]);
				expect(
					sqlite
						.query(
							"SELECT scan_run_id FROM static_intelligence_prepare_jobs WHERE id = 'legacy-job'",
						)
						.get(),
				).toEqual({ scan_run_id: null });
			} finally {
				await closeTestDbConnection(connection);
			}
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	}, 30_000);
}
