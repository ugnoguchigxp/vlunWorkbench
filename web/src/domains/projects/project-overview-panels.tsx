import { Link } from "@tanstack/react-router";
import {
	ChevronRight,
	FolderOpen,
	GitBranch,
	Plus,
	Shield,
} from "lucide-react";
import type { FormEvent } from "react";
import type { Project, ScanRun } from "../../api";
import { Button, TextInput } from "../../ui";
import { RecentScanTable } from "./project-overview-components";

export function ProjectRegistrationPanel({
	projectPath,
	defaultBranch,
	browseLoading,
	onProjectPathChange,
	onDefaultBranchChange,
	onBrowse,
	onSubmit,
}: {
	projectPath: string;
	defaultBranch: string;
	browseLoading: boolean;
	onProjectPathChange: (value: string) => void;
	onDefaultBranchChange: (value: string) => void;
	onBrowse: () => void;
	onSubmit: (event: FormEvent) => void;
}) {
	return (
		<section className="projects-band project-registration">
			<div className="projects-section-head">
				<div>
					<h2>Register Project</h2>
					<p>スキャン対象のリポジトリを登録します。</p>
				</div>
			</div>
			<form className="project-register-grid" onSubmit={onSubmit}>
				<label className="project-path-field" htmlFor="project-register-path">
					<span>Repository Path</span>
					<div className="project-path-input-row">
						<TextInput
							id="project-register-path"
							value={projectPath}
							onChange={(event) => onProjectPathChange(event.target.value)}
							required
						/>
						<Button
							type="button"
							variant="secondary"
							onClick={onBrowse}
							disabled={browseLoading}
						>
							<FolderOpen className="icon" />
							Browse
						</Button>
					</div>
				</label>
				<label htmlFor="project-register-branch">
					<span>Default Branch</span>
					<TextInput
						id="project-register-branch"
						value={defaultBranch}
						onChange={(event) => onDefaultBranchChange(event.target.value)}
					/>
				</label>
				<div className="project-register-actions">
					<Button type="submit" variant="primary">
						<Plus className="icon" />
						Register
					</Button>
				</div>
			</form>
		</section>
	);
}

function ProjectPathStatus({ pathPolicy }: Pick<Project, "pathPolicy">) {
	if (pathPolicy?.status === "missing")
		return <span>パスが見つかりません</span>;
	if (pathPolicy?.status === "blocked") return <span>許可範囲外のパス</span>;
	if (pathPolicy?.status === "allowed")
		return <span>スキャン対象として利用可能</span>;
	return null;
}

export function ProjectsList({
	projects,
	loading,
	failed,
}: {
	projects: Project[];
	loading: boolean;
	failed: boolean;
}) {
	if (loading && projects.length === 0) {
		return (
			<div className="projects-empty" role="status">
				プロジェクトを読み込んでいます…
			</div>
		);
	}
	if (failed) {
		return (
			<div className="projects-empty" role="alert">
				プロジェクト一覧を読み込めませんでした。
			</div>
		);
	}
	if (projects.length === 0) {
		return (
			<section className="projects-empty">
				<h2>登録済みのプロジェクトはありません</h2>
				<p>検査するリポジトリを登録してください。</p>
			</section>
		);
	}
	return (
		<section className="projects-grid" aria-label="登録済みプロジェクト">
			{projects.map((project) => (
				<article className="project-card" key={project.id}>
					<div className="project-card-head">
						<h2>{project.name}</h2>
						<ProjectPathStatus pathPolicy={project.pathPolicy} />
					</div>
					<div className="project-card-foot">
						<small>
							<GitBranch className="icon" />
							{project.defaultBranch}
						</small>
						<Link
							to="/projects/$projectId"
							params={{ projectId: project.id }}
							className="project-open-link"
							aria-label={`${project.name}を開く`}
						>
							開く
							<ChevronRight className="icon" />
						</Link>
					</div>
				</article>
			))}
		</section>
	);
}

export function ProjectDetail({
	project,
	scanRuns,
	failed,
	onRetry,
}: {
	project: Project | null;
	scanRuns: ScanRun[];
	failed: boolean;
	onRetry: () => void;
}) {
	if (!project) {
		return (
			<div className="projects-empty">
				{failed ? (
					<>
						<p role="alert">プロジェクト情報を読み込めませんでした。</p>
						<Button type="button" variant="secondary" onClick={onRetry}>
							再読込
						</Button>
					</>
				) : (
					<p role="status">プロジェクト情報を読み込んでいます…</p>
				)}
			</div>
		);
	}
	return (
		<>
			<section className="projects-band">
				<Link to="/projects">Projects一覧へ</Link>
				<div className="projects-section-head">
					<div>
						<h1>{project.name}</h1>
						<p>{project.repoPath}</p>
						<ProjectPathStatus pathPolicy={project.pathPolicy} />
					</div>
					<Link
						to="/scans"
						search={{ projectId: project.id }}
						className="project-open-link"
					>
						<Shield className="icon" />
						Scansを開く
					</Link>
				</div>
			</section>
			<section className="projects-band">
				<h2>最近のスキャン</h2>
				<RecentScanTable projectId={project.id} scanRuns={scanRuns} />
			</section>
		</>
	);
}
