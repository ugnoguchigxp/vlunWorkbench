import { notInArray, sql } from "drizzle-orm";
import { scanArtifacts, scanRuns } from "../../db/schema";

export function scannerHistoryRunFilter() {
	return sql`NOT (
		${scanRuns.profile} = 'static-intelligence-structure-v1'
		AND (CASE WHEN json_valid(${scanRuns.metadata})
			THEN json_extract(${scanRuns.metadata}, '$.source') END)
			IS 'static-intelligence-prepare'
	)`;
}

export function scannerHistoryArtifactFilter() {
	return notInArray(scanArtifacts.kind, [
		"project_structure_snapshot",
		"code_structure_snapshot",
		"static_intelligence_export",
	]);
}
