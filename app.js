const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};

const CATS = {
  eat: { label: "restaurants", filters: ['["amenity"="restaurant"]'] },
  stay: { label: "places to stay", filters: ['["tourism"~"^(hotel|hostel|guest_house)$"]'] },
  fun: { label: "things to do", filters: ['["tourism"~"^(attraction|museum|theme_park|gallery|zoo)$"]', '["amenity"~"^(theatre|cinema|nightclub)$"]'] },
};

let stops = [];
try { stops = JSON.parse(localStorage.getItem("stops")) || []; } catch {}

// The app still works as a planner if the map library fails to load
let map, markers;
if (window.L) {
  map = L.map("map").setView([30, 10], 2);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  markers = L.layerGroup().addTo(map);
}

let current = null; // { name, lat, lon }
let category = "eat";
let request = 0;
const cache = {};

async function getJSON(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(response.status);
  return response.json();
}

$("search").onsubmit = async (e) => {
  e.preventDefault();
  const id = ++request;
  $("status").textContent = "Searching...";
  try {
    const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent($("city").value.trim());
    const [hit] = await getJSON(url);
    if (id !== request) return;
    if (!hit) { $("status").textContent = "City not found. Check the spelling."; return; }
    current = { name: hit.display_name.split(",")[0], lat: Number(hit.lat), lon: Number(hit.lon) };
    $("status").textContent = `📍 ${hit.display_name}`;
    map?.flyTo([current.lat, current.lon], 13, { duration: 2 });
    showPlaces();
  } catch {
    $("status").textContent = "Search failed. Try again in a moment.";
  }
};

async function showPlaces() {
  if (!current) return;
  const id = ++request;
  const { label, filters } = CATS[category];
  markers?.clearLayers();
  $("best").hidden = false;
  $("best").textContent = `⭐ See top rated ${label} on Google Maps`;
  $("best").href = "https://www.google.com/maps/search/" + encodeURIComponent(`best ${label} in ${current.name}`);
  $("places").replaceChildren(el("p", "Loading..."));

  const key = `${category}:${current.lat},${current.lon}`;
  try {
    if (!cache[key]) {
      const around = `(around:3000,${current.lat},${current.lon})`;
      const query = `[out:json][timeout:25];(${filters.map((f) => `nwr${f}["name"]${around};`).join("")});out center 100;`;
      const data = await getJSON("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: query }) });
      // Listings with more details go first. This is not a quality rating.
      const score = (t) => ["website", "wikipedia", "stars", "opening_hours", "cuisine"].filter((k) => t[k]).length;
      cache[key] = data.elements.sort((a, b) => score(b.tags) - score(a.tags)).slice(0, 15);
    }
  } catch {
    if (id === request) $("places").replaceChildren(el("p", "Could not load places. Click the tab to try again."));
    return;
  }
  if (id !== request) return;

  $("places").replaceChildren();
  if (!cache[key].length) $("places").append(el("p", "Nothing found near the city centre."));
  cache[key].forEach((item, i) => {
    const { tags } = item;
    const { lat, lon } = item.center || item;
    const card = el("div", "", "place");
    card.style.animationDelay = `${i * 50}ms`;
    const info = el("div");
    const detail = tags.cuisine || tags.tourism || tags.amenity || "";
    info.append(el("strong", tags.name), el("small", detail.replace(/[_;]/g, " ")));
    const show = el("button", "📍");
    show.title = "Show on map";
    const add = el("button", "+ Plan");
    add.onclick = () => {
      stops.push({ day: Number($("day").value) || 1, place: tags.name, cost: 0 });
      save();
    };
    card.append(info, show, add);
    $("places").append(card);
    if (map) {
      const marker = L.circleMarker([lat, lon], { radius: 8, color: "#fff", fillColor: "#f72585", fillOpacity: 1 })
        .bindPopup(el("strong", tags.name)).addTo(markers);
      show.onclick = () => { map.flyTo([lat, lon], 16); marker.openPopup(); $("map").scrollIntoView({ behavior: "smooth", block: "center" }); };
    }
  });
}

document.querySelectorAll(".tabs button").forEach((tab) => {
  tab.onclick = () => {
    category = tab.dataset.cat;
    document.querySelectorAll(".tabs button").forEach((t) => t.classList.toggle("active", t === tab));
    showPlaces();
  };
});

function render() {
  $("plan").replaceChildren();
  const days = [...new Set(stops.map((s) => s.day))].sort((a, b) => a - b);
  for (const day of days) {
    const list = el("ul");
    for (const stop of stops.filter((s) => s.day === day)) {
      const item = el("li");
      const remove = el("button", "✕");
      remove.title = "Remove";
      remove.onclick = () => { stops.splice(stops.indexOf(stop), 1); save(); };
      item.append(el("span", `${stop.place} (€${stop.cost.toFixed(2)})`), remove);
      list.append(item);
    }
    $("plan").append(el("h3", `Day ${day}`), list);
  }
  $("total").textContent = stops.reduce((sum, s) => sum + s.cost, 0).toFixed(2);
}

function save() {
  try { localStorage.setItem("stops", JSON.stringify(stops)); } catch {}
  render();
}

$("form").onsubmit = (e) => {
  e.preventDefault();
  stops.push({ day: Number($("day").value), place: $("place").value.trim(), cost: Number($("cost").value) });
  $("place").value = "";
  $("cost").value = 0;
  save();
};

$("copy").onclick = async () => {
  const text = [...stops].sort((a, b) => a.day - b.day)
    .map((s) => `Day ${s.day}: ${s.place} (€${s.cost.toFixed(2)})`).join("\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copy").textContent = "✅ Copied";
  } catch {
    $("copy").textContent = "Could not copy";
  }
  setTimeout(() => ($("copy").textContent = "📋 Copy plan"), 1500);
};

render();
