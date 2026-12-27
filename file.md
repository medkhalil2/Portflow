# PortOps — Port Management System Functionality Guide

PortOps is a full-stack maritime terminal and berth management platform built as a TypeScript monorepo with **Angular 18** (`frontend/`), **Node.js / Express / Mongoose / Socket.IO** (`backend/`), and shared domain types (`shared/`).

---

## 1. Architecture Overview

| Workspace | Stack | Purpose |
| --- | --- | --- |
| `shared/` | TypeScript | Shared domain enums (`UserRole`, `VesselCallStatus`, `BerthStatus`, `VesselType`), API DTOs, pagination types, and WebSocket event contracts. |
| `backend/` | Express, MongoDB (Mongoose), Socket.IO, Zod, `node-cron`, JWT, `bcryptjs` | REST API, role-based access control, berth allocation engine, automated status transitions, and real-time WebSocket broadcasts. |
| `frontend/` | Angular 18 (standalone components & signals), Tailwind CSS, Chart.js, `ngx-sonner`, `socket.io-client` | Role-aware operational dashboard, vessel & berth CRUD, call pipeline, weekly schedule timeline, and analytics/CSV reports. |

---

## 2. User Roles & Authentication

- **Roles (`UserRole`)**:
  - `PORT_OPS`: Port Operations administrators with full visibility and control over all berths, vessels, vessel calls, berth allocation/optimization, weekly schedule, and operational reports.
  - `SHIPPING_AGENT`: Shipping line representatives scoped to their own `shippingLineId`, able to manage their fleet's vessels, view berths, and submit/track their own vessel calls.
- **Backend Endpoints (`backend/src/routes/auth.routes.ts`)**:
  - `POST /api/auth/register`: Registers a new `SHIPPING_AGENT` (and creates the associated `ShippingLine` record) or `PORT_OPS` user, hashes passwords with `bcryptjs`, and issues JWT access + `httpOnly` refresh cookies.
  - `POST /api/auth/login`: Validates credentials and returns user profile + `accessToken` + `refreshToken` cookie.
  - `POST /api/auth/refresh`: Rotates `accessToken` using the `refreshToken` cookie.
  - `POST /api/auth/logout`: Clears the `refreshToken` cookie.
  - `GET /api/auth/me`: Returns the authenticated user profile.
  - `GET /api/auth/users`: Lists all users (`PORT_OPS` only).
- **Frontend Auth (`frontend/src/app/core/`)**:
  - `AuthService` manages reactive `currentUser`, `accessToken`, and `isAuthenticated` signals with `localStorage` ("Keep me signed in") or `sessionStorage` persistence.
  - `AuthGuard`, `RoleGuard`, and `guestGuard` protect authenticated, role-restricted, and guest-only (`/login`, `/register`) routes.
  - `authInterceptor` attaches Bearer tokens and transparently refreshes expired tokens on `401`; `errorInterceptor` surfaces network and server errors via `ngx-sonner` toasts.

---

## 3. Operational Dashboard (`frontend/src/app/features/dashboard/`)

- **Port Operations View (`PORT_OPS`)**:
  - **KPI Cards & Bullet Charts**: Displays Berth Utilization %, Active Calls, Pending Requests, and Average Turnaround Hours.
  - **Call Pipeline Strip**: Live counts and quick-filter links for `REQUESTED`, `CONFIRMED`, `BERTHED`, and `DEPARTED` calls.
  - **One-Click Auto-Assign**: Triggers `POST /api/berth-allocation/optimize` when pending requests exist.
  - **Streaming Charts**: Live 5-minute rolling charts for Berth Utilization and Active Vessel Calls.
  - **Berth Occupancy Grid & Conflict Alerts**: Real-time berth status cards alongside clickable conflict alerts and today's/upcoming calls.
- **Shipping Agent View (`SHIPPING_AGENT`)**:
  - **Fleet KPIs**: Active Calls, Awaiting Berth, Upcoming ETAs, and Fleet Vessels count.
  - **Active Calls & Recent Updates**: Live updates on berth assignments and vessel berthing status, plus Quick Actions (`Request Berth`, `Register Vessel`, `View Port Berths`).

---

## 4. Vessels & Shipping Lines

- **Vessels (`backend/src/routes/vessels.routes.ts`, `frontend/src/app/features/vessels/`)**:
  - Full CRUD (`GET`, `POST`, `PATCH`, `DELETE`) with pagination, search by name/IMO, and filtering by `VesselType` (`CONTAINER`, `BULK_CARRIER`, `TANKER`, `RO_RO`, `GENERAL_CARGO`, `CRUISE`, `OTHER`).
  - Stores physical dimensions (`loa`, `beam`, `draft`), 7-digit IMO number, and `operatorId` (`ShippingLine`).
  - `SHIPPING_AGENT` users are automatically scoped to vessels belonging to their shipping line.
- **Shipping Lines (`backend/src/routes/shipping-lines.routes.ts`)**:
  - Manages shipping line profiles (`code`, `name`, `contactEmail`, `preferredBerthIds`) used during agent registration, vessel ownership, and berth preference scoring.

---

## 5. Berths & Terminals

- **Berth Management (`backend/src/routes/berths.routes.ts`, `frontend/src/app/features/berths/`)**:
  - Lists, creates, edits, views, and deletes berths (`code`, `name`, `length`, `maxDraft`, `craneProfile`: `GANTRY | MOBILE | NONE`, `coordinates`, and `status`: `FREE | OCCUPIED | MAINTENANCE`).
  - Supports search by code/name and filtering by `BerthStatus`.
  - `PORT_OPS` can create, edit, update status, and delete berths; `SHIPPING_AGENT` has read-only visibility.

---

## 6. Vessel Calls & Berth Allocation Engine

- **Vessel Call Lifecycle (`backend/src/routes/vessel-calls.routes.ts`, `frontend/src/app/features/vessel-calls/`)**:
  - Tracks calls from `REQUESTED` → `CONFIRMED` → `BERTHED` → `DEPARTED` (or `CANCELLED`).
  - Captures `requestedETA`, `requestedETD`, `priority` (1–5), `tideWindow` (`earliest`/`latest`), `assignedBerthId`, `assignedWindow`, `actualETA`, and `actualETD`.
  - Supports list filtering by status, berth, date range, and search query, plus detail, creation/edit, and manual berth assignment views.
- **Berth Allocation Service (`backend/src/services/berth-allocation.service.ts`)**:
  - `suggestAllocation`: Evaluates compatible berths based on vessel `loa <= berth.length`, `draft <= berth.maxDraft`, required `craneProfile` (`GANTRY` for `CONTAINER` vessels), non-`MAINTENANCE` status, and existing `CONFIRMED`/`BERTHED` time-window occupancy within the tide window.
  - Supports single-call allocation suggestions and batch optimization (`optimize`) for pending `REQUESTED` calls.

---

## 7. Weekly Berth Schedule (`frontend/src/app/features/schedule/`)

- **Timeline Grid (`PORT_OPS` only)**:
  - Displays a weekly horizontal timeline per berth with week navigation (`Previous`, `Next`, `Today`, `Refresh`).
  - Color-codes vessel call blocks by status (`Requested`, `Confirmed`, `Berthed`, `Departed`, `Cancelled`), highlights conflict counts, shows a live current-time marker, and opens a detail modal on click.

---

## 8. Reports & CSV Exports (`backend/src/routes/reports.routes.ts`, `frontend/src/app/features/reports/`)

- **Analytics (`PORT_OPS` only)**:
  - Summary KPIs (`totalBerths`, `occupiedBerths`, `utilizationPercent`, `avgTurnaroundHours`, `callsToday`, `callsThisWeek`, `activeCalls`).
  - Date-range reports for **Berth Utilization** (by berth & date) and **Vessel Turnaround** (by `VesselType`: average, min, max hours, call count).
  - **CSV Export**: Downloads utilization report data as CSV.

---

## 9. Real-Time WebSockets & Status Automation

- **WebSocket Server (`backend/src/websocket/server.ts`, `frontend/src/app/core/services/websocket.service.ts`)**:
  - Authenticates Socket.IO connections with JWT and joins role-scoped rooms (`berths`, `ops`, `shipping-line:<id>`).
  - Broadcasts `berth:status`, `call:updated`, and `alert:conflict` events to update the dashboard, live status indicator, and notification bell in real time.
- **Status Automation (`backend/src/services/status-automation.service.ts`)**:
  - Runs a `node-cron` job every 5 minutes (`*/5 * * * *`) to automatically transition calls (`REQUESTED` → `CONFIRMED` within 2 hours of window start, `CONFIRMED` → `BERTHED` inside window, `BERTHED` → `DEPARTED` after window end + 30-minute grace period), update berth `FREE`/`OCCUPIED` statuses, and emit WebSocket updates.

---

## 10. Database Seeding (`backend/scripts/seed.ts`)

- Populates demo accounts (`ops@port.com`, `agent@msc.com`, `agent@maersk.com`, `agent@cmacgm.com`, all with password `password123`), 3 shipping lines (`MSC`, `MAEU`, `CMDU`), 10 vessels, 6 berths (`B01`–`B06`), and sample vessel calls across statuses.
