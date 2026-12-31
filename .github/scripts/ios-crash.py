"""Prints the useful part of macOS crash reports (.ips): why, and where."""
import json
import sys

for path in sys.argv[1:]:
    with open(path) as file:
        file.readline()  # a header of its own
        report = json.load(file)
    images = report.get("usedImages", [])

    def frames(items):
        for item in items[:45]:
            image = images[item["imageIndex"]].get("name", "?") if item.get("imageIndex") is not None else "?"
            print(f"  {image:32.32} {item.get('symbol', hex(item.get('imageOffset', 0)))[:180]}")

    print(f"== {path.rsplit('/', 1)[-1]}")
    for key in ("exception", "termination", "asi", "vmRegionInfo"):
        if report.get(key):
            print(f"{key}: {json.dumps(report[key], ensure_ascii=False)[:3000]}")
    if report.get("lastExceptionBacktrace"):
        print("exception thrown at:")
        frames(report["lastExceptionBacktrace"])
    for thread in report.get("threads", []):
        if thread.get("triggered"):
            print(f"crashed thread {thread.get('name') or thread.get('queue') or ''}:")
            frames(thread.get("frames", []))
