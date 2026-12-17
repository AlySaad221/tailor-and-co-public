# Tailor & Co

Public source snapshot of a university team project. Live assessment endpoints are omitted and catalog images are replaced with a placeholder. The synthetic development accounts are local-only; use your own database and fresh secrets to deploy. Portfolio contribution: recommendations, frontend/API integration, deployment and CI verification.

A full-stack online clothing store: an **Angular 20** front end and a **Node.js / Express 5 / MongoDB** REST API,
with real-time notifications, background jobs, cloud image uploads and a built-in **recommendation system**.

## Live demo

| | URL |
|---|---|

### Test credentials (one per role)

These synthetic accounts are for local development only: `admin@tailorandco.example` (Admin), `staff@tailorandco.example` (Staff), and `customer@tailorandco.example` (User).

## Features

- **Shop**: search + multi-criteria filters (category, price range, in stock, sort) with **server-side pagination**, product page, cart, checkout (cash on delivery), my orders (cancel while pending).
- **Auth**: register / login with **bcrypt** (12 rounds, salted), short-lived **JWT access tokens** (15 min, kept in memory) and **refresh tokens in an HTTP-only cookie with rotation** and reuse detection.
- **RBAC with 3 roles** (admin, staff, customer) enforced by backend middleware on every route; the UI also hides what a role cannot use.
- **Dashboard**: KPIs + 4 charts (revenue per day, orders by status, revenue by category, top products) built from MongoDB aggregation pipelines, low-stock list.
- **Advanced features**
  1. **Real-time notifications (WebSockets / Socket.IO)**: staff are told about new orders and low stock instantly; customers are told when their order status changes; the dashboard and order tables refresh live.
  2. **Background job queue** (MongoDB-backed, with retries and back-off) + **cron scheduler**: nightly sales report, on-demand report generation (`202 Accepted`, then a "report ready" notification), low-stock checks after each order.
  3. **Cloud file uploads (Cloudinary)**: staff upload product images, which are resized and served over HTTPS from Cloudinary's CDN.
  4. **Recommendation system (machine learning)**: see below.
- **Security**: Helmet headers, strict CORS allow-list, rate limiting (stricter on login/register), XSS sanitisation and NoSQL-operator stripping of every request body, validation in Mongoose + MongoDB `$jsonSchema` validators, no secrets in Git (`.env` is ignored).
- **Accessibility / responsive**: tested at 375 px, 768 px and 1440 px; skip link, visible focus, labelled form fields, real-time validation messages linked with `aria-describedby`, `aria-live` regions, WCAG AA colour contrast.

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>Angular SPA] -- "HTTPS /api/v1 (Vercel rewrite)" --> V[Vercel<br/>static site + proxy]
    V -- REST --> A[Railway<br/>Node.js / Express API]
    U -- "WebSocket (Socket.IO)" --> A
    A -- Mongoose --> DB[(Private MongoDB on Railway)]
    A -- "image upload" --> C[Cloudinary CDN]
    subgraph API process
      A --> Q[Job worker<br/>jobs collection]
      A --> S[Cron scheduler]
      A --> R[Recommender<br/>TF-IDF + co-purchase]
    end
    GH[GitHub Actions] -- "tests pass on main → deploy" --> V
    GH -- CI checks passed --> A
```

Request flow: Angular → `/api/v1/...` → rate limiter → body sanitiser → `protect` (JWT) → `authorize(roles)` → controller → Mongoose → central error handler (consistent `{ error }` JSON and status codes).

## Database (MongoDB, 8 collections)

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ REFRESH_TOKEN : "has sessions"
    USER ||--o{ REPORT : requests
    CATEGORY ||--o{ PRODUCT : contains
    ORDER }o--o{ PRODUCT : "items (many-to-many)"
    ORDER ||--o{ NOTIFICATION : "is about"
    REPORT }o--o{ PRODUCT : "top products"
    JOB ||--o| REPORT : produces

    USER {
        ObjectId _id PK
        string name
        string email "unique"
        string password "bcrypt hash"
        string role "admin, staff, customer"
    }
    CATEGORY {
        ObjectId _id PK
        string name "unique"
        string slug "unique"
    }
    PRODUCT {
        ObjectId _id PK
        string name
        number price
        ObjectId category FK
        array sizes
        int stock
        string imageUrl "Cloudinary URL"
    }
    ORDER {
        ObjectId _id PK
        ObjectId user FK
        array items "product FK, price, size, qty"
        number total
        string status
    }
    NOTIFICATION {
        ObjectId _id PK
        ObjectId user FK
        string type
        string message
        bool read
    }
    REFRESH_TOKEN {
        ObjectId _id PK
        ObjectId user FK
        string tokenHash "unique"
        string family
        date expiresAt "TTL index"
    }
    REPORT {
        ObjectId _id PK
        date periodStart
        date periodEnd
        number revenue
        array topProducts "product FK"
    }
    JOB {
        ObjectId _id PK
        string name
        mixed data
        string status
        int attempts
        date runAt
    }
```

- **Integrity**: foreign keys are checked in Mongoose middleware (a product's category must exist, an order's user must exist), and deletes are restricted like `ON DELETE RESTRICT` (a category with products, or a product that appears in orders → `409 Conflict`).
- **Validation**: Mongoose schemas + database-level `$jsonSchema` validators (added by a migration).
- **Indexes**: on the fields the app filters and sorts by, e.g. `products {category, price}`, `orders {user, createdAt}`, `orders {status, createdAt}`, `orders {items.product}`, `notifications {user, read, createdAt}`, TTL index on `refreshtokens.expiresAt`.
- **Migrations** (`backend/migrations`, migrate-mongo): `create-categories` (turns the old string category into a reference) and `schema-validators`.
- **Seed** (`npm run seed`): all 22 products from the original demo catalog (15 Men, 7 Women; Kids has no sample products), 6 users (all roles), and 60 orders over the last 30 days. The [catalog fixture](backend/scripts/demo-catalog.json) contains product data only. A normal seed adds missing products and preserves existing inventory and orders.

## Recommendation system (machine learning)

Runs inside the backend in plain Node.js (no external API, no Python). Code: `backend/ml/`.
- **Content-based**: every product becomes a text document turned into a TF-IDF vector; products are compared with cosine similarity.
- **Collaborative (item-item)**: products that appear together in the same orders are boosted (co-purchase cosine).
- **Hybrid** score for similar products, and a **user profile** (sum of the vectors of what they bought) for personalised picks. Guests / new users get the most popular products (cold start).
- Every result says *why* it was recommended (shared terms + reason).
- **Fresh on every visit**: the model is rebuilt whenever products or orders change, and the home page asks for `variety=1`, so each refresh draws a new selection from the best 3×N candidates (better-ranked items are more likely).
- Endpoints: `GET /api/v1/products/:id/similar`, `GET /api/v1/recommendations?variety=1` (optional login), `GET /api/v1/recommendations/info`.
- Terminal demo: `npm run recs-demo`.

## API (v1)

Base URL `/api/v1`. Full contract: **Swagger UI at `/api/v1/docs`** (source: `backend/docs/openapi.yaml`).

| Method | Route | Access |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | public (rate limited) |
| POST | `/auth/refresh`, `/auth/logout` | refresh cookie |
| GET | `/auth/me` | logged in |
| GET | `/users?role=&search=&page=` · PATCH `/users/:id/role` | admin |
| GET | `/categories` | public |
| POST / PATCH / DELETE | `/categories`, `/categories/:id` | admin |
| GET | `/products?search=&category=&minPrice=&maxPrice=&inStock=&sort=&page=&limit=` | public |
| GET | `/products/:id`, `/products/:id/similar` | public |
| POST / PATCH | `/products`, `/products/:id` | admin, staff |
| DELETE | `/products/:id` | admin |
| POST | `/orders` | logged in (prices + stock come from the database) |
| GET | `/orders/mine?page=` · PATCH `/orders/:id/cancel` | logged in (own orders) |
| GET | `/orders?status=&from=&to=&search=&page=` · PATCH `/orders/:id/status` | admin, staff |
| GET / PATCH | `/notifications`, `/notifications/:id/read`, `/notifications/read-all` | logged in |
| GET | `/stats/overview?days=` | admin, staff |
| GET / POST | `/reports`, GET `/reports/jobs/:id` | admin, staff |
| POST | `/uploads/image` (multipart `image`) | admin, staff |
| GET | `/recommendations`, `/recommendations/info` | public |
| GET | `/api/health` | public (503 when the database is down) |

## Run it locally (VS Code)

Requirements: **Node.js 22+** and **MongoDB** (local `mongodb://127.0.0.1:27017` or an Atlas URI).

Open the `tailor-and-co` folder in VS Code → `Ctrl+Shift+P` → **Tasks: Run Task**:
1. **Setup (run once)**: creates `backend/.env` (random `JWT_SECRET`) and installs everything
2. **Backend: run migrations**
3. **Backend: seed database**
4. **Start All**: API on http://localhost:5000, site on http://localhost:4200

Or by hand:
```bash
cd backend
npm run setup-env        # creates .env from .env.example
npm install
npm run migrate          # database migrations
npm run seed             # demo data + the three test accounts (npm run seed:reset to start over)
npm run dev              # http://localhost:5000  (docs: /api/v1/docs)

cd ../frontend
npm install
npm start                # http://localhost:4200
```
Image uploads need a free Cloudinary account: put its `CLOUDINARY_URL` in `backend/.env`.

## Tests (88 automated tests)

```bash
cd backend && npm test          # 55 tests: API integration (needs MongoDB, uses throw-away *-test databases) + unit tests
cd backend && npm run test:unit # the 17 unit tests that need no database
cd frontend && npm run test:ci  # 33 component / service / guard tests in headless Chrome
```
VS Code task: **Run all tests**. Both suites run in GitHub Actions on every push and pull request.

## Deployment & CI/CD

| Part | Platform |
|---|---|
| Angular frontend | Vercel; the `frontend` root and `frontend/vercel.json` keep HTTP API requests same-origin. |
| Express API / worker | Railway; the `backend` root exposes HTTPS and `/api/health`. |
| MongoDB | Railway-hosted database on the project's private network. No public TCP proxy is required. |
| Images | Optional Cloudinary configuration; the production demo can use fixture images. |

GitHub Actions runs the frontend tests/build, backend tests, and migration checks. The hosts' Git integrations deploy the configured production branch on push, with Railway's Wait for CI enabled and a health probe configured. The committed workflow does not use legacy Render hooks or personal deploy tokens.

For the dedicated Railway demo, initialize with `node scripts/start-railway-demo.js` from the backend root. The initializer only targets the private demo database, runs migrations, seeds synthetic data once, and retains a disk reserve while creating indexes. Supply production secrets through the hosting dashboard, never Git. The Railway free allowance is finite; verify service availability before assessment.

## Project structure

```
backend/
  app.js, server.js        Express app (security, /api/v1, docs, errors) · HTTP + Socket.IO server, worker, cron
  routes/index.js          every route with its role check
  controllers/             auth, users, categories, products, orders, notifications, stats, reports, uploads, recommendations
  models/                  user, category, product, order, notification, refreshToken, report, job
  middleware/              auth (protect / authorize), security (sanitise, rate limits), errors, upload
  services/                tokens, socket, notifications, Cloudinary storage
  jobs/                    queue (worker), handlers (reports, low stock), scheduler (cron)
  ml/                      recommender
  migrations/, scripts/    migrate-mongo migrations · seed, setup-env, recs-demo
  docs/openapi.yaml        API contract
  tests/                   integration tests + unit/
frontend/src/app/
  services/, guards/, interceptors/   API services, auth + role guards, JWT/refresh interceptor
  shared/                  pagination, chart (Chart.js)
  admin/                   dashboard, products, orders, reports, users (lazy loaded)
  …                        home, shop, product, cart, checkout, my orders, login, signup, header (notifications)
```

## Team

| Member | Main area |
|---|---|
| _name_ | |
| _name_ | |
| _name_ | |
| _name_ | |
| _name_ | |
| _name_ | |
