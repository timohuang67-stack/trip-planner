const $ = (id) => document.getElementById(id);
let stops = [];
try { stops = JSON.parse(localStorage.getItem("stops")) || []; } catch {}

function render() {
  $("plan").replaceChildren();
  const days = [...new Set(stops.map((s) => s.day))].sort((a, b) => a - b);
  for (const day of days) {
    const title = document.createElement("h2");
    title.textContent = `Day ${day}`;
    const list = document.createElement("ul");
    for (const stop of stops.filter((s) => s.day === day)) {
      const item = document.createElement("li");
      item.textContent = `${stop.place} (€${stop.cost.toFixed(2)})`;
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.onclick = () => { stops.splice(stops.indexOf(stop), 1); save(); };
      item.append(remove);
      list.append(item);
    }
    $("plan").append(title, list);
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

$("copy").onclick = () => {
  const text = [...stops].sort((a, b) => a.day - b.day)
    .map((s) => `Day ${s.day}: ${s.place} (€${s.cost.toFixed(2)})`).join("\n");
  navigator.clipboard.writeText(text);
};

render();
