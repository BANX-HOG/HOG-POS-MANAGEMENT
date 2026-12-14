import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { bearer } from "better-auth/plugins";
import { pool } from "./db";

export const auth = betterAuth({
  database: pool,
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  // bearer: la app móvil manda "Authorization: Bearer <token>" en lugar de cookies.
  plugins: [bearer(), nextCookies()],
});
