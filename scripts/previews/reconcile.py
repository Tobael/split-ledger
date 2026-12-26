"""Publish passing branch heads on the homelab, without production credentials."""

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.request import urlopen

REPO = "Tobael/fair-money"
REMOTE = f"https://github.com/{REPO}.git"
INSTALL = Path(__file__).resolve().parent
COMPOSE = INSTALL / "compose.yaml"
STATE = Path("deployed")


def label(branch):
    if re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,55}[a-z0-9])?", branch):
        return branch
    slug = re.sub(r"[^a-z0-9]+", "-", branch.lower()).strip("-")[:44].rstrip("-")
    digest = hashlib.sha256(branch.encode()).hexdigest()[:12]
    return f"{slug or 'branch'}-{digest}"


def run(*args, check=True, **kwargs):
    return subprocess.run(args, check=check, stdout=subprocess.PIPE, text=True, **kwargs).stdout.strip()


def merged(sha):
    url = f"https://api.github.com/repos/{REPO}/commits/{sha}/pulls"
    with urlopen(url, timeout=20) as response:
        pulls = json.load(response)
    return any(pr["merged_at"] and pr["head"]["sha"] == sha for pr in pulls)


def heads():
    refs = run("git", "ls-remote", "--heads", REMOTE).splitlines()
    result = {}
    for ref in refs:
        sha, name = ref.split("\t")
        branch = name.removeprefix("refs/heads/")
        host = label(branch)
        if host in result:
            raise ValueError(f"Ambiguous preview hostname {host}")
        result[host] = (branch, sha)
    if not any(ref.endswith("\trefs/heads/main") for ref in refs):
        raise ValueError("Missing main branch, refusing to remove previews")
    return result


def passed(branch, sha):
    url = f"https://api.github.com/repos/{REPO}/actions/workflows/ci.yml/runs?event=push&head_sha={sha}&per_page=100"
    with urlopen(url, timeout=20) as response:
        runs = json.load(response)["workflow_runs"]
    for workflow in runs:
        if workflow["head_branch"] == branch and workflow["head_sha"] == sha:
            return workflow["conclusion"] == "success"
    return False


def domain(host):
    return "money.betz.coffee" if host == "main" else f"{host}-money.betz.coffee"


def services(host):
    return ("docs",) if host == "main" else ("web", "relay", "docs", "gateway")


def compose(host, sha, *args):
    files = ["--file", str(INSTALL / "docs.yaml")]
    if host != "main":
        files.extend(["--file", str(COMPOSE)])
    env = {**os.environ, "PREVIEW_HOST": host, "PREVIEW_IMAGE": f"{host}-{sha}", "FAIR_MONEY_DOMAIN": domain(host)}
    return run("docker", "compose", "--project-name", f"fm-preview-{host}", *files, *args, env=env)


def build(host, sha):
    # The host runs its installed compose file, never a branch's deployment scripts.
    with tempfile.TemporaryDirectory() as source:
        run("git", "init", "--quiet", source)
        run("git", "fetch", "--quiet", "--depth=1", REMOTE, sha, cwd=source)
        run("git", "checkout", "--quiet", "--detach", sha, cwd=source)
        for service in services(host):
            args = ["docker", "build", "--tag", f"fm-preview-{service}:{host}-{sha}", "-f", f"Dockerfile.{service}"]
            if service == "web":
                args.extend(["--build-arg", f"FAIR_MONEY_DOMAIN={domain(host)}"])
            if service == "gateway":
                context = Path(source) / "ingress"
                context.mkdir()
                for filename in ("Dockerfile.gateway", "gateway.conf"):
                    shutil.copyfile(INSTALL / filename, context / filename)
                run(*args, ".", cwd=context)
            elif service == "docs":
                # Only documentation sources enter this build context.
                context = Path(source) / "portal"
                context.mkdir()
                for directory in ("docs", "website"):
                    shutil.copytree(Path(source) / directory, context / directory)
                for filename in ("hosted.config.cjs", "Dockerfile.docs", "docs.conf"):
                    shutil.copyfile(INSTALL / filename, context / filename)
                args.extend(["--build-arg", f"FAIR_MONEY_DOMAIN={domain(host)}"])
                run(*args, ".", cwd=context)
            else:
                run(*args, ".", cwd=source)


def start(host, sha):
    compose(host, sha, "up", "-d", "--no-build", "--wait", "--wait-timeout", "90")
    (STATE / host).write_text(sha)


def remove_images(host, sha):
    for service in services(host):
        run("docker", "image", "rm", f"fm-preview-{service}:{host}-{sha}")


def deploy(host, branch, sha, previous):
    build(host, sha)
    if heads().get(host) != (branch, sha):
        if previous != sha:
            remove_images(host, sha)
        return False
    try:
        start(host, sha)
    except subprocess.CalledProcessError:
        if host != "main":
            # Never include request logs, invitation URLs or payloads in the deployment log.
            name = f"fm-preview-{host}-gateway-1"
            report = run("docker", "inspect", "--format", "{{.State.Status}} {{.State.ExitCode}} {{.RestartCount}}", name, check=False)
            print(f"Gateway status, exit code and restarts: {report}", file=sys.stderr)
            health = run("docker", "inspect", "--format", "{{range .State.Health.Log}}{{.Output}}{{end}}", name, check=False)
            print(health[-500:], file=sys.stderr)
            errors = subprocess.run(["docker", "logs", "--tail", "30", name], capture_output=True, text=True)
            for line in errors.stderr.splitlines():
                if "[emerg]" in line or 'request: "GET /api/v3/health HTTP/' in line:
                    print(line[:200], file=sys.stderr)
        if previous:
            start(host, previous)
        else:
            compose(host, sha, "down", "--volumes")
            remove_images(host, sha)
        raise
    if previous and previous != sha:
        remove_images(host, previous)
    print(f"Started {sha} for https://{domain(host)}/docs/")
    if host != "main":
        print(f"Started {sha} for https://{domain(host)}/")
    return True


def reconcile():
    active = heads()
    STATE.mkdir(exist_ok=True)
    for host, (_, sha) in list(active.items()):
        if host != "main" and merged(sha):
            del active[host]
    for path in STATE.iterdir():
        host, sha = path.name, path.read_text()
        if host not in active:
            compose(host, sha, "down", "--volumes")
            path.unlink()
            (STATE.parent / f"hosting-{host}").unlink(missing_ok=True)
            remove_images(host, sha)
    failed = False
    hosting = hashlib.sha256(b"".join((INSTALL / filename).read_bytes() for filename in
        ("docs.yaml", "hosted.config.cjs", "Dockerfile.docs", "docs.conf"))).hexdigest()
    for host, (branch, sha) in active.items():
        path = STATE / host
        previous = path.read_text() if path.exists() else None
        try:
            # Rebuild the docs if the installed hosting configuration changed independently of the source.
            marker = STATE.parent / f"hosting-{host}"
            if previous == sha and marker.exists() and marker.read_text() == hosting:
                continue
            if passed(branch, sha) and deploy(host, branch, sha, previous):
                marker.write_text(hosting)
        except (OSError, ValueError, subprocess.CalledProcessError) as error:
            print(f"Preview {host}: {error}", file=sys.stderr)
            failed = True
    return not failed


if __name__ == "__main__":
    sys.exit(0 if reconcile() else 1)
