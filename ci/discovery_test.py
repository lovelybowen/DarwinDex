"""Run the real launchers against isolated files, without starting any services."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import inventory


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "node_modules").symlink_to(Path("node_modules").resolve())
        for path in ["package.json", "playwright.config.ts", "ci/metrics/playwright.config.ts",
                     "ci/node-tests.mjs", "ci/node-cases.mjs", "ci/player-tests.mjs",
                     "ci/inventory.py", "ci/test-cases.json"]:
            dest = self.root / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(path, dest)

    def write(self, path, content):
        dest = self.root / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content)

    def test_node_runs_each_path_once_and_propagates_nested_failures(self):
        files = ["tests/rule.test.ts", "tests/api/scans/rule.test.ts",
                 "apps/h5/app/rule.test.ts", "packages/shared/rule.test.ts"]
        for path in files:
            self.write(path, f"import test from 'node:test'; test('{path}', () => {{}})")
        for folder in ("apps/h5/node_modules", "apps/h5/.next", "packages/shared/dist"):
            self.write(folder + "/bad.test.ts", "throw Error('generated')")

        def run():
            return subprocess.run(["npm", "test"], cwd=self.root, text=True, capture_output=True,
                                  env={**os.environ, "DARWINDEX_NODE_REPORT": str(self.root / "cases")})

        result = run()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("# tests 4", result.stdout)
        self.assertCountEqual([json.loads(line)["file"] for line in
                               (self.root / "cases").read_text().splitlines()], files)
        self.write(files[1], "throw Error('nested failure')")
        self.assertNotEqual(run().returncode, 0)

    def test_node_shards_run_each_file_once_and_include_unregistered_paths(self):
        extra = "tests/api/scans/save.test.ts"
        for path in [*inventory.NODE_FILES, extra, "apps/new.test.ts", "packages/new.test.ts"]:
            self.write(path, f"import test from 'node:test'; test('same title', () => {{}})")
        for part, expected in [("node", inventory.NODE_FILES),
                               ("data", [extra, "apps/new.test.ts", "packages/new.test.ts"])]:
            report = self.root / part
            result = subprocess.run(["npm", "test"], cwd=self.root, text=True, capture_output=True,
                                    env={**os.environ, "DARWINDEX_NODE_REPORT": str(report),
                                         "DARWINDEX_NODE_PART": part})
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertCountEqual([json.loads(row)["file"] for row in report.read_text().splitlines()], expected)

    def test_browser_profiles_use_relative_paths_and_keep_required_servers(self):
        www = ["website.spec.ts", "e2e/www/nav/admin.spec.ts"]
        admin = ["admin.spec.ts", "admin-session.spec.ts", "e2e/admin/website.spec.ts"]
        player = www + ["login.spec.ts", "e2e/h5/nav/admin.spec.ts"]
        camera = ["camera.spec.ts"]
        player += ["e2e/h5/camera.spec.ts"]
        night = ["nightly.ts", "e2e/www/nightly.ts"]
        for path in [*player, *camera, *admin, *night]:
            self.write("tests/" + path, "import {test} from '@playwright/test'; test('entry', () => {})")
        self.write("tests/camera.spec.ts", """import {test} from '@playwright/test'
test('integration', () => {})
test('mocked', {tag: '@mock'}, () => {})
""")
        for profile, expected, ports in [
            ("www", www, [3043, 3000]), ("h5", player + camera, [3043, 3000, 56324]),
            ("camera-mock", camera, [3000]), ("camera-live", camera, [3000, 56324]),
            ("camera", camera, [3000, 56324]), ("player", player, [3043, 3000, 56324]),
            ("admin", admin, [56324, 3048]), ("application", player + camera + admin, [3043, 3000, 56324, 3048]),
            ("nightly", night, [3043, 3000, 3048]),
        ]:
            with self.subTest(profile=profile):
                raw = inventory.list_browser(profile, self.root)
                if profile in ("camera-mock", "camera-live"):
                    self.assertEqual([spec["title"] for _, spec in inventory.specs(raw)],
                                     ["mocked" if profile == "camera-mock" else "integration"])
                self.assertCountEqual([suite["file"] for suite in raw["suites"]], expected)
                config = "ci/metrics/playwright.config.ts" if profile == "nightly" else "playwright.config.ts"
                script = f"import c from './{config}'; console.log(JSON.stringify(c.webServer.map(s=>s.port)))"
                actual = subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "-e", script],
                                                 cwd=self.root, env={**os.environ, "DARWINDEX_E2E": profile})
                self.assertEqual(json.loads(actual), ports)
                self.assertEqual(raw["config"]["workers"], 1)


if __name__ == "__main__":
    unittest.main()
