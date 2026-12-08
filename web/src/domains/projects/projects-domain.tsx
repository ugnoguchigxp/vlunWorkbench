import { useNavigate, useParams } from "@tanstack/react-router";
import { Plus, RefreshCw } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
	browseProjectFolder,
	createProject,
	fetchProject,
	fetchProjects,
	fetchScans,
	type Project,
	type ScanRun,
} from "../../api";
import { Button } from "../../ui";
import {
	ProjectDetail,
	ProjectRegistrationPanel,
	ProjectsList,
} from "./project-overview-panels";

type ProjectsDomainSectionProps = {
	active: boolean;
	busy: boolean;
	runWithBusy: (task: () => Promise<void>) => Promise<boolean>;
	setErrorText: (text: string | null) => void;
};

type DetailState =
	| { id: string; status: "loading" | "failed" }
	| { id: string; status: "ready"; project: Project; scans: ScanRun[] };

export function ProjectsDomainSection({
	active,
	busy,
	runWithBusy,
	setErrorText,
}: ProjectsDomainSectionProps) {
	const navigate = useNavigate();
	const { projectId } = useParams({ strict: false });
	const [projects, setProjects] = useState<Project[]>([]);
	const [listLoading, setListLoading] = useState(true);
	const [listFailed, setListFailed] = useState(false);
	const [detail, setDetail] = useState<DetailState | null>(null);
	const [reload, setReload] = useState(0);
	const [registerOpen, setRegisterOpen] = useState(false);
	const [projectPath, setProjectPath] = useState("");
	const [defaultBranch, setDefaultBranch] = useState("main");
	const [browseLoading, setBrowseLoading] = useState(false);

	// biome-ignore lint/correctness/useExhaustiveDependencies: Reload restarts the current request without changing the route.
	useEffect(() => {
		if (!active) return;
		let current = true;
		if (projectId) {
			setDetail({ id: projectId, status: "loading" });
			void Promise.all([fetchProject(projectId), fetchScans(projectId)])
				.then(([project, scans]) => {
					if (current) {
						setDetail({ id: projectId, status: "ready", project, scans });
					}
				})
				.catch(() => {
					if (current) setDetail({ id: projectId, status: "failed" });
				});
		} else {
			setListLoading(true);
			setListFailed(false);
			void fetchProjects()
				.then((items) => {
					if (current) setProjects(items);
				})
				.catch(() => {
					if (current) setListFailed(true);
				})
				.finally(() => {
					if (current) setListLoading(false);
				});
		}
		return () => {
			current = false;
		};
	}, [active, projectId, reload]);

	const handleRegister = async (event: FormEvent) => {
		event.preventDefault();
		await runWithBusy(async () => {
			const created = await createProject({
				repoPath: projectPath.trim(),
				defaultBranch: defaultBranch.trim() || "main",
			});
			setRegisterOpen(false);
			setProjectPath("");
			setDefaultBranch("main");
			await navigate({
				to: "/projects/$projectId",
				params: { projectId: created.id },
			});
		});
	};

	const handleBrowse = async () => {
		setBrowseLoading(true);
		try {
			const result = await browseProjectFolder();
			if (result.path) setProjectPath(result.path);
		} catch (error) {
			setErrorText(
				error instanceof Error
					? error.message
					: "フォルダを選択できませんでした。",
			);
		} finally {
			setBrowseLoading(false);
		}
	};

	if (!active) return null;
	const visibleDetail = detail?.id === projectId ? detail : null;
	const retry = () => setReload((value) => value + 1);

	return (
		<main className="projects-layout">
			{projectId ? (
				<ProjectDetail
					project={
						visibleDetail?.status === "ready" ? visibleDetail.project : null
					}
					scanRuns={
						visibleDetail?.status === "ready" ? visibleDetail.scans : []
					}
					failed={visibleDetail?.status === "failed"}
					onRetry={retry}
				/>
			) : (
				<>
					<div className="projects-head">
						<div>
							<h1>Projects</h1>
							<p>スキャン対象のリポジトリを登録し、検査履歴を確認します。</p>
						</div>
						<div className="projects-head-actions">
							<Button
								type="button"
								variant="secondary"
								onClick={retry}
								disabled={listLoading}
							>
								<RefreshCw className="icon" />
								最新状態を再読込
							</Button>
							<Button
								type="button"
								variant="primary"
								disabled={busy}
								onClick={() => setRegisterOpen((value) => !value)}
							>
								<Plus className="icon" />
								Register
							</Button>
						</div>
					</div>
					{registerOpen ? (
						<ProjectRegistrationPanel
							projectPath={projectPath}
							defaultBranch={defaultBranch}
							browseLoading={browseLoading}
							onProjectPathChange={setProjectPath}
							onDefaultBranchChange={setDefaultBranch}
							onBrowse={() => void handleBrowse()}
							onSubmit={handleRegister}
						/>
					) : null}
					<ProjectsList
						projects={projects}
						loading={listLoading}
						failed={listFailed}
					/>
				</>
			)}
		</main>
	);
}
