# expensi

Splitwise-style expense tracker (Next.js). The PostgreSQL schema, analytics queries, stored functions and tests live in [`sql/`](sql/README.md).

## Running it

```bash
npm install
npm run dev        # http://localhost:3000  (webpack; Turbopack cannot bundle PGlite)
npm test           # money maths: splits, balances, demo data
npm run build && AUTH_SECRET=<32+ random chars> npm start
```

- **Accounts** are real: passwords are hashed with scrypt, sessions are signed httpOnly cookies, and `proxy.ts` keeps signed-out visitors out of the app. Production refuses to start a session without `AUTH_SECRET`.
- **Where data lives:** accounts are stored in `.data/users.json` on the server (git-ignored; set `EXPENSI_DATA_DIR` to move it). Groups and expenses are stored per account in the browser. Before running more than one server instance or on a serverless host, move both to a database.
- **Demo mode:** "Try the demo" creates a throwaway account with sample data, deleted after 24 hours unless it is turned into a real account.
- Landing photographs are from Wikimedia Commons; credits are on the page and in `public/landing/credits.json`.
