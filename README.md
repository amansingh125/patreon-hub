# Patreon Hub — Direct Creator Funding Platform (MERN Stack)

Patreon Hub is a creator funding web application built with **MongoDB Atlas**, **Express.js**, **React (Vite + TypeScript + Tailwind CSS)**, and **Node.js**, featuring **GitHub OAuth** authentication, **Razorpay** payment requests with server-side signature verification, and **amount-locked Direct UPI QR** payments.

## Features

- **Home & Creator Directory**: Editorial landing page explaining how Patreon Hub works, quick handle lookup, and live directory of creators stored in MongoDB Atlas.
- **GitHub OAuth Login**: Popup-based GitHub OAuth 2.0 flow with CSRF `state` verification and `HttpOnly; Secure; SameSite=None; Partitioned` session cookies + in-memory Bearer tokens.
- **Protected Creator Dashboard**: Manage display name, unique `@username`, tagline, bio, base fund amount (₹), profile/cover image URLs, UPI ID, and QR code upload, copy your shareable public funding link, and inspect received payments with search & status filters.
- **Dynamic Creator Profile (`/:username`)**: Public funding page displaying banner, avatar, bio, verified supporter wall, preset funding tiers (`₹50`, `₹100`, `₹250`, `₹500`), Razorpay payment request checkout, and amount-locked UPI QR codes.
- **Verified Razorpay & Locked UPI**: Server-side order creation (`POST /api/payments/create-order`), HMAC-SHA256 signature verification (`POST /api/payments/verify`), MongoDB payment persistence, and verified receipt page (`/payment-success`).

## Folder Structure

```text
├── server.ts                       # Express entry point + Vite dev middleware / static serving
├── backend/
│   ├── config/db.ts                # MongoDB Atlas connection via Mongoose
│   ├── models/
│   │   ├── User.ts                 # Creator Mongoose schema
│   │   └── Payment.ts              # Payment Mongoose schema
│   ├── middleware/
│   │   └── authMiddleware.ts       # Signed session tokens, OAuth state, URL sanitization
│   ├── controllers/
│   │   ├── authController.ts       # GitHub OAuth & user session handlers
│   │   ├── creatorController.ts    # Public creator lookup, QR serving & profile editing
│   │   └── paymentController.ts    # Razorpay order creation, verification & ledger
│   └── routes/
│       ├── authRoutes.ts
│       ├── creatorRoutes.ts
│       └── paymentRoutes.ts
└── src/
    ├── components/                 # Navbar, Footer, ProtectedRoute, ImageWithFallback, UpiQrCanvas
    ├── context/                    # AuthContext, ToastContext
    ├── pages/                      # HomePage, LoginPage, DashboardPage, CreatorProfilePage, PaymentSuccessPage
    ├── services/api.ts             # Typed API client
    ├── App.tsx
    └── main.tsx
```

## Environment Variables

Copy `.env.example` to `.env` (or configure in AI Studio Secrets):

```env
MONGODB_URI=your_mongodb_atlas_connection_string
GITHUB_CLIENT_ID=your_github_oauth_client_id
GITHUB_CLIENT_SECRET=your_github_oauth_client_secret
RAZORPAY_KEY_ID=your_razorpay_test_key_id
RAZORPAY_KEY_SECRET=your_razorpay_test_key_secret
APP_URL=http://localhost:3000
```

## Installation & Execution

```bash
npm install
npm run dev
```

For production build:

```bash
npm run build
npm start
```
