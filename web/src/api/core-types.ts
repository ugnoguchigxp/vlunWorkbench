export type LlmProviderKind =
	| "azure"
	| "openai"
	| "openai-compatible"
	| "bedrock"
	| "local"
	| "codex";

export type LlmTask =
	| "finding_review"
	| "scan_review"
	| "evidence_context"
	| "agentic_search"
	| "report_summary";

export type LlmThinkingDepth = "" | "low" | "medium" | "high" | "very_high";

export type LlmProviderEndpoint = {
	id: string;
	name: string;
	kind: LlmProviderKind;
	enabled: boolean;
	apiKey: string;
	baseUrl: string;
	endpoint: string;
	apiVersion: string;
	region: string;
	models: string[];
	modelDisplayNames: Record<string, string>;
	defaultModelCapability?: Record<string, unknown>;
	modelCapabilities: Record<string, Record<string, unknown>>;
};

export type LlmModelTarget = {
	providerEndpointId: string;
	model: string;
	thinkingDepth?: LlmThinkingDepth;
};

export type LlmTaskRoute = {
	task: LlmTask;
	primaryTarget?: LlmModelTarget | null;
	fallbackTargets: LlmModelTarget[];
	policy: {
		allowCodex?: boolean;
		fallbackMode?: "disabled" | "explicit";
	};
};

export type LlmSettingsResponse = {
	providerEndpoints: LlmProviderEndpoint[];
	taskRoutes: LlmTaskRoute[];
	updatedAt: string | null;
};

export type RuntimeSettingsResponse = {
	scanExecutionMode: "host" | "docker";
	allowHostScannerExecution: boolean;
	scanDockerImage: string;
	dockerMemory: string;
	dockerCpus: number;
	dockerPidsLimit: number;
	scannerStdoutLimitBytes: number;
	scannerStderrLimitBytes: number;
	webProcessConcurrency: number;
	webScanQueueLimit: number;
	webScanStepTimeoutMaxSec: number;
	webScanWallClockTimeoutSec: number;
	codexSdkTimeoutMs: number;
	runtimeIsolation: {
		qualificationVersion: 1 | 2;
		namespaceOwnerImage: string;
		nodeImage: string;
		materializerImage: string;
		registryProxyImage: string;
		probeImage: string;
		httpExecutorImage: string;
		dockerDaemonIdentityHash: string;
		qualificationHash: string;
		postgresImage: string;
		mysqlImage: string;
		nucleiImage: string;
		zapImage: string;
		schemathesisImage: string;
	};
	runtimeIsolationConfigured: boolean;
	runtimeIsolationMissingFields: string[];
	dastAuthEncryptionKey: string;
	dastAuthEncryptionKeyConfigured: boolean;
	dastAuthEncryptionKeySource: "environment" | "settings" | "none";
	updatedAt: string | null;
};

export type RuntimeSettingsUpdate = Omit<
	RuntimeSettingsResponse,
	| "updatedAt"
	| "dastAuthEncryptionKeyConfigured"
	| "dastAuthEncryptionKeySource"
	| "runtimeIsolationConfigured"
	| "runtimeIsolationMissingFields"
>;

export type LlmProviderHealthResult = {
	ok: boolean;
	reachable: boolean;
	status: string;
	url: string | null;
	message: string;
	durationMs: number;
	checkedAt: string;
};

export type CodexStatusResponse = {
	authenticated: boolean;
	authSource: "environment" | "settings" | "codex-auth-json" | "none";
	codexHome: string;
	modelSource: "settings" | "cache" | "fallback" | "none";
	detectedModels: string[];
	executableAdapterAvailable: boolean;
	adapterDiagnostics?: Record<string, unknown>;
};

export type AuthUser = {
	id: string;
	email: string;
	displayName: string;
	role: "admin" | "member";
};

export type AdminUser = AuthUser & {
	isActive: boolean;
	lastLoginAt: string | null;
	createdAt: string;
	updatedAt: string;
};
