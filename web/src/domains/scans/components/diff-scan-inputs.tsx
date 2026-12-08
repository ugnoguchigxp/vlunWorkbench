import type { DiffDisposition } from "../../../../../shared/schemas/scan-target.schema";
import { Button, TextInput } from "../../../ui";
import { useScans } from "../scans-context";

const dispositionLabels: Record<DiffDisposition, string> = {
	scan: "検査対象",
	deleted: "削除済み",
	excluded: "対象外",
	unsupported: "形式未対応",
	too_large: "サイズ上限超過",
};

export function DiffScanInputs({ disabled }: { disabled: boolean }) {
	const c = useScans();
	if (c.scanTargetKind === "full") return null;
	const workingTree = c.scanTargetKind === "working_tree";
	const preview = c.diffPreviewCurrent ? c.diffPreview : null;

	return (
		<section className="scan-profile-inputs" aria-label="Git差分の範囲">
			<div className="scan-profile-input-grid">
				<label htmlFor="scan-diff-base">
					比較元のGit参照
					<TextInput
						id="scan-diff-base"
						value={c.diffBaseRef}
						onChange={(event) => c.setDiffBaseRef(event.target.value)}
						disabled={disabled}
						maxLength={1024}
					/>
				</label>
				{workingTree ? (
					<label className="scan-profile-consent">
						<input
							type="checkbox"
							checked={c.diffIncludeUntracked}
							onChange={(event) =>
								c.setDiffIncludeUntracked(event.target.checked)
							}
							disabled={disabled}
						/>
						未追跡ファイルを含める
					</label>
				) : (
					<label htmlFor="scan-diff-head">
						比較先のGit参照
						<TextInput
							id="scan-diff-head"
							value={c.diffHeadRef}
							onChange={(event) => c.setDiffHeadRef(event.target.value)}
							disabled={disabled}
							maxLength={1024}
						/>
					</label>
				)}
			</div>
			<div className="actions">
				<Button
					type="button"
					variant="secondary"
					disabled={disabled || c.diffPreviewLoading}
					onClick={() => void c.handlePreviewDiffTarget()}
				>
					{c.diffPreviewLoading ? "差分を確認中…" : "差分を確認"}
				</Button>
			</div>
			{c.diffPreviewError ? (
				<p role="alert" className="scan-inline-error">
					{c.diffPreviewError}
				</p>
			) : null}
			{preview ? (
				<div>
					<p role="status">
						変更 {preview.coverage.changed}件、検査対象{" "}
						{preview.coverage.scannable}件
					</p>
					{preview.entries.length > 0 ? (
						<details>
							<summary>変更ファイル</summary>
							<ul>
								{preview.entries.map((entry) => (
									<li key={`${entry.status}:${entry.path}`}>
										<code>{entry.path}</code>{" "}
										{dispositionLabels[entry.disposition]}
									</li>
								))}
							</ul>
						</details>
					) : null}
				</div>
			) : null}
		</section>
	);
}
