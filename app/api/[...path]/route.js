import { sql } from "../../../lib/db.js";
import {
  createToken,
  getUserFromRequest,
  hashPassword,
  jsonError,
  newId,
  publicUser,
  verifyPassword,
} from "../../../lib/auth.js";
import {
  createGoogleState,
  exchangeGoogleCode,
  googleAuthorizeUrl,
  googleConfigured,
  loginWithGoogleProfile,
  publicOrigin,
  verifyGoogleState,
} from "../../../lib/google.js";

export const dynamic = "force-dynamic";

const BUILD_FREE_PRICE = 0;
const BUILD_PAID_PRICE = 10;
const CHAT_SETUP_MESSAGE =
  "AI chat is not configured yet. The rest of the app still works. Add an AI key to enable live replies.";

function nowIso() {
  return new Date().toISOString();
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function clip(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

async function handle(request, path) {
  const method = request.method;
  const route = path.join("/");

  if (method === "GET" && (route === "" || route === "/")) {
    return Response.json({ message: "maligeeAi API is running" });
  }
  if (method === "GET" && route === "system/health") {
    return Response.json({ status: "healthy", timestamp: nowIso() });
  }
  if (method === "GET" && route === "showcase") {
    const items = await sql('select id, mobile_image, laptop_image, "order" from showcase order by "order" asc');
    return Response.json(items);
  }
  if (method === "GET" && route === "features") {
    const items = await sql('select id, icon, title, description, mockup_type, "order" from features order by "order" asc');
    return Response.json(items);
  }
  if (method === "GET" && route === "stats") {
    const rows = await sql("select users_count, description from stats where id = 1");
    return Response.json(rows[0] || { users_count: "3M+", description: "users worldwide building & launching real applications in minutes." });
  }
  if (method === "GET" && route === "waitlist/count") {
    const rows = await sql("select count(*)::int as count from waitlist");
    return Response.json({ count: rows[0]?.count ?? 0 });
  }
  if (method === "POST" && route === "waitlist") {
    const body = await readJson(request);
    const email = clip(body.email, 200).toLowerCase();
    const name = clip(body.name, 120) || null;
    if (!email || !email.includes("@")) return jsonError("Valid email required", 400);
    const existing = await sql("select id from waitlist where email = $1", [email]);
    if (existing[0]) return jsonError("Email already on waitlist", 409);
    const entry = { id: newId(), email, name, created_at: nowIso() };
    await sql(
      "insert into waitlist (id, email, name, created_at) values ($1, $2, $3, $4)",
      [entry.id, entry.email, entry.name, entry.created_at],
    );
    return Response.json(entry);
  }
  if (method === "GET" && route === "auth/google") {
    if (!googleConfigured()) {
      return Response.redirect(`${publicOrigin(request)}/auth?google=missing`, 302);
    }
    const state = await createGoogleState();
    return Response.redirect(googleAuthorizeUrl(state, request), 302);
  }
  if (method === "GET" && route === "auth/google/callback") {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    if (!googleConfigured() || !code || !state) {
      return Response.redirect(`${publicOrigin(request)}/auth?google=failed`, 302);
    }
    try {
      if (!(await verifyGoogleState(state))) {
        return Response.redirect(`${publicOrigin(request)}/auth?google=failed`, 302);
      }
      const profile = await exchangeGoogleCode(code, request);
      const session = await loginWithGoogleProfile(profile);
      return Response.redirect(`${publicOrigin(request)}/auth#google_token=${encodeURIComponent(session.token)}`, 302);
    } catch {
      return Response.redirect(`${publicOrigin(request)}/auth?google=failed`, 302);
    }
  }
  if (method === "POST" && route === "auth/signup") {
    const body = await readJson(request);
    const email = clip(body.email, 200).toLowerCase();
    const password = String(body.password ?? "");
    const name = clip(body.name, 120) || email.split("@")[0];
    if (!email || !email.includes("@") || password.length < 6) {
      return jsonError("Email and a password of at least 6 characters are required", 400);
    }
    const existing = await sql("select id from users where email = $1", [email]);
    if (existing[0]) return jsonError("Email already registered", 409);
    const user = {
      id: newId(),
      email,
      name,
      created_at: nowIso(),
      build_count: 0,
      has_free_build: true,
    };
    await sql(
      "insert into users (id, email, password_hash, name, created_at, build_count, has_free_build) values ($1, $2, $3, $4, $5, $6, $7)",
      [user.id, user.email, hashPassword(password), user.name, user.created_at, 0, true],
    );
    return Response.json({ token: await createToken(user.id, user.email), user: publicUser(user) });
  }
  if (method === "POST" && route === "auth/login") {
    const body = await readJson(request);
    const email = clip(body.email, 200).toLowerCase();
    const password = String(body.password ?? "");
    const rows = await sql("select * from users where email = $1", [email]);
    const user = rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      if (user?.google_id) {
        return jsonError("This account uses Google sign-in", 401);
      }
      return jsonError("Invalid email or password", 401);
    }
    return Response.json({ token: await createToken(user.id, user.email), user: publicUser(user) });
  }
  if (method === "GET" && route === "auth/me") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const counts = await sql("select count(*)::int as count from builds where user_id = $1", [auth.user.id]);
    return Response.json(publicUser(auth.user, counts[0]?.count ?? 0));
  }
  if (method === "GET" && route === "builds") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const builds = await sql(
      "select id, user_id, name, description, status, is_free, payment_status, price, created_at, updated_at from builds where user_id = $1 order by created_at desc limit 100",
      [auth.user.id],
    );
    return Response.json(builds);
  }
  if (method === "POST" && route === "builds") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const body = await readJson(request);
    const name = clip(body.name, 120);
    if (!name) return jsonError("Build name required", 400);
    const counts = await sql("select count(*)::int as count from builds where user_id = $1", [auth.user.id]);
    const isFree = (counts[0]?.count ?? 0) === 0 && Boolean(auth.user.has_free_build);
    const build = {
      id: newId(),
      user_id: auth.user.id,
      name,
      description: clip(body.description, 500),
      status: "draft",
      is_free: isFree,
      payment_status: isFree ? "free" : "pending",
      price: isFree ? BUILD_FREE_PRICE : BUILD_PAID_PRICE,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    await sql(
      "insert into builds (id, user_id, name, description, status, is_free, payment_status, price, created_at, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [build.id, build.user_id, build.name, build.description, build.status, build.is_free, build.payment_status, build.price, build.created_at, build.updated_at],
    );
    if (isFree) {
      await sql("update users set has_free_build = false, build_count = build_count + 1 where id = $1", [auth.user.id]);
    } else {
      await sql("update users set build_count = build_count + 1 where id = $1", [auth.user.id]);
    }
    return Response.json(build);
  }
  if (method === "PUT" && path[0] === "builds" && path[1]) {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const body = await readJson(request);
    const existing = await sql("select id from builds where id = $1 and user_id = $2", [path[1], auth.user.id]);
    if (!existing[0]) return jsonError("Build not found", 404);
    const name = body.name == null ? null : clip(body.name, 120);
    const description = body.description == null ? null : clip(body.description, 500);
    await sql(
      "update builds set name = coalesce($1, name), description = coalesce($2, description), updated_at = $3 where id = $4 and user_id = $5",
      [name, description, nowIso(), path[1], auth.user.id],
    );
    const rows = await sql(
      "select id, user_id, name, description, status, is_free, payment_status, price, created_at, updated_at from builds where id = $1",
      [path[1]],
    );
    return Response.json(rows[0]);
  }
  if (method === "POST" && path[0] === "builds" && path[2] === "pay") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const rows = await sql("select * from builds where id = $1 and user_id = $2", [path[1], auth.user.id]);
    const build = rows[0];
    if (!build) return jsonError("Build not found", 404);
    if (build.is_free) return Response.json({ message: "This build is free!", payment_status: "free" });
    if (["paid", "mock_paid"].includes(build.payment_status)) {
      return Response.json({ message: "Already paid", payment_status: build.payment_status });
    }
    await sql("update builds set payment_status = $1, updated_at = $2 where id = $3", ["mock_paid", nowIso(), build.id]);
    await sql(
      "insert into payments (id, build_id, user_id, amount, currency, status, provider, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [newId(), build.id, auth.user.id, BUILD_PAID_PRICE, "USD", "mock_completed", "mock_stripe", nowIso()],
    );
    return Response.json({ message: "Payment successful (mock)", payment_status: "mock_paid" });
  }
  if (method === "POST" && path[0] === "builds" && path[2] === "deploy") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const rows = await sql("select * from builds where id = $1 and user_id = $2", [path[1], auth.user.id]);
    const build = rows[0];
    if (!build) return jsonError("Build not found", 404);
    if (!build.is_free && !["paid", "mock_paid", "free"].includes(build.payment_status)) {
      return jsonError("Payment required before deployment. $10.00 per build.", 402);
    }
    await sql("update builds set status = $1, updated_at = $2 where id = $3", ["deployed", nowIso(), build.id]);
    return Response.json({ message: "Build deployed successfully", status: "deployed" });
  }
  if (method === "GET" && route === "pricing") {
    return Response.json({
      plans: [
        { name: "First Build", price: 0, price_label: "FREE", description: "Your first build and deployment is completely free" },
        { name: "Per Build", price: 10, price_label: "$10.00", description: "Each additional build after your first" },
      ],
    });
  }
  if (method === "POST" && route === "chat") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const body = await readJson(request);
    const message = clip(body.message, 4000);
    if (!message) return jsonError("Message required", 400);
    const sessionId = clip(body.session_id, 80) || newId();
    const userId = auth.user.id;
    // Optional key: hosted chat stays on the setup message until a live provider is wired.
    void process.env.EMERGENT_LLM_KEY;
    const response = CHAT_SETUP_MESSAGE;
    const created = nowIso();
    await sql(
      "insert into chat_history (session_id, user_id, role, content, created_at) values ($1,$2,$3,$4,$5), ($1,$2,$6,$7,$5)",
      [sessionId, userId, "user", message, created, "assistant", response],
    );
    return Response.json({ response, session_id: sessionId });
  }
  if (method === "GET" && path[0] === "chat" && path[1] === "history" && path[2]) {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const rows = await sql(
      "select session_id, user_id, role, content, created_at from chat_history where session_id = $1 and user_id = $2 order by created_at asc, id asc limit 100",
      [path[2], auth.user.id],
    );
    return Response.json(rows);
  }
  if (method === "GET" && route === "chat/sessions") {
    const auth = await getUserFromRequest(request);
    if (auth.error) return auth.error;
    const rows = await sql(
      `select session_id,
              (array_agg(content order by created_at desc, id desc))[1] as last_message,
              max(created_at) as last_time,
              count(*)::int as message_count
       from chat_history
       where user_id = $1
       group by session_id
       order by max(created_at) desc
       limit 20`,
      [auth.user.id],
    );
    return Response.json(rows.map((row) => ({
      session_id: row.session_id,
      last_message: String(row.last_message || "").slice(0, 80),
      last_time: row.last_time,
      message_count: row.message_count,
    })));
  }
  if (method === "GET" && route === "integrations/appmaker24") {
    return Response.json({
      brand: "maligeeAi",
      platform: "AppCreator24",
      public_web_url: process.env.PUBLIC_WEB_URL || "",
      api_url: "/api",
    });
  }

  return jsonError("Not found", 404);
}

export async function GET(request, context) {
  const { path = [] } = await context.params;
  return handle(request, path);
}
export async function POST(request, context) {
  const { path = [] } = await context.params;
  return handle(request, path);
}
export async function PUT(request, context) {
  const { path = [] } = await context.params;
  return handle(request, path);
}
