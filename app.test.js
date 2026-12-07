const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const controls = {
  search: { value: "", addEventListener() {} },
  statusFilter: { value: "", addEventListener() {} },
  statusMsg: { textContent: "" },
  matches: { innerHTML: "", replaceChildren() {} },
};

const context = {
  document: {
    getElementById(id) {
      return controls[id];
    },
  },
  fetch: () => new Promise(() => {}),
  AbortController,
  URLSearchParams,
};

vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "app.js"), "utf8"),
  context,
);

test("rounds predictions to the nearest half and displays invalid values as em dashes", () => {
  const predictions = {
    goals_home: 2.102470756657388,
    goals_away: 0,
    corners_total: 4.26,
    sot_total: "1.5",
    fouls_total: Infinity,
    yellow_total: null,
  };
  const card = context.renderMatchCard({ predictions });

  assert.match(card, /2 - 0/);
  assert.match(card, /<strong>Corners<\/strong><span>4\.5<\/span>/);
  assert.match(card, /<strong>Shots on target<\/strong><span>—<\/span>/);
  assert.match(card, /<strong>Fouls<\/strong><span>—<\/span>/);
  assert.match(card, /<strong>Yellow cards<\/strong><span>—<\/span>/);
  assert.deepEqual(predictions, {
    goals_home: 2.102470756657388,
    goals_away: 0,
    corners_total: 4.26,
    sot_total: "1.5",
    fouls_total: Infinity,
    yellow_total: null,
  });

  const missingPredictionsCard = context.renderMatchCard({ predictions: {} });
  assert.equal((missingPredictionsCard.match(/—/g) || []).length, 6);
});

test("renders market probability percentages from the probability field only", () => {
  const markets = [
    {
      market_category: "Match result",
      sub_market: "Full time",
      selection_label: "Home win",
      expected_value: 0.991,
      probability: 0.7431,
    },
    { selection_label: "Missing probability", expected_value: 0.7431 },
    { selection_label: "String probability", probability: "0.5" },
    { selection_label: "Out of range", probability: 1.2 },
    { selection_label: "No chance", probability: 0 },
    { selection_label: "Certain", probability: 1 },
  ];
  const card = context.renderMatchCard({ predictions: { markets } });

  assert.match(card, /Market probabilities/);
  assert.match(card, /Home win/);
  assert.match(card, /Match result/);
  assert.match(card, /Full time/);
  assert.match(card, /74\.3%/);
  assert.match(card, /0\.0%/);
  assert.match(card, /100\.0%/);
  assert.equal((card.match(/class="market-probability">—<\/span>/g) || []).length, 3);
  assert.doesNotMatch(card, /99\.1%/);
  assert.deepEqual(markets[0], {
    market_category: "Match result",
    sub_market: "Full time",
    selection_label: "Home win",
    expected_value: 0.991,
    probability: 0.7431,
  });
});

test("shows a discreet empty state when markets are empty or absent", () => {
  for (const predictions of [{ markets: [] }, {}]) {
    const card = context.renderMatchCard({ predictions });
    assert.match(card, /No market probabilities available/);
  }
});

test("keeps fixtures compact and places projected stats below market probabilities", () => {
  const card = context.renderMatchCard({
    home_team: "Home",
    away_team: "Away",
    predictions: { markets: [{ selection_label: "Home win", probability: 0.6 }] },
  });
  const marketIndex = card.indexOf('<section class="market-probabilities">');
  const statsIndex = card.indexOf('<section class="stats">');

  assert.match(card, /<details class="match-details">/);
  assert.doesNotMatch(card, /<details class="match-details" open>/);
  assert.ok(marketIndex >= 0);
  assert.ok(statsIndex > marketIndex);
});

test("shows pending as Upcoming while retaining the pending filter value", () => {
  const card = context.renderMatchCard({ status: "pending" });
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const styles = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");

  assert.match(card, /class="badge badge-pending">Upcoming<\/span>/);
  assert.match(html, /<option value="pending" selected>Upcoming<\/option>/);
  assert.match(styles, /\.grid\s*\{[^}]*align-items:\s*start;/);
});
