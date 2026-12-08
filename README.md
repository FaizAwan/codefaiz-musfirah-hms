# Health Care — Hospital Management System (HMS)

A beginner-friendly, complete Hospital Management System built with **HTML, CSS (Maroon & Peach theme), and Vanilla JavaScript**. It runs directly in your browser with zero server setup.

## How to Open & Run
1. Open the folder `HMS`.
2. Double-click **`index.html`** to open it in Chrome, Edge, or Firefox.
3. Click any demo role button on the login screen (or type the credentials below) and click **Sign In**.

---

## Demo User Accounts (7 Separate Roles)
Each user sees **only the screens allowed for their role**:

| Role | Username | Password | Screens Allowed |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `Admin@123` | All modules, Users & Password security, Reports |
| **Doctor** | `doctor1` | `Doctor@123` | Dashboard, Patients, OPD, Admissions, Lab, Pharmacy (view), Reports |
| **Nurse** | `nurse1` | `Nurse@123` | Dashboard, Patients, OPD, Wards & Beds, Admissions & Discharge, Reports |
| **Lab Staff** | `lab1` | `Lab@123` | Dashboard, Lab Tests (full CRUD), Patients (lookup), Lab Reports |
| **Pharmacist** | `pharma1` | `Pharma@123` | Dashboard, Medicines & Dispensing (full CRUD), Patients (lookup), Reports |
| **Cashier** | `cashier1` | `Cashier@123` | Dashboard, Final Bills (full CRUD), Patients (lookup), Invoices & Reports |
| **Patient** | `patient1` | `Patient@123` | **Isolated Personal Portal** (only Zainab Fatima's own profile, visits, labs, bills) |

---

## Project File Structure (Step-by-Step)
- **`css/theme.css`** — Holds the entire **Maroon (`#6a1b2e`) & Peach (`#fde1cc` / `#fff1e6`)** color palette, responsive sidebar layout, tables, cards, status badges, and `@media print` rules for clean paper/PDF printing.
- **`js/auth.js`** — Handles login, role-based page protection (`requireAuth`), and **password security** (every password gets a unique random salt and 500+ rounds of SHA-256 hashing; plain-text passwords are never stored).
- **`js/store.js`** — Browser database (`localStorage`) holding Patients, Doctors, Wards, Beds, Admissions, OPD, Lab Tests, Medicines, Dispenses, and Bills, plus the two core hospital rules:
  1. **One Bed Never Holds Two Patients:** `admitPatient()` checks that a bed is `Available` and has no active admission before locking it. `dischargeAdmission()` frees the bed automatically.
  2. **Final Bill Adds Every Charge:** `calculatePatientCharges()` automatically sums OPD fees + Ward/Bed days (`days × dailyRate`) + Lab Test fees + Pharmacy Dispensed Medicines + Extra Charges - Discount.
- **`js/ui.js`** — Builds the left navigation sidebar (filtered by role), top bar, toast alerts, and the **Search / Add / Edit / Delete** mode tabs on every feature page.
- **HTML Pages:**
  - `index.html` — Login screen
  - `dashboard.html` — Role-specific Dashboard with live totals
  - `patients.html`, `doctors.html`, `opd.html`, `wards-beds.html`, `admissions.html`, `lab.html`, `pharmacy.html`, `billing.html`, `users.html` — Feature pages with Search, Add, Edit, Delete, and Print
  - `report.html` — Printable Hospital Summary, Patient Statement, and Final Bill Invoice
