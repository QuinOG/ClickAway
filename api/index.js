// Vercel runs the same Express routes as the standalone server. Schema
// migrations and account seeding belong to maintenance, never a cold start.
export { app as default } from "../server/app.js"
