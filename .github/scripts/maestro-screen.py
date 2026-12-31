"""Prints the texts that were on the screen when a Maestro flow failed.

Usage: maestro-screen.py <debug folder of the flow>
"""
import json
import pathlib
import sys


def texts(node, found):
    if isinstance(node, dict):
        for key in ("text", "accessibilityText", "hintText", "value", "title"):
            value = (node.get("attributes") or {}).get(key) if isinstance(node.get("attributes"), dict) else None
            if isinstance(value, str) and value.strip() and value not in found:
                found.append(value)
        for value in node.values():
            texts(value, found)
    elif isinstance(node, list):
        for value in node:
            texts(value, found)


for path in sorted(pathlib.Path(sys.argv[1]).rglob("*.json")):
    found = []
    texts(json.loads(path.read_text()), found)
    if found:
        print(f"on the screen ({path.name}):")
        for text in found[:120]:
            print("  |", text.replace("\n", " ⏎ ")[:160])
