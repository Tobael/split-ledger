import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import reconcile


class PreviewTests(unittest.TestCase):
    def test_dns_labels(self):
        self.assertEqual(reconcile.label("protocol-v3-cutover"), "protocol-v3-cutover")
        self.assertNotEqual(reconcile.label("feature/a"), reconcile.label("feature-a"))
        for name in ("feature/a", "A_B", "Über", "a" * 100):
            self.assertRegex(reconcile.label(name), r"^[a-z0-9][a-z0-9-]{0,56}$")

    def test_failed_or_unfinished_push_does_not_replace_working_preview(self):
        for result in ("failure", None):
            runs = [{"head_branch": "test", "head_sha": "abc", "conclusion": result},
                    {"head_branch": "test", "head_sha": "abc", "conclusion": "success"}]
            with patch.object(reconcile, "urlopen", return_value=io.StringIO(json.dumps({"workflow_runs": runs}))):
                self.assertFalse(reconcile.passed("test", "abc"))

    def test_main_documentation_and_missing_refs(self):
        with patch.object(reconcile, "run", return_value="abc\trefs/heads/main\ndef\trefs/heads/test"):
            self.assertEqual(reconcile.heads(), {"main": ("main", "abc"), "test": ("test", "def")})
            self.assertEqual(reconcile.services("main"), ("docs",))
            self.assertEqual(reconcile.domain("main"), "money.betz.coffee")
            self.assertEqual(reconcile.domain("test"), "test-money.betz.coffee")
        with patch.object(reconcile, "run", return_value=""):
            with self.assertRaises(ValueError):
                reconcile.heads()

    def test_merged_head_is_retired_even_if_the_branch_remains(self):
        for head in ("abc", "new"):
            pulls = [{"head": {"sha": "abc"}, "merged_at": "2026-12-26T00:00:00Z"}]
            with patch.object(reconcile, "urlopen", return_value=io.StringIO(json.dumps(pulls))):
                self.assertEqual(reconcile.merged(head), head == "abc")

    def test_deleted_branch_removes_only_its_own_stack(self):
        with tempfile.TemporaryDirectory() as root:
            directory = Path(root)
            (directory / "state").mkdir()
            (directory / "state" / "old").write_text("abc")
            (directory / "state" / "keep").write_text("def")
            with (patch.object(reconcile, "STATE", directory / "state"),
                  patch.object(reconcile, "merged", return_value=False),
                  patch.object(reconcile, "heads", return_value={"keep": ("keep", "def")}),
                  patch.object(reconcile, "passed", return_value=False),
                  patch.object(reconcile, "compose") as compose,
                  patch.object(reconcile, "remove_images")):
                self.assertTrue(reconcile.reconcile())
                compose.assert_called_once_with("old", "abc", "down", "--volumes")
                self.assertTrue((directory / "state" / "keep").exists())
