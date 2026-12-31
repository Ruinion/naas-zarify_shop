# Zarify Shop — Cloud Provider Comparison & Cost Estimate (1,000 MAU)

> **Date:** 2026-10-08 · **Prices:** official sources collected today, **RUB incl. VAT 22%**, 1 month = 730 h.
> **Providers:** Yandex Cloud · Cloud.ru Evolution · Selectel. **Companion:** `2026-10-07-yandex-cloud-and-rustore.md` (architecture).

## TL;DR

- At 1,000 monthly active users, Zarify costs about **6,600–7,500 ₽/month for production** on any of the three providers. **Production + staging** comes to **8,200–9,500 ₽/month**, i.e. **≈ 98–115 thousand ₽/year**. The spread between providers is ~15%, roughly **1,000–1,400 ₽/month**.
- **Price does not decide this; fit does.** The managed PostgreSQL is about half the bill everywhere. The app itself fits on one 2 vCPU / 4 GB VM with a lot of headroom.
- **Recommendation: stay with Yandex Cloud** (setup has already started), for three reasons:
  - It has the best match for the deployment plan: GitHub OIDC federation, Lockbox for secrets, and a burstable managed-PostgreSQL class.
  - It includes 100 GB of free outgoing traffic each from VMs and from storage.
  - It is ~1,000–1,400 ₽/month dearer than the others, and two cheap levers close most of that gap (§6).
- **When each alternative wins:**
  - **Selectel** if minimising cost matters most: a 650 ₽/month staging VPS and 3 TB of free traffic.
  - **Cloud.ru** if the catalogue becomes media-heavy: 10 TB/month of free storage egress, the cheapest managed PostgreSQL per GB of RAM.

---

## 1. What the app needs (load model for 1,000 MAU)

Zarify is a B2B wholesale shop:
- an Android app (RuStore);
- a web storefront (Next.js);
- an admin panel (Next.js);
- an API (NestJS + socket.io chat, a currency cron);
- PostgreSQL;
- Redis (refresh tokens, rate limits);
- S3 for product media.

**Assumptions:**

| Metric | Value | Basis |
|---|---|---|
| MAU / DAU | 1,000 / ~200 | DAU/MAU ≈ 20% for a B2B ordering tool |
| Sessions / month | ~12,000 | 200 DAU × 2 sessions × 30 days |
| API requests / month | ~0.7–1 M (avg 0.3 rps, peak ~5–10 rps) | ~60 calls per session: catalog, cart sync, prices, orders |
| Concurrent WebSocket (chat) | ≤ 50 | Buyers online + managers |
| Catalog media stored | **20 GB** | ~2,000 SKUs × 4 photos × (original + thumbnail), plus growth |
| Image requests (S3 GET) | **~1 M / month** | ~80 image requests per session, incl. revalidation |
| Image traffic out of S3 | **~100 GB / month** | ~8 MB per session after the app's image cache |
| API + web traffic out of the VM | **~50 GB / month** | JSON + server-rendered pages |
| Database size | < 2 GB (20 GB disk is ample) | Orders, chat, catalog text |
| Container images | ~5 GB | api / web / admin, ~10 tags kept |

**Capacity check:**
- API (~300 MB RAM), two Next.js servers (~250 MB each), Redis, Caddy and the OS fit in **2 GB**. A **2 vCPU / 4 GB** VM leaves more than 2× headroom.
- Peak ~10 rps is trivial for one NestJS process.
- **Scale-up triggers:** sustained VM CPU > 60%, DB CPU > 50%, or p95 API latency > 300 ms. At about **5–10k MAU**, expect first 4 vCPU / 8 GB, then a second DB host.

**Architecture costed** (as in the 10-06 and 10-07 plans):
- one VM per environment running api, web, admin, redis and Caddy;
- managed PostgreSQL in production;
- PostgreSQL in Docker on the staging VM;
- S3 bucket, container registry, one public IPv4.

There is no load balancer, Kubernetes or CDN at this scale.

---

## 2. Monthly cost by scenario (₽, VAT incl.)

### 2.1 Production, smallest managed PostgreSQL

| Component | Yandex Cloud | Cloud.ru Evolution | Selectel |
|---|---|---|---|
| VM 2 vCPU (100%) / 4 GB / 40 GB SSD | 3,355 | 2,632 | 2,943 |
| Public IPv4 | 192 | 151 ¹ | 190 |
| Managed PostgreSQL ~2 vCPU / 4 GB / 20–32 GB | 3,390 ² | 3,599 | 4,125 ³ |
| Object Storage (20 GB, 1 M GET, 100 GB out) | 87 | 9 | 247 |
| VM outgoing traffic, 50 GB | 0 (100 GB free) | 187 (3.75 ₽/GB, none free) | 0 (3 TB free) |
| Container registry, 5 GB | 17 | 10 | 17 |
| **Total / month** | **7,041** | **6,588** | **7,521** |

¹ Cloud.ru lists both "rent of a public IP" and "binding a public IP" at 0.2074 ₽/h. If both apply, add 151 ₽.
² Yandex's smallest class is **burstable**: 2 vCPU at a 50% guaranteed share. The other two give whole vCPUs.
³ Selectel "Flex" line minimum is 2 vCPU / 4 GB / 32 GB local disk.

### 2.2 Production+, managed PostgreSQL with 2 full vCPU / 8 GB (recommended once there are paying customers)

| | Yandex Cloud | Cloud.ru Evolution | Selectel |
|---|---|---|---|
| VM + IP + S3 + traffic + registry | 3,651 | 2,989 | 3,396 |
| PostgreSQL 2 vCPU 100% / 8 GB | 6,024 | 4,775 | 6,201 (Standard 2/8/64) |
| **Total / month** | **9,675** | **7,764** | **9,597** |

### 2.3 Staging (one VM, PostgreSQL in Docker, small bucket)

| | Yandex Cloud | Cloud.ru Evolution | Selectel |
|---|---|---|---|
| VM | 2,304 (2 vCPU @20%, 4 GB, 40 GB SSD) | 1,776 (2 vCPU @30%, 4 GB, 40 GB NVMe) | 650 (fixed VPS "VDS 2-4-50", 50 GB NVMe, 3 TB traffic) ⁴ |
| IP + traffic + bucket | 202 | 170 | 13 |
| **Total / month** | **2,506** | **1,946** | **663** |

⁴ Selectel's VPS line is a separate fixed-configuration product. It was not verified whether the vCPU share is guaranteed or whether a public IP is included. Confirm before ordering.

### 2.4 Year one (Production §2.1 + Staging §2.3)

| | Yandex Cloud | Cloud.ru Evolution | Selectel |
|---|---|---|---|
| Per month | 9,547 | 8,535 | 8,184 |
| **Per year** | **≈ 114,600** | **≈ 102,400** | **≈ 98,200** |

Infrastructure cost per active user: **≈ 8–10 ₽ per MAU per month**.

### 2.5 Sensitivity: what grows with users

- **Image traffic** is the line that scales. At ~10k MAU (≈ 1 TB/month of S3 egress) it costs:
  - Yandex **1,552 ₽**;
  - Selectel **1,410 ₽**;
  - Cloud.ru **0 ₽** (10 TB/month free).

  A CDN becomes worth it above that; Yandex Cloud CDN is 1.054 ₽/GB.
- **Database** is the next step up: 2 → 4 vCPU roughly doubles that line. A second host (HA) doubles it again.
- **VM** stays one instance until ~5–10k MAU. Chat is single-instance by design until the socket.io Redis adapter is added.

---

## 3. Unit prices used (₽, VAT 22% incl.)

| Resource | Yandex Cloud | Cloud.ru Evolution | Selectel |
|---|---|---|---|
| vCPU, 100% share | 1.24 /h (Intel Ice Lake) | in fixed VM configs: 2/4 = 2.97 /h, 2/8 = 5.50 /h, 4/8 = 5.94 /h | 1.0071 /h (735 /mo) |
| vCPU, partial share | 50%: 0.75 /h · 20%: 0.52 /h | 30% 2/4: 1.80 /h · 10% 2/4: 0.99 /h | — (VPS fixed configs instead) |
| RAM, per GB | 0.33 /h | (in VM config) | 0.3662 /h (267 /mo) |
| Network SSD, per GB-month | 14.53 | 11.58 (NVMe) | 10.09 (basic) · 10.48 (universal v2) |
| Public IPv4, per month | 192 | 151 (+ binding?) | 190 |
| VM egress | 100 GB free, then 1.42 /GB | 3.75 /GB (0.00366 /MB) | 3 TB free, then 0.90 /GB |
| Managed PG vCPU, per hour | 100%: 1.8792 · 50%: 1.0892 | 1.4915 | 1.40 (1,024.63 /mo) |
| Managed PG RAM, per GB-hour | 0.5072 | 0.4026 | 0.47 (342.10 /mo) |
| Managed PG disk, per GB-month | 15.91 (network SSD) | 12.29 (network SSD) | 22.11 (local disk) |
| Managed PG smallest | 2 vCPU@50% / 4 GB | per resource (minimum not published in the tariff) | Flex 2 / 4 / 32 GB; Standard 2 / 8 / 64 GB |
| S3 storage, per GB-month | 2.41 (first 1 GB free) | 1.84 (first 15 GB free) | 2.57 |
| S3 GET | 0.46 per 10k (100k free) | 0.033 per 1k (1 M free) | 0.54 per 10k |
| S3 egress | 100 GB free, then 1.68 /GB | 10 TB free, then 1.17 /GB | 1.38 /GB |
| Container registry, per GB-month | 3.34 | 1.96 | 3.30 (10 GB egress free) |
| Managed Redis/Valkey (not needed yet) | Valkey: 50% vCPU 0.9992 /h, RAM 0.46 /h | 1.3817 vCPU /h, 0.366 RAM /h | via DBaaS |

**Discounts and free offers:**
- **Yandex:** a 1-year commitment (CVoS) cuts 100% vCPU / RAM by ~15% on VMs (1.05 / 0.28) and ~22% on managed PostgreSQL (1.46 / 0.3956). Partial-share classes don't qualify. A starter grant or trial comes with the first billing account.
- **Cloud.ru:** 4,000 bonus points when a card is linked. Its free VM is **not available to organisations registered after 2026-06-30**, so it was not counted.
- **Selectel:** 30-day S3 trial.

---

## 4. Services that matter for Zarify

| Need | Yandex Cloud | Cloud.ru Evolution | Selectel |
|---|---|---|---|
| VMs with partial vCPU share (cheap staging) | ✅ 5/20/50/100% | ✅ 10/30/100% | ➖ cloud servers 100% only; cheap fixed VPS line instead |
| Managed PostgreSQL | ✅ incl. burstable classes; backups free up to disk size | ✅ "Стандарт"/"Бизнес" types | ✅ PostgreSQL 15–18; Standard / Flex / HighFreq lines |
| Managed Redis / Valkey | ✅ Valkey | ✅ Redis | ✅ (DBaaS) |
| S3 object storage | ✅ | ✅ (largest free allowance) | ✅ (UZ-1 152-FZ stated) |
| Container registry | ✅ | ✅ Artifact Registry | ✅ |
| GitHub Actions without stored keys (OIDC) | ✅ Workload Identity Federation | not verified | not verified |
| Secrets store | ✅ Lockbox (≈ 20 ₽ per secret version/month) | not verified | not verified |
| DNS hosting | paid (43 ₽/zone/month + queries) | not verified | free |
| Free outgoing traffic | 100 GB (VM) + 100 GB (S3) | S3 10 TB; VM none | 3 TB per account |
| Our progress there | org, 2 clouds, `sa-admin` + key, `zarify-staging` folder (cloud blocked until billing) | none | none |

Where a cell says "not verified", the service may exist. It wasn't checked in official docs for this comparison, so treat it as an open question.

---

## 5. Recommendation

1. **Stay on Yandex Cloud** for both environments.
   - The deployment plan's security model depends on its strongest pieces: OIDC federation instead of long-lived keys, and Lockbox for runtime secrets.
   - Its burstable PostgreSQL class is the cheapest managed-DB entry point *for this load*.
   - The account work is already done.
   - The premium over the cheapest option is about **1,400 ₽/month**, and the levers in §6 recover most of it.
2. **Switch the decision if** cost per month must be minimal (→ Selectel), or media traffic grows into terabytes (→ Cloud.ru for S3, or a CDN on Yandex).
3. **Don't split providers now.** Staging on a Selectel VPS saves ~1,800 ₽/month but doubles accounts, IAM, billing and runbooks. That only pays off at a larger scale.

## 6. Cost levers (Yandex Cloud)

| Lever | Saving / month | Trade-off |
|---|---|---|
| Stop the staging VM nights and weekends (disk + IP still billed) | ~1,000–1,300 ₽ | Staging unavailable off-hours; script it in CI. |
| Staging boot disk on network HDD instead of SSD | ~440 ₽ | Slower Docker pulls and Postgres on staging. |
| 1-year CVoS on the production VM (100% vCPU + RAM) | ~420 ₽ | Commitment for 12 months. |
| Keep PostgreSQL on the 50% burstable class until load demands it | ~2,630 ₽ (vs 2 vCPU 100% / 8 GB) | CPU throttling under sustained load; watch DB CPU. |
| Cache images aggressively (`Cache-Control: immutable`, already planned) | keeps S3 egress within the free 100 GB | — |

Applying the first and third: **≈ 7,800–8,100 ₽/month** for production + staging. That's on par with the others.

---

## 7. Caveats

- Prices change. The two Russian providers republish their tariffs often (Cloud.ru's current version is dated 2026-09-28). Re-run the numbers before signing a contract.
- The usage model is an estimate. The two inputs that move the bill are **image traffic** and **database size class**. Measure both in the first month of production and re-cost.
- Cloud.ru's minimum managed-PostgreSQL configuration and its IP "binding" fee were not confirmed. Selectel's VPS CPU guarantee and IP inclusion were not confirmed either.
- None of the totals include taxes beyond VAT, support plans, or a CDN.

## Sources

- **Yandex Cloud:** prices taken from the official **Billing API SKU catalogue** (`billing.api.cloud.yandex.net/billing/v1/skus`, 1,827 SKUs, fetched 2026-10-08) and cross-checked against the docs:
  - [Compute pricing](https://yandex.cloud/ru/docs/compute/pricing)
  - [Managed PostgreSQL pricing](https://yandex.cloud/ru/docs/managed-postgresql/pricing)
  - [Object Storage pricing](https://yandex.cloud/ru/docs/storage/pricing)
  - [VPC pricing](https://yandex.cloud/ru/docs/vpc/pricing)
- **Cloud.ru tariff appendices** (version 260918, effective 2026-09-28):
  - [Evolution Compute №7.EVO.1](https://cloud.ru/documents/tariffs/evolution/evolution-compute)
  - [Managed PostgreSQL №7.EVO.4](https://cloud.ru/documents/tariffs/evolution/managed-postgresql)
  - [Object Storage №7.EVO.3](https://cloud.ru/documents/tariffs/evolution/object-storage)
  - [Managed Redis №7.EVO.16](https://cloud.ru/documents/tariffs/evolution/managed-redis)
  - [Artifact Registry №7.EVO.6](https://cloud.ru/documents/tariffs/evolution/artifact-registry)
  - free tier: [VM free tier](https://cloud.ru/docs/evolution/overview/topics/free-tier__virtual-machines)
- **Selectel:**
  - [price list](https://selectel.ru/prices/) and its public price endpoints (`api.selectel.ru/prices/{storage,vpc,dbaas}`)
  - [VPS/VDS](https://selectel.ru/services/cloud/vps-vds/)
  - [S3 pricing model](https://docs.selectel.ru/s3/about/payment/)
  - [cloud server pricing and 3 TB traffic](https://docs.selectel.ru/cloud-servers/about/payment/)
  - [PostgreSQL configurations](https://docs.selectel.ru/managed-databases/postgresql/configurations/)
