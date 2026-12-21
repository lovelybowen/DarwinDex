"""Omit only static operations proved identical in both generated OpenAPI documents."""
from decimal import Decimal
import json
from pathlib import Path
import re
import sys


class Unsupported(Exception):
    """Use the original documents for openapi-diff."""


def require(condition):
    if not condition:
        raise Unsupported


def unique_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return result


def invalid_number(value):
    raise ValueError(f"Invalid JSON number: {value}")


def integer(token):
    return Decimal(token) if token == "-0" else int(token)


def load(file):
    return json.loads(file.read_text(encoding="utf-8"), object_pairs_hook=unique_object,
                      parse_constant=invalid_number, parse_float=Decimal, parse_int=integer)


def references(value, schemas):
    # Generated contracts use integers. Leave other numbers in the original files.
    require(not isinstance(value, Decimal))
    if isinstance(value, list):
        for item in value:
            yield from references(item, schemas)
    if isinstance(value, dict):
        for key, item in value.items():
            if key == "$ref":
                require(len(value) == 1 and isinstance(item, str))
                match = re.fullmatch(r"#/components/schemas/([A-Za-z0-9_.-]+)", item)
                require(match and match[1] in schemas)
                yield match[1]
            else:
                require(not key.startswith("$"))
                require(key not in {"discriminator", "operationRef", "links", "callbacks", "externalValue"})
                yield from references(item, schemas)


def validate(doc):
    require(isinstance(doc, dict) and doc.get("openapi") == "3.0.3")
    info = doc.get("info")
    require(isinstance(info, dict) and all(isinstance(info.get(k), str) for k in ("title", "version")))
    components = doc.get("components")
    require(isinstance(components, dict) and isinstance(components.get("schemas"), dict))
    schemas = components["schemas"]
    require(all(isinstance(schema, dict) for schema in schemas.values()))
    paths = doc.get("paths")
    require(isinstance(paths, dict))
    for path, methods in paths.items():
        require(re.fullmatch(r"(/([A-Za-z0-9_-]+|\{[A-Za-z0-9_-]+\}))+", path))
        require(isinstance(methods, dict) and methods)
        for method, operation in methods.items():
            require(method in {"get", "post", "delete", "patch", "put"} and isinstance(operation, dict))
            responses = operation.get("responses")
            require(isinstance(responses, dict) and responses)
            for status, response in responses.items():
                require(re.fullmatch(r"[1-5][0-9]{2}|default", status))
                require(isinstance(response, dict) and isinstance(response.get("description"), str))

    metadata = {**doc, "components": {k: v for k, v in components.items() if k != "schemas"}}
    del metadata["paths"]
    require(not set(references(metadata, schemas)))
    dependencies = {name: set(references(value, schemas)) for name, value in schemas.items()}
    path_refs = {path: set(references(value, schemas)) for path, value in paths.items()}
    return json.dumps(metadata), dependencies, path_refs


def identical_paths(before, after):
    metadata, dependencies, path_refs = validate(before)
    current_metadata, _, _ = validate(after)
    require(metadata == current_metadata)
    previous = before["components"]["schemas"]
    current = after["components"]["schemas"]
    # Comparing serialized values keeps JSON booleans distinct from integers.
    unchanged = {name for name in previous if json.dumps(previous[name]) == json.dumps(current.get(name))}
    # A change anywhere in a cycle excludes every schema that reaches it.
    while True:
        proven = {name for name in unchanged if dependencies[name] <= unchanged}
        if proven == unchanged:
            break
        unchanged = proven
    return [path for path, refs in path_refs.items()
            if "{" not in path and refs <= unchanged
            and json.dumps(before["paths"][path]) == json.dumps(after["paths"].get(path))]


def main(previous, current, output):
    try:
        before, after = load(previous), load(current)
        paths = identical_paths(before, after)
    except Unsupported:
        return
    if paths:
        for doc, name in ((before, "previous.json"), (after, "current.json")):
            for path in paths:
                del doc["paths"][path]
            (output / name).write_text(json.dumps(doc), encoding="utf-8")
        print("Proved identical paths:", *paths)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
