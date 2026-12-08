import {
	type ScanPreflightCheck,
	type ScanPreflightResult,
	scanPreflightAnyResultSchema,
} from "../../../../shared/schemas/scan-preflight.schema";

export function readScanPreflightDisplay(
	metadata: Record<string, unknown> | null | undefined,
) {
	const parsed = scanPreflightAnyResultSchema.safeParse(
		metadata?.scanPreflight,
	);
	return parsed.success ? parsed.data : null;
}

type PreflightReasonDisplay = {
	heading: string;
	cause: string;
	nextAction: string;
};

const reasonDisplays: Record<string, PreflightReasonDisplay> = {
	runtime_isolation_provider_unavailable: {
		heading: "隔離実行環境が未設定のため、スキャンを開始できませんでした",
		cause: "安全な隔離実行環境が設定されていません。",
		nextAction:
			"管理者が隔離実行用の固定イメージと検証情報を設定してから、もう一度実行してください。",
	},
	runtime_dependency_lock_unsupported: {
		heading: "依存関係を安全に再現できないため、スキャンを開始できませんでした",
		cause: "実行対象の依存関係ロックファイルを安全に再現できません。",
		nextAction:
			"npm の package-lock.json、またはBunのテキスト形式 bun.lock で依存関係を固定してから再実行してください。",
	},
	runtime_database_provider_unqualified: {
		heading:
			"データベースを安全に隔離できないため、スキャンを開始できませんでした",
		cause: "このプロジェクトのデータベースを隔離して起動できません。",
		nextAction:
			"対応済みのデータベース構成へ変更するか、管理者に隔離環境の追加を依頼してください。",
	},
	runtime_database_recipe_required: {
		heading:
			"データベース構成を特定できないため、スキャンを開始できませんでした",
		cause: "隔離環境で使用するデータベース構成を一意に特定できません。",
		nextAction:
			".vuln-workbench/runtime-target.v1.json に対応するデータベース構成を指定してから、もう一度実行してください。",
	},
	runtime_database_mode_ambiguous: {
		heading:
			"データベース構成を特定できないため、スキャンを開始できませんでした",
		cause: "複数のデータベース設定が見つかり、安全な起動方法を決定できません。",
		nextAction:
			".vuln-workbench/runtime-target.v1.json で使用するデータベースを一つに指定してから、もう一度実行してください。",
	},
	runtime_recipe_invalid: {
		heading: "起動設定が無効なため、スキャンを開始できませんでした",
		cause:
			"隔離環境で使用する .vuln-workbench/runtime-target.v1.json の内容が無効です。",
		nextAction:
			".vuln-workbench/runtime-target.v1.json の形式と起動設定を確認してから、もう一度実行してください。",
	},
	runtime_target_start_unavailable: {
		heading: "起動方法を特定できないため、スキャンを開始できませんでした",
		cause: "診断対象を隔離環境で起動する方法を特定できません。",
		nextAction:
			"対象ルートの package.json に dast、dev、start、serve、preview のいずれかのスクリプトを設定してから、もう一度実行してください。",
	},
	runtime_dependency_adapter_unqualified: {
		heading: "隔離実行方式が未対応のため、スキャンを開始できませんでした",
		cause:
			"この診断の隔離実行は、現在ルートの package.json と npm またはBunの固定ロックファイルを使用するプロジェクトに対応しています。",
		nextAction:
			"Maven、Gradle、Python、WAR配備型の場合は package.json を追加せず、現時点では「ソースセキュリティ保証」を選択してください。実行時診断が必要な場合は、固定実行イメージ、検証済みの依存解決、外部接続しない診断用DBを備えた隔離アダプターの追加が必要です。",
	},
	runtime_image_missing: {
		heading:
			"隔離実行用イメージが不足しているため、スキャンを開始できませんでした",
		cause: "隔離実行に必要な固定コンテナイメージが不足しています。",
		nextAction:
			"管理者が必要なイメージを登録してから、もう一度実行してください。",
	},
	runtime_network_namespace_unavailable: {
		heading: "ネットワークを隔離できないため、スキャンを開始できませんでした",
		cause: "診断対象とスキャナーを専用ネットワークに隔離できません。",
		nextAction:
			"管理者が隔離実行環境の適格性を再確認してから、もう一度実行してください。",
	},
	runtime_cleanup_unavailable: {
		heading: "安全に後片付けできないため、スキャンを開始できませんでした",
		cause: "隔離環境を確実に削除できることを確認できません。",
		nextAction:
			"管理者が隔離実行環境のクリーンアップ機能を確認してから、もう一度実行してください。",
	},
	source_worktree_dirty: {
		heading: "検査対象を固定できないため、スキャンを開始できませんでした",
		cause: "コミットされていない変更があるため、検査対象を固定できません。",
		nextAction: "変更をコミットまたは退避してから、もう一度実行してください。",
	},
	source_revision_unavailable: {
		heading:
			"ソースリビジョンを特定できないため、スキャンを開始できませんでした",
		cause: "検査対象のソースリビジョンを特定できません。",
		nextAction:
			"Git リポジトリと現在のブランチを確認してから、もう一度実行してください。",
	},
	scanner_binary_unavailable: {
		heading: "必要なスキャナーが見つかりません",
		cause: "実行に必要なスキャナーを利用できません。",
		nextAction: "スキャナーの実行方式とインストール状況を確認してください。",
	},
	scanner_data_missing: {
		heading: "脆弱性データがないため、スキャンを開始できませんでした",
		cause: "スキャナーが使用する脆弱性データが見つかりません。",
		nextAction:
			"スキャナーデータを準備または更新してから、もう一度実行してください。",
	},
	scanner_data_stale: {
		heading: "脆弱性データが古いため、スキャンを開始できませんでした",
		cause: "スキャナーが使用する脆弱性データが古くなっています。",
		nextAction: "スキャナーデータを更新してから、もう一度実行してください。",
	},
	docker_daemon_unavailable: {
		heading: "Docker を利用できないため、スキャンを開始できませんでした",
		cause: "Docker を利用できません。",
		nextAction:
			"Docker を起動し、接続できることを確認してから再実行してください。",
	},
	docker_image_unavailable: {
		heading:
			"必要なコンテナイメージが未準備のため、スキャンを開始できませんでした",
		cause: "この診断に必要な固定コンテナイメージが Docker に見つかりません。",
		nextAction:
			"技術情報で対象イメージを確認し、その固定イメージを準備してから再実行してください。",
	},
	project_code_execution_consent_required: {
		heading: "実行の同意がないため、スキャンを開始できませんでした",
		cause: "診断対象を起動するための同意が確認できません。",
		nextAction: "実行内容を確認し、同意を有効にしてから再実行してください。",
	},
};

const actionDisplays: Partial<
	Record<NonNullable<ScanPreflightCheck["action"]>, string>
> = {
	configure_scanner_adapter: "必要なスキャナーの設定を確認してください。",
	build_toolbox_image:
		"スキャナー用コンテナイメージを準備してから再実行してください。",
	prepare_scanner_database:
		"スキャナーデータを準備または更新してから再実行してください。",
	start_docker_daemon:
		"Docker を起動し、接続できることを確認してから再実行してください。",
	pull_pinned_image:
		"指定された固定コンテナイメージを取得してから再実行してください。",
	grant_project_code_consent:
		"実行内容を確認し、同意を有効にしてから再実行してください。",
	commit_or_clean_worktree:
		"変更をコミットまたは退避してから再実行してください。",
	configure_project_sandbox:
		"管理者が安全な隔離実行環境を設定してから再実行してください。",
};

const targetCompatibilityReasons = new Set([
	"runtime_dependency_adapter_unqualified",
	"runtime_dependency_lock_unsupported",
	"runtime_database_provider_unqualified",
	"runtime_database_recipe_required",
	"runtime_database_mode_ambiguous",
	"runtime_recipe_invalid",
	"runtime_target_start_unavailable",
]);

export function describeScanPreflightReason(
	reasonCode: string | null | undefined,
	action?: ScanPreflightCheck["action"],
): PreflightReasonDisplay {
	if (reasonCode && reasonDisplays[reasonCode]) {
		const display = reasonDisplays[reasonCode];
		const actionDisplay = action ? actionDisplays[action] : null;
		return (reasonCode === "docker_image_unavailable" ||
			reasonCode === "scanner_binary_unavailable") &&
			actionDisplay
			? { ...display, nextAction: actionDisplay }
			: display;
	}
	return {
		heading: "実行前チェックで問題が見つかりました",
		cause: "実行前チェックを完了できませんでした。",
		nextAction:
			(action ? actionDisplays[action] : null) ??
			"技術情報を管理者に共有し、実行環境を確認してから再実行してください。",
	};
}

export function formatScanPreflightFailure(
	preflight: ScanPreflightResult,
): string {
	const blocked = preflight.checks.filter(
		(check) => check.status === "blocked",
	);
	if (blocked.length === 0) {
		const reasonCode = preflight.limitationCodes[0] ?? null;
		const display = describeScanPreflightReason(reasonCode);
		return `スキャンを開始できませんでした。${display.cause}${display.nextAction}${reasonCode ? `（原因コード: ${reasonCode}）` : ""}`;
	}
	const primary =
		blocked.find(
			(check) =>
				check.required &&
				Boolean(
					check.reasonCode && targetCompatibilityReasons.has(check.reasonCode),
				),
		) ??
		blocked.find(
			(check) =>
				check.required &&
				Boolean(check.reasonCode && reasonDisplays[check.reasonCode]),
		) ??
		blocked.find((check) => check.required) ??
		blocked[0];
	const display = describeScanPreflightReason(
		primary.reasonCode,
		primary.action,
	);
	const reasonCode = primary.reasonCode ?? "preflight_failed";
	const scannerIds = [
		...new Set(
			blocked.flatMap((check) =>
				check.required && check.scannerId ? [check.scannerId] : [],
			),
		),
	];
	const scanners =
		scannerIds.length > 0 ? ` 対象スキャナー ${scannerIds.join("、")}。` : "";
	return `スキャンを開始できませんでした。${display.cause}${scanners}${display.nextAction}（原因コード: ${reasonCode}）`;
}
