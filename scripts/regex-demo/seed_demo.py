#!/usr/bin/env python
"""Seed a SCRATCH RegEx database with Dr Veronica's demo shop.

For proving the storefront end to end against the real RegEx backend: one
company, two pharmacies that sell (Tenara in Ruiru, Anaya in Juja), a
catalogue, and stock booked per pharmacy. Nothing here is the pharmacies' own
data. The catalogue, photographs, stock counts and branch details are read
from scripts/stub-api.mjs (the storefront's preview stand-in), so the two
cannot drift apart.

Run it with a RegEx backend that has branches (branch-tills-and-stock or
later) as the working directory, and with the environment exported first (the
app's load_dotenv never overrides a value that is already exported):

    cd <RegEx checkout>/backend
    mkdir -p /home/j/veronica/scripts/regex-demo/.data
    export DATABASE_URL=sqlite:////home/j/veronica/scripts/regex-demo/.data/veronica.db
    export TENANT_DB_MAP='{}' TENANT_REGISTRY_DB="$DATABASE_URL" REDIS_URL= \\
           SMTP_HOST= SMTP_USERNAME= SMTP_PASSWORD= MASTER_SMTP_HOST= \\
           TURNSTILE_REQUIRED=False TURNSTILE_SITE_KEY= TURNSTILE_SECRET_KEY= \\
           PUBLIC_API_ALLOW_UNKEYED=True OWNER_STATEMENTS_AUTO_SEND=false
    /home/j/RegEx/backend/venv/bin/python /home/j/veronica/scripts/regex-demo/seed_demo.py

It refuses to run unless DATABASE_URL is a SQLite file in this folder's
.data/ (ignored by git), and refuses a database that already holds a company:
delete the file to start again.

On a backend with pack sizes (app/services/pack_sizes.py, branch pack-sizes or
later) the products also get the stub's pack sizes, piece names and single
pieces, and each pharmacy its opened packs, all through the stock ledger. The
stub's piece prices are each the pack price over the pack size, which RegEx
works out by itself, so no product is given a piece price of its own. A
product with a pack name is seeded as Nextek's, because only the Nextek link
names a pack. On an older backend the products are seeded without packs.

Two things differ from the stub, on purpose:

  * The prescription-only item has a price here (RX_PRICE). The stub shows it
    at 0 so the preview cannot print one, but RegEx keeps a product with no
    price off the website altogether (app/services/website_visibility.py,
    "no_price"), so at 0 the storefront would never see it and checkout would
    refuse it for being "not available", not for needing a prescription. The
    storefront hides a prescription-only price itself.
  * Each pharmacy has an M-Pesa setup made of placeholders. RegEx offers the
    paybill method only where a till is set up well enough to prompt, and
    there are no Daraja credentials here, so the setups are fake, point at an
    address nothing listens on, and the shop's "M-Pesa prompt" switch is OFF:
    no prompt can be sent and nothing can reach Safaricom.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# The guard comes first, before the application is imported: importing it
# opens whatever database the environment names.
# ---------------------------------------------------------------------------

# The only place a database this script writes may be: beside it, ignored by git.
SCRATCH = str(Path(__file__).resolve().parent / ".data") + os.sep


def scratch_sqlite_file(url: str) -> str:
    """The SQLite file DATABASE_URL names, or exit when it is anything else."""
    from sqlalchemy.engine import make_url

    if not url:
        sys.exit("Refusing to run: DATABASE_URL is not set.")
    parsed = make_url(url)
    if parsed.get_backend_name() != "sqlite" or not parsed.database or parsed.database == ":memory:":
        sys.exit(f"Refusing to run: DATABASE_URL must be a SQLite file under {SCRATCH}, got {url!r}.")
    path = os.path.realpath(parsed.database)
    if not path.startswith(os.path.realpath(SCRATCH) + os.sep) or os.path.isdir(path):
        sys.exit(f"Refusing to run: {path} is not a file under {SCRATCH}.")
    return path


DATABASE_URL = os.environ.get("DATABASE_URL", "")
DATABASE_FILE = scratch_sqlite_file(DATABASE_URL)
if os.environ.get("TENANT_DB_MAP", "{}").strip() not in ("", "{}"):
    sys.exit("Refusing to run: TENANT_DB_MAP must be '{}' (no tenant databases).")
if os.environ.get("TENANT_REGISTRY_DB", DATABASE_URL) not in ("", DATABASE_URL):
    sys.exit("Refusing to run: TENANT_REGISTRY_DB must be the same scratch file as DATABASE_URL.")
for _mail in ("SMTP_HOST", "MASTER_SMTP_HOST"):
    if os.environ.get(_mail, ""):
        sys.exit(f"Refusing to run: {_mail} must be blank so that nothing can be sent.")

BACKEND = os.getcwd()
for _needed in ("app/__init__.py", "config.py", "app/services/mpesa_setups.py", "app/services/branches.py"):
    if not os.path.exists(os.path.join(BACKEND, _needed)):
        sys.exit(f"Run this from a RegEx backend directory with branches ({_needed} is not in {BACKEND}).")
sys.path.insert(0, BACKEND)
# Pack sizes and single pieces (see the header).
PACK_SIZES = os.path.exists(os.path.join(BACKEND, "app/services/pack_sizes.py"))

STUB = Path(__file__).resolve().parents[1] / "stub-api.mjs"

COMPANY_EUID = "veronica-demo"
COMPANY_NAME = "Dr Veronica Pharmacies (demo)"
ADMIN_EMAIL = "owner@veronica-demo.test"
ADMIN_PASSWORD = "veronica-demo-2026"
# The storefront's two addresses on a laptop (Chrome resolves *.localhost to
# this machine). The company's website is Tenara's; Anaya's is a verified
# domain, so an order records which of the two it was placed on.
WEBSITE = "http://tenara.localhost:3302"
EXTRA_DOMAINS = ("anaya.localhost",)
# Placeholders that cannot reach anything (see the header).
NO_DARAJA = "http://127.0.0.1:9/no-daraja-here"
STORE_NUMBERS = {"tenara": "7100100", "anaya": "7100200"}
# A price for the prescription-only item (the stub's is 0; see the header).
RX_PRICE = 650


def stub_data() -> dict:
    """STORES, CATEGORIES and PRODUCTS exactly as scripts/stub-api.mjs builds them.

    The stub starts a server when it is loaded, so its source is cut off
    before that line and evaluated as a module of its own.
    """
    node = shutil.which("node")
    if not node:
        sys.exit("node is needed to read scripts/stub-api.mjs.")
    program = r"""
    import { readFileSync } from "node:fs";
    const source = readFileSync(process.argv[1], "utf8");
    const cut = source.indexOf("createServer((request, response) => {");
    if (cut < 0) throw new Error("scripts/stub-api.mjs no longer has the line this seed cuts at");
    const body = source.slice(0, cut).replace(/^import \{ createServer \} from "node:http";$/m, "")
      + "\nexport { STORES, CATEGORIES, PRODUCTS };\n";
    const data = await import("data:text/javascript;base64," + Buffer.from(body).toString("base64"));
    console.log(JSON.stringify({ stores: data.STORES, categories: data.CATEGORIES, products: data.PRODUCTS }));
    """
    done = subprocess.run([node, "--input-type=module", "-e", program, str(STUB)], capture_output=True, text=True)
    if done.returncode != 0:
        sys.exit(f"Could not read {STUB}:\n{done.stderr}")
    data = json.loads(done.stdout)
    # What the brief says, so a drifting stub is noticed here and not in a screenshot.
    stores = {store["code"]: store for store in data["stores"]}
    assert set(stores) == {"tenara", "anaya"}, stores.keys()
    tenara, anaya = stores["tenara"], stores["anaya"]
    digits = lambda text: "".join(ch for ch in str(text or "") if ch.isdigit())  # noqa: E731
    assert digits(tenara["phone"]) == "0745807314" and digits(anaya["phone"]) == "0727832876"
    assert tenara["payment"]["till_number"] == "9006125"
    assert tenara["payment"]["paybill_number"] == "522533" and tenara["payment"]["paybill_account"] == "8134478"
    assert anaya["payment"]["till_number"] == "5845981" and not anaya["payment"]["paybill_number"]
    assert [store["id"] for store in data["stores"]] == [1, 2]
    assert [row["id"] for row in data["categories"]] == list(range(1, len(data["categories"]) + 1))
    assert [row["id"] for row in data["products"]] == list(range(1, len(data["products"]) + 1))
    return data


def main() -> None:
    data = stub_data()

    import warnings

    # RegEx's own bulk-SMS models warn about an overlapping relationship each
    # time the mappers are configured; it has nothing to do with this seed.
    warnings.filterwarnings("ignore", message=r".*BulkSmsBatch\.provider_rel.*")

    from app import create_app
    from database import db

    app = create_app()
    with app.app_context():
        # Belt and braces: the engine really is the scratch file.
        engine_file = os.path.realpath(db.engine.url.database or "")
        if db.engine.url.get_backend_name() != "sqlite" or engine_file != DATABASE_FILE:
            sys.exit(f"Refusing to run: the application opened {db.engine.url}, not {DATABASE_FILE}.")

        from app.models.catalogue import Product
        from app.models.category import Category
        from app.models.company import Company
        from app.models.company_domain import CompanyDomain
        from app.models.currency import Currency
        from app.models.image import Image
        from app.models.mpesa_config import MpesaConfig
        from app.models.status import Status
        from app.models.tenant_store import TenantStore
        from app.models.user import User
        from app.routes.storefront import checkout_method_switches
        from app.services import seo_overrides
        from app.services.branches import normalise_code, normalise_opening_hours
        from app.services.stock_ledger import MOVEMENT_ADJUSTMENT_IN, apply_movement
        from app.services.stock_settings import save_stock_settings
        from app.utils.public_api_access import set_public_endpoint_enabled

        db.create_all()
        if db.session.query(Company).count() or db.session.query(User).count():
            sys.exit(f"{DATABASE_FILE} already holds a shop. Delete the file to seed again.")

        session = db.session

        # -- currency, statuses, the company and its administrator ----------
        currency = Currency(code="KES", name="Kenyan Shilling", symbol="KSh")
        session.add(currency)
        for name in ("active", "inactive", "archived", "draft"):
            session.add(Status(name=name))
        session.flush()
        company = Company(
            euid=COMPANY_EUID,
            name=COMPANY_NAME,
            email="hello@veronica-demo.test",
            phone="0745 807 314",
            website=WEBSITE,
            city="Ruiru",
            country="Kenya",
            timezone="Africa/Nairobi",
            currency_id=currency.id,
            is_pharmaceutical=True,
            onboarding_status="completed",
        )
        session.add(company)
        session.flush()
        admin = User(username="veronica-owner", email=ADMIN_EMAIL, role="admin", first_name="Veronica", last_name="Demo")
        admin.set_password(ADMIN_PASSWORD)
        admin.company_id = company.id
        session.add(admin)
        for domain in EXTRA_DOMAINS:
            row = CompanyDomain(company_id=company.id, domain=domain)
            row.mark_verified()
            session.add(row)
        session.commit()

        # -- categories and products (the stub's, same ids, names, photos) ---
        categories = []
        for row in data["categories"]:
            category = Category(company_id=company.id, user_id=admin.id, name=row["name"], slug=row["slug"],
                                description=f"{row['name']} (sample shelf for the preview).")
            session.add(category)
            session.flush()
            assert category.id == row["id"], (category.id, row["id"])
            session.add(Image(company_id=company.id, user_id=admin.id, category_id=category.id,
                              name=f"{row['slug']}.jpg", url=row["image_url"], variant="main"))
            categories.append(category)
        session.flush()

        products = []
        for row in data["products"]:
            prescription = bool(row["requires_prescription"])
            product = Product(
                company_id=company.id,
                user_id=admin.id,
                name=row["name"],
                slug=row["slug"],
                sku=f"VRN-{row['id']:03d}",
                price=float(RX_PRICE if prescription else row["price"]),
                old_price=row["old_price"],
                brand=row["brand"],
                category_id=row["category_id"],
                description=row["description"],
                primary_image_url=row["primary_image_url"],
                requires_prescription=prescription,
            )
            session.add(product)
            session.flush()
            assert product.id == row["id"], (product.id, row["id"])
            session.add(Image(company_id=company.id, user_id=admin.id, product_id=product.id,
                              product_euid=product.euid, name=f"{row['slug']}.jpg",
                              url=row["primary_image_url"], variant="main"))
            products.append(product)
        session.commit()

        # -- pack sizes and single pieces (a backend with pack sizes) ---------
        packed = 0
        if PACK_SIZES:
            from app.services.stock_ledger import set_pack_size

            for row, product in zip(data["products"], products):
                if not row.get("pack_size"):
                    continue
                # The ledger is the one writer of a pack size; there is no stock yet to split.
                set_pack_size(session, company_id=company.id, product=product, pack_size=int(row["pack_size"]),
                              reason="Pack size (demo seed)", created_by_user_id=admin.id)
                product.pack_size_source = "nextek" if row.get("pack_label") else "manual"
                product.pack_label = row.get("pack_label")
                product.sell_pieces = bool(row["sells_pieces"])
                label = (row.get("piece_label") or "").strip()
                product.piece_label = label if label and label != "piece" else None
                packed += 1
            session.commit()

        # -- the two pharmacies, as the dashboard's store form would save them
        branches = {}
        for store in data["stores"]:
            payment = store["payment"]
            branch = TenantStore(
                company_id=company.id,
                code=normalise_code(store["code"]),
                name=store["name"],
                town=store["town"],
                place=store["place"],
                address=store["address"],
                phone=store["phone"],
                whatsapp=store["whatsapp"],
                email=store["email"],
                opening_hours=normalise_opening_hours(store["opening_hours"]),
                hours=store["hours"],
                takes_orders=True,
                is_active=True,
                licence_number=store["licence_number"],
                sort_order=store["sort_order"],
                latitude=store["latitude"],
                longitude=store["longitude"],
                till_number=payment["till_number"],
                paybill_number=payment["paybill_number"],
                paybill_account=payment["paybill_account"],
            )
            session.add(branch)
            session.flush()
            assert branch.id == store["id"], (branch.id, store["id"])
            branches[branch.code] = branch
        session.commit()

        # -- a placeholder M-Pesa setup per pharmacy (see the header) --------
        for code, branch in branches.items():
            session.add(MpesaConfig(
                company_id=company.id,
                store_id=branch.id,
                api_type="BusinessBuyGoods",
                endpoint=NO_DARAJA,
                consumer_key="demo-not-a-real-key",
                consumer_secret="demo-not-a-real-secret",
                passkey="demo-not-a-real-passkey",
                party_a=STORE_NUMBERS[code],
                till_number=branch.till_number,
                result_url="https://example.test/pay/stk",
                queue_timeout_url="https://example.test/pay/timeout",
                is_active=True,
            ))
        session.commit()

        # -- the shop's settings --------------------------------------------
        save_stock_settings(company, {"public_visibility": "quantity", "allow_overselling": False, "per_branch": True})
        session.commit()
        # Paybill on, and the M-Pesa prompt, WhatsApp and "both" off: the
        # storefront sends "paybill" and shows each pharmacy's own till.
        extra = dict(company.extra) if isinstance(company.extra, dict) else {}
        settings = dict(extra.get("storefront_settings")) if isinstance(extra.get("storefront_settings"), dict) else {}
        settings["checkout"] = {"methods": {**checkout_method_switches(company), "prompt": False,
                                            "whatsapp": False, "paybill": True, "both": False}}
        extra["storefront_settings"] = settings
        company.extra = seo_overrides.kept_through_stale_write(company, extra)
        session.commit()
        # Prescriptions may be sent in from the website (off by default).
        set_public_endpoint_enabled(company, "prescriptions_submit", True)
        session.commit()

        # -- stock per pharmacy, through the ledger ---------------------------
        booked = 0
        for row, product in zip(data["products"], products):
            for entry in row["stock_by_store"]:
                quantity = int(entry["quantity"])
                if quantity <= 0:
                    continue  # the ledger holds no zero movement; no row means none here
                apply_movement(
                    session,
                    company_id=company.id,
                    product_id=product.id,
                    movement_type=MOVEMENT_ADJUSTMENT_IN,
                    quantity=quantity,
                    store_id=branches[entry["code"]].id,
                    reason="Opening count (demo seed)",
                    created_by_user_id=admin.id,
                )
                booked += 1
        session.commit()

        # -- each pharmacy's opened packs, as single pieces through the ledger
        opened = 0
        if PACK_SIZES:
            for row, product in zip(data["products"], products):
                if not row.get("sells_pieces"):
                    continue
                for entry in row["stock_by_store"]:
                    loose = int(entry.get("open_pieces") or 0)
                    if loose <= 0:
                        continue
                    apply_movement(
                        session,
                        company_id=company.id,
                        product_id=product.id,
                        movement_type=MOVEMENT_ADJUSTMENT_IN,
                        pieces=loose,
                        store_id=branches[entry["code"]].id,
                        reason="Opening count, an opened pack (demo seed)",
                        created_by_user_id=admin.id,
                    )
                    opened += 1
            session.commit()

        print("Seeded", DATABASE_FILE)
        print(f"  company  : {COMPANY_NAME}  (euid {COMPANY_EUID})")
        print(f"  catalogue: {len(categories)} categories, {len(products)} products, {booked} branch stock rows")
        if PACK_SIZES:
            print(f"  packs    : {packed} products with a pack size, {opened} opened packs")
        else:
            print("  packs    : none (this backend has no pack sizes)")
        print(f"  branches : " + ", ".join(f"{code} (id {branch.id}, till {branch.till_number})" for code, branch in branches.items()))
        print(f"  sign-in  : {ADMIN_EMAIL}  /  {ADMIN_PASSWORD}   (send X-Tenant: {COMPANY_EUID})")


if __name__ == "__main__":
    main()
