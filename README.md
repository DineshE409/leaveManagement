# Leave Management Dashboard

Project is split into two root folders:
- `frontend/`: React + Webpack UI
- `backend/`: Node.js + Express + MongoDB APIs

## Stack
- Frontend: React + Webpack dev server on `3030`
- Backend: Express + Mongoose on `5050`
- Database: MongoDB

## Setup
1. Ensure MongoDB is running locally.
2. Copy `backend/.env.example` to `backend/.env` (optional, defaults already exist).
3. Install dependencies:
```bash
npm run install:all
```

## Run (from project root)
1. Start backend:
```bash
npm run server
```
2. Start frontend in another terminal:
```bash
npm start
```

Frontend calls backend through `/api` proxy configured in `frontend/webpack.config.js`.

## Backend APIs
- `POST /api/auth/login`
- `GET /api/bootstrap`
- `GET/POST/PUT/DELETE /api/users`
- `GET/POST/PUT /api/leaves`
- `PUT /api/leaves/:id/cancel`
- `PUT /api/leaves/:id/status`
- `GET /api/leave-types`
- `GET /api/holidays`
- `GET /api/notifications`
- `PUT /api/notifications/:id/read`
- `PUT /api/notifications/employee/:employeeId/read-all`

## Authentication and authorization
- Session cookie authentication is used.
- `POST /api/auth/login` returns `{ user }` and creates server session cookie.
- `GET /api/auth/me` restores logged-in user from cookie.
- `POST /api/auth/logout` clears server session.
- `GET /api/health` and `POST /api/auth/login` are public.
- Role rules:
  - `admin`: full access, including user management.
  - `manager`: team-scoped leave approvals and notifications.
  - `employee`: self-scoped leaves and notifications.

## Notes
- Static frontend arrays are removed; users, leaves, leave types, holidays, and notifications now come from backend.
- Seed data is inserted automatically when collections are empty.
