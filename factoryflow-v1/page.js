(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const menu = $("menu");
  function showMenu(show) {
    menu.setAttribute("aria-expanded", String(show));
    $("navigation").classList.toggle("open", show);
  }
  menu.onclick = () => showMenu(menu.getAttribute("aria-expanded") !== "true");
  $("navigation").onclick = () => showMenu(false);

  // Keep previously shared studio-tour fragments working.
  if (["#workflows","#studio","#scenarios","#design","#operations","#investment"].includes(location.hash)) {
    location.replace("guide.html" + location.hash);
    return;
  }

  const player = $("player");
  const play = $("play");
  const clock = $("clock");
  const expand = $("expand");
  const cinema = $("cinema"), review = $("review");
  function showDemo(start = 0) {
    if (player.classList.contains("large")) enlarge(false);
    if (draw) setPlaying(false);
    player.querySelector(".scene video")?.pause();
    cinema.showModal();
    review.currentTime = start;
    review.play().catch(() => {});
  }
  $("film").onclick = () => showDemo();
  for (const button of document.querySelectorAll("[data-start]")) {
    button.setAttribute("aria-haspopup","dialog");
    button.onclick = () => showDemo(Number(button.dataset.start));
  }
  // Standalone and static copies use the demo chapters without a Studio server.
  if (location.protocol.startsWith("http") && ["/factoryflow-v1/","/factoryflow-v1/index.html","/launch/"].includes(location.pathname)) {
    fetch("/api/health").then(r=>r.ok && r.json()).then(health=>{
      if (health?.status==="ok" && health.model_version)
        document.querySelectorAll(".chapters a").forEach(a=>a.hidden=false);
    }).catch(()=>{});
  }
  $("dismiss").onclick = () => cinema.close();
  cinema.onclose = () => review.pause();
  let draw;
  const model = RampStudy;
  const config = {...model.defaults, batch:model.presets.labor.batch, walkSeconds:45, target:95};
  const pilot = model.example("labor");
  const trials = new Map();
  function updateWalking() {
    const walkSeconds = Number($("walking").value);
    if (!trials.has(walkSeconds)) {
      const study = model.analyze(pilot,{...config,walkSeconds});
      const plan = study.results.find(row=>row.id==="moveseq");
      trials.set(walkSeconds,{hits:plan.hits,meet:plan.meet,n:study.n});
    }
    const {hits,meet,n} = trials.get(walkSeconds);
    $("seconds").value = walkSeconds+" s";
    $("walking").setAttribute("aria-valuetext",walkSeconds+" seconds saved per load");
    $("reliability").textContent = hits+" of "+n+" shifts · "+(100*meet).toFixed(1)+"%";
    $("verdict").textContent = (100*meet>=config.target?"Meets":"Falls short of")+" the "+config.target+"% delivery target.";
  }
  $("walking").oninput = updateWalking;
  updateWalking();
  document.addEventListener("keydown",event => {
    if (event.key === "Escape" && $("navigation").classList.contains("open")) {
      showMenu(false);
      menu.focus();
    }
  });
  function unavailable() {
    draw = null;
    $("compare").onclick = () => $("impact").scrollIntoView();
    const video = document.createElement("video");
    video.controls = video.muted = video.loop = video.playsInline = true;
    video.autoplay = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    video.poster = $("poster").src;
    video.src = "assets/bay04.mp4";
    video.setAttribute("aria-label","Optimized test and pack replay, minutes 112 through 124");
    player.querySelector(".scene").replaceChildren(video);
    player.querySelector(".modes").hidden = true;
    player.querySelector(".transport").hidden = true;
    player.querySelector(".fallback").hidden = false;
  }
  try {
    draw = Bay04.create($("floor"));
  } catch {
    unavailable();
    return;
  }
  // Shift one uses the same seed and pilot rows as the 160-shift comparison.
  const parts = model.inputs(pilot, config, 41003);
  function run(id) {
    const result = model.shift(parts, config, model.plans.find(p => p.id === id), true);
    let previous = "idle", start = -1, task;
    for (const point of result.snapshots) {
      if (point.start !== start) {
        previous = task || "idle";
        task = point.operator;
        start = point.start;
      }
      point.previous = previous;
    }
    return result;
  }
  const baseline = run("keep"), optimized = run("moveseq");
  let trial = true, time = Number(clock.value);
  let visible = true, playing = false, frame, last;
  function render() {
    const {snapshots,dispatch} = trial ? optimized : baseline;
    const point = snapshots.findLast(s => s.t <= time);
    const count = draw(time,point,point.previous,trial,dispatch);
    $("poster").hidden = true;
    $("units").value = count + " shipped";
    const original = baseline.dispatch.filter(t=>t<=time).length;
    const delta = count-original;
    $("difference").textContent = trial ? (delta>0?"+":"")+delta+" vs. original" : "Original method";
    clock.value = time;
    clock.style.setProperty("--progress", 100*time/config.minutes+"%");
    clock.setAttribute("aria-valuetext", "Minute "+Math.floor(time)+" of 450, "+count+" units shipped");
    $("minute").textContent = Math.floor(time);
  }
  function animate(now) {
    if (last && now-last < 1000/30) {
      frame = requestAnimationFrame(animate);
      return;
    }
    if (last) time = Math.min(config.minutes,time+Math.min(now-last,120)/1000);
    last = now;
    render();
    if (time >= config.minutes) setPlaying(false);
    else frame = requestAnimationFrame(animate);
  }
  function setPlaying(value) {
    playing = value;
    last = null;
    cancelAnimationFrame(frame);
    play.setAttribute("aria-label",playing?"Pause replay":"Play replay");
    play.querySelector("path").setAttribute("d",playing?"M5 4h5v16H5zm9 0h5v16h-5z":"M6 3 21 12 6 21Z");
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(animate);
  }
  function select(value) {
    setPlaying(false);
    trial = value;
    $("base").setAttribute("aria-pressed",String(!trial));
    $("trial").setAttribute("aria-pressed",String(trial));
    render();
  }
  $("base").onclick = () => select(false);
  $("trial").onclick = () => select(true);
  $("compare").onclick = () => {
    select(!trial);
    if (player.getBoundingClientRect().bottom>innerHeight) player.scrollIntoView({block:"center"});
  };
  clock.oninput = () => {
    setPlaying(false);
    time = Number(clock.value);
    render();
  };
  play.onclick = () => {
    if (time >= config.minutes) time = 0;
    setPlaying(!playing);
  };
  function enlarge(value) {
    player.classList.toggle("large",value);
    expand.setAttribute("aria-label",value?"Collapse replay":"Expand replay");
    expand.querySelector("path").setAttribute("d",value?
      "M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5":
      "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5");
    document.querySelectorAll("header, .intro, .decision-band, .glance, .chapter, footer").forEach(el => el.inert = value);
    expand.focus({preventScroll:true});
    render();
  }
  expand.onclick = () => enlarge(!player.classList.contains("large"));
  document.addEventListener("keydown",event => {
    if (event.key !== "Escape") return;
    if (player.classList.contains("large")) enlarge(false);
  });
  const size = new ResizeObserver(render);
  size.observe($("floor"));
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    setPlaying(playing);
  });
  viewport.observe(player);
  document.addEventListener("visibilitychange",() => setPlaying(playing));
  $("floor").addEventListener("webglcontextlost",() => {
    setPlaying(false);
    if (player.classList.contains("large")) enlarge(false);
    viewport.disconnect();
    size.disconnect();
    unavailable();
  });
  render();
  setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
})();
