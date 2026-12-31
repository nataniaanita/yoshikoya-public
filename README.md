
# YoshiKoya

YoshiKoya is a full-stack restaurant management desktop application designed to centralize customer services, restaurant operations, and workforce management within a single platform.

Built with Tauri, Rust, and React, the application provides role-based interfaces tailored to different stakeholders across the restaurant ecosystem.

## Key Features

- **Authentication & User Management** — User registration, login, profile management, and role-based navigation.
- **Menu Management** — Create, update, delete, and browse restaurant menus.
- **Ordering & Transactions** — Shopping cart, order processing, transaction history, and order status management.
- **Branch Management** — Manage restaurant branches and their operating hours.
- **Ingredient & Supply Management** — Coordinate ingredient supplies between suppliers and restaurant branches.
- **Employee Management** — Manage employees and branch assignments.
- **Recruitment Management** — Publish job vacancies, process applications, and manage applicant approvals.
- **Voucher Management** — Create and redeem promotional vouchers.
- **Notifications** — Provide in-app notifications for operational activities.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Tailwind CSS |
| Desktop Framework | Tauri 2 |
| Backend | Rust, Tokio |
| Database | PostgreSQL |
| ORM | SeaORM |
| Caching | Redis |
| Build Tool | Vite |

## Project Structure

- `src/` — Frontend pages, components, layouts, and assets.
- `src-tauri/` — Rust backend, controllers, database entities, and desktop configuration.
- `diagrams/` — UML diagrams and system design documentation.
- `public/` — Static assets.

## Getting Started

### Prerequisites

- Node.js and npm
- Rust and Tauri development prerequisites
- PostgreSQL
- Redis
- A configured database schema

### Installation

Install the frontend dependencies:

```bash
npm install
```

Configure the environment variables `DATABASE_URL` and `REDIS_URL` in a local `.env` file.

Run the desktop application in development mode:

```bash
npm run tauri dev
```

## Disclaimer

This project is an independent educational software project and is not affiliated with any commercial restaurant brand.
