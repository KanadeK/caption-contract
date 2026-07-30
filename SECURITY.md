# Security policy

## Supported versions

Security fixes are applied to the newest released minor version. Until v1.0,
upgrade to the latest v0.x release before reporting a version-specific issue.

## Private reporting

Use GitHub's private vulnerability reporting for
`KanadeK/caption-contract` when available:

1. open the repository's **Security** tab;
2. choose **Report a vulnerability**;
3. include affected version, impact, minimal reproduction, and suggested
   mitigation.

Do not open a public issue for vulnerabilities, leaked dialogue, credentials,
private paths, or client media.

If private reporting is unavailable, contact the repository owner through the
public GitHub profile without including exploit details, then wait for a secure
channel.

## Response targets

- Initial acknowledgement: within 7 days.
- Triage and severity decision: within 14 days.
- Fix timing: based on severity and exploitability.

These are targets, not a commercial service-level agreement.

## Scope

In scope:

- parser crashes or uncontrolled resource use on crafted subtitle input;
- path traversal or unsafe writes;
- report injection;
- GitHub Action command injection;
- release artifact or checksum integrity;
- unintended network transmission or telemetry.

Out of scope:

- a caption failing a subjective delivery preference;
- vulnerabilities in unsupported Node.js versions;
- social engineering, denial of service against GitHub, or automated scanning
  that degrades public infrastructure.

## Design notes

Caption Contract does not execute subtitle text, follow symlinks during
discovery, call a shell from the Action, or send subtitle contents over a
network. HTML and workflow-command output is escaped. The formatter refuses
parser-level errors.

Reports can contain file paths, metrics, and selected numeric tokens. Treat
them as project artifacts and review them before external sharing.
