#!/usr/bin/env python3
"""Explicitly operated Linux host helper for offline Docker Omni backups."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import signal
import stat
import subprocess
import sys
import tarfile
import time

UUID = r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}"
UID = 99
FRESH = 120
TTL = 3600
OPEN = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(name, paths):
    require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*", name), "invalid container name")
    checked = []
    for path in paths:
        require(path.is_absolute() and path.resolve(strict=True) == path and
                len(path.parts) >= 3 and path.is_dir(), "unsafe directory")
        for other in checked:
            require(path != other and path not in other.parents and other not in path.parents
                    and not path.samefile(other), "overlapping directories")
        checked.append(path)


def docker(*args):
    return subprocess.check_output(
        ["docker", "--host=unix:///var/run/docker.sock", *args],
        text=True, timeout=100, stderr=subprocess.DEVNULL)


def inspect(target):
    return json.loads(docker("container", "inspect", target))[0]


def running(info):
    return info["State"]["Status"] == "running"


def add_tree(archive, parent, name, member, device=None):
    # Pin each entry to a descriptor. Never reopen it by its original path.
    mode = os.stat(name, dir_fd=parent, follow_symlinks=False).st_mode
    require(stat.S_ISDIR(mode) or stat.S_ISREG(mode), "unsupported file type")
    fd = os.open(name, OPEN | (os.O_DIRECTORY if device is None else 0), dir_fd=parent)
    try:
        st = os.fstat(fd)
        directory = stat.S_ISDIR(st.st_mode)
        require(device is None or device == st.st_dev, "nested filesystem")
        require(directory or (stat.S_ISREG(st.st_mode) and st.st_nlink == 1),
                "unsupported file or hard link")
        info = archive.gettarinfo(f"/proc/self/fd/{fd}", arcname=member)
        if directory:
            archive.addfile(info)
            for child in sorted(os.listdir(fd)):
                require(chr(92) not in child, "unsafe archive name")
                add_tree(archive, fd, child, f"{member}/{child}", st.st_dev)
        else:
            with os.fdopen(fd, "rb", closefd=False) as source:
                archive.addfile(info, source)
    finally:
        os.close(fd)


def capture(name, sources, staging, still_requested=lambda: True):
    info = inspect(name)
    cid = info["Id"]
    require(re.fullmatch("[0-9a-f]{64}", cid) and info["Name"] == "/" + name
            and running(info), "expected exact running container")
    mounts = {m["Destination"]: m for m in info["Mounts"]}
    for key, path in sources.items():
        mount = mounts.get("/" + key, {})
        require(mount.get("Type") == "bind" and mount["Source"] == str(path),
                "bind mount mismatch")
    for dest in mounts:
        require(dest.split("/")[1] not in {"config", "data", "keys", "managed", "certs"}
                or dest[1:] in sources, "missing or nested Omni mount")
    require(still_requested(), "request withdrawn or expired")
    with staging.open("xb") as output:
        try:
            docker("stop", "--time", "60", cid)
            state = inspect(cid)["State"]
            require(state["Status"] == "exited" and state["ExitCode"] in (0, 143)
                    and not state.get("OOMKilled"), "unclean stop")
            with tarfile.open(fileobj=output, mode="w", dereference=True) as archive:
                for key, path in sources.items():
                    add_tree(archive, None, path, key)
            output.flush()
            os.fsync(output.fileno())
            require(inspect(cid)["State"]["Status"] == "exited", "unexpected restart")
        finally:
            # A failed stop command may still have stopped the container.
            docker("start", cid)
            require(running(inspect(cid)), "restart failed")
        os.fchmod(output.fileno(), 0o600)
        os.fchown(output.fileno(), UID, -1)


def request(path):
    try:
        if not stat.S_ISREG(path.lstat().st_mode):
            return None
        fd = os.open(path, OPEN)
    except (FileNotFoundError, IsADirectoryError):
        return None
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or st.st_uid != UID:
            return None
        raw = os.read(fd, 38)
        if re.fullmatch(UUID.encode() + rb"\n?", raw):
            return raw.decode().strip(), st.st_mtime
    finally:
        os.close(fd)


def cleanup(folder, state):
    for directory, suffix in [(folder, "tar|failed"), (state, "part")]:
        for path in directory.iterdir():
            if re.fullmatch(UUID + rf"\.({suffix})", path.name):
                try:
                    if directory == state or time.time() - path.lstat().st_mtime > TTL:
                        path.unlink()
                except FileNotFoundError:
                    pass


def poll(folder, state, name, sources):
    item = request(folder / "request")
    if not item:
        return
    token, timestamp = item
    marker = state / token
    try:
        marker.touch(exist_ok=False)
    except FileExistsError:
        return
    staging = state / (token + ".part")
    try:
        require(0 <= time.time() - timestamp <= FRESH, "expired or future request")
        require(not any(os.path.lexists(folder / (token + ext)) for ext in (".tar", ".failed")),
                "response already exists")
        validate(name, [folder, *sources.values()])
        capture(name, sources, staging, lambda: request(folder / "request") == item
                and 0 <= time.time() - timestamp <= FRESH)
        if request(folder / "request") == item:
            staging.replace(folder / (token + ".tar"))
    except Exception as exc:
        print(token, "capture failed:", exc, file=sys.stderr, flush=True)
        staging.unlink(missing_ok=True)
        with staging.open("xb") as failure:
            os.fchmod(failure.fileno(), 0o600)
            os.fchown(failure.fileno(), UID, -1)
        staging.replace(folder / (token + ".failed"))
    finally:
        staging.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--confirm-downtime", action="store_true", required=True)
    parser.add_argument("--container", required=True)
    parser.add_argument("--exchange", type=Path, required=True)
    keys = ("config", "data", "keys", "certs", "managed")
    for key in keys:
        parser.add_argument("--" + key, type=Path, required=key in ("config", "data"))
    args = parser.parse_args()
    sources = {k: vars(args)[k] for k in keys if vars(args)[k]}
    folder = args.exchange
    validate(args.container, [folder, *sources.values()])
    os.umask(0o077)
    st = folder.stat()
    require(os.geteuid() == st.st_uid == 0 and stat.S_IMODE(st.st_mode) == 0o1770,
            "run as root with root-owned sticky 1770 exchange")
    lock = os.open(folder, OPEN | os.O_DIRECTORY)
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    state = folder / ".state"
    state.mkdir(mode=0o700, exist_ok=True)
    st = state.lstat()
    require(stat.S_ISDIR(st.st_mode) and st.st_uid == 0 and stat.S_IMODE(st.st_mode) == 0o700,
            "unsafe state directory")
    stopping = False

    def shutdown(*_):
        nonlocal stopping
        stopping = True

    for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, shutdown)
    sweep = 0
    while not stopping:
        try:
            if time.monotonic() >= sweep:
                cleanup(folder, state)
                sweep = time.monotonic() + 60
            poll(folder, state, args.container, sources)
        except (OSError, ValueError) as exc:
            print("exchange error:", exc, file=sys.stderr, flush=True)
        if not stopping:
            time.sleep(1)


if __name__ == "__main__":
    main()
