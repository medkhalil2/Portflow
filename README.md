# Port Management System

A full-stack maritime port management system built with **Angular 18**, **Node.js/Express**, and **MongoDB**. Focuses on vessel scheduling, berth allocation with constraint-based optimization, and real-time operational dashboards.

## Features

### Core Functionality
- **Vessel Management** - Register vessels with IMO, dimensions, type, and shipping line association
- **Berth Management** - Configure berths with length, draft limits, crane profiles, and coordinates
- **Vessel Call Lifecycle** - Request → Confirm → Berthed → Departed workflow with tide window constraints
- **Berth Allocation Algorithm** - Constraint-based scheduler considering:
  - Physical fit (LOA ≤ berth length, draft ≤ max draft)
  - Crane profile compatibility (GANTRY for container vessels)
  - Tide window constraints
  - No overlapping assignments
  - Shipping line berth preferences
- **Batch Optimization** - Auto-assign all pending calls with conflict detection

### Real-Time Operations
- **WebSocket Live Updates** - Berth status, call status, and conflict alerts via Socket.io
- **Role-Based Dashboards**:
  - **Port Operations**: Berth occupancy grid, conflict alerts, today's schedule, KPIs
  - **Shipping Agents**: My active calls, upcoming ETAs, berth assignment notifications
- **Auto-Status Transitions** - Cron job transitions calls based on time windows

### User Roles
- **Port Operations** - Full access: manage berths, assign vessels, optimize schedule, view reports
- **Shipping Line Agents** - Create vessel calls for their fleet, track status, receive notifications

### Technical Highlights
- **Angular 18** with signals, standalone components, lazy loading, route guards
- **RESTful API** with JWT authentication, role-based authorization
- **MongoDB** with Mongoose, proper indexing, references
- **Professional UI** with Tailwind CSS, dark mode, responsive design
- **TypeScript** shared types between frontend and backend

## Setup

### Prerequisites
- Node.js 20+ and npm 9+
- MongoDB 6+ running locally (`mongodb://localhost:27017`) or a MongoDB Atlas connection string
- Git

### 1. Clone and install

```bash
git clone https://github.com/medkhalil2/Portflow.git
cd Portflow
npm install
```

`npm install` at the root installs all three workspaces (`backend`, `frontend`, `shared`).

### 2. Configure the backend

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `MONGODB_URI` | no | `mongodb://localhost:27017/port-management` | Set to your Atlas URI if not running Mongo locally |
| `JWT_ACCESS_SECRET` | **yes** | — | At least 32 characters |
| `JWT_REFRESH_SECRET` | **yes** | — | At least 32 characters, different from the access secret |
| `PORT` | no | `3000` | API and WebSocket port |
| `FRONTEND_URL` | no | `http://localhost:4200` | Used for CORS |
| `JWT_ACCESS_EXPIRY` / `JWT_REFRESH_EXPIRY` | no | `15m` / `7d` | |
| `BCRYPT_ROUNDS` | no | `12` | |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The backend refuses to start if either JWT secret is missing or shorter than 32 characters.

The frontend points at `http://localhost:3000` by default (`frontend/src/environments/environment.ts`). Change `apiUrl` and `wsUrl` there if you change `PORT`.

### 3. Build shared types

```bash
npm run build --workspace=shared
```

Re-run this whenever you change files in `shared/src`.

### 4. Seed demo data (optional)

```bash
npm run seed
```

This creates:
- 3 Shipping Lines (MSC, Maersk, CMA CGM)
- 10 Vessels (various types)
- 6 Berths (different capabilities)
- 11 Vessel Calls across 2 weeks with conflicts for demo

### 5. Run

```bash
npm run dev
```

This starts both servers:
- Frontend: http://localhost:4200
- API: http://localhost:3000/api

To run them separately: `npm run dev:backend` and `npm run dev:frontend`.

### Troubleshooting
- **`JWT_ACCESS_SECRET` validation error on startup**: `backend/.env` is missing or a secret is under 32 characters.
- **`MongooseServerSelectionError`**: MongoDB isn't running or `MONGODB_URI` is wrong.
- **`Cannot find module '@port-management/shared'`**: run step 3.
- **CORS errors in the browser**: `FRONTEND_URL` must match the URL the frontend is served from.

### Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Port Ops | ops@port.com | password123 |
| MSC Agent | agent@msc.com | password123 |
| Maersk Agent | agent@maersk.com | password123 |
| CMA CGM Agent | agent@cmacgm.com | password123 |

## Project Structure

```
port-management-system/
├── backend/
│   ├── src/
│   │   ├── config/         # DB, env config
│   │   ├── middleware/     # Auth, error handling
│   │   ├── models/         # Mongoose schemas
│   │   ├── routes/         # REST endpoints
│   │   ├── services/       # Business logic (allocation, automation)
│   │   ├── websocket/      # Socket.io server
│   │   └── app.ts          # Express entry point
│   ├── tests/              # Jest unit tests
│   └── scripts/            # Seed script
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/           # Services, guards, interceptors
│   │   │   ├── features/       # Lazy-loaded feature modules
│   │   │   │   ├── auth/           # Login, register
│   │   │   │   ├── dashboard/      # Role-based dashboards
│   │   │   │   ├── vessels/        # Vessel CRUD
│   │   │   │   ├── berths/         # Berth CRUD
│   │   │   │   ├── vessel-calls/   # Call lifecycle
│   │   │   │   ├── schedule/       # Gantt chart schedule
│   │   │   │   └── reports/        # Analytics & export
│   │   │   ├── layouts/        # Header, sidebar
│   │   │   └── shared/         # Reusable components
│   │   └── environments/
│   └── angular.json
├── shared/
│   └── src/                  # Shared TypeScript interfaces
└── package.json              # Root workspace config
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register (Port Ops or Shipping Agent)
- `POST /api/auth/login` - Login
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout
- `GET /api/auth/me` - Current user

### Shipping Lines (Port Ops)
- `GET /api/shipping-lines` - List all
- `POST /api/shipping-lines` - Create
- `PATCH /api/shipping-lines/:id` - Update
- `DELETE /api/shipping-lines/:id` - Delete

### Vessels
- `GET /api/vessels` - List (filtered by role)
- `POST /api/vessels` - Create
- `PATCH /api/vessels/:id` - Update
- `DELETE /api/vessels/:id` - Delete

### Berths
- `GET /api/berths` - List
- `POST /api/berths` - Create (Port Ops)
- `PATCH /api/berths/:id` - Update (Port Ops)
- `PATCH /api/berths/:id/status` - Update status (Port Ops)
- `DELETE /api/berths/:id` - Delete (Port Ops)

### Vessel Calls
- `GET /api/vessel-calls` - List with filters
- `POST /api/vessel-calls` - Create (Agent)
- `GET /api/vessel-calls/:id` - Details
- `PATCH /api/vessel-calls/:id` - Update (if REQUESTED)
- `POST /api/vessel-calls/:id/suggest` - Get allocation suggestion
- `PATCH /api/vessel-calls/:id/assign` - Assign berth (Port Ops)
- `PATCH /api/vessel-calls/:id/status` - Transition status (Port Ops)
- `DELETE /api/vessel-calls/:id` - Delete (if REQUESTED/CANCELLED)
- `POST /api/berth-allocation/optimize` - Batch optimize (Port Ops)

### Reports (Port Ops)
- `GET /api/reports/utilization` - Berth utilization by day
- `GET /api/reports/turnaround` - Avg turnaround by vessel type
- `GET /api/reports/summary` - Dashboard KPIs
- `GET /api/reports/export/csv` - Export utilization as CSV

### WebSocket Events
- `berth:status` - Real-time berth occupancy
- `call:updated` - Vessel call status changes
- `alert:conflict` - Berth assignment conflicts

## Development

### Run Tests
```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test
```

### Build for Production
```bash
npm run build
```

### Linting
```bash
npm run lint
```

## Algorithm Details

### Berth Allocation Constraints
1. **Physical Fit**: Vessel LOA ≤ Berth Length, Vessel Draft ≤ Berth Max Draft
2. **Crane Profile**: Container vessels require GANTRY cranes
3. **Tide Window**: Assignment must fall within vessel's tide window
4. **No Overlaps**: No two calls on same berth with overlapping time windows
5. **Preferences**: Shipping line preferred berths get priority bonus

### Optimization Algorithm
- **Greedy with Backtracking**: Sort calls by priority (desc), then requested ETA (asc)
- For each call, find earliest feasible slot on compatible berth
- If conflict, try next compatible berth
- Returns feasible assignment or conflict set

### Scoring (lower is better)
- Deviation from requested time: 10 points per hour
- Preferred berth bonus: -50 points
- Gap penalty: 2 points per hour under 24h gap to next call

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Angular 18, TypeScript, RxJS, Tailwind CSS |
| Backend | Node.js 20, Express, TypeScript |
| Database | MongoDB, Mongoose |
| Real-time | Socket.io |
| Auth | JWT (access + refresh), bcrypt |
| Charts | ngx-charts, Chart.js |
| Testing | Jest (backend), Karma/Jasmine (frontend) |
| Build | Angular CLI, tsx |

## License

MIT License - Academic project for demonstration purposes.