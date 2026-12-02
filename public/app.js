
const $ = id => document.getElementById(id);

let allGames = [];
let games = [];
let played = JSON.parse(localStorage.getItem("sr-played") || "[]");
let busy = false;
let filter = "all";

function notice(t) {
  $("notice").textContent = t;
  $("notice").style.display = "block";
}

function hideNotice() {
  $("notice").style.display = "none";
}

async function api(url, opts = {}) {
  const r = await fetch(url, {
    credentials: "same-origin",
    ...opts
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Ошибка запроса");
  return d;
}

// Превращаем старое колесо в ленту открытия кейса
function setupCase() {
  const wrap = $("wheelWrap");

  wrap.innerHTML = `
    <div class="case-pointer"></div>
    <div class="case-viewport" id="caseViewport">
      <div class="case-track" id="caseTrack"></div>
    </div>
    <div class="case-label">STEAM CASE OPENING</div>
  `;

  const style = document.createElement("style");
  style.textContent = `
    .wheel-wrap {
      width: 100%;
      aspect-ratio: auto;
      margin: 24px auto;
      filter: none;
      position: relative;
      padding-top: 20px;
    }

    .case-viewport {
      width: 100%;
      height: 205px;
      overflow: hidden;
      position: relative;
      border-radius: 14px;
      border: 1px solid #39334f;
      background: linear-gradient(180deg,#171627,#0d101b);
      box-shadow: inset 0 0 35px #000b, 0 12px 35px #0007;
    }

    .case-viewport:before,
    .case-viewport:after {
      content: "";
      position: absolute;
      z-index: 3;
      top: 0;
      bottom: 0;
      width: 55px;
      pointer-events: none;
    }

    .case-viewport:before {
      left: 0;
      background: linear-gradient(90deg,#0d101b,transparent);
    }

    .case-viewport:after {
      right: 0;
      background: linear-gradient(270deg,#0d101b,transparent);
    }

    .case-track {
      height: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0;
      transform: translateX(0);
      will-change: transform;
    }

    .case-card {
      flex: 0 0 116px;
      width: 116px;
      height: 172px;
      overflow: hidden;
      position: relative;
      border-radius: 9px;
      background: linear-gradient(145deg,#292b43,#151827);
      border: 1px solid #55516d;
      box-shadow: 0 5px 15px #0008;
    }

    .case-card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .case-card span {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      padding: 22px 5px 8px;
      background: linear-gradient(transparent,#080911 85%);
      color: white;
      text-align: center;
      font-size: 10px;
      line-height: 1.2;
      font-weight: 900;
      text-shadow: 0 2px 4px #000;
    }

    .case-pointer {
      position: absolute;
      z-index: 5;
      top: 7px;
      left: 50%;
      transform: translateX(-50%);
      width: 0;
      height: 0;
      border-left: 12px solid transparent;
      border-right: 12px solid transparent;
      border-top: 19px solid #fff;
      filter: drop-shadow(0 2px 5px #000);
    }

    .case-label {
      text-align: center;
      color: #777b98;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 3px;
      margin-top: 10px;
    }

    .case-card.selected {
      border: 2px solid #b58aff;
      box-shadow: 0 0 25px #965cffaa;
    }

    @media(max-width:400px) {
      .case-viewport { height: 185px; }
      .case-card { flex-basis: 104px; width:104px; height:154px; }
    }
  `;
  document.head.appendChild(style);
}

function render() {
  const done = new Set(played);

  games = allGames.filter(g =>
    filter === "unplayed" ? !done.has(g.appid) :
    filter === "played" ? done.has(g.appid) :
    filter === "short" ? (g.playtime || 0) < 600 :
    true
  );

  $("count").textContent = `${games.length} из ${allGames.length} игр`;
  $("playedCount").textContent = played.length;

  $("history").textContent = played.length
    ? played.slice(-8).reverse()
        .map(id => allGames.find(g => g.appid === id)?.name)
        .filter(Boolean).join(" • ")
    : "История пока пустая.";

  $("spin").disabled = !games.length || busy;
}

function makeCard(game) {
  const card = document.createElement("div");
  card.className = "case-card";

  const img = document.createElement("img");
  img.src = game.capsule || "";
  img.alt = game.name;
  img.loading = "eager";

  img.onerror = () => {
    img.src = game.icon || "";
  };

  const name = document.createElement("span");
  name.textContent = game.name;

  card.append(img, name);
  return card;
}

function spin() {
  if (busy || !games.length) return;

  busy = true;
  $("spin").disabled = true;
  $("result").classList.remove("show");

  const available = games.filter(g => !played.includes(g.appid));
  const pool = available.length ? available : games;

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  const targetIndex = 58;
  const totalCards = 76;
  const sequence = [];

  for (let i = 0; i < totalCards; i++) {
    sequence.push(games[Math.floor(Math.random() * games.length)]);
  }

  sequence[targetIndex] = chosen;

  const track = $("caseTrack");
  const viewport = $("caseViewport");

  track.innerHTML = "";
  sequence.forEach(game => track.appendChild(makeCard(game)));

  track.style.transition = "none";
  track.style.transform = "translateX(0px)";

  const cardWidth = 116;
  const gap = 10;
  const cardCenter = targetIndex * (cardWidth + gap) + cardWidth / 2;
  const targetX = cardCenter - viewport.clientWidth / 2;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      track.style.transition =
        "transform 6s cubic-bezier(0.08, 0.72, 0.08, 1)";

      track.style.transform = `translateX(-${targetX}px)`;
    });
  });

  setTimeout(() => {
    busy = false;

    const winnerCard = track.children[targetIndex];
    if (winnerCard) winnerCard.classList.add("selected");

    played.push(chosen.appid);
    localStorage.setItem("sr-played", JSON.stringify(played));

    $("winner").textContent = chosen.name;
    $("cover").src = chosen.capsule;
    $("cover").onerror = () => {
      $("cover").src = chosen.icon || "";
    };

    $("steamLink").href =
      `https://store.steampowered.com/app/${chosen.appid}/`;

    $("result").classList.add("show");
    render();
  }, 6200);
}

async function getGames(force = false) {
  hideNotice();
  $("libraryText").textContent = "Загружаем игры из Steam…";

  try {
    if (force) {
      await api("/api/games/refresh", { method: "POST" });
    }

    const d = await api("/api/games");
    allGames = d.games;

    const valid = new Set(allGames.map(g => g.appid));
    played = played.filter(id => valid.has(id));

    localStorage.setItem("sr-played", JSON.stringify(played));

    $("libraryText").textContent =
      "Библиотека подключена. История выпадений хранится в этом браузере.";

    render();
  } catch (e) {
    $("libraryText").textContent = "Не получилось загрузить библиотеку.";
    notice(e.message);
    $("spin").disabled = true;
  }
}

async function boot() {
  setupCase();

  try {
    const me = await api("/api/me");
    if (!me.loggedIn) return;

    $("login").hidden = true;
    $("user").style.display = "flex";
    $("username").textContent = me.displayName;
    $("avatar").src = me.avatar || "";

    $("empty").hidden = true;
    $("wheelWrap").hidden = false;
    $("refresh").hidden = false;
    $("filters").hidden = false;

    await getGames();
  } catch (e) {
    notice(e.message);
  }
}

$("spin").onclick = spin;
$("again").onclick = spin;
$("refresh").onclick = () => getGames(true);

$("reset").onclick = () => {
  played = [];
  localStorage.setItem("sr-played", "[]");
  render();
};

$("logout").onclick = async () => {
  await fetch("/auth/logout", { method: "POST" }).catch(() => {});
  location.href = "/";
};

document.querySelectorAll(".filter").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".filter")
      .forEach(x => x.classList.remove("active"));

    b.classList.add("active");
    filter = b.dataset.filter;
    render();
  };
});

boot();
