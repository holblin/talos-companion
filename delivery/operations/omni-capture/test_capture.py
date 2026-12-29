import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch
import uuid

import capture


class CaptureTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        self.folder = base / "exchange"
        self.state = self.folder / ".state"
        self.state.mkdir(parents=True)
        self.sources = {k: base / k for k in ("config", "data", "keys")}
        for directory in self.sources.values():
            directory.mkdir()
        for file in ("config/omni.yaml", "keys/omni.asc", "data/etcd/db", "data/sqlite.db-wal"):
            path = base / file
            path.parent.mkdir(exist_ok=True)
            path.write_text(file)
        self.token = str(uuid.uuid4())
        self.req = self.folder / "request"
        self.req.write_text(self.token + "\n")
        self.tar = self.folder / (self.token + ".tar")
        self.failed = self.folder / (self.token + ".failed")
        self.info = {"Name": "/omni", "Id": "a" * 64,
                     "State": {"Status": "running", "ExitCode": 0},
                     "Mounts": [{"Type": "bind", "Destination": "/" + k, "Source": str(v)}
                                for k, v in self.sources.items()]}
        self.actions = []
        self.error = None
        self.enterContext(patch.object(capture, "UID", os.getuid()))
        self.enterContext(patch.object(capture, "docker", self.docker))
        self.enterContext(patch("sys.stderr", new=io.StringIO()))

    def docker(self, *args):
        if args[:2] == ("container", "inspect"):
            return json.dumps([self.info])
        self.assertEqual(args[-1], self.info["Id"])
        self.assertFalse(self.tar.exists())
        self.actions.append(args[0])
        self.info["State"]["Status"] = {"stop": "exited", "start": "running"}[args[0]]
        if self.error == args[0]:
            raise OSError("Docker error")

    def poll(self):
        capture.poll(self.folder, self.state, "omni", self.sources)
        self.assertFalse(list(self.state.glob("*.part")))

    def test_success_and_durable_replay_guard(self):
        self.poll()
        with tarfile.open(self.tar, "r:") as archive:
            for file in ("config/omni.yaml", "keys/omni.asc", "data/etcd/db", "data/sqlite.db-wal"):
                self.assertEqual(archive.extractfile(file).read().decode(), file)
        self.assertEqual(self.tar.stat().st_mode & 0o777, 0o600)
        self.tar.unlink()
        self.req.write_text(self.token)
        self.poll()
        self.assertEqual(self.actions, ["stop", "start"])
        self.assertFalse(self.tar.exists())

    def test_reject_bad_requests(self):
        for raw in ("../omni", self.token.upper(), self.token + "\n\n", self.token + "/"):
            self.req.write_text(raw)
            self.poll()
        self.req.unlink()
        self.req.symlink_to(self.sources["config"] / "omni.yaml")
        self.poll()
        self.assertFalse(self.actions)

    def test_expired(self):
        os.utime(self.req, (1, 1))
        self.poll()
        self.assertTrue(self.failed.exists())
        self.assertFalse(self.actions)

    def test_reject_container_or_mount_mismatch(self):
        for override in ({"Name": "/omni-other"}, {"State": {"Status": "exited"}}, {"Mounts": []}):
            with patch.dict(self.info, override), self.assertRaises(ValueError):
                capture.capture("omni", self.sources, self.state / "stage")
        self.assertFalse(self.actions)

    def test_refuse_overlap_and_symlink(self):
        link = self.folder / "link"
        link.symlink_to(self.sources["config"])
        for path in (link, self.state, self.folder, Path("/")):
            with self.assertRaises(ValueError):
                capture.validate("omni", [self.folder, path])

    def test_restart_on_unsafe_tree(self):
        (self.sources["data"] / "escape").symlink_to("/etc/passwd")
        self.assert_failure()

    def test_stop_error(self):
        self.error = "stop"
        self.assert_failure()

    def test_restart_error(self):
        self.error = "start"
        self.assert_failure()

    def test_force_kill(self):
        self.info["State"]["ExitCode"] = 137
        self.assert_failure()

    def assert_failure(self):
        self.poll()
        self.assertEqual(self.actions, ["stop", "start"])
        self.assertTrue(self.failed.exists())
        self.assertFalse(self.tar.exists())

    def test_cleanup(self):
        self.tar.touch()
        os.utime(self.tar, (1, 1))
        self.failed.touch()
        part = self.state / (self.token + ".part")
        part.touch()
        capture.cleanup(self.folder, self.state)
        self.assertFalse(part.exists() or self.tar.exists())
        self.assertTrue(self.failed.exists() and self.req.exists())
