# Fine Dining Restaurant: Ordering & Reservation System

A full-stack restaurant website with online pickup ordering, table reservations, an admin dashboard and an **AI assistant powered by Claude** that can check open tables and book them for you.

Built as my Full-Stack project at Bow Valley College.

![Home page](docs/screenshots/home.png)

## Features

**Customers**
- Browse the menu, search and filter by category
- Add dishes to a cart and place a pickup order
- Book a table (10:00 to 21:00, 1 to 10 guests) and see upcoming bookings
- Chat with the AI assistant: ask about the menu, check open times, or book a table in plain English ("Is there a table for 4 this Friday at 7?")

**Admins**
- Add, edit, hide and delete menu items
- Move orders through pending → preparing → ready → delivered
- Confirm, seat, complete or cancel reservations
- See today's orders, revenue and the most popular dish

**Design**
- Dark, upscale look with a gold accent, Playfair Display headings and Inter body text
- One shared set of colours, fonts and spacing (CSS variables in `frontend/src/styles/App.css`)
- Works on phones: a menu button, stacked layouts and no sideways scrolling
- Clear error, success and info messages, readable by screen readers

**Under the hood**
- Every API endpoint validates its input with Zod and returns clear, field-by-field error messages
- Login uses bcrypt-hashed passwords and a JWT stored in an httpOnly cookie
- The AI assistant uses the same booking rules as the booking form, so it can't book anything the form would refuse
- Bookings are checked and saved in one locked database transaction, so two people can't take the last spot at the same time

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React 18, Vite, React Router |
| Backend | Node.js, Express 5 |
| Database | Microsoft SQL Server (`mssql` package) |
| Auth | bcrypt, JSON Web Tokens |
| Validation | Zod |
| AI | Claude API (`@anthropic-ai/sdk`) with tool use |

## Screenshots

| Customer portal | Booking a table |
|---|---|
| ![Menu and AI assistant](docs/screenshots/customer-menu.png) | ![Reservations](docs/screenshots/reservations.png) |

| Cart | Log in |
|---|---|
| ![Cart](docs/screenshots/cart.png) | ![Log in](docs/screenshots/login.png) |

| Admin: menu | Admin: orders |
|---|---|
| ![Admin menu management](docs/screenshots/admin-menu.png) | ![Admin order management](docs/screenshots/admin-orders.png) |

| On a phone | |
|---|---|
| <img src="docs/screenshots/phone-home.png" alt="Home page on a phone" width="300"> | <img src="docs/screenshots/phone-menu.png" alt="Menu on a phone" width="300"> |

## Project structure

```
backend/
  src/
    server.js              Express app and routes
    config/db.js           SQL Server connection
    middleware/            requireAuth, requireRole, validate
    routes/                auth, menu, orders, reservations, events, ai
    services/              booking rules shared by the form and the AI
    ai/assistant.js        Claude assistant and its tools
    validation/common.js   shared Zod schemas
  .env.example             settings template (copy to .env)
frontend/
  src/
    pages/                 Home, Login, Customer, Admin
    components/            menu, cart, reservations, AI chat
    auth/                  login state and protected routes
    api.js                 one helper for every backend call
database/
  schema.sql               creates every table plus demo data
```

## Getting started

### What you need

- [Node.js](https://nodejs.org/) 20 or newer
- [SQL Server](https://www.microsoft.com/sql-server/sql-server-downloads) (the free Express edition works) and `sqlcmd`
- A [Claude API key](https://platform.claude.com/) for the AI assistant (optional: everything else works without it)

### 1. Get the code

```bash
git clone https://github.com/DavidLawal/restaurant-reservation-ai.git
cd restaurant-reservation-ai
```

### 2. Create the database

> ⚠️ `schema.sql` **drops and recreates** the tables in `restaurant_app`. Only run it on a new database or one you don't mind resetting.

```bash
sqlcmd -S localhost\SQLEXPRESS -E -i database/schema.sql
```

This creates the `restaurant_app` database, all six tables and some demo data.

The backend logs in with a SQL Server login (not Windows login). If you don't have one yet, create it (pick your own password), and make sure SQL Server allows "SQL Server and Windows Authentication mode" and TCP on port 1433:

```bash
sqlcmd -S localhost\SQLEXPRESS -E -Q "CREATE LOGIN restaurant_user WITH PASSWORD = 'ChooseAStrongPassword1!'; USE restaurant_app; CREATE USER restaurant_user FOR LOGIN restaurant_user; ALTER ROLE db_datareader ADD MEMBER restaurant_user; ALTER ROLE db_datawriter ADD MEMBER restaurant_user;"
```

### 3. Set up the backend

```bash
cd backend
npm install
cp .env.example .env        # on Windows PowerShell: Copy-Item .env.example .env
```

Open `backend/.env` and fill in your own values:

| Setting | What to put |
|---|---|
| `DB_USER` / `DB_PASSWORD` | The SQL Server login from step 2 |
| `DB_DATABASE` | `restaurant_app` |
| `JWT_SECRET` | A long random string, e.g. the output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ANTHROPIC_API_KEY` | Your Claude API key (leave the placeholder to run without the AI) |

`.env` is in `.gitignore`, so your passwords and keys never go to GitHub.

Start the API (runs on http://localhost:5000):

```bash
npm start
```

### 4. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server forwards every `/api` request to the backend.

### 5. Log in with a demo account

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `Password123!` |
| Customer | `jane@example.com` | `Password123!` |

You can also sign up for a new customer account on the login page.

## How the AI assistant works

The chat sends your message (and the earlier turns of the conversation) to `POST /api/ai/chat`. The backend calls Claude with four tools that run against the database:

| Tool | What it does |
|---|---|
| `get_menu` | Lists the dishes on the menu with prices |
| `check_availability` | Shows which times are still open on a date |
| `create_reservation` | Books a table for the logged-in customer |
| `get_my_reservations` | Lists the customer's upcoming bookings |

Claude decides which tools to call, and the SDK's tool runner runs them and sends the results back until Claude has an answer. The tools only ever act for the logged-in customer, and `create_reservation` goes through the same validation and booking code as the booking form. The API key lives only in `backend/.env` and never reaches the browser.

## API overview

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/auth/register` | anyone | Create a customer account |
| POST | `/api/auth/login` | anyone | Log in (sets the cookie) |
| POST | `/api/auth/logout` | anyone | Log out |
| GET | `/api/auth/me` | logged in | Who am I? |
| GET | `/api/menu` | anyone | Menu items on sale |
| GET | `/api/menu/all` | admin | Every menu item, including hidden |
| POST / PATCH / DELETE | `/api/menu[/:id]` | admin | Manage menu items |
| GET / POST | `/api/orders` | logged in | Your orders (all orders for admins) / place an order |
| GET / DELETE | `/api/orders/:id` | owner or admin | One order / delete it |
| PATCH | `/api/orders/:id` | admin | Change order status |
| GET / POST | `/api/reservations` | logged in | Your reservations (all for admins) / book a table |
| PATCH | `/api/reservations/:id` | admin | Change reservation status |
| GET | `/api/events[/:id]` | anyone | Events (the home page shows upcoming ones) |
| POST / PATCH / DELETE | `/api/events[/:id]` | admin | Manage events |
| POST | `/api/ai/chat` | logged in | Talk to the AI assistant |
| GET | `/api/ai/recommendations` | logged in | Your most-ordered dishes |
| GET | `/api/health` | anyone | Checks the database connection |

## What I'd add next

- Delivery orders (the database would need an address column)
- Automated tests for the API
- Email confirmations for reservations
- Deploying the app online
