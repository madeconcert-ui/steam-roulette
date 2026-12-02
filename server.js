const express = require("express");
const session = require("express-session");
const passport = require("passport");
const SteamStrategy = require("passport-steam").Strategy;
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL;
const STEAM_API_KEY = process.env.STEAM_API_KEY;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!BASE_URL || !STEAM_API_KEY || !SESSION_SECRET) {
  console.error("Set BASE_URL, STEAM_API_KEY and SESSION_SECRET environment variables.");
  process.exit(1);
}

app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: [
  "'self'",
  "https://cdn.akamai.steamstatic.com",
  "https://steamcdn-a.akamaihd.net",
  "https://avatars.akamai.steamstatic.com",
  "https://avatars.steamstatic.com",
  "https://community.cloudflare.steamstatic.com",
  "data:"
],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: []
    }
  }
}));
app.use(rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }));
app.use(session({
  name: "steamroulette.sid",
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));
passport.use(new SteamStrategy({
  returnURL: `${BASE_URL}/auth/steam/return`,
  realm: `${BASE_URL}/`,
  apiKey: STEAM_API_KEY
}, (identifier, profile, done) => {
  const steamId = profile.id || identifier.match(/\/id\/(\d+)$/)?.[1];
  if (!steamId || !/^\d{17}$/.test(steamId)) return done(new Error("Steam did not return a valid SteamID"));
  done(null, { id: steamId, displayName: profile.displayName || "Steam user", photos: profile.photos || [] });
}));

app.get("/auth/steam", passport.authenticate("steam"));
app.get("/auth/steam/return",
  passport.authenticate("steam", { failureRedirect: "/?login=failed" }),
  (req, res) => res.redirect("/")
);
app.post("/auth/logout", (req, res, next) => {
  req.logout(err => {
    if (err) return next(err);
    req.session.destroy(() => res.clearCookie("steamroulette.sid").redirect("/"));
  });
});

function requireLogin(req, res, next) {
  if (!req.isAuthenticated || !req.isAuthenticated()) return res.status(401).json({ error: "Сначала войди через Steam." });
  next();
}
app.get("/api/me", (req, res) => {
  if (!req.isAuthenticated || !req.isAuthenticated()) return res.json({ loggedIn: false });
  res.json({ loggedIn: true, steamId: req.user.id, displayName: req.user.displayName, avatar: req.user.photos?.[2]?.value || req.user.photos?.[0]?.value || null });
});

const cache = new Map();
app.get("/api/games", requireLogin, async (req, res) => {
  const steamId = req.user.id;
  const cached = cache.get(steamId);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return res.json({ games: cached.games, cached: true });
  try {
    const url = new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/");
    url.search = new URLSearchParams({
      key: STEAM_API_KEY,
      steamid: steamId,
      include_appinfo: "1",
      include_played_free_games: "1"
    });
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Steam API returned ${response.status}`);
    const data = await response.json();
    if (!data.response || !Array.isArray(data.response.games)) {
      return res.status(403).json({
        error: "Steam не вернул библиотеку. Проверь настройки приватности: «Информация об игре» должна быть открыта."
      });
    }
    const games = data.response.games.map(g => ({
      appid: g.appid,
      name: g.name || `App ${g.appid}`,
      playtime: g.playtime_forever || 0,
      icon: g.img_icon_url ? `https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/${g.appid}/${g.img_icon_url}.jpg` : null,
      capsule: `https://cdn.akamai.steamstatic.com/steam/apps/${g.appid}/library_600x900.jpg`
    })).sort((a,b) => a.name.localeCompare(b.name));
    cache.set(steamId, { at: Date.now(), games });
    res.json({ games, cached: false });
  } catch (error) {
    console.error("GetOwnedGames failed:", error.message);
    res.status(502).json({ error: "Не удалось получить библиотеку Steam. Попробуй обновить список позже." });
  }
});
app.post("/api/games/refresh", requireLogin, (req, res) => {
  cache.delete(req.user.id);
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Steam Roulette listening on ${PORT}`));
