#!/usr/bin/env python3
"""
AYTU+ — Cloudflare R2 usage monitor (voice-model backup bucket).

Reports storage + object counts against the R2 FREE tier and warns before
anything could ever cost money:

  R2 free tier (per month): 10 GB storage · 1M Class A ops · 10M Class B ops
  R2 egress:                always FREE (that's why we chose R2)
  Billing guard:            R2 only charges beyond the free tier AND only if a
                            payment method is attached. With no card on file
                            the bucket simply pauses — no surprise bills.
                            (Check Billing in the Cloudflare dashboard to
                            confirm no payment method is attached.)

Usage:
  python3 scripts/r2-usage.py            # reads R2_KEY/R2_SECRET env or flags
"""
import argparse
import os
import sys

try:
    import boto3
    from botocore.config import Config
except ImportError:
    sys.exit("pip install boto3 first")

FREE_STORAGE = 10 * 1024**3  # 10 GB
FREE_CLASS_A = 1_000_000     # writes/lists per month
FREE_CLASS_B = 10_000_000    # reads per month


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--key", default=os.environ.get("R2_KEY", ""))
    p.add_argument("--secret", default=os.environ.get("R2_SECRET", ""))
    p.add_argument("--endpoint", default=os.environ.get(
        "R2_ENDPOINT",
        "https://a8842cb0e8f810f21b479c7da852df17.r2.cloudflarestorage.com"))
    p.add_argument("--bucket", default=os.environ.get("R2_BUCKET", "aytu"))
    args = p.parse_args()
    if not args.key or not args.secret:
        sys.exit("R2_KEY / R2_SECRET required (see upload/APIKeys.txt)")

    s3 = boto3.client("s3", endpoint_url=args.endpoint,
                      aws_access_key_id=args.key, aws_secret_access_key=args.secret,
                      config=Config(signature_version="s3v4", region_name="auto"))

    total = 0
    count = 0
    token = None
    while True:
        kw = {"Bucket": args.bucket}
        if token:
            kw["ContinuationToken"] = token
        r = s3.list_objects_v2(**kw)
        for o in r.get("Contents", []):
            total += o["Size"]
            count += 1
        if not r.get("IsTruncated"):
            break
        token = r.get("NextContinuationToken")

    pct = 100 * total / FREE_STORAGE
    print(f"bucket      : {args.bucket}")
    print(f"objects     : {count}")
    print(f"storage     : {total/1024**2:8.1f} MB  ({pct:4.1f}% of the 10 GB free tier)")
    print(f"class A/B   : not billable below {FREE_CLASS_A:,} / {FREE_CLASS_B:,} ops per month")
    print(f"egress      : FREE on R2 (unlimited)")
    status = "OK — well within the free tier, $0.00" if pct < 90 else "WARNING — above 90% of free storage"
    print(f"status      : {status}")
    print()
    print("billing guard: R2 cannot charge without a payment method attached")
    print("  (dashboard → Billing → Payment methods — keep it empty to hard-cap costs).")
    print("  Worker mirror requests: 100k/day free (see Workers dashboard).")

    return 1 if pct >= 90 else 0


if __name__ == "__main__":
    sys.exit(main())
