const API_BASE_URL = "https://jambo-5w1t.onrender.com";

const searchInput = document.getElementById("search");
const statusFilter = document.getElementById("statusFilter");
const statusMsg = document.getElementById("statusMsg");
const matchesGrid = document.getElementById("matches");

let activeRequest;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatLabel(value) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPrediction(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  const rounded = Math.round(value * 2) / 2;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatProbability(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    return "—";
  }

  return `${(value * 100).toFixed(1)}%`;
}

function renderMarketProbabilities(markets) {
  const entries = Array.isArray(markets)
    ? markets.filter((market) => market && typeof market === "object" && !Array.isArray(market))
    : [];

  if (!entries.length) {
    return `
      <section class="market-probabilities">
        <h3>Market probabilities</h3>
        <p class="empty-markets">No market probabilities available</p>
      </section>
    `;
  }

  return `
    <section class="market-probabilities">
      <h3>Market probabilities</h3>
      <ul class="market-list">
        ${entries.map((market) => {
          const selection = market.selection_label || "Unnamed selection";
          const details = [market.market_category, market.sub_market]
            .filter((value) => value !== null && value !== undefined && String(value).trim())
            .map(escapeHtml)
            .join(' <span aria-hidden="true">&bull;</span> ');

          return `
            <li class="market-row">
              <div class="market-description">
                <span class="market-selection">${escapeHtml(selection)}</span>
                ${details ? `<span class="market-meta">${details}</span>` : ""}
              </div>
              <span class="market-probability">${escapeHtml(formatProbability(market.probability))}</span>
            </li>
          `;
        }).join("")}
      </ul>
    </section>
  `;
}

function renderActuals(actuals) {
  if (!actuals || typeof actuals !== "object" || Array.isArray(actuals)) {
    return "";
  }

  const entries = Object.entries(actuals).filter(
    ([, value]) => value !== null && value !== undefined && typeof value !== "object",
  );

  if (!entries.length) return "";

  return `
    <div class="actuals">
      <h3>Actual results</h3>
      <dl>
        ${entries.map(([key, value]) => `
          <div>
            <dt>${escapeHtml(formatLabel(key))}</dt>
            <dd>${escapeHtml(value)}</dd>
          </div>
        `).join("")}
      </dl>
    </div>
  `;
}

function renderMatchCard(match) {
  const predictions = match.predictions && typeof match.predictions === "object"
    ? match.predictions
    : {};
  const league = match.div || match.competition || match.league;
  const metadata = [league, match.date, match.time].filter(Boolean);
  const status = match.status || "pending";
  const statusLabel = status === "pending" ? "Upcoming" : status;

  return `
    <article class="card">
      <details class="match-details">
        <summary class="match-summary">
          <div class="card-meta">
            <div class="meta-details">${metadata.map(escapeHtml).join(" <span aria-hidden=\"true\">&bull;</span> ")}</div>
            <span class="badge badge-${escapeHtml(String(status).toLowerCase())}">${escapeHtml(statusLabel)}</span>
          </div>
          <h2 class="teams">${escapeHtml(match.home_team || "Home team")} <span aria-hidden="true">vs</span> ${escapeHtml(match.away_team || "Away team")}</h2>
          ${match.is_cross_league === true ? '<p class="cross-league">Cross-league match</p>' : ""}
          <span class="expand-control">
            <span>Markets &amp; stats</span>
            <span class="expand-icon" aria-hidden="true"></span>
          </span>
        </summary>
        <div class="match-content">
          ${renderMarketProbabilities(predictions.markets)}
          <section class="stats">
            <h3>Projected stats</h3>
            <p><strong>Goals</strong><span>${escapeHtml(formatPrediction(predictions.goals_home))} - ${escapeHtml(formatPrediction(predictions.goals_away))}</span></p>
            <p><strong>Corners</strong><span>${escapeHtml(formatPrediction(predictions.corners_total))}</span></p>
            <p><strong>Shots on target</strong><span>${escapeHtml(formatPrediction(predictions.sot_total))}</span></p>
            <p><strong>Fouls</strong><span>${escapeHtml(formatPrediction(predictions.fouls_total))}</span></p>
            <p><strong>Yellow cards</strong><span>${escapeHtml(formatPrediction(predictions.yellow_total))}</span></p>
          </section>
          ${renderActuals(match.actuals)}
        </div>
      </details>
    </article>
  `;
}

async function loadPredictions() {
  if (activeRequest) activeRequest.abort();
  activeRequest = new AbortController();

  const params = new URLSearchParams();
  const query = searchInput.value.trim();
  const status = statusFilter.value;

  if (query) params.set("q", query);
  if (status) params.set("status", status);

  const queryString = params.toString();
  const url = `${API_BASE_URL}/api/public/predictions${queryString ? `?${queryString}` : ""}`;

  statusMsg.textContent = "Loading predictions. Free cloud instances may take about 30 seconds to wake up.";
  matchesGrid.replaceChildren();

  try {
    const response = await fetch(url, { signal: activeRequest.signal });
    if (!response.ok) {
      throw new Error(`The server responded with HTTP ${response.status}.`);
    }

    const data = await response.json();
    const items = Array.isArray(data) ? data : data?.predictions;
    if (!Array.isArray(items)) {
      throw new Error("The API returned an unexpected predictions format.");
    }

    matchesGrid.innerHTML = items.map(renderMatchCard).join("");
    statusMsg.textContent = items.length
      ? `${items.length} ${items.length === 1 ? "match" : "matches"} found.`
      : "No matches found for the current search and status filter.";
  } catch (error) {
    if (error.name === "AbortError") return;
    matchesGrid.replaceChildren();
    statusMsg.textContent = `Could not load predictions. ${error.message}`;
  }
}

searchInput.addEventListener("input", loadPredictions);
statusFilter.addEventListener("change", loadPredictions);
loadPredictions();
