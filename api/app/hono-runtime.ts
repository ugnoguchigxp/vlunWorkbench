import type { DbConnection } from "../db";
import { createDbConnection } from "../db";
import { AuthService } from "../modules/auth/auth.service";
import { BusinessLogicRunner } from "../modules/business-logic/business-logic-runner";
import { ActiveAssessmentRunner } from "../modules/dast/active-assessment-runner";
import { DastAuthContextCrypto } from "../modules/dast/auth-context-crypto";
import { DastAuthContextRepository } from "../modules/dast/auth-context-repository";
import { DastArtifactStorage } from "../modules/dast/dast-artifact-storage";
import { DynamicArtifactStorage } from "../modules/dynamic/dynamic-artifact-storage";
import { DynamicBundleLeaseJanitor } from "../modules/dynamic/dynamic-bundle-lease-janitor";
import { IntegrationClientService } from "../modules/integrationClients/integration-client.service";
import { NightworkersWorkspaceTargetGrantRepository } from "../modules/integrations/nightworkers/nightworkers-workspace-target-grant.repository";
import { NightworkersWorkspaceTargetGrantJanitor } from "../modules/integrations/nightworkers/nightworkers-workspace-target-grant-janitor";
import { LlmSettingsRepository } from "../modules/llm-settings/llm-settings.repository";
import { WebProcessCapacity } from "../modules/processes/web-process-capacity";
import { ScanReportRunner } from "../modules/reports/scan-report-runner";
import { ReproductionArtifactStorage } from "../modules/reproductions/reproduction-artifact-storage";
import { RuntimeBundleLeaseJanitor } from "../modules/runtime-isolation/runtime-bundle-lease-janitor";
import {
	loadRuntimeIsolationProviderFactory,
	runtimeIsolationSettingsFromAppEnv,
} from "../modules/runtime-isolation/runtime-isolation-runtime-config";
import { ArtifactStorage } from "../modules/scans/execution/lifecycle/artifact-storage";
import { ProjectArtifactCleanupRunner } from "../modules/scans/execution/lifecycle/project-artifact-cleanup-runner";
import { ProjectDeletionCleanupRepository } from "../modules/scans/execution/lifecycle/project-deletion-cleanup-repository";
import { ScanResourceLeaseRepository } from "../modules/scans/execution/lifecycle/scan-resource-lease-repository";
import { ScanProcessSupervisor } from "../modules/scans/execution/scan-process-supervisor";
import { finalizeWebScanAfterDiagnostic } from "../modules/scans/execution/web-scan-post-processing";
import { ScanDiagnosticRunner } from "../modules/scans/handoff/scan-diagnostic-runner";
import { ScanImprovementRequestRunner } from "../modules/scans/handoff/scan-improvement-request-runner";
import { ScanReviewRepository } from "../modules/scans/handoff/scan-review-repository";
import { ScanReviewRunner } from "../modules/scans/handoff/scan-review-runner";
import { ScanReportRepository } from "../modules/scans/reporting/report-repository";
import {
	ArtifactRepository,
	ScanRepository,
} from "../modules/scans/repositories";
import { SettingsRepository } from "../modules/settings/settings.repository";
import { LlmRouter } from "../providers/llmRouter";
import { type AppEnv, readAppEnv } from "./env";

export type AppRuntime = {
	env: AppEnv;
	dbConnection: DbConnection;
	authService: AuthService;
	settingsRepository: SettingsRepository;
	llmSettingsRepository: LlmSettingsRepository;
	llmRouter: LlmRouter;
	scanSupervisor: ScanProcessSupervisor;
	webProcessCapacity: WebProcessCapacity;
	scanReportRunner: ScanReportRunner;
	scanDiagnosticRunner: ScanDiagnosticRunner;
	scanImprovementRequestRunner: ScanImprovementRequestRunner;
	activeAssessmentRunner: ActiveAssessmentRunner;
	businessLogicRunner: BusinessLogicRunner;
	integrationClientService: IntegrationClientService;
	projectArtifactCleanupRunner: ProjectArtifactCleanupRunner;
	workspaceTargetGrantJanitor: Pick<
		NightworkersWorkspaceTargetGrantJanitor,
		"stop"
	>;
	runtimeBundleLeaseJanitor: Pick<RuntimeBundleLeaseJanitor, "stop"> &
		Partial<Pick<RuntimeBundleLeaseJanitor, "start">>;
	dynamicBundleLeaseJanitor: Pick<DynamicBundleLeaseJanitor, "stop"> &
		Partial<Pick<DynamicBundleLeaseJanitor, "start">>;
};

declare global {
	var __honoStandardRuntime__: Promise<unknown> | undefined;
}

export function isRuntimeShape(value: unknown): value is AppRuntime {
	if (!value || typeof value !== "object") return false;
	const obj = value as Record<string, unknown>;
	const projectArtifactCleanupRunner = obj.projectArtifactCleanupRunner as
		| Record<string, unknown>
		| undefined;
	return (
		Boolean(obj.env) &&
		Boolean(obj.dbConnection) &&
		Boolean(obj.authService) &&
		Boolean(obj.settingsRepository) &&
		Boolean(obj.llmSettingsRepository) &&
		Boolean(obj.llmRouter) &&
		Boolean(obj.scanSupervisor) &&
		Boolean(obj.webProcessCapacity) &&
		Boolean(obj.scanReportRunner) &&
		Boolean(obj.scanDiagnosticRunner) &&
		Boolean(obj.scanImprovementRequestRunner) &&
		Boolean(obj.activeAssessmentRunner) &&
		Boolean(obj.businessLogicRunner) &&
		Boolean(obj.integrationClientService) &&
		typeof projectArtifactCleanupRunner?.enqueue === "function" &&
		typeof projectArtifactCleanupRunner?.recover === "function" &&
		typeof (
			obj.workspaceTargetGrantJanitor as Record<string, unknown> | undefined
		)?.stop === "function" &&
		typeof (
			obj.runtimeBundleLeaseJanitor as Record<string, unknown> | undefined
		)?.stop === "function" &&
		typeof (
			obj.dynamicBundleLeaseJanitor as Record<string, unknown> | undefined
		)?.stop === "function"
	);
}

async function createRuntime(): Promise<AppRuntime> {
	const startupEnv = readAppEnv();
	const dbConnection = createDbConnection(startupEnv.databaseUrl);
	const settingsRepository = new SettingsRepository(dbConnection.db);
	const env = await settingsRepository.resolveAppEnv(startupEnv);
	const authService = new AuthService(dbConnection.db, env);
	const llmSettingsRepository = new LlmSettingsRepository(dbConnection.db, env);
	const llmRouter = new LlmRouter(llmSettingsRepository, env);
	const scanRepository = new ScanRepository(dbConnection.db);
	const scanReportRepository = new ScanReportRepository(dbConnection.db);
	const scanReportRunner = new ScanReportRunner(dbConnection.db, {
		reportRepository: scanReportRepository,
		artifactRepository: new ArtifactRepository(dbConnection.db),
		artifactStorage: new ArtifactStorage(),
		llmRouter,
		concurrency: env.nightworkersReportRunnerConcurrency,
		maxReportBytes: env.nightworkersIntegrationMaxReportBytes,
	});
	await scanReportRunner.recover();
	const scanReviewRepository = new ScanReviewRepository(dbConnection.db);
	const scanReviewRunner = new ScanReviewRunner(dbConnection.db, {
		llmRouter,
		reviewRepository: scanReviewRepository,
	});
	const scanImprovementRequestRunner = new ScanImprovementRequestRunner(
		dbConnection.db,
		{
			llmRouter,
			reviewRepository: scanReviewRepository,
		},
	);
	const scanDiagnosticRunner = new ScanDiagnosticRunner(dbConnection.db, {
		scanRepository,
		reviewRepository: scanReviewRepository,
		reportRepository: scanReportRepository,
		reviewRunner: scanReviewRunner,
		reportRunner: scanReportRunner,
		onCompletedDiagnostic: async (scanRunId, diagnostic) => {
			await finalizeWebScanAfterDiagnostic({
				db: dbConnection.db,
				scanRunId,
				scanRepository,
				diagnostic,
			});
		},
	});
	const dastAuthContextRepository = new DastAuthContextRepository(
		dbConnection.db,
		() => {
			if (!env.dastAuthEncryptionKey) {
				throw new Error(
					"DAST auth encryption key is not configured in the environment or runtime settings.",
				);
			}
			return new DastAuthContextCrypto(
				env.dastAuthEncryptionKey,
				env.dastAuthPreviousEncryptionKeys,
			);
		},
	);
	const activeAssessmentRunner = new ActiveAssessmentRunner(dbConnection.db, {
		authContextRepository: dastAuthContextRepository,
		zapActiveEnabled: env.zapActiveEnabled,
		artifactStorage: new ArtifactStorage(),
	});
	const businessLogicRunner = new BusinessLogicRunner(dbConnection.db, {
		authContextRepository: dastAuthContextRepository,
	});
	const webProcessCapacity = new WebProcessCapacity(() => ({
		concurrency: env.webProcessConcurrency,
		queueLimit: env.webScanQueueLimit,
	}));
	const scanSupervisor = new ScanProcessSupervisor(scanRepository, {
		processCapacity: webProcessCapacity,
		wallClockTimeoutSec: () => env.webScanWallClockTimeoutSec,
		onCompletedScan: async (scanRunId) => {
			await scanDiagnosticRunner.run(scanRunId);
		},
	});
	const projectArtifactCleanupRunner = new ProjectArtifactCleanupRunner(
		new ProjectDeletionCleanupRepository(dbConnection.db),
		{
			scanStorage: new ArtifactStorage(),
			dastStorage: new DastArtifactStorage(),
			dynamicStorage: new DynamicArtifactStorage(),
			reproductionStorage: new ReproductionArtifactStorage(),
		},
	);
	await scanSupervisor.recoverStaleWebScans();
	await scanImprovementRequestRunner.recover();
	await scanDiagnosticRunner.recover();
	await activeAssessmentRunner.recover();
	await businessLogicRunner.recover();
	await projectArtifactCleanupRunner.recover();
	const integrationClientService = new IntegrationClientService(
		dbConnection.db,
	);
	const workspaceTargetGrantJanitor =
		new NightworkersWorkspaceTargetGrantJanitor(
			new NightworkersWorkspaceTargetGrantRepository(dbConnection.db),
		);
	await workspaceTargetGrantJanitor.start();
	const runtimeBundleLeaseJanitor = new RuntimeBundleLeaseJanitor(
		new ScanResourceLeaseRepository(dbConnection.db),
	);
	const runtimeIsolationProviderFactory = loadRuntimeIsolationProviderFactory({
		db: dbConnection.db,
		settings: runtimeIsolationSettingsFromAppEnv(env),
	});
	if (runtimeIsolationProviderFactory) {
		await runtimeBundleLeaseJanitor.start();
	}
	const dynamicBundleLeaseJanitor = new DynamicBundleLeaseJanitor(
		new ScanResourceLeaseRepository(dbConnection.db),
	);
	if (runtimeIsolationProviderFactory) {
		await dynamicBundleLeaseJanitor.start();
	}

	return {
		env,
		dbConnection,
		authService,
		settingsRepository,
		llmSettingsRepository,
		llmRouter,
		scanSupervisor,
		webProcessCapacity,
		scanReportRunner,
		scanDiagnosticRunner,
		scanImprovementRequestRunner,
		activeAssessmentRunner,
		businessLogicRunner,
		integrationClientService,
		projectArtifactCleanupRunner,
		workspaceTargetGrantJanitor,
		runtimeBundleLeaseJanitor,
		dynamicBundleLeaseJanitor,
	};
}

export async function getAppRuntime(): Promise<AppRuntime> {
	if (!globalThis.__honoStandardRuntime__) {
		globalThis.__honoStandardRuntime__ = createRuntime().catch((error) => {
			globalThis.__honoStandardRuntime__ = undefined;
			throw error;
		});
	}
	let runtimeValue = await globalThis.__honoStandardRuntime__;
	if (!isRuntimeShape(runtimeValue)) {
		globalThis.__honoStandardRuntime__ = createRuntime().catch((error) => {
			globalThis.__honoStandardRuntime__ = undefined;
			throw error;
		});
		runtimeValue = await globalThis.__honoStandardRuntime__;
	}
	if (!isRuntimeShape(runtimeValue)) {
		throw new Error("App runtime bootstrap failed: invalid runtime shape.");
	}
	return runtimeValue;
}
