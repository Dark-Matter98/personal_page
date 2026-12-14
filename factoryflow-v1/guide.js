const features = {
  diagnosis: {
    alt: "Diagnose view showing the six stations with S4 fastening highlighted",
    caption: "Fastening sets the pace in the demo line. Compare working, blocked and starved time at each station to see why."
  },
  replay: {
    alt: "Digital Factory replay during the simulated tester outage",
    caption: "Take the tester offline for an hour. Replay the simulated shift in 3D to see where parts queue and what reaches shipping by cutoff."
  },
  layout: {
    alt: "Layout editor showing station footprints and an overlap flagged on the floor plan",
    caption: "Move a station, check the floor plan for overlaps and compare feasible layouts under the same simulated conditions."
  },
  report: {
    alt: "Engineering report comparing average output and shifts meeting demand across investment options",
    caption: "Compare output, service levels and net present value. Export an engineering report with the assumptions behind the decision."
  }
};

const featureButtons = document.querySelectorAll(".steps button");
const screen = document.querySelector("#studio-image");
const caption = document.querySelector("#studio-caption");
// The integrated preview serves the running studio at the same origin.
if (["/factoryflow-v1/", "/factoryflow-v1/index.html", "/launch/"].includes(location.pathname)) {
  fetch("/api/health").then(response => response.ok && response.json()).then(health => {
    if (health?.status === "ok" && health.model_version) document.querySelector("#live-studio").hidden = false;
  }).catch(() => {});
}
for (const button of featureButtons) {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    for (const item of featureButtons) item.setAttribute("aria-pressed", String(item === button));
    screen.src = "assets/" + view + ".webp";
    screen.alt = features[view].alt;
    caption.textContent = features[view].caption;
  });
}

const cinema = document.querySelector("#cinema");
const film = cinema.querySelector("video");
function playFilm(start) {
  cinema.showModal();
  film.currentTime = start;
  film.play().catch(() => {});
}
document.querySelector("#watch").addEventListener("click", () => playFilm(0));
for (const chapter of document.querySelectorAll(".chapter")) {
  chapter.addEventListener("click", () => playFilm(Number(chapter.dataset.start)));
}
document.querySelector("#close-film").addEventListener("click", () => cinema.close());
cinema.addEventListener("close", () => film.pause());
cinema.addEventListener("click", event => {
  if (event.target !== cinema) return;
  const box = cinema.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) cinema.close();
});
