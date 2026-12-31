# Zarify Shop — Kazakhstan & Belarus Cloud Providers

> **Date:** 2026-10-09 · **Why:** Yandex Cloud refuses every Compute create in our Russian cloud ("Resource allocation is restricted", support ticket pending), so the owner asked what Kazakhstan or Belarus could offer instead.
> **Rates (Bank of Russia, 2026-10-03):** 100 ₸ = 18.89 ₽ · 1 BYN = 27.76 ₽. Prices include the local VAT unless marked otherwise (KZ 16%, BY 20%).
> **Companions:** `2026-10-08-cloud-provider-cost-comparison.md` (Russian providers) · `2026-10-07-yandex-cloud-and-rustore.md` (current deployment).

## TL;DR

- **The law decides this before price does.** Zarify sells to Russian buyers: payments go through YooKassa and the app ships to RuStore. The Russian data-localization rule (152-ФЗ, art. 18 p. 5) requires their personal data to be **recorded and stored first in a database located in Russia**. Our database lives on the app server. A Kazakhstan or Belarus server would therefore break the rule.
  - The penalty is **1–6 M ₽** for a legal entity and **6–18 M ₽** for a repeat (КоАП 13.11).
  - Roskomnadzor can also block the site.

  A foreign server is only lawful as a **copy**, such as a standby or backup, after notifying Roskomnadzor of the cross-border transfer.
- **So for the current business: don't move production to KZ/BY.** Wait for Yandex support, or move to a Russian provider. Selectel, for example, ports our stack in about a day (see the 10-08 comparison).
- **If the buyers turn out to be mostly outside Russia**, or the operator is a Kazakh or Belarusian company, the best options are:
  1. **Yandex Cloud, Kazakhstan region (`kz1`)**: the same platform, so our deploy code moves almost unchanged. About **≈ 3.9k ₽/month**, roughly 30% above the Russian region. It accepts non-residents of Kazakhstan.
  2. **Servercore KZ** (Selectel's international brand, Almaty Tier III): cloud servers, managed PostgreSQL and S3, priced in tenge. About **≈ 3.1–3.9k ₽/month**. It needs the deploy adapted: no Lockbox and no OIDC federation.
  3. **Belarus, hoster.by**: the cheapest VM (≈ 4.2k ₽/month, −30% for the first 6 months) with unmetered traffic. Its S3 is unpriced and paying from Russia is unclear. **beCloud** (state-owned) has cheap S3 but a ≈ 6.5k ₽ VM.

---

## 1. What we need (current single-server production)

| Need | Detail |
|---|---|
| VM | 2 vCPU (50% share is enough), 4 GB RAM, 40 GB SSD, Ubuntu 24.04, static public IPv4, ports 80/443 |
| Object storage (S3 API) | Public-read media bucket (~20 GB, ~100 GB/month egress) + private backups bucket (versioning + expiry nice to have) |
| Container registry | 3 app images + 4 mirrored images (~5 GB). Docker Hub/GHCR work from KZ/BY, so a provider registry is optional there |
| Secrets | Today Lockbox, read by the VM's own identity. Elsewhere: GitHub environment secrets rendered into `.env` by the runner |
| CI auth | Today GitHub OIDC → Yandex workload identity (no stored keys). Elsewhere: a scoped registry/S3 key in GitHub secrets |
| Later | Managed PostgreSQL (2 vCPU / 4–8 GB) once there are paying customers |
| Business | Payable by a Russian company (or individual); acceptable latency to Russian users |

## 2. Legal fit (read first)

| Question | Russia (152-ФЗ) | Kazakhstan | Belarus |
|---|---|---|---|
| Can the **primary** DB of Russian buyers live here? | Must be in Russia (localization, art. 18 p. 5) | **No** | **No** |
| Can a **copy** live here? | Yes, after a cross-border transfer notice to Roskomnadzor (art. 12; required since 2023-03-01) | Kazakhstan was on the RKN "adequate protection" list. Re-check after **265-ФЗ of 2026-07-26** tightened the criteria | Status on the list not confirmed; check before relying on it |
| Local rules | — | KZ citizens' data must be stored in KZ (relevant only for KZ buyers) | Belarusian personal-data law 99-З applies to BY processing |

This is a summary for planning, not legal advice. Confirm with a lawyer who serves the operator, i.e. the client's legal entity.

## 3. Shortlist and monthly cost for our server

Same footprint everywhere:
- VM 2 vCPU / 4 GB / 40 GB SSD + IPv4;
- S3 20 GB with ~100 GB/month egress;
- registry 5 GB where offered.

| Provider (location) | Monthly ≈ | ₽ ≈ | Basis |
|---|---|---|---|
| **Yandex Cloud ru-central1** (today, for reference) | — | **2,960** | Billing API SKUs, RUB: 50% vCPU 0.75, RAM 0.33 /h, SSD 0.0199 /GB·h, IP 0.27 /h; 100 GB VM + 100 GB S3 egress free |
| **Yandex Cloud kz1** (Karaganda, zone `kz1-a`) | ≈ 20,800 ₸ | **≈ 3,930** | KZ docs examples: 100% vCPU 8.70 ₸/h, RAM 2.33 ₸/h. kz1 rates ≈ 1.4× the ru-central1 tenge list, applied to 50% vCPU, SSD and IP. **Estimate; confirm in `kz.console.yandex.cloud`** |
| **Servercore KZ** (Almaty, «Сайрам» Tier III) | ≈ 16,500–20,500 ₸ | **≈ 3,100–3,900** | VM unit prices sit only in the calculator. Range derived from its DBaaS rates (vCPU 4,704 ₸, RAM 2,108 ₸/GB, IP 1,446 ₸ per month) and Selectel's VM/DBaaS ratio. 3 TB VM traffic included. S3 15.6 ₸/GB, egress ≈ 12.45 ₸/GB |
| **VK Cloud KZ** | ≈ 28,100 ₸ | **≈ 5,310** | Official price list (VAT incl., per 30 days): Legacy vCPU 6,845.66 ₸, RAM 1,789.71 ₸/GB, SSD 107.38 ₸/GB, IPv4 1,521.26 ₸; S3 18.79 ₸/GB + 10.74 ₸/GB egress. Datacenter location not stated |
| **hoster.by** (Minsk) | ≈ 150 BYN | **≈ 4,170** (first 6 months ≈ 2,920) | Calculator: 1 vCPU/1 GB/10 GB/IP = 36.28 BYN at −30%. Scaled linearly to 2/4/40. Unmetered traffic at 300 Mbit/s. S3 offered, price not published. VAT not stated |
| **A1 / А1 ИКТ сервисы** (Minsk) | ≈ 155 BYN + IP/traffic | **≈ 4,320+** | Datacenter calculator: vCPU 17.925, RAM 17.925 BYN/GB per month, Tier-2 disk 0.55 BYN/GB, ex VAT; IP and traffic unpriced. Cloud Flex (PAYG) and S3 exist |
| **beCloud** (state operator; also sold as MTS Cloud BY) | ≈ 212–234 BYN | **≈ 5,880–6,460** | "Хост 2/4" 211.82 BYN incl. VAT with 1 IP and a 100 Mbit/s port; extra disk 0.52 BYN/GB if the base disk is small. Object storage 0.064 BYN/GB |

**Not costed** (no public prices for our configuration, or no S3):
- PS Cloud (ps.kz): the largest local IaaS, with S3 "from 6 ₸/GB".
- QazCloud / Kazakhtelecom: enterprise, quote only.
- Hoster.kz: VPS, e.g. "Cloud 2-2-50" at 6,200 ₸.
- oblako.kz: VMs from 5,860 ₸, S3 from 13.5 ₸/GB.
- Timeweb Cloud KZ: a Russian provider with a KZ location; an aggregator quotes 5,600 ₽ for 2/4/50; its S3 sits in Russia.
- Serverspace: Almaty, Kazteleport; S3 location not confirmed.
- ActiveCloud BY: corporate, quote only.

## 4. Fit beyond price

| | Yandex kz1 | Servercore KZ | VK Cloud KZ | hoster.by | A1 BY | beCloud |
|---|---|---|---|---|---|---|
| S3 | ✅ `storage.yandexcloud.kz` | ✅ (Almaty per launch news; site lists it under Tashkent — confirm) | ✅ | ✅ (unpriced) | ✅ | ✅ |
| Container registry | ✅ `cr.yandexcloud.kz` | not confirmed | not confirmed | ❌ → GHCR | ❌ → GHCR | ❌ → GHCR |
| Secrets service | ✅ Lockbox | ❌ | ❌ | ❌ | ❌ | ❌ |
| GitHub OIDC (no stored keys) | not verified in kz1 | ❌ | ❌ | ❌ | ❌ | ❌ |
| Managed PostgreSQL | ✅ (zone `kz1-a` only) | ✅ | ✅ ("Базы данных") | "secure cloud DBs" (new, unpriced) | not seen | not seen |
| Billing | per second, ₸ | per hour, ₸ | per minute, ₸ | per second, BYN | monthly (daily accrual), BYN | monthly, BYN |
| Russian payer | ✅ non-residents of RK allowed; card/SBP (personal) or bank transfer (business); contractor ТОО «Облачные Сервисы Казахстан» | card or transfer; eligibility of RU entities not stated — ask sales | KZ entity — ask | Visa/MC/Belkart/ERIP; RU cards not listed — ask about transfer | ask | ERIP/BYN — ask |
| Latency to Moscow (approx.) | ~45–55 ms | ~50–60 ms | — | ~10–15 ms | ~10–15 ms | ~10–15 ms |
| Porting effort from today | **½–1 day**: new region + billing; KZ endpoints; re-create SA/registry/buckets/Lockbox | 1–2 days: GHCR or a provider registry, GitHub secrets → `.env`, S3 keys, no metadata identity | 1–2 days (as Servercore) | 1–2 days | 1–2 days | 1–2 days |

A Russian company paying a KZ/BY provider for these services usually owes the Russian VAT itself, as a tax agent: under EAEU rules, the place of supply is the buyer's country. The provider should then invoice without local VAT, so the effective price is close to the table above. Confirm this with the accountant.

## 5. Recommendation

1. **Russian buyers (the current plan): stay in Russia.**
   - Keep the Yandex support ticket open. If it isn't resolved within a few days, move to **Selectel or Cloud.ru**. Both were priced in the 10-08 comparison at ≈ 3k ₽/month for this footprint.
   - Our `deploy/prod` stack is plain docker compose, so the move costs about a day. The work is to swap Lockbox for GitHub secrets, `cr.yandex` for the provider registry or GHCR, and the S3 endpoint.
2. **Need a foreign location anyway** (a disaster-recovery copy, or a Kazakhstan launch): **Yandex Cloud kz1**. It runs the same code and has Lockbox, a registry and managed PostgreSQL. Before any personal data is copied there, file the cross-border notice with Roskomnadzor.
3. **Operator is a Kazakh company with Kazakh buyers:** Yandex kz1 for zero porting, or **Servercore KZ** for the lower bill.
4. **Belarus** only makes sense for a Belarusian operator. Among Belarusian options, hoster.by is the cheapest and A1 the most "enterprise". None of them offers a registry, a secrets store or managed PostgreSQL that fits us out of the box.

## 6. Open questions before any switch

- **Who is the operator** (the legal entity that owns the buyers' data), and in which countries do the buyers live? This decides §2.
- **Yandex kz1:**
  - the billing currency for a Russian payer;
  - whether workload identity federation exists in kz1;
  - real prices from the kz console.
- **Servercore:**
  - whether a Russian legal entity can contract;
  - S3 availability in Almaty;
  - VM unit prices.
- **Belarusian providers:** payment by transfer from a Russian company, and the S3 price at hoster.by.

## Sources

- **Yandex Cloud:**
  - [Regions (kz1, separate console and billing)](https://yandex.cloud/ru-kz/docs/overview/concepts/region)
  - [Billing accounts in the KZ region](https://yandex.cloud/ru-kz/docs/billing/concepts/billing-account)
  - [Compute pricing, KZ site (tenge examples)](https://yandex.cloud/ru-kz/docs/compute/pricing)
  - [Managed PostgreSQL in kz1-a](https://yandex.cloud/ru-kz/docs/managed-postgresql/operations/cluster-create)
  - [Registry endpoint `cr.yandexcloud.kz`](https://yandex.cloud/ru-kz/docs/vpc/tutorials/vpc-cr-access)
  - [KZ pricing unchanged in the 2026 update](https://yandex.cloud/en/blog/pricing-update-2026)
  - Billing API SKU catalogue (KZT/RUB), fetched 2026-10-09
- **Servercore:**
  - [Cloud servers in Kazakhstan](https://servercore.kz/services/cloud-servers/)
  - [PostgreSQL calculator](https://servercore.kz/services/cloud-databases/cloud-databases-postgresql/)
  - [Kazakhstan launch](https://servercore.com/ru/blog/news/servercore-vyhodit-na-rynok-kazahstana/)
  - [S3 in Almaty](https://the-tech.kz/zapusk-s3-servercore-v-kazahstane-kak-oblachnye-hranilishha-pomogayut-biznesu-upravlyat-dannymi-effektivnee/)
- **VK Cloud KZ:** [price list](https://vkcloud.kz/pricelist/)
- **Other Kazakhstan providers:**
  - [PS Cloud S3](https://www.ps.kz/en/hosting/cloud-storage)
  - [oblako.kz](https://oblako.kz/)
  - [Hoster.kz plans](https://www.whtop.com/plans/hoster.kz/155166)
  - [Serverspace in KZ](https://www.lada.kz/company_news/110961-mezhdunarodnyy-oblachnyy-provayder-serverspace-vyshel-na-rynok-kazahstana.html)
  - [Timeweb KZ (aggregator)](https://hostinghub.ru/top/vds/deshevyj-vps-kazakhstan)
- **Belarus:**
  - [hoster.by cloud server](https://hoster.by/service/cloud/server/)
  - [A1 calculator](https://a1digital.by/calculator/)
  - [A1 Cloud Flex](https://a1digital.by/services/cloud-flex/)
  - [beCloud tariffs](https://becloud.by/customers/tariffs/)
  - [MTS Cloud BY](https://cloud.mts.by/)
- **Law:**
  - [Localization and cross-border transfer](https://ppt.ru/art/personal-data/transgranichnaya-peredacha-personalnykh-dannykh)
  - [265-ФЗ of 2026-07-26](https://ppt.ru/obzory/vstupaet-v-silu/federalnyy-zakon-26-07-2026-265-fz)
  - [Kazakhstan on the RKN adequacy list](https://newtimes.kz/obshchestvo/57294-kazakhstan-vklyuchili-v-spisok-stran-s-adekvatnoj-zashchitoj-prav-sub-ektov-personalnykh-dannykh)
  - [Localization fines (EPAM Law)](https://epamlaw.com/storage/files/documents/insights/Legal%20Alert_Введены%20значительные%20штрафы%20за%20нарушение%20правила%20о%20локализации%20персональных%20данных.pdf)
- **Exchange rates:**
  - [KZT](https://ratestats.com/tenge/2026/10/)
  - [BYN](https://ratestats.com/belarusian-ruble/2026/10/)
