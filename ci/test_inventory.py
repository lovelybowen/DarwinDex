"""Check omissions against the reviewed, pre-migration inventory."""
import unittest

import inventory


class InventoryTests(unittest.TestCase):
    def test_node_same_total_cannot_hide_a_missing_case(self):
        cases = [dict(file=file, title=title, passed=True)
                 for file, titles in inventory.CASES["node"].items() for title in titles]
        self.assertTrue(inventory.node_matches(cases, len(cases)))
        cases[0] = cases[1]
        self.assertFalse(inventory.node_matches(cases, len(cases)))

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
