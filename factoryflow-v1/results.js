(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const make = (tag, attrs = {}, text) => {
    const svg = ["g","rect","text","path"].includes(tag);
    const el = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    return el;
  };

  // Hall plan. Positions, travel and access come from the Python study in assets/hall-study.js.
  const hall = window.HallStudy;
  if (hall) {
    const {columns, bayWidth: w, bayDepth: d, aisle: a, layouts} = hall;
    const plan = $("hall-plan"), width = a + columns * w, height = 2 * (a + d);
    const corner = bay => [a + (Number(bay.slice(1)) - 1) * w, bay[0] === "N" ? a : a + d];
    plan.append(make("rect", {width, height, fill: "#c9dde3", rx: .3}));
    for (const row of "NS") for (let i = 1; i <= columns; i++) {
      const [x, y] = corner(row + i);
      plan.append(make("rect", {x, y, width: w, height: d, fill: "#fff", stroke: "#a9bbc0", "stroke-width": .08}));
    }
    const changing = make("g"), blocked = make("g");
    plan.append(changing);
    const machines = Object.fromEntries(Object.keys(layouts[0].positions).map(id => {
      const g = make("g", {class: "machine"});
      g.append(make("rect", {x: .8, y: 1.6, width: w - 1.6, height: d - 3.2, rx: .5}), make("text", {x: w / 2, y: d / 2 + .5}, id));
      plan.append(g);
      return [id, g];
    }));
    plan.append(blocked);
    blocked.append(make("rect", {x: .15, y: a, width: a - .3, height: 2 * d, fill: "#b4481e", rx: .3}),
      make("text", {x: 0, y: 0, transform: `translate(${a / 2 + .42} ${a + d}) rotate(-90)`, style: "fill:#fff;font-size:1.15px;font-weight:650"}, "Blocked"));
    const buttons = layouts.map((layout, i) => {
      const button = make("button", {type: "button"}, layout.title);
      button.onclick = () => show(i);
      document.querySelector("#hall-study .modes").append(button);
      return button;
    });
    let selected = 0;
    function show(i) {
      selected = i;
      const layout = layouts[i], closed = $("block-aisle").checked;
      buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
      changing.replaceChildren();
      if (layout.reserved.length) {
        const [x, y] = corner(layout.reserved[0]), span = layout.reserved.length * w;
        changing.append(make("rect", {x: x + .25, y: y + .25, width: span - .5, height: d - .5, rx: .4, fill: "#bff0df", stroke: "#00705b", "stroke-width": .16, "stroke-dasharray": ".6 .4"}),
          make("text", {x: x + span / 2, y: y + d / 2 + .1, style: "font-size:1.3px;font-weight:650"}, "New line"),
          make("text", {x: x + span / 2, y: y + d / 2 + 1.7, style: "font-size:1.05px"}, `${span} × ${d} m`));
      }
      if (layout.crossing) {
        const x = corner("N" + layout.crossing)[0];
        changing.append(make("rect", {x: x + (w - a) / 2, y: a - .05, width: a, height: 2 * d + .1, fill: "#c9dde3"}),
          make("text", {x: 0, y: 0, transform: `translate(${x + w / 2 + .4} ${a + d}) rotate(-90)`, style: "font-size:1.1px"}, "New aisle"));
      }
      for (const [id, g] of Object.entries(machines)) {
        const [x, y] = corner(layout.positions[id]);
        g.style.transform = `translate(${x}px,${y}px)`;
        g.classList.toggle("cut", closed && layout.cutOff.includes(id));
      }
      blocked.style.display = closed ? "" : "none";
      const cut = layout.cutOff.length, access = $("hall-access");
      access.classList.toggle("bad", closed && cut > 0);
      access.textContent = !closed ? (layout.reserved.length ? `Space for the new line: ${layout.reserved.join(" and ")}` : "No two empty bays are side by side.") :
        cut ? `Forklift cut off from ${cut} of ${Object.keys(machines).length} machines: ${layout.cutOff.join(", ")}` : "Every machine is still reachable.";
      const change = Math.round(100 * (1 - layout.travel / layouts[0].travel));
      const facts = [["Cost", "$" + layout.cost.toLocaleString("en-US"), layout.crossing ? "Moves and new aisle" : "Machine moves"],
        ["Machines moved", layout.moves.length, layout.moves.length ? layout.moves.map(m => m.split(" ")[0]).join(", ") : "None"],
        ["Forklift travel", Math.round(layout.travel).toLocaleString("en-US") + " m", i ? `${change}% less than today` : "Today"],
        ["Space freed", layout.reserved.length * w * d + " m²", "Side-by-side bays"]];
      $("hall-facts").replaceChildren(...facts.map(([label, value, detail]) => {
        const row = make("div"), dd = make("dd", {}, value);
        dd.append(make("small", {}, detail));
        row.append(make("dt", {}, label), dd);
        return row;
      }));
      plan.setAttribute("aria-label", `${layout.title} hall layout. ` +
        Object.entries(layout.positions).map(([m, bay]) => `${m} in ${bay}`).join(", ") + ". " + access.textContent);
    }
    $("block-aisle").onchange = () => show(selected);
    show(1);
  }

  // Value stream map exported from the studio for each state.
  const map = $("stream-map"), described = map.alt;
  const states = document.querySelectorAll("[data-map]");
  states.forEach(button => button.onclick = () => {
    const moved = button.dataset.map === "proposed";
    states.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
    map.src = $("map-file").href = `assets/value-stream-${button.dataset.map}.svg`;
    map.alt = moved ? "Value stream map with the S5 test cell next to S6. The wait before S5 is 3.1 minutes and before S6 is 1.3 minutes. The other waits match the current state. Lead time is 72.1 minutes and process time is 22.0 minutes." : described;
  });

  function bar(label, value, share, kind) {
    const row = make("div", {class: "bar " + kind});
    const track = make("i", {"aria-hidden": "true"});
    track.style.setProperty("--share", 100 * share + "%");
    row.append(make("span", {}, label), ...(kind === "rate" || kind === "other" ? [make("b", {}, value), track] : [track, make("b", {}, value)]));
    return row;
  }
  // Best good units per shift by number of transfers on the shared handler (placement study, seed 20261110).
  const lines = [["Six-station line", 100, [100.70, 101.20, 101.33, 101.50, 101.30, 87.70]],
    ["Eight-station line", 95, [99.13, 99.20, 99.20, 99.17, 99.07, 89.80]]];
  $("handler-bars").append(...lines.map(([name, demand, best]) => {
    const group = make("div");
    group.append(make("h3", {}, `${name} · demand ${demand}`),
      ...best.map((units, n) => bar(n === 1 ? "1 transfer" : n + " transfers", units.toFixed(1), units / 110, n === 5 ? "drop" : "")));
    return group;
  }));
  // Held-out sessions in which actual output met the committed rate.
  $("rate-bars").append(bar("My model", "30 of 31 sessions", 30 / 31, "rate"), bar("Stopwatch + 15% allowance", "20 of 31 sessions", 20 / 31, "other"));
})();
