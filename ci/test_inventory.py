"""Check omissions against the reviewed, pre-migration inventory."""
import json
import unittest
from unittest.mock import patch

import inventory


class InventoryTests(unittest.TestCase):
    def test_node_same_total_cannot_hide_a_missing_case(self):
        cases = [dict(file=file, title=title, passed=True)
                 for file, titles in inventory.CASES["node"].items() for title in titles]
        self.assertTrue(inventory.node_matches(cases, len(cases)))
        cases[0] = cases[1]
        self.assertFalse(inventory.node_matches(cases, len(cases)))

    def test_node_partitions_cover_each_reviewed_occurrence(self):
        data, node = (inventory.node_expected(part) for part in ("data", "node"))
        self.assertFalse(data & node)
        self.assertEqual(data + node, inventory.expected("node"))
        for part, expected in (("data", data), ("node", node)):
            cases = [dict(file=file, title=title, passed=True) for file, title in expected.elements()]
            self.assertTrue(inventory.node_matches(cases, len(cases), part))
            for invalid in (cases[:-1], cases + [cases[0]], cases + [dict(cases[0], title="new")],
                            [dict(cases[0], passed=False)] + cases[1:]):
                self.assertFalse(inventory.node_matches(invalid, len(invalid), part))

    def test_node_migration_preserves_every_title_and_checks_both_receipts(self):
        moved = inventory.migrated_node()
        cases = dict(inventory.CASES, node=moved)
        self.assertEqual(inventory.reviewed_cases(json.dumps(cases)), cases)
        self.assertCountEqual([title for _, title in inventory.expected("node").elements()],
                              [title for _, title in inventory.expected("node", cases).elements()])
        data, node = (inventory.node_expected(part, cases) for part in ("data", "node"))
        self.assertFalse({file for file, _ in data} & {file for file, _ in node})
        self.assertEqual(data + node, inventory.expected("node", cases))
        self.assertEqual({file for file, _ in node}, inventory.NODE_FILES)
        source = "tests/api/collection/save.test.ts"
        target = "tests/api/scans/acceptance.test.ts"
        title = moved[source].pop()
        for extra in ([], [title], [title, title]):
            invalid = dict(cases, node={**moved, target: moved[target] + extra})
            with self.assertRaises(ValueError):
                inventory.reviewed_cases(json.dumps(invalid))

    def test_boundary_must_exist_and_cannot_separate_identical_names(self):
        for titles in (["first"], ["first", inventory.BOUNDARY, "first"]):
            with patch.dict(inventory.CASES, node={inventory.SCAN_FILE: titles}):
                with self.assertRaises(ValueError):
                    inventory.node_expected("data")

    def test_nightly_needs_both_browsers_and_budgets_even_with_green_stats(self):
        specs = []
        for screen in ("W101", "H101", "A101"):
            for locale in ("en-US", "zh-CN"):
                for project in ("firefox", "webkit"):
                    specs.append(self.spec(project, f"{screen} {locale} › entry layout and translation"))
        for screen in ("W101", "H101"):
            specs.append(self.spec("performance", screen + " performance budget"))
        raw = dict(suites=[dict(specs=specs)], stats=dict(expected=14))
        self.assertTrue(inventory.browser_matches(raw, "nightly"))
        specs[0]["tests"][0]["results"] = []
        self.assertFalse(inventory.browser_matches(raw, "nightly"))
        specs[0] = specs[1]
        self.assertFalse(inventory.browser_matches(raw, "nightly"))
        specs.pop()
        self.assertFalse(inventory.browser_matches(raw, "nightly", listing=True))

    @staticmethod
    def spec(project, title):
        return dict(file="nightly.ts", title=title, tests=[
            dict(projectName=project, expectedStatus="passed", results=[dict(status="passed")])])
