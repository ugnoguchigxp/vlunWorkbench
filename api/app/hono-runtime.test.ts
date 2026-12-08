import { describe, expect, it } from "vitest";
import { isRuntimeShape } from "./hono-runtime";

function createRuntimeShape(projectArtifactCleanupRunner: unknown) {
	return {
		env: {},
		dbConnection: {},
		authService: {},
		settingsRepository: {},
		llmSettingsRepository: {},
		llmRouter: {},
		scanSupervisor: {},
		webProcessCapacity: {},
		scanReportRunner: {},
		scanDiagnosticRunner: {},
		scanImprovementRequestRunner: {},
		activeAssessmentRunner: {},
		businessLogicRunner: {},
		integrationClientService: {},
		projectArtifactCleanupRunner,
		workspaceTargetGrantJanitor: { stop() {} },
		runtimeBundleLeaseJanitor: { stop() {} },
		dynamicBundleLeaseJanitor: { stop() {} },
	};
}

describe("isRuntimeShape", () => {
	it("accepts the stable queued cleanup contract without removeManifest", () => {
		expect(isRuntimeShape(createRuntimeShape({ recover() {}, enqueue() {} }))).toBe(
			true,
		);
	});

	it("rejects a cached runtime that cannot enqueue cleanup work", () => {
		expect(
			isRuntimeShape(
				createRuntimeShape({
					recover() {},
				}),
			),
		).toBe(false);
	});
});
