# Protocol v3 candidate verification

Candidate [e3e9dfa](https://github.com/Tobael/fair-money/commit/e3e9dfaa8437bf60780329ff65e48fb153be6dba), prepared December 23, 2026. Target cutover January 1, 2027. Follow [issue #1](https://github.com/Tobael/fair-money/issues/1) and [draft PR #2](https://github.com/Tobael/fair-money/pull/2).

## Automated verification for the December 23 build

| Check | Result |
|---|---|
| Core unit and protocol tests | 97 passed |
| Relay integration tests | 40 passed |
| Web tests | 130 passed |
| Lint and production build | Passed |
| English and German documentation build | Passed |
| Dependency audits | Zero reported vulnerabilities |
| Web and relay container smoke tests | Passed |
| [GitHub CI](https://github.com/Tobael/fair-money/actions/runs/51284289086) and [documentation CI](https://github.com/Tobael/fair-money/actions/runs/51284289026) | Passed |

## Physical device verification

Run the [manual test plan](manual-web-test-plan.md) on the candidate deployment. Record web and relay commit, hardware, OS, browser or messenger version, test date, result, and sanitized evidence. None of the physical-device checks for this candidate have been recorded yet.

| Area | Result |
|---|---|
| iOS installed PWA, Safari and messenger link reception | Pending |
| Android installed PWA and messenger link reception | Pending |
| Desktop browser and installed PWA | Pending |
| Identity persistence, offline cold launch, update and reload | Pending |
| Direct entry using targeted and reusable invitations | Pending |
| Expense corrections, settling and concurrent edits | Pending |
| Identity export/import and device revocation | Pending |
| Relay loss, group key rotation and retained history | Pending |

## Release readiness

External cryptographic and protocol review, privacy/legal review and verification of operator retention and subprocessors remain outstanding. Physical-device validation and deployment preparation are tracked in issue #1. The candidate is pending cutover approval.
