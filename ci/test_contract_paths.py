"""Coverage of the inputs passed to openapi-diff, without npm or Docker."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("contract_paths.py").resolve()


def document():
    def response(model):
        return {"get": {"responses": {"200": {"description": "OK", "content": {
            "application/json": {"schema": {"$ref": "#/components/schemas/" + model}}
        }}}}}

    return {
        "openapi": "3.0.3",
        "info": {"title": "Test", "version": "1"},
        "components": {
            "securitySchemes": {"admin": {"type": "apiKey", "in": "cookie", "name": "admin"}},
            "parameters": {},
            "schemas": {
                "Activity": {"type": "array", "items": {"$ref": "#/components/schemas/Item"}},
                "Item": {"type": "integer", "minimum": 1},
                "Dashboard": {"type": "string"},
            },
        },
        "paths": {"/activity": response("Activity"), "/dashboard": response("Dashboard")},
    }


class ContractPaths(unittest.TestCase):
    def compare(self, before, after, invalid=False):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            out = base / "diff"
            out.mkdir()
            inputs = [base / "a.json", base / "b.json"]
            for file, value in zip(inputs, (before, after)):
                file.write_text(value if isinstance(value, str) else json.dumps(value))
            result = subprocess.run([sys.executable, SCRIPT, *inputs, out], capture_output=True, text=True)
            if invalid:
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(list(out.iterdir()))
                return
            self.assertEqual(result.returncode, 0, result.stderr)
            if not list(out.iterdir()):
                return before, after
            return tuple(json.loads((out / path).read_text()) for path in ("previous.json", "current.json"))

    def test_additions_deletions_parameters_and_templates_reach_diff(self):
        before = document()
        before["paths"]["/objects/{id}"] = deepcopy(before["paths"]["/dashboard"])
        after = deepcopy(before)
        after["paths"]["/growth"] = after["paths"].pop("/dashboard")
        after["components"]["schemas"]["Growth"] = {"type": "number"}
        old, new = self.compare(before, after)
        self.assertEqual(set(old["paths"]), {"/dashboard", "/objects/{id}"})
        self.assertEqual(set(new["paths"]), {"/growth", "/objects/{id}"})
        self.assertEqual(new["components"], after["components"])
        after["paths"]["/activity"]["get"]["parameters"] = [
            {"in": "query", "name": "days", "required": True, "schema": {"type": "integer"}}
        ]
        self.assertEqual(self.compare(before, after), (before, after))

    def test_shared_or_indirect_change_keeps_affected_operations(self):
        before = document()
        for value in (2, True):
            with self.subTest(minimum=value):
                after = deepcopy(before)
                after["components"]["schemas"]["Item"]["minimum"] = value
                old, new = self.compare(before, after)
                self.assertIn("/activity", old["paths"])
                self.assertIn("/activity", new["paths"])
        after = deepcopy(before)
        after["components"]["securitySchemes"]["admin"]["in"] = "header"
        self.assertEqual(self.compare(before, after), (before, after))

    def test_recursive_dependency_keeps_every_affected_path(self):
        before = document()
        models = before["components"]["schemas"]
        models["Item"] = {"type": "object", "properties": {
            "children": {"$ref": "#/components/schemas/Activity"},
            "value": {"$ref": "#/components/schemas/Value"},
        }}
        models["Value"] = {"type": "string"}
        after = deepcopy(before)
        after["components"]["schemas"]["Value"]["type"] = "number"
        for spec in self.compare(before, after):
            self.assertEqual(set(spec["paths"]), {"/activity"})

    def test_unknown_formats_and_fractional_numbers_keep_originals(self):
        before = document()
        for field, value in (("openapi", "3.1.0"), ("paths", []), ("x-limit", 0.25)):
            with self.subTest(field=field):
                after = {**before, field: value}
                self.assertEqual(self.compare(before, after), (before, after))

    def test_unsupported_references_cannot_prove_equality(self):
        for ref in ("#/components/schemas/Missing", "#/paths/~1dashboard", "other.json#/Item"):
            with self.subTest(ref=ref):
                before = document()
                before["components"]["schemas"]["Activity"]["items"]["$ref"] = ref
                after = deepcopy(before)
                del after["paths"]["/dashboard"]
                self.assertEqual(self.compare(before, after), (before, after))

    def test_ambiguous_or_invalid_json_blocks_verification(self):
        for text in ('{"paths":{},"paths":{}}', '{"minimum": NaN}', '{"paths":'):
            with self.subTest(text=text):
                self.compare(document(), text, invalid=True)
