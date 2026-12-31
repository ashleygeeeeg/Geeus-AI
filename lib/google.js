import { createToken, getJwtSecret, hashPassword, newId, publicUser } from "./auth.js";
import { sql } from "./db.js";
import jwt from "jsonwebtoken";

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function publicOrigin(request) {
  if (process.env.CURSOR_APP_ID?.trim()) return "https://geeus-ai.apps.grok.bot";
  const fromEnv = process.env.PUBLIC_WEB_URL?.trim();
  if (fromEnv && fromEnv !== "http://localhost:3000") return fromEnv.replace(/\/$/, "");
  if (request) return new URL(request.url).origin;
  return "http://127.0.0.1:43123";
}

export function googleRedirectUri(request) {
  return `${publicOrigin(request)}/api/auth/google/callback`;
}

export async function createGoogleState() {
  const secret = await getJwtSecret();
  return jwt.sign({ purpose: "google_oauth", nonce: newId() }, secret, { expiresIn: "10m" });
}

export async function verifyGoogleState(state) {
  const secret = await getJwtSecret();
  const payload = jwt.verify(state, secret);
  return payload?.purpose === "google_oauth";
}

export function googleAuthorizeUrl(state, request) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID.trim(),
    redirect_uri: googleRedirectUri(request),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(code, request) {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    redirect_uri: googleRedirectUri(request),
    grant_type: "authorization_code",
  });
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenRes.ok) {
    throw new Error("Google token exchange failed");
  }
  const tokens = await tokenRes.json();
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) {
    throw new Error("Google profile lookup failed");
  }
  return profileRes.json();
}

export async function loginWithGoogleProfile(profile) {
  const email = String(profile.email || "").trim().toLowerCase();
  const googleId = String(profile.id || "").trim();
  const name = String(profile.name || email.split("@")[0] || "Google user").slice(0, 120);
  if (!email || !googleId || profile.verified_email === false) {
    throw new Error("Google account email is not available");
  }

  let rows = await sql("select * from users where google_id = $1 or email = $2", [googleId, email]);
  let user = rows[0];
  if (!user) {
    user = {
      id: newId(),
      email,
      name,
      created_at: new Date().toISOString(),
      build_count: 0,
      has_free_build: true,
    };
    await sql(
      "insert into users (id, email, password_hash, name, created_at, build_count, has_free_build, google_id) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [user.id, user.email, hashPassword(newId() + newId()), user.name, user.created_at, 0, true, googleId],
    );
  } else if (!user.google_id) {
    await sql("update users set google_id = $1 where id = $2", [googleId, user.id]);
  }

  return {
    token: await createToken(user.id, user.email),
    user: publicUser(user),
  };
}
