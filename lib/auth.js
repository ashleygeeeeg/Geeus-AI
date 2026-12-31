import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sql } from "./db.js";

const JWT_ALGORITHM = "HS256";
const JWT_EXPIRY_HOURS = 72;

export function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password, hashed) {
  return bcrypt.compareSync(password, hashed);
}

export async function getJwtSecret() {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv) return fromEnv;

  const existing = await sql("select value from app_secrets where name = $1", ["jwt_secret"]);
  if (existing[0]?.value) return existing[0].value;

  const generated = randomBytes(48).toString("hex");
  await sql(
    "insert into app_secrets (name, value) values ($1, $2) on conflict (name) do nothing",
    ["jwt_secret", generated],
  );
  const stored = await sql("select value from app_secrets where name = $1", ["jwt_secret"]);
  return stored[0].value;
}

export async function createToken(userId, email) {
  const secret = await getJwtSecret();
  return jwt.sign({ user_id: userId, email }, secret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: `${JWT_EXPIRY_HOURS}h`,
  });
}

export async function getUserFromRequest(request, { required = true } = {}) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    if (required) return { error: jsonError("Not authenticated", 401) };
    return { user: null };
  }
  try {
    const secret = await getJwtSecret();
    const payload = jwt.verify(token, secret, { algorithms: [JWT_ALGORITHM] });
    const rows = await sql(
      "select id, email, name, created_at, build_count, has_free_build from users where id = $1",
      [payload.user_id],
    );
    if (!rows[0]) {
      if (required) return { error: jsonError("User not found", 401) };
      return { user: null };
    }
    return { user: rows[0] };
  } catch {
    if (required) return { error: jsonError("Invalid token", 401) };
    return { user: null };
  }
}

export function newId() {
  return randomUUID();
}

export function jsonError(detail, status) {
  return Response.json({ detail }, { status });
}

export function publicUser(user, buildCount = user.build_count ?? 0) {
  return {
    id: user.id,
    email: user.email,
    name: user.name || "",
    created_at: user.created_at,
    build_count: buildCount,
    has_free_build: Boolean(user.has_free_build),
  };
}
