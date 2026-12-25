# Airline Booking Service

Microservice for flight reservations, concurrent seat locking, idempotent payments, automatic unpaid booking expiry, and async email notifications via RabbitMQ.

Part of the Airline microservices ecosystem alongside [AIRLINE-SEARCH-SERVICE](https://github.com/Kanishkverma777/AIRLINE-SEARCH-SERVICE) (`:3000`), [AIRLINE-AUTH-SERVICE](https://github.com/Kanishkverma777/AIRLINE-AUTH-SERVICE) (API Gateway / JWT), and a downstream Notification Service.

---

## Tech Stack

`Node.js` · `Express 5` · `Sequelize 6 ORM` · `MySQL` · `RabbitMQ (amqplib)` · `Axios` · `node-cron` · `Winston` · `dotenv`

**Layered Architecture:** `Routes → Middleware → Controllers → Services → Repositories → Models → MySQL`

---

## Architecture & Data Flow

### Microservices Overview
![Microservices Architecture Flow](./docs/architecture-flow.png)

### Booking & Cancellation Sequence
![Booking and Cancellation Sequence](./docs/booking-sequence.jpg)

---

## Engineering Problem Solved: Concurrent Double-Booking

**Problem:** Two users clicking **Book** on the same seat at the same time can both pass a naive availability check, double-selling the seat and corrupting flight inventory.

**Solution:**
- **Composite Unique Index:** `SeatBookings` enforces `UNIQUE (flightId, seatId)` (`unique_flight_seat`) at the MySQL level.
- **`SERIALIZABLE` Transaction Ordering:** Flight details and real seats are validated via `GET /flights/:id` and `GET /flights/:id/seats` *before* opening the DB transaction. Inside the transaction, `SeatBookings` is inserted **before** calling `PATCH` on the Search Service — so the losing user rolls back immediately with **`409 Conflict`** and never decrements `totalSeats`.
- **Deadlock Handling:** Both `SequelizeUniqueConstraintError` and InnoDB `ER_LOCK_DEADLOCK` / `ER_LOCK_WAIT_TIMEOUT` roll back cleanly and return `409`.
- **Zero Seat Leaks:** On payment expiry or the 30-min `node-cron` sweep, `cancelBooking()` restores `totalSeats` (`decrease: false`) and **deletes** `SeatBookings` rows so those seats can be re-booked.

![Concurrent Double-Booking Problem vs Solution](./docs/double-booking-solution.svg)

```mermaid
sequenceDiagram
    participant A as User A
    participant B as User B
    participant BS as Booking Service (:4000)
    participant DB as MySQL (SeatBookings)
    participant SS as Search Service (:3000)

    par Same flightId & seatIds
        A->>BS: POST /api/v1/booking
        B->>BS: POST /api/v1/booking
    end

    BS->>SS: GET /flights/:id + /seats (outside TX)
    SS-->>BS: Valid flight & real seatIds

    BS->>DB: TX1 (SERIALIZABLE): INSERT Booking + SeatBookings
    DB-->>BS: Lock acquired

    BS->>DB: TX2 (SERIALIZABLE): INSERT Booking + SeatBookings
    DB-->>BS: ER_DUP_ENTRY / ER_LOCK_DEADLOCK
    BS->>DB: TX2: ROLLBACK
    BS-->>B: 409 Conflict (PATCH never called)

    BS->>SS: TX1: PATCH /flights/:id/seats
    SS-->>BS: 200 OK
    BS->>DB: TX1: COMMIT
    BS-->>A: 201 Created
```

### Booking Lifecycle

```mermaid
stateDiagram-v2
    [*] --> initiated: POST /api/v1/booking (seats locked)
    initiated --> confirmed: POST /api/v1/booking/payment (RabbitMQ queued)
    initiated --> cancelled: > 10 min unpaid (restore seats + delete locks)
    confirmed --> [*]
    cancelled --> [*]
```

---

## Database Schema

| Table | Columns & Constraints |
| :--- | :--- |
| **`Bookings`** | `id` (PK), `flightId`, `userId`, `noOfSeats`, `totalCost`, `status` (`initiated`, `pending`, `confirmed`, `cancelled`) |
| **`SeatBookings`** | `id` (PK), `bookingId` (FK → `Bookings.id`, `CASCADE`), `userId`, `flightId`, `seatId`, **`UNIQUE (flightId, seatId)`** |

---

## API Endpoints (`/api/v1`)

| Method | Endpoint | Notes |
| :--- | :--- | :--- |
| `GET` | `/info` | Health check |
| `POST` | `/booking` | Validates real `seatIds` (JSON array or single `x-www-form-urlencoded` row), locks seats (`201` / `400` / `404` / `409`) |
| `POST` | `/booking/payment` | Requires `x-idempotency-key` header + `recipientEmail`; confirms booking & publishes persistent message to RabbitMQ `notificationQueue` |

```json
// POST /api/v1/booking
{ "flightId": 1, "userId": 1, "seatIds": [145, 146] }

// POST /api/v1/booking/payment  (Header: x-idempotency-key: <unique-key>)
{ "bookingId": 1, "userId": 1, "totalCost": 9000, "recipientEmail": "user@example.com" }
```

---

## Quick Start

```bash
npm install
# Create .env (PORT, FLIGHT_SEARCH_SERVICE, QUEUE_NAME, RABBITMQ_URL)
# Create src/config/config.json (MySQL credentials, gitignored)
cd src && npx sequelize-cli db:migrate
cd .. && npm run dev
```

*(Requires MySQL, RabbitMQ, and `AIRLINE-SEARCH-SERVICE` running on `:3000`.)*

---

## Key Safeguards
- **Idempotency & Double-Pay Guard:** `x-idempotency-key` check + blocks re-paying `confirmed`/`cancelled` bookings.
- **Reliable Async Events:** Awaits persistent RabbitMQ publish before committing confirmation; fails loudly if broker is down.
- **Error Forwarding:** Propagates Search Service HTTP statuses (`400`/`404`/`409`) instead of masking them as `500`.

*Full standalone vector diagram also available at [`docs/microservice-architecture.svg`](./docs/microservice-architecture.svg).*
