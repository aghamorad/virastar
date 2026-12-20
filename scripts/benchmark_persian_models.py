#!/usr/bin/env python3
"""Benchmark Persian proofreading & rewriting models against the same 12 messy cases.

Works against any OpenAI-compatible endpoint (Ollama, oMLX, LM Studio) or the
hosted Virastar Cloudflare Worker.

Examples:
  python3 scripts/benchmark_persian_models.py --url http://127.0.0.1:11434/v1 --model ibnsina-1.5b
  python3 scripts/benchmark_persian_models.py --url http://127.0.0.1:11434/v1 --model ibnsina-3b
  python3 scripts/benchmark_persian_models.py --url http://127.0.0.1:8000/v1 --model Qwen3.8-27B-4bit
  python3 scripts/benchmark_persian_models.py --worker https://virastar-edit.kharkhan.workers.dev/edit
"""

import argparse
import json
import re
import time
import urllib.request

ZWNJ = "\u200c"

CASES = [
    ("tashih", "سلام استاد خسته نباشین من تمرین این هفته رو فرستادم کی جواب میدین ممنون.", ["را", "می"]),
    ("tashih", "من می خواهم فردا به کتاب خانه بروم و کتاب ها را پس بدهم", [f"می{ZWNJ}خواهم", f"کتاب{ZWNJ}ها"]),
    ("tashih", "اين كتاب خيلي خوب است و قيمت ان ١٢٠ هزار تومان مي باشد", ["این", "کتاب", "۱۲۰"]),
    ("tashih", "سلام, حالت چطوره? من امروز نمیتونم بیام...", ["،", "؟", "…"]),
    ("tashih", "بهترين راه حل براي اين مشكل صبر و حوصله است", ["بهترین", "این", "مشکل"]),
    ("tashih", "آنها دارند می روند خانه و من هنوز در میدان ایستاده ام", [f"می{ZWNJ}روند", "میدان"]),
    ("rasmi", "سلام آقای مدیر میشه هفته بعد سه شنبه و چهارشنبه مرخصی بگیرم؟", ["مرخصی", "سه‌شنبه"]),
    ("rasmi", "ببخشید دیر شد فایل پروژه رو الان براتون ایمیل کردم", ["پروژه", "ارسال"]),
    ("edari", "میخوام یه نامه بزنم به بخش مالی که حقوق ماه پیشم هنوز نیومده", ["حقوق"]),
    ("khodmani", "احتراماً به استحضار می‌رساند جلسه فردا رأس ساعت ۱۰ برگزار می‌گردد.", ["۱۰"]),
    ("tashih", "می که نوشیدم تلخ بود ولی می خواهم باز هم امتحان کنم", ["می که", f"می{ZWNJ}خواهم"]),
    ("tashih", "عدد ۳.۵ درصد رشد نشان می دهد که اوضاع بهتر شده است .", ["۳.۵", f"می{ZWNJ}دهد"]),
]

PROMPTS = {
    "tashih": "متن فارسی را فقط اصلاح کن: غلط‌های املایی، نیم‌فاصله، حروف عربی و نشانه‌گذاری را درست کن. معنا و لحن را حفظ کن. فقط متن اصلاح‌شده را برگردان.",
    "rasmi": "این متن را به فارسی رسمی، مودبانه و حرفه‌ای بازنویسی کن. معنا و اعداد را حفظ کن. فقط متن بازنویسی‌شده را برگردان.",
    "edari": "این متن را به زبان اداری رسمی و محترمانه بازنویسی کن. معنا را حفظ کن. فقط متن بازنویسی‌شده را برگردان.",
    "khodmani": "این متن را به فارسی خودمانی و روان روزمره بازنویسی کن. معنا و اعداد را حفظ کن. فقط متن بازنویسی‌شده را برگردان.",
}

FOREIGN_RE = re.compile(r"[\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF]")


def call_openai(url: str, model: str, system: str, user: str) -> str:
    payload = json.dumps({
        "model": model,
        "temperature": 0.1,
        "max_tokens": 256,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{url.rstrip('/')}/chat/completions",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    text = data["choices"][0]["message"]["content"]
    return re.sub(r"<think>[\s\S]*?</think>", "", text, flags=re.I).strip()


def call_worker(endpoint: str, model: str, system: str, user: str) -> str:
    payload = json.dumps({
        "model": model,
        "stream": False,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "VirastarBenchmark/3.0",
            "Origin": "https://aghamorad.github.io",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if data.get("text"):
        return str(data["text"]).strip()
    if data.get("response"):
        return str(data["response"]).strip()
    choices = data.get("choices") or []
    if choices and isinstance(choices[0], dict):
        msg = choices[0].get("message") or {}
        if msg.get("content"):
            return str(msg["content"]).strip()
    return ""


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", help="OpenAI-compatible base URL (e.g. http://127.0.0.1:11434/v1)")
    parser.add_argument("--worker", help="Virastar Worker /edit endpoint URL")
    parser.add_argument("--model", default="@cf/meta/llama-3.3-70b-instruct-fp8-fast")
    args = parser.parse_args()

    if not args.url and not args.worker:
        parser.error("Provide either --url or --worker")

    passed = 0
    foreign = 0
    total_ms = 0.0

    for idx, (mode, text, expected) in enumerate(CASES, 1):
        t0 = time.perf_counter()
        try:
            out = (
                call_openai(args.url, args.model, PROMPTS[mode], text)
                if args.url
                else call_worker(args.worker, args.model, PROMPTS[mode], text)
            )
            dt = (time.perf_counter() - t0) * 1000
        except Exception as exc:
            print(f"[{idx:02d}] ERROR ({mode}): {exc}")
            continue

        total_ms += dt
        has_foreign = bool(FOREIGN_RE.search(out))
        if has_foreign:
            foreign += 1
        missing = [tok for tok in expected if tok not in out]
        ok = not missing and not has_foreign and len(out) > 0
        if ok:
            passed += 1
        flag = "PASS" if ok else f"MISS {missing}" + (" FOREIGN" if has_foreign else "")
        print(f"[{idx:02d}] {mode:8s} {dt:6.0f}ms | {flag:28s} | {out}")

    avg = total_ms / max(len(CASES), 1)
    print(f"\nSummary ({args.model}): {passed}/{len(CASES)} PASS | foreign_script={foreign} | avg={avg:.0f}ms")


if __name__ == "__main__":
    main()
