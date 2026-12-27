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

## Quick Start

### Prerequisites
- Node.js 20+
- MongoDB (local or Atlas)
- npm 9+

### Installation

```bash
# Install all dependencies
npm install

# Build shared types
npm run build --workspace=shared

# Start development servers (both backend and frontend)
npm run dev
```

### Environment Configuration

**Backend** (`backend/.env`):
```env
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://localhost:27017/port-management
JWT_ACCESS_SECRET=your-32-char-minimum-secret
JWT_REFRESH_SECRET=your-32-char-minimum-secret
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d
FRONTEND_URL=http://localhost:4200
BCRYPT_ROUNDS=12
```

**Frontend** (`frontend/src/environments/environment.ts`):
```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000/api',
  wsUrl: 'http://localhost:3000',
};
```

### Seed Demo Data

```bash
npm run seed
```

This creates:
- 3 Shipping Lines (MSC, Maersk, CMA CGM)
- 10 Vessels (various types)
- 6 Berths (different capabilities)
- 11 Vessel Calls across 2 weeks with conflicts for demo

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