# Changelog

## Unreleased

### Scanner workflow

- Open Scans after sign-in. Projects shows registered paths and recent scans.
- Use Source Assurance by default for full repository scans and Change Gate for Git diff scans.
- Retire Project Intelligence, Ontology Handoff, the Static Intelligence CLI and MCP server, and the generic Chat, Knowledge, and Search surfaces.
- Migration 0041 retires confirmed structure-only preparation runs and keeps ordinary scan records and report contents. See the [upgrade instructions](README.md#upgrading-an-existing-installation).

### Security

- Upgrade Bun from 1.3.14 to 1.4.4 across CI, container runtimes, runtime
  qualification, and development type definitions to apply the upstream
  security fixes: https://bun.sh/blog/bun-v1.4.4.

## [1.0.0] - 2026-08-15

### Security

- Enforce canonical allowed-root authorization when registering and executing
  host project scans, and restrict the folder picker to administrators.
- Restrict global LLM administration and shared-source mutations to
  administrators.
- Add provider-host allowlisting, DNS/IP validation, redirect revalidation, and
  environment-credential identity binding for outbound LLM requests.
- Encrypt stored LLM API keys with AES-256-GCM and provide an explicit legacy
  secret migration command.
- Trust forwarding headers only from configured proxy CIDRs, add a normalized
  email login limiter, and enforce a production Content Security Policy.
- Upgrade or override audited dependency trees to patched versions.
- Refresh pinned release-container bases and scanner toolchains, and replace
  vulnerable npm-bundled transitive packages before image publication.
- Stop tracking generated runtime artifacts while preserving local files.

### Release engineering

- Add complete test inventory, isolated API test processes, frozen dependency
  installation, audit/artifact/bundle gates, Dependabot, and CI verification.
- Lazy-load major frontend domains and enforce initial bundle budgets.

### Known limitations

- The measured professional-capability claim is `not_met`: the pinned OWASP
  benchmark does not meet precision/FPR/score policy, and Juice Shop runtime
  observations have not been accepted.
- The supported runtime is one local application instance with one SQLite
  Writer; remote databases and multi-node writers are unsupported.
- Backup maintainer roles are unassigned and the bus factor remains one.
