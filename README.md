# Q-Guide

A smart patient queuing system for the Outpatient Department of Eastern Visayas
Medical Center. Patients get a queue number and clinic directions on their phone,
and staff call them from a dashboard.

## How patients get a number

| Way | How it works | Needs |
| --- | --- | --- |
| **Wi-Fi sign-in** | Joining the Wi-Fi opens the check-in page | Network with a captive portal |
| **Android app** | Geofencing notifies the patient on arrival | App installed, location set to "Allow all the time" |
| **Walk-in** | A nurse registers the patient in the clinic room | Nothing from the patient |

## Project layout

```
backend/            The API that everything else talks to (Node.js, Express)
  public/checkin/   The patient check-in page opened from Wi-Fi sign-in
  scripts/          Tools: create a user, Wi-Fi sign-in demo, hotspot count
  src/app.js        Sets up the server
  src/routes/       Connects each /api address to its feature
  src/middleware/   Login and role checks
  src/utils/        Date rules shared across features
  src/modules/      One folder per feature:
    admin/          Clinics, staff, rooms, audit logs, arrival range
    auth/           Sign-in
    checkin/        Turning a patient into a queue ticket
    clinics/        Clinic list for patients
    geofence/       The arrival range shown to the app
    guidance/       Directions and a patient's queue status
    network/        Count of devices on the hotspot
    patients/       Registering and verifying patients
    queues/         Queue list, Call next, status changes, walk-ins

staff_dashboard/    The website for nurses and admins (React)
  src/App.jsx       Sign-in, left menu, and which page is showing
  src/pages/        One file per menu item
  src/components/   Pieces used on several pages
  src/utils/        Small shared helpers
  src/api/          How the website talks to the backend

mobile_app/         The optional Android app with geofencing (Flutter)
database/           Database tables and starter data
docs/history/       Original step-by-step build notes
backup/             Local backups. Not saved to git: contains patient data
```

In the backend, each feature uses the same three kinds of file:

- `*.routes.js` lists the addresses and who may use them.
- `*.controller.js` checks the request and sends the reply.
- `*.service.js` reads and writes the database.

## Run it

Start **MySQL** in XAMPP first. Then, in separate terminals:

```
cd backend
npm run dev
```

```
cd staff_dashboard
npm run dev
```

Open the dashboard at **http://localhost:4173**.

The Android app is optional:

```
cd mobile_app
flutter run
```

## First-time setup

1. In `database/`, import `schema.sql`, then `seed_clinics.sql`, using phpMyAdmin.
2. Copy `backend/.env.example` to `backend/.env` and fill it in.
3. Run `npm install` in `backend` and in `staff_dashboard`.
4. Create the first admin: `cd backend`, then `node scripts/create-user.js`.

## Wi-Fi sign-in demo without a router

The laptop's Mobile Hotspot can stand in for a captive portal router.

1. Once, in PowerShell **as administrator**:
   `powershell -ExecutionPolicy Bypass -File backend\scripts\wifi-signin-hosts.ps1`
2. Turn on Mobile Hotspot in Windows Settings.
3. In `backend`, run `node scripts/wifi-signin-demo.js`.
4. Connect a phone to the hotspot and tap **Sign in to Wi-Fi network**.

To undo step 1, run the same command with `-Remove` at the end.

## Before real patient use

This is a development system. Before using real patient data:

- Host it online with HTTPS, with new passwords and secrets.
- Replace the hotspot demo with EVMC's network or a captive portal router.
- Complete a security and privacy review with EVMC, including patient consent.
- Have EVMC confirm clinic rooms and directions, which are demo values today.
