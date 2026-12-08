import { Link } from "@tanstack/react-router";
import type { ScanRun } from "../../api";
import {
	formatScanOutcome,
	getProfileDisplay,
} from "../scans/scan-profile-display";
import { formatDateTime } from "../scans/scans-utils";

export function RecentScanTable({
	projectId,
	scanRuns,
}: {
	projectId: string;
	scanRuns: ScanRun[];
}) {
	if (scanRuns.length === 0) {
		return (
			<div className="projects-empty compact">スキャン履歴はありません。</div>
		);
	}
	return (
		<div className="project-overview-table-wrap">
			<table className="project-overview-table" aria-label="最近のスキャン">
				<thead>
					<tr>
						<th>プロファイル</th>
						<th>状態</th>
						<th>実行日時</th>
						<th>操作</th>
					</tr>
				</thead>
				<tbody>
					{scanRuns.slice(0, 5).map((run) => {
						const profileName = getProfileDisplay(
							run.profile,
							run.profile,
							"",
						).name;
						const executedAt = formatDateTime(run.completedAt ?? run.createdAt);
						return (
							<tr key={run.id}>
								<td>{profileName}</td>
								<td>
									<span
										className={`project-overview-run-status status-${run.status}`}
									>
										{formatScanOutcome(run.status)}
									</span>
								</td>
								<td>{executedAt}</td>
								<td>
									<Link
										to="/scans"
										search={{ projectId, scanRunId: run.id }}
										aria-label={`${profileName}（${executedAt}）のスキャンを開く`}
									>
										開く
									</Link>
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}
