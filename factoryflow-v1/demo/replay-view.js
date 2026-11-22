// One paired replication supplies the floor, the queue plot and both activity tracks.
globalThis.createRampReplay = function () {
  "use strict";
  const $ = id => document.getElementById(id), charts = RampCharts;
  let floor, pair, trialRow, base, config, minute = 0, proposed = false, drawnRow;
  let windowStart=0,windowEnd=450,plotWidth=1000;
  const indexLabel = i => String(i + 1).padStart(2, "0");
  try {
    floor = RampFloor.createFloor($("floorCanvas"));
  } catch {
    $("floorError").textContent = "3D requires WebGL 2. Use the shift timeline and queue below to inspect this replay.";
    for (const id of ["playFloor","floorCamera","expandFloor"]) $(id).disabled = true;
  }
  globalThis.rampFloorView = floor;

  function stateAt(row, time) {
    let lo = 0, hi = row.trace.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (row.trace[mid].t <= time) lo = mid;
      else hi = mid;
    }
    return row.trace[lo];
  }
  function fixture(pt) {
    return ({testing:"running", free:"free", stopped:"in reset", ready:"awaiting unload", load:"being loaded", unload:"being unloaded"})[pt.fixtures[0]];
  }
  const operator = pt => ({idle:"idle",pack:"packing",load:"loading",unload:"unloading"})[pt.operator];
  function inspectMoment() {
    // Use an interval shared by both traces. Prefer a visible difference for the cart trial.
    const times = [...new Set([...base.trace,...trialRow.trace].map(s => s.t).concat(config.minutes))].sort((a,b) => a-b);
    let best, rank = 0;
    for (let i=0; i<times.length-1; i++) {
      const t = (times[i] + times[i+1])/2, b = stateAt(base,t), p = stateAt(trialRow,t);
      if (times[i+1]-times[i] < .2) continue;
      const comparison = b.q > 0 && b.operator === "pack" && b.fixtures[0] === "free" &&
        p.fixtures[0] === "testing" && p.operator === "pack";
      const priority = comparison ? 4 : p.fixtures.includes("stopped") ? 3 :
        p.q > 0 && ["ready","free"].includes(p.fixtures[0]) ? 2 : 0;
      if (priority > rank) { best=t; rank=priority; }
      if (rank === 4) break;
    }
    return best ?? config.minutes;
  }
  function drawQueue() {
    const high = Math.max(4,4*Math.ceil(Math.max(...base.trace.map(s=>s.q),...trialRow.trace.map(s=>s.q))/4));
    const x=t=>48+924*t/config.minutes, y=q=>119-104*q/high;
    function path(row) {
      let q=row.trace[0].q, d="M48 "+y(q);
      for (const pt of row.trace) if (pt.q!==q) { q=pt.q; d+="H"+x(pt.t).toFixed(2)+"V"+y(q).toFixed(2); }
      return d+"H972";
    }
    let grid="";
    for (const q of [0,high/2,high]) grid+='<path d="M48 '+y(q)+'H972" stroke="#dce4dc"/><text x="36" y="'+(y(q)+4)+'" text-anchor="end">'+q+'</text>';
    for (const t of [0,config.minutes/2,config.minutes]) grid+='<text x="'+x(t)+'" y="145" text-anchor="middle">'+t+' min</text>';
    $("chart").innerHTML='<svg viewBox="0 0 1000 150" role="img" aria-label="Waiting units in this paired shift"><g font-size="14" fill="#456051">'+grid+'</g><path fill="none" stroke="#ac7951" stroke-width="2.5" d="'+path(base)+'"/><path fill="none" stroke="#007560" stroke-width="2" d="'+path(trialRow)+'"/><path id="queueCursor" stroke="#203d31" stroke-dasharray="4 3"/></svg>';
    $("traceLabel").textContent=trialRow.name;
    $("mechanism").textContent="Across all simulated shifts, mean wait before loading is "+base.wait.toFixed(1)+" min in the current cell and "+trialRow.wait.toFixed(1)+" min in the selected plan."+(config.stopMode==="separate" ? " Automatic resets consume "+trialRow.stopMinutes.toFixed(1)+" tester-minutes per trial shift on average." : "");
  }
  function display(time, row) {
    if (!pair) return;
    minute = time;
    const pt=stateAt(row,time);
    const zoom=$("timeWindow").value==="detail";
    const width=Math.max(340,Math.min(1000,$("activity").clientWidth||plotWidth));
    if (drawnRow!==row || width!==plotWidth || time<windowStart || time>windowEnd) {
      plotWidth=width;
      windowStart=zoom?Math.max(0,Math.min(config.minutes-12,Math.floor(time)-6)):0;
      windowEnd=zoom?windowStart+12:config.minutes;
      drawnRow=row;
      const tracks=charts.tracks(row.trace,config.minutes);
      $("activity").innerHTML=charts.timeline(tracks,windowStart,windowEnd,width);
      const labels=[...new Set(tracks.flat().map(span=>span.label))];
      $("activityLegend").innerHTML=labels.map(label=>'<span><i style="background:'+charts.colors[label]+'"></i>'+label+'</span>').join("");
    }
    const ax=76+(plotWidth-86)*(time-windowStart)/(windowEnd-windowStart), qx=48+924*time/config.minutes;
    $("activityCursor").setAttribute("d","M"+ax+" 3V50");
    $("queueCursor").setAttribute("d","M"+qx+" 12V121");
    $("floorTime").value=$("minute").value=time;
    $("floorMinute").value=time.toFixed(1);
    $("timelineReadout").textContent=(row===base?"Current cell":"Trial")+" · minute "+time.toFixed(1)+" · tester 01 "+fixture(pt)+" · operator "+operator(pt);
    $("traceState").textContent="Minute "+time.toFixed(1)+" · current queue "+stateAt(base,time).q+" · trial queue "+stateAt(trialRow,time).q;
    $("floorMode").textContent=row===base ? "Current cell" : "Trial · "+trialRow.name;
    $("applyFloor").textContent=proposed?"Show current cell":"Show proposed change";
    $("applyFloor").setAttribute("aria-pressed",String(proposed));
    if (!floor) $("floorStats").textContent=pt.q+" waiting · "+pt.testing+" testing · "+row.dispatch.filter(t=>t<=time).length+" shipped";
  }
  function seek(t, camera) {
    const time=Math.min(config.minutes,Math.max(0,t));
    if (camera) floor?.aim(camera);
    if (floor) floor.seek(time);
    else display(time,proposed?trialRow:base);
  }
  function load(current,id,index,{trial=true,inspect=false,time=minute,camera,play=false}={}) {
    const {a,c,pilot}=current;
    pair=RampStudy.replay(pilot,c,a,id,index);
    base=pair.results[0]; trialRow=pair.results.at(-1); config=c;
    drawnRow=null; proposed=trial && id!=="keep";
    $("timeWindow").value=inspect?"detail":"full";
    $("applyFloor").disabled=id==="keep";
    $("minute").max=$("floorTime").max=c.minutes;
    $("replayId").textContent="Simulated shift "+indexLabel(index);
    const moment=inspect?inspectMoment():Math.min(time,c.minutes);
    const b=stateAt(base,moment),p=stateAt(trialRow,moment);
    $("replayNote").textContent="At cutoff · current "+base.dispatch.length+" / trial "+trialRow.dispatch.length+" good · target "+c.demand+"."+(inspect?" At "+moment.toFixed(1)+" min, tester 01 is "+fixture(b)+" in the current cell and "+fixture(p)+" in the trial.":"");
    drawQueue();
    floor?.data(pair,c,id,false);
    floor?.mode(proposed,true);
    seek(moment,inspect?"test":camera);
    if (play && !matchMedia("(prefers-reduced-motion: reduce)").matches) floor?.toggle();
    $("floorHint").textContent="Simulated shift from "+current.source+". Drag to orbit. Select the timeline to inspect the bench. Layout and travel paths are illustrative. Each rack displays up to 48 waiting units.";
  }
  document.addEventListener("floor-frame",({detail:s})=>{
    if (!pair) return;
    display(s.minute,s.mode==="trial"?trialRow:base);
    $("floorStats").textContent=s.waiting+" waiting · "+s.activeTesters+" testing · "+s.shipped+" shipped"+(s.fixtures.includes("stopped")?" · fixture reset":"");
    $("playFloor").textContent=s.play?"Pause":"Play";
    $("floorCamera").value=s.view;
  });
  $("applyFloor").onclick=()=>{
    proposed=!proposed;
    if (floor) {floor.seek(minute);floor.mode(proposed);}
    else display(minute,proposed?trialRow:base);
  };
  $("playFloor").onclick=()=>floor?.toggle();
  $("floorTime").oninput=e=>seek(+e.target.value);
  $("minute").oninput=e=>seek(+e.target.value,"test");
  $("floorCamera").onchange=e=>floor?.aim(e.target.value);
  $("timeWindow").onchange=()=>{drawnRow=null;display(minute,floor?.info()?.mode==="current" || !proposed?base:trialRow);};
  new ResizeObserver(()=>{if(pair && $("activity").clientWidth) display(minute,floor?.info()?.mode==="current" || !proposed?base:trialRow);}).observe($("activity"));
  $("expandFloor").onclick=async()=>{
    try { if(document.fullscreenElement) await document.exitFullscreen(); else await $("floorSection").requestFullscreen(); }
    catch { $("floorHint").textContent="Full screen is unavailable in this browser."; }
  };
  for(const id of ["activity","chart"]) $(id).onclick=e=>{
    const svg=$(id).querySelector("svg");
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const t=id==="activity"?windowStart+(windowEnd-windowStart)*(pt.x-76)/(plotWidth-86):config.minutes*(pt.x-48)/924;
    seek(t,"test");
  };
  return {load};
};
