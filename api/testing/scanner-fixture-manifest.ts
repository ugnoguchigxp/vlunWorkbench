import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { canonicalJson } from "../modules/scans/execution/diff/diff-scan-plan";

/** Describes fixture executables with synthetic outputs and no external data bundles. */
export async function writeScannerFixtureManifest(
	directory: string,
	versions: Record<string, string>,
): Promise<string> {
	const manifest = {
		version: 2,
		generatedAt: "2000-01-01T00:00:00.000Z",
		tools: Object.fromEntries(
			Object.entries(versions).map(([id, version]) => [
				id,
				{
					version,
					binaryDigest: null,
					runtimePath: null,
					state: "ready",
					dataBundles: [],
				},
			]),
		),
	};
	const hash = createHash("sha256")
		.update(canonicalJson(manifest))
		.digest("hex");
	const manifestPath = path.join(directory, "fixture-scanner-manifest.json");
	await writeFile(
		manifestPath,
		JSON.stringify({ ...manifest, manifestHash: `sha256:${hash}` }),
		{ flag: "wx" },
	);
	return manifestPath;
}
