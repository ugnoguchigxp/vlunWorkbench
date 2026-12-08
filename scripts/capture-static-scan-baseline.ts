import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ScanTarget } from "../shared/schemas/scan-target.schema";
import { scanProfileExitCode } from "../api/cli/scan-profile-exit-code";
import { users } from "../api/db/schema";
import {
	closeTestDbConnection,
	createMigratedMemoryDbFixture,
} from "../api/db/testing/connection";
import { buildScanCoverageReadModel } from "../api/modules/scans/coverage/scan-coverage-read-model";
import { runProfileScan } from "../api/modules/scans/execution/profile-orchestrator";
import { readStoredScanPreflight } from "../api/modules/scans/execution/scan-preflight";
import { buildMarkdownReport } from "../api/modules/scans/reporting/report-builder";
import {
	FindingRepository,
	ProjectRepository,
	ScanRepository,
} from "../api/modules/scans/repositories";
import { writeScannerFixtureManifest } from "../api/testing/scanner-fixture-manifest";

const root = path.resolve(import.meta.dir, "..");
const gitBinary = Bun.which("git");
const gitleaksBinary = Bun.which("gitleaks");
assert(gitBinary && gitleaksBinary, "git and Gitleaks are required");
const gitleaksVersion = Bun.spawnSync([gitleaksBinary, "version"])
	.stdout.toString()
	.trim()
	.replace(/^gitleaks version\s+/, "");

const rules = `title = "Synthetic scanner baseline"
[[rules]]
id = "vwb-synthetic-baseline"
description = "Synthetic test marker"
regex = "vwb-marker-[A-Z]{12}"
`;
const marker = "vwb-marker-BASELINETEST\n";
const clean = "Scanner regression fixture\n";
const osvOutput = '{"results":[]}';
const trivyOutput = '{"SchemaVersion":2,"Results":[]}';

const scenarios = [
	{ id: "full-clean", target: "full", outcome: "completed", count: 0 },
	{ id: "full-finding", target: "full", outcome: "completed", count: 1 },
	{
		id: "diff-finding",
		target: "working_tree",
		outcome: "completed",
		count: 1,
	},
	{ id: "required-tool-missing", target: "full", outcome: "blocked", count: 0 },
	{
		id: "optional-tool-failed",
		target: "working_tree",
		outcome: "completed_with_warnings",
		count: 1,
	},
] as const;

function hash(value: string | Uint8Array): string {
	return createHash("sha256").update(value).digest("hex");
}

function git(directory: string, args: string[]): string {
	assert(gitBinary);
	const result = Bun.spawnSync(
		[
			gitBinary,
			"-c",
			"core.hooksPath=/dev/null",
			"-c",
			"core.autocrlf=false",
			"-C",
			directory,
			...args,
		],
		{
			env: {
				...process.env,
				GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
				GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
			},
		},
	);
	assert.equal(result.exitCode, 0, result.stderr.toString());
	return result.stdout.toString().trim();
}

async function installFixtureTool(
	bin: string,
	name: string,
	version: string,
	outputFlag: string,
	output: string,
	fail = false,
) {
	const source = `#!${process.execPath}
const args = process.argv.slice(2);
if (args.includes("--version")) {
	console.log(${JSON.stringify(version)});
	process.exit(0);
}
if (${fail}) process.exit(2);
const index = args.indexOf(${JSON.stringify(outputFlag)});
if (index < 0 || !args[index + 1]) process.exit(2);
await Bun.write(args[index + 1], ${JSON.stringify(output)});
`;
	await fs.writeFile(path.join(bin, name), source, { mode: 0o755 });
}

async function sample(scratch: string, scenario: (typeof scenarios)[number]) {
	assert(gitBinary && gitleaksBinary);
	const directory = path.join(scratch, scenario.id);
	const repoPath = path.join(directory, "fixture");
	const bin = path.join(directory, "bin");
	await fs.mkdir(repoPath, { recursive: true });
	await fs.mkdir(bin);
	await fs.symlink(gitBinary, path.join(bin, "git"));
	if (scenario.id !== "required-tool-missing") {
		await fs.symlink(gitleaksBinary, path.join(bin, "gitleaks"));
	}
	await installFixtureTool(
		bin,
		"osv-scanner",
		"osv-scanner version: 2.4.0",
		"--output-file",
		osvOutput,
	);
	await installFixtureTool(
		bin,
		"trivy",
		"Version: 0.72.0",
		"--output",
		trivyOutput,
		scenario.id === "optional-tool-failed",
	);

	const committed = scenario.id === "full-finding" ? marker : clean;
	await fs.writeFile(path.join(repoPath, ".gitleaks.toml"), rules);
	await fs.writeFile(path.join(repoPath, "input.txt"), committed);
	git(repoPath, [
		"init",
		"-q",
		"--initial-branch=main",
		"--template=",
		"--object-format=sha1",
	]);
	git(repoPath, ["add", "--", ".gitleaks.toml", "input.txt"]);
	git(repoPath, [
		"-c",
		"user.name=Fixture",
		"-c",
		"user.email=fixture@example.invalid",
		"commit",
		"--no-gpg-sign",
		"-qm",
		"Baseline fixture",
	]);
	const revision = git(repoPath, ["rev-parse", "HEAD"]);
	const target: ScanTarget =
		scenario.target === "full"
			? { kind: "full" }
			: { kind: "working_tree", base: "HEAD", includeUntracked: true };
	if (target.kind === "working_tree") {
		await fs.writeFile(path.join(repoPath, "input.txt"), marker);
	}
	const inputHash = hash(await fs.readFile(path.join(repoPath, "input.txt")));
	const diff = git(repoPath, ["diff", "--name-only", "HEAD"]);
	const previousPath = process.env.PATH;
	const previousArtifactRoot = process.env.SCAN_ARTIFACT_ROOT;
	const previousManifest = process.env.VULN_WORKBENCH_SCANNER_DATA_MANIFEST;
	const manifest = await writeScannerFixtureManifest(directory, {
		gitleaks: gitleaksVersion,
		osv: "2.4.0",
		trivy: "0.72.0",
	});
	const connection = await createMigratedMemoryDbFixture(
		path.join(root, "drizzle"),
	);
	try {
		process.env.PATH = bin;
		process.env.SCAN_ARTIFACT_ROOT = path.join(directory, "artifacts");
		process.env.VULN_WORKBENCH_SCANNER_DATA_MANIFEST = manifest;
		const [owner] = await connection.db
			.insert(users)
			.values({
				email: "scanner-baseline@example.invalid",
				passwordHash: "fixture-only",
				displayName: "Scanner baseline",
				role: "member",
				isActive: true,
			})
			.returning();
		const project = await new ProjectRepository(connection.db).createProject({
			ownerUserId: owner.id,
			name: "Static scan fixture",
			repoPath,
		});
		const result = await runProfileScan({
			db: connection.db,
			projectId: project.id,
			repoPath,
			profileId: target.kind === "full" ? "baseline" : "diff-source-baseline",
			target,
			execution: { runner: "host" },
			preflightMode: "enforced",
			continueOnToolFailure: true,
		});
		const recordedRun = await new ScanRepository(connection.db).findById(
			result.scanRunId,
		);
		assert(recordedRun);
		const preflight = readStoredScanPreflight(recordedRun.metadata);
		assert(preflight);
		const findings = await new FindingRepository(connection.db).listFindings(
			result.scanRunId,
		);
		const tools = result.toolResults.map((tool) => ({
			id: tool.toolId,
			status: tool.status,
			reason: tool.reasonCode ?? null,
			findings: tool.findingCount,
		}));
		const blockers = preflight.checks
			.filter((check) => check.status === "blocked")
			.map(({ id, reasonCode }) => ({ id, reasonCode }));
		assert.equal(
			result.profileOutcome,
			scenario.outcome,
			JSON.stringify({ scenario: scenario.id, tools, blockers }),
		);
		assert.equal(findings.length, scenario.count, scenario.id);
		const report = await buildMarkdownReport(connection.db, result.scanRunId, {
			includeFalsePositives: true,
			includeDeferred: true,
			includeUndecided: true,
		});
		assert(
			!report.includes(marker.trim()),
			"Report must redact the test marker",
		);
		const coverage = buildScanCoverageReadModel({
			scanMetadata: recordedRun.metadata,
			controls: [],
		});
		const baseHeadings = (report.match(/^#{2,3} .+$/gm) ?? []).filter(
			(heading) => !/^### Finding [0-9a-f-]{36}$/iu.test(heading),
		);
		return {
			id: scenario.id,
			target: {
				kind: target.kind,
				revision,
				inputSha256: inputHash,
				changed: diff ? diff.split("\n") : [],
			},
			profile: result.profileId,
			preflight: { status: preflight.status, blockers },
			status: result.status,
			outcome: result.profileOutcome,
			cliExitCode: scanProfileExitCode({ ...result, executionSurface: "cli" }),
			tools,
			coverage: coverage.normalizedStepResults.map(
				({
					stepId,
					applicability,
					execution,
					coverageEffect,
					reasonCodes,
				}) => ({
					stepId,
					applicability,
					execution,
					coverageEffect,
					reasonCodes,
				}),
			),
			findings: findings.map(
				({ fingerprint, primaryLocation, ruleId, severity }) => ({
					fingerprint,
					ruleId,
					severity,
					location: primaryLocation,
				}),
			),
			report: {
				headingsSha256: hash(baseHeadings.join("\n")),
				hasCoverage: baseHeadings.includes("## Coverage and Limitations"),
				hasToolSummary: baseHeadings.includes("## ツール実行サマリ"),
			},
		};
	} finally {
		await closeTestDbConnection(connection);
		if (previousPath === undefined) delete process.env.PATH;
		else process.env.PATH = previousPath;
		if (previousArtifactRoot === undefined)
			delete process.env.SCAN_ARTIFACT_ROOT;
		else process.env.SCAN_ARTIFACT_ROOT = previousArtifactRoot;
		if (previousManifest === undefined)
			delete process.env.VULN_WORKBENCH_SCANNER_DATA_MANIFEST;
		else process.env.VULN_WORKBENCH_SCANNER_DATA_MANIFEST = previousManifest;
	}
}

const scratch = await fs.mkdtemp(
	path.join(os.tmpdir(), "vwb-static-baseline-"),
);
try {
	const samples = [];
	for (const scenario of scenarios)
		samples.push(await sample(scratch, scenario));
	const result = {
		schemaVersion: 1,
		scope:
			"Local static scanner orchestration with disposable Git and in-memory SQLite fixtures",
		scanners: {
			gitleaks: {
				version: gitleaksVersion,
				rulesSha256: hash(rules),
			},
			osv: { fixtureOutputSha256: hash(osvOutput), databaseUsed: false },
			trivy: { fixtureOutputSha256: hash(trivyOutput), databaseUsed: false },
		},
		environment: {
			platform: process.platform,
			architecture: process.arch,
			bun: Bun.version,
		},
		application: {
			baseCommit: git(root, ["rev-parse", "HEAD"]),
			worktreeModified: Boolean(git(root, ["status", "--porcelain"])),
		},
		lockfileSha256: hash(await fs.readFile(path.join(root, "bun.lock"))),
		samples,
	};
	process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} finally {
	await fs.rm(scratch, { recursive: true, force: true });
}
