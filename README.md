# Dietician Management System
**Trichy SRM Medical College Hospital & Research Centre**

Angular 20 · .NET 10 Web API (Clean Architecture) · PostgreSQL

> **Release 5 (this zip) = Release 4 + the follow-up update (see section 5e).**
> Release 4 = Release 3 + the master update (section 5d).
> Release 3: backend, DB schema + seed data, Login / Logout and the **Doctor, Dietitian, Nurse, Kitchen and Transport portals**.
> Only the Admin portal is still to come (the Admin account already exists).
> Those other roles can already sign in; they see a "portal coming in the next release" page.

---

## 1. What you need installed

| Tool | Version | Check |
|---|---|---|
| .NET SDK | **10.x** | `dotnet --version` |
| Node.js | **22 LTS** (20.19+ also works) | `node -v` |
| Angular CLI (optional, `npm start` uses the local one) | 20.x | `npx ng version` |
| PostgreSQL | 15+ — easiest through **Docker Desktop** | `docker --version` |

Editor: **VS Code** or **Google Antigravity** (both read the same `.vscode` folder).

---

## 2. Run it — step by step

### Step 1 · Open the project
* **VS Code:** `File ▸ Open Folder…` → choose the `NutriCare` folder.
* **Antigravity:** `File ▸ Open Folder…` → choose the `NutriCare` folder.  
  (Antigravity is a VS Code-based IDE, so extensions, terminal and `tasks.json` work the same way.)
* When the editor offers "Install recommended extensions" click **Install** (C# Dev Kit, Angular Language Service, Tailwind CSS IntelliSense, Docker).

### Step 2 · Start PostgreSQL
Open a terminal (`Ctrl + ~`) in the `NutriCare` folder:
```bash
docker compose up -d
```
This starts PostgreSQL on port **5432** with database `nutricare`, user `nutricare`, password `nutricare_pw`.

<details><summary>No Docker? Use an installed PostgreSQL instead</summary>

```sql
CREATE USER nutricare WITH PASSWORD 'nutricare_pw';
CREATE DATABASE nutricare OWNER nutricare;
```
If your credentials differ, edit `ConnectionStrings:Default` in `backend/src/NutriCare.Api/appsettings.json`.
</details>

### Step 3 · Start the API (.NET 10)
```bash
cd backend
dotnet restore
dotnet run --project src/NutriCare.Api
```
* The API listens on **http://localhost:5080** (health check: http://localhost:5080/health).
* On the **first start it creates all tables and inserts the demo data automatically** (no migration command needed).
  The log ends with `Database ready.`

### Step 4 · Start the web app (Angular 20)
Open a **second** terminal:
```bash
cd frontend
npm install
npm start
```
Open **http://localhost:4200** and sign in.

### One-click alternative
`Terminal ▸ Run Task… ▸ NutriCare: start everything` starts PostgreSQL, the API and the web app together.

---

## 3. Sign-in accounts (demo data)

The login page shows **no** demo credentials. The seeded users are:

| Role | Name | Email | Password |
|---|---|---|---|
| Doctor | Dr. Arun Kumar (Wards 1–4) | arun.kumar@nutricare.com | `Doctor@123` |
| Doctor | Dr. Meera Iyer (Wards 5–7) | meera.iyer@nutricare.com | `Doctor@123` |
| Dietitian | Kavya Reddy | kavya.reddy@nutricare.com | `Dietitian@123` |
| Dietitian | Anita Das | anita.das@nutricare.com | `Dietitian@123` |
| Dietitian | Vijay Nair | vijay.nair@nutricare.com | `Dietitian@123` |
| Nurse | Divya Nair (Wards 1–4) | divya.nair@nutricare.com | `Nurse@123` |
| Nurse | Pooja Sharma (Ward 2) | pooja.sharma@nutricare.com | `Nurse@123` |
| Nurse | Ananya Sen (Ward 3) | ananya.sen@nutricare.com | `Nurse@123` |
| Nurse | Rekha Joshi (Ward 4) | rekha.joshi@nutricare.com | `Nurse@123` |
| Nurse | Sunita Rao (Wards 5–7) | sunita.rao@nutricare.com | `Nurse@123` |
| Nurse | Deepa Pillai (Ward 6) | deepa.pillai@nutricare.com | `Nurse@123` |
| Nurse | Sneha Kulkarni (Ward 7) | sneha.kulkarni@nutricare.com | `Nurse@123` |
| Kitchen | Ramesh Babu | ramesh.babu@nutricare.com | `Kitchen@123` |
| Transport | Suresh Yadav | suresh.yadav@nutricare.com | `Transport@123` |
| Admin | Anil Sharma | anil.sharma@nutricare.com | `Admin@123` |

* Each portal opens **only** for its own role (a route guard sends everybody else to a 403 page, and the API enforces the same with `[Authorize(Roles = …)]`).
* 5 wrong passwords lock the account for 15 minutes.
* **Forgot password:** enter the e-mail → the 6-digit code is printed in the **API terminal** (look for `PASSWORD RESET OTP`). No SMTP is needed for development; replace `LogOtpSender` with an e-mail/SMS sender for production.
* **Logout** (bottom of every sidebar) calls the API, clears the session and returns to the login page. "Remember me" keeps the session in `localStorage`, otherwise it lives only in `sessionStorage`.

### Seed data (so every case can be tried)
21 admitted patients in 7 wards + 4 discharged, 14 diet orders in every state: new patients (pending cases), NPO (acknowledged / not acknowledged), parenteral, enteral,
oral Free / Payable / Subsidized, chart saved, awaiting nurse confirmation, **declined** category, frozen charts, meals prepared / dispatched / delivered / received,
fully / partially / not consumed with reasons, and past admissions for the History page. Dates are relative to *today*.

---

## 4. Project structure (Clean Architecture)

```
NutriCare/
├─ docker-compose.yml            PostgreSQL for development
├─ database/schema.sql           reference DDL (the API creates the same schema automatically)
├─ backend/
│  ├─ NutriCare.sln
│  └─ src/
│     ├─ NutriCare.Domain          entities + enums, no dependencies
│     ├─ NutriCare.Application     use-cases (services), DTOs, interfaces (IAppDbContext, ITokenService …)
│     ├─ NutriCare.Infrastructure  EF Core + Npgsql, DbContext, seed data, JWT, BCrypt, OTP sender
│     └─ NutriCare.Api             controllers, JWT auth, CORS, error middleware, Program.cs
└─ frontend/                     Angular 20 (standalone components, signals, Tailwind v4, Poppins)
   └─ src/app/
      ├─ core/       api service, auth service, JWT interceptor, route guards, 15 s poll service
      ├─ shared/     portal shell (logo + sidebar + Logout), icons, Send-to menu, Patient ID/Name picker, Food-status tracker
      └─ features/   auth (login, forgot password), doctor (6 pages)
```
Dependency rule: `Api → Infrastructure → Application → Domain` (inner layers never reference outer ones).

### Theme
Green (emerald) primary with slate neutrals, **Poppins** font (bundled in `frontend/public/fonts`, works offline).
Status colours: amber = pending, emerald = done / fully consumed, red = declined / not consumed.
Colours live in Tailwind classes plus the reusable classes in `frontend/src/styles.css` (`.btn-primary`, `.card`, `.input`, `.th`, `.chip`).

### Real-time updates
The browser polls the API every **15 s** (`POLL_MS` in `frontend/src/app/core/config.ts`) for notifications, the pending-query badge, the open Food Status and open chats.

---

## 5. Diet workflow in the database

```
Doctor places order (DietOrder) ─▶ Dietitian saves chart (MealPlanItem, ChartPrescribed)
   ├─ Oral diet:  Nurse confirms Free / Payable / Subsidized with the patient ─ Confirmed ─┐
   │                                   └ Declined ─▶ auto-query to Dietitian ─▶ Doctor     │
   ├─ NPO:        Dietitian sends instruction ─▶ Nurse acknowledges                         │
   └─ PN / EF:    no confirmation needed                                                    ▼
                                                Dietitian freezes ─▶ MealTracking rows (day × slot)
Kitchen: Prepared ─▶ Dispatched (DispatchReport per ward, Food IDs) ─▶ Transport: Delivered
─▶ Nurse: Received ─▶ Consumption reported (Fully / Partially / Not consumed + reason)
```

### API summary (all under `/api`, JWT bearer)
| Area | Endpoints |
|---|---|
| Auth | `POST auth/login` · `auth/forgot-password` · `auth/verify-otp` · `auth/reset-password` · `auth/change-password` · `GET auth/me` · `PUT auth/duty` · `POST auth/logout` |
| Patients | `GET patients` · `GET patients/{id}` · `GET patients/refs` |
| Doctor orders | `POST orders` |
| Lookups | `GET lookups` (wards, diets per division, dietitians, slots) |
| Queries | `GET queries?box=inbox\|sent` · `GET queries/{id}` · `POST queries` (Send to: Doctor / Dietitian / Nurse / Kitchen) · `POST queries/{id}/reply` |
| History | `GET history?search&from&to` · `GET history/{orderId}` |
| Notifications | `GET notifications` (polled) · `POST notifications/{id}/read` · `POST notifications/read-all` |
| Workflow | `POST workflow/plan` · `workflow/orders/{id}/freeze` · `workflow/confirm` · `workflow/orders/{id}/acknowledge-npo` · `GET workflow/meals` · `POST workflow/meals/prepare` · `workflow/dispatch` · `workflow/deliver` · `workflow/meals/{id}/receive` · `workflow/consumption` |

---

## 5b. What is new in Release 2

**Dietitian portal** (e.g. `kavya.reddy@nutricare.com`, `Dietitian@123`): Dashboard (Ward / Diet Type / Status filters, 3 count cards, status guide), Diet Planning
(patient picker → full nutritional assessment + menu plan with Food IDs from the catalogue → Preview → **Send to Nurse** / **Save Plan** →
**Freeze & Send to Kitchen**; a declined chart can be revised and sent again), Status Track (all patients + per-patient tracker), Queries, History, Profile.

**Nurse portal** (e.g. `divya.nair@nutricare.com`, `Nurse@123`): Dashboard (yet-to-confirm list), Confirmation (preview of the dietitian's chart → confirm with patient /
acknowledge NPO / raise a query that goes to the dietitian), Consumption Report (meal-time tabs → **Confirm receipt** of the delivered meal →
Fully / Partially / Not consumed with a reason), Queries (Send to Doctor / Dietitian / Kitchen), History, Profile.

New API: `GET workflow/orders/{id}/chart` (Dietitian, Nurse) · `GET lookups/foods` · `POST workflow/confirm` now accepts an optional `reason`.

> **Upgrading from Release 1?** The seeded diet charts now carry a full assessment, so recreate the database once:
> `docker compose down -v` then `docker compose up -d`, and restart the API (it re-seeds on start).

## 5c. What is new in Release 3

**Kitchen portal** (`ramesh.babu@nutricare.com`, `Kitchen@123`): Dashboard (meals prepared, food items to prepare per meal time), Meal Production
(consolidated food items with Food IDs, cooking instructions, ward-wise quantities, tick every item → **Mark as prepared**), Queries (to Doctor / Dietitian / Nurse),
Dispatch Report (per ward, **Send to Transport**, PDF / Excel download), History (prepared batches and how delivery went), Profile.

**Transport portal** (`suresh.yadav@nutricare.com`, `Transport@123`): Dashboard (reports received, wards delivered / pending, per-ward **Mark delivered**,
and which nurse signed for it), Dispatch Reports (all meal times, mark all delivered, PDF / Excel), History, Profile.

New API: `GET workflow/production` and `GET workflow/batches?kind=kitchen|transport` (Kitchen, Transport). The nurse's "Confirm receipt" now stores *who* signed (`meal_trackings.ReceivedById`).

> **Upgrading from Release 1 or 2?** A new column was added, so recreate the database once:
> `docker compose down -v` then `docker compose up -d`, and restart the API.

## 5d. What is new in Release 4 (master update)

**Doctor – Queries**
- Queries now reach only the right person: a query to *Dietitian* goes to the dietitian assigned on that patient's order, a query to *Nurse* goes to the nurse(s) of the patient's ward. Other doctors/dietitians can no longer see or open it.
- Doctor ↔ Kitchen and Doctor ↔ Doctor queries removed. Recipient matrix: Doctor → Dietitian, Nurse · Dietitian → Doctor, Nurse, Kitchen · Nurse → Doctor, Dietitian, Kitchen · Kitchen → Dietitian, Nurse (enforced in the API too).
- A dietitian must be selected when placing a diet order (it decides who receives the queries).

**Dietitian**
- Menu plan: *Food ID* field + *Food Item* dropdown (like Unit). Pick an item and the ID fills; type an ID and the item is selected.
- Patient table: for "Yet to freeze" a tag shows the reason – green **Nurse confirmed** or red **Declined – reply** (click opens the nurse's query).
- Status Track is no longer a sidebar item. Diet Planning has the tabs **Patient List | Status Track** (all patients, meal-wise); inside a patient: **Diet Planning | Status Track** (status, View Query, Edit diet menu, Freeze, View Diet Summary).

**All portals**
- Confirmation pop-up before every data-changing action (send / save / freeze, confirm / acknowledge / raise query, receipt, consumption, delivered, place order, query send / reply, logout).
- Notification bell removed (the pending-queries count on *Queries* stays).
- Back button returns to the previous page (history based); only when a page is opened directly it goes to its section.
- Answered queries move to the bottom of the Queries table.
- Status Guide (Nurse & Dietitian dashboards) re-worded in a cleaner layout.

**Upgrading:** no schema change in this release. If you are coming from Release 1/2, drop and recreate the database (see section 2) so the seed data matches.

## 5e. What is new in Release 5

**Queries (all portals)**
- "Sent by me" tab removed. Tabs are per role you chat with: Doctor ↔ Dietitian, Nurse · Dietitian ↔ Doctor, Nurse, Kitchen · Nurse ↔ Doctor, Dietitian, **Transport** · Kitchen ↔ Dietitian, **Transport** · **Transport** ↔ Kitchen, Nurse. (Nurse ↔ Kitchen and Doctor ↔ Kitchen / Doctor ↔ Doctor do not exist.) Queries you raise appear in the tab of the person you sent them to.
- **One chat per patient and pair of roles.** A new query for the same patient to the same role continues the existing chat (and reopens it as pending); it is not a new row.
- Raise form: UHID dropdown + patient-name dropdown (choose either, the other fills in), IP No / department / ward are fetched automatically, then the query text and a **Send to** dropdown (only the roles allowed for your portal).
- **Nurse ↔ Transport** queries are ward based: choose department + ward (a nurse sees only her own wards), then write the query; one chat per ward. **Kitchen ↔ Transport**: only the text.
- Table columns: UHID/Name, IP No, Department / Ward, Query, Last message by, Time, Status, Response. Pending on top, replied below.

**Tables:** every patient table now has a single **UHID/Name** column (name with the UHID below it); the separate Name column is gone.

**Dietitian**
- Status column: **Pending** (chart not sent; a draft can be saved) · **Sent to nurse** · **Yet to freeze** (nurse confirmed) · **Queried** (nurse raised a query) · **Freezed**. The same names are used on the Diet Planning page and the status filter. Pending → *Save draft* / *Send to Nurse*.
- **NPO:** the button is **Send to Nurse** (nothing goes to the kitchen). The order becomes *Freezed* when the nurse acknowledges it.
- Status Guide (Dietitian and Nurse dashboards) re-designed as a clean strip, no icons.

**Upgrading:** the `queries` table changed (patient optional, ward, last activity). **Drop and recreate the database** (`DROP DATABASE nutricare; CREATE DATABASE nutricare OWNER <your user>;`) and start the API once, so the new seed data is created.

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot reach the server. Is the API running?` on login | Start the API (Step 3). Check http://localhost:5080/health. |
| API log: `Database not ready yet` | PostgreSQL is not running / wrong connection string. Run `docker compose up -d` or fix `appsettings.json`. The API retries for ~30 s. |
| Browser console shows a CORS error | The web app must run on http://localhost:4200, or add your origin to `Cors:Origins` in `appsettings.json`. |
| API runs on another port | Change `API_URL` in `frontend/src/app/core/config.ts`. |
| Start with fresh demo data | `docker compose down -v` then `docker compose up -d`, then run the API again. |
| `npm install` fails on Node version | Use Node 22 LTS (Angular 20 needs 20.19+ / 22.12+). |
| Production | Change `Jwt:Key` (long random secret) and the DB password, turn off the log OTP sender, serve over HTTPS. |

### Optional: EF Core migrations instead of `EnsureCreated`
```bash
dotnet tool install --global dotnet-ef
dotnet ef migrations add InitialCreate -p backend/src/NutriCare.Infrastructure -s backend/src/NutriCare.Api
```
then replace `db.Database.EnsureCreatedAsync()` with `db.Database.MigrateAsync()` in `Program.cs`.
