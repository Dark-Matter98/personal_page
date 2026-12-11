(() => {
  "use strict";
  const M=globalThis.RampStudy, $=id=>document.getElementById(id);
  if(window.parent!==window && new URLSearchParams(location.search).has("embedded")) document.body.classList.add("embedded");
  const money=x=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(x);
  const pct=x=>(100*x).toFixed(1)+"%";
  const presetButtons=$("presets"), options=$("observedPlan");
  const fieldGroups={fields:{minutes:"Scheduled minutes",wip:"Opening queue (units)",yieldPct:"First-pass yield (%)",
    weeks:"Weeks until ramp deadline",batch:"Units per transfer batch",space:"Free fixture space (m²)",wage:"Packer cost ($/hour)",
    feedLimit:"Upstream supply (units/shift, 0 = open)",exitLimit:"Shipping limit (good/shift, 0 = open)"},
    cartFields:{cartEquipment:"Equipment purchased ($)",cartSetup:"One-time setup labor ($)",cartMaterials:"Consumable materials ($)",cartInterruption:"Lost contribution during setup ($)",cartWeeks:"Weeks to implement move"},
    stopFields:{stopsPerHour:"Stops per running tester-hour",stopSeconds:"Seconds per automatic reset"},
    financeFields:{budget:"Capital budget ($)",testerCost:"Installed second tester ($)",margin:"Contribution per extra unit sold ($)",shiftsPerDay:"Operating shifts per day",shifts:"Comparable shifts per year",demandWeeks:"Weeks of demand from approval",years:"Investment horizon (years)",discount:"Annual discount rate (%)"}};
  for (const [group,fields] of Object.entries(fieldGroups)) for(const [id,label] of Object.entries(fields)) {
    const l=document.createElement("label"), inp=document.createElement("input");
    l.textContent=label; inp.type="number"; inp.id=id; [inp.min,inp.max]=M.limits[id]; inp.step="any";
    l.append(inp); $(group).append(l);
  }
  let current, selected="moveseq", pilotKey="labor", fileName="", onlyMisses=false;
  const requestedPilot=new URLSearchParams(location.search).get("pilot");
  const entryPilot=Object.hasOwn(M.presets,requestedPilot)?requestedPilot:null;
  const studyKey="factoryflow.bay04.applied-study.v1";
  const replay=createRampReplay(), records=createShiftRecords(()=>current);
  const plan=()=>current.a.results.find(row=>row.id===selected);
  for(const p of M.plans) {
    options.add(new Option(p.name,p.id));
    $("floorPlan").add(new Option(p.id==="moveseq"?"Move cart + resequence":p.name,p.id));
  }
  for(const [key,p] of Object.entries(M.presets)) presetButtons.add(new Option(p.name,key));
  const custom=new Option("User-supplied pilot","custom"); custom.disabled=true; presetButtons.add(custom);

  function view(name){
    for(const page of ["line","run","results"]) $(page+"View").hidden=page!==name;
    for(const button of document.querySelectorAll(".rail [data-view]")){
      if(button.dataset.view===name) button.setAttribute("aria-current","page");
      else button.removeAttribute("aria-current");
    }
    window.scrollTo(0,0);
  }
  for(const button of document.querySelectorAll("[data-view]")) button.onclick=()=>view(button.dataset.view);
  function openLine(id){view("line");$(id).open=true;$(id).scrollIntoView({block:"start"});}
  $("sourceLink").onclick=()=>openLine("pilotPanel");
  $("settingsLink").onclick=()=>openLine("assumptions");

  function configFromForm(){
    const c={...M.defaults};
    for(const id of Object.keys(M.limits)) c[id]=$(id).valueAsNumber;
    c.helper=$("helper").checked; c.moveOK=$("moveOK").checked; c.stopMode=$("stopMode").value;
    M.validate(c); return c;
  }
  function stale(){
    $("analysis").classList.add("stale");
    $("error").textContent="Inputs changed. Run the twin or apply your line settings to update the forecast and replay.";
  }
  function controls(){
    const p=M.plans.find(p=>p.id===selected), quick=$("quickField");
    quick.replaceChildren(); $("walkControl").hidden=!p.move;
    const ids=[];
    if(p.staff) ids.push(["wage","Packer cost ($/h)"],["helper","Packer available"]);
    if(p.two) ids.push(["testerCost","Installed cost ($)"],["space","Free space (m²)"]);
    if(p.single) ids.push(["batch","Current batch size"]);
    for(const [id,caption] of ids){
      const original=$(id),field=original.cloneNode(false),label=document.createElement("label");
      field.id="quick-"+id;field.value=original.value;field.checked=original.checked;
      label.textContent=caption;label.append(field);quick.append(label);
      field.oninput=()=>{original.value=field.value; original.checked=field.checked; stale();};
    }
  }
  function syncQuick(id){
    const field=$("quick-"+id);
    if(field){field.value=$(id).value;field.checked=$(id).checked;}
  }
  function populateShifts(requested){
    const p=plan(), select=$("replaySelect");
    $("replayFilter").textContent=onlyMisses?"Missed simulated shift":"Simulated shift";
    select.replaceChildren();
    p.counts.forEach((good,i)=>{
      if(!onlyMisses || good<current.c.demand)
        select.add(new Option("Shift "+String(i+1).padStart(2,"0")+" · "+good+" good",String(i)));
    });
    if([...select.options].some(o=>o.value===String(requested))) select.value=String(requested);
    return Number(select.value);
  }
  function showPlan(id){
    const previous=Number($("replaySelect").value);
    selected=id;$("floorPlan").value=options.value=id;onlyMisses=false;controls();
    const index=populateShifts(previous);
    renderTable();renderDecision();replay.load(current,id,index);
  }
  $("floorPlan").onchange=e=>showPlan(e.target.value);
  function explore(misses){
    onlyMisses=misses;const index=populateShifts(misses?null:Number($("replaySelect").value));
    view("run");replay.load(current,selected,index,{inspect:true});
    $("replaySelect").focus({preventScroll:true});
    $("floorSection").scrollIntoView({block:"start"});
  }
  $("misses").onclick=()=>explore(true);
  $("allShifts").onclick=()=>explore(false);
  $("replaySelect").onchange=e=>replay.load(current,selected,Number(e.target.value),{inspect:true});

  function run({trial=true,persist=true}={}){
    try{
      const c=configFromForm(),pilot=M.parseCSV($("pilot").value),a=M.analyze(pilot,c);
      const builtin=Object.keys(M.presets).find(key=>M.csv(pilot)===M.csv(M.example(key)));
      const source=builtin?"synthetic pilot":fileName||"entered cycle timings";
      pilotKey=builtin??null;current={a,c,pilot,source};selected=$("floorPlan").value;
      presetButtons.value=pilotKey||"custom"; $("sourceLink").textContent=builtin?"Synthetic pilot":"User-supplied pilot";
      $("source").textContent=(builtin?"Synthetic pilot":source)+" · "+pilot.length+" cycles"+(fileName&&builtin?" · "+fileName:"");
      const walk=60*pilot.reduce((sum,r)=>sum+r[4],0)/pilot.length;
      $("lineWalk").textContent=walk.toFixed(1)+" s / load";
      $("walkSource").textContent="From the pilot · six cycle durations per unit. The cart trial assumes "+(M.walkFraction(pilot,c)*walk).toFixed(1)+" s saved per load."+(c.walkSeconds>walk?" Saving is capped at the full trip.":"")+" Yield, stop treatment, staffing, shipment target and costs use the line assumptions.";
      $("analysis").classList.remove("stale");$("error").textContent="";
      $("simcount").textContent=a.n+" paired simulated shifts per plan";
      options.value=selected;onlyMisses=false;populateShifts(0);
      controls();renderTable();renderDecision();records.renderHistory();
      replay.load(current,selected,0,{trial,time:18,camera:"cell",play:true});
      try{if(persist){
        localStorage.setItem(studyKey,JSON.stringify({c,pilotText:$("pilot").value,fileName,selected}));
        if(entryPilot){
          const url=new URL(location.href);url.searchParams.delete("pilot");history.replaceState(null,"",url);
          if(document.body.classList.contains("embedded")) window.parent.postMessage("factoryflow:applied-pilot",location.origin);
        }
      }}
      catch{$("storageNote").textContent="The applied study could not be saved in this browser. You can still export a frozen forecast.";}
      return true;
    }catch(e){stale();$("error").textContent=e.message+" Results and replay still show the last successful run.";return false;}
  }
  function loadExample(key,persist=true){
    fileName="";$("pilot").value=M.csv(M.example(key));$("file").value="";
    $("batch").value=M.presets[key].batch;$("floorPlan").value=M.presets[key].trial;
    $("walkSeconds").value=key==="labor"?40:0;
    run({trial:false,persist});
  }
  presetButtons.onchange=e=>loadExample(e.target.value);
  const paybackText=p=>p.upfront===0?"No outlay":p.paybackShifts===null?"Beyond window":p.paybackShifts.toFixed(1);
  function interval(p,n){
    const z=1.95996398454,k=z*z/n,center=(p.meet+k/2)/(1+k);
    const half=z*Math.sqrt(p.meet*(1-p.meet)/n+k/(4*n))/(1+k);
    return [Math.max(0,center-half),Math.min(1,center+half)];
  }
  function check(p,c,a){
    if(p.reasons.length) return p.reasons.join(" · ");
    const [low,high]=interval(p,a.n),target=c.target/100;
    if(low<=target && target<=high) return "Borderline";
    return p.meet>=target?"Above service target":"Below service target";
  }
  function renderDecision(){
    const {a,c}=current,p=plan(),[low,high]=interval(p,a.n);
    $("verdict").textContent=p.reasons.length?"Constraint to resolve":(p.meet*100>=c.target?"On target":"Below target")+" in this run";
    $("decisionNote").textContent=p.name+" averages "+p.shipped.toFixed(1)+" good units. "+p.hits+" of "+a.n+" shifts reach "+c.demand+" by cutoff. Requested service is "+c.target+"%.";
    $("service").textContent=pct(p.meet);$("operating").textContent=money(p.perShift);$("payback").textContent=paybackText(p);
    $("alternative").textContent=(p.reasons.length?p.reasons.join(" · ")+". ":"")+"Middle 80% of simulated output · "+p.lo+"–"+p.hi+" good units.";
    const borderline=low<=c.target/100 && c.target/100<=high;
    $("precision").textContent=(borderline?"Borderline at "+c.target+"%. ":"")+"95% model-only service interval "+pct(low)+"–"+pct(high)+". Covers simulation sampling error under this pilot and these assumptions.";
    $("distribution").innerHTML=RampCharts.histogram(p.counts,c.demand);
    const misses=a.n-p.hits;$("misses").disabled=!misses;
    $("misses").textContent=misses?"Explore the "+misses+(misses===1?" miss":" misses"):"No missed shifts";
    let next=p.move?"Time the complete kit trip before and after the move. Use the measured saving to rerun the trial.":p.two?"Measure when a bench waits for an operator and confirm the installed quote and floor space.":p.staff?"Confirm the packer’s availability and the work they would leave behind.":p.single?"Check transfer labor for individual releases.":"Time the operator’s work and check shipments on a later shift.";
    const defaultModel=pilotKey==="labor" && p.id==="moveseq" && c.batch===3 && c.demand===110 &&
      ["minutes","wip","yieldPct","feedLimit","exitLimit"].every(id=>c[id]===M.defaults[id]) && c.stopMode==="included";
    if(defaultModel && [40,45].includes(c.walkSeconds)) next+=" With the same 12 synthetic cycles and 50,000 fresh simulated shifts, "+(c.walkSeconds===40?"44,826 reached target (89.65%).":"48,972 reached target (97.94%).");
    $("funding").textContent=next;
    const detail=$("financialDetail"),dl=document.createElement("dl");dl.className="financialgrid";
    const metrics=[["Capital purchased",money(p.capex)],["Total one-time cost",money(p.upfront)],["Added operating cost / shift",money(p.perShift)],
      ["Payback from approval",p.upfront===0?"No upfront outlay":p.paybackWeeks===null?"Beyond demand window":p.paybackWeeks.toFixed(1)+" weeks"],
      ["Extra good units / operating day",p.gain.toFixed(1)],["CapEx per added good unit/day",p.capitalPerDailyUnit===null?"—":money(p.capitalPerDailyUnit)],
      [c.years+"-year incremental NPV",money(p.value)]];
    for(const [label,value] of metrics){const group=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;dd.textContent=value;group.append(dt,dd);dl.append(group);}
    const note=document.createElement("p");note.textContent="Relative to the current cell at "+c.shiftsPerDay+" shift(s) per day. Payback credits extra units sold within "+c.demandWeeks+" weeks and deducts recurring costs. NPV includes ongoing staffing and upkeep through year "+c.years+".";
    detail.replaceChildren(dl,note);
  }
  function renderTable(){
    const {a,c}=current, body=$("rows"); body.replaceChildren();
    for(const p of a.results){
      const tr=body.insertRow();tr.dataset.plan=p.id;tr.classList.toggle("chosen",p.id===selected);
      const b=document.createElement("button");b.textContent=p.name;b.setAttribute("aria-pressed",String(p.id===selected));
      b.onclick=()=>showPlan(p.id);tr.insertCell().append(b);
      for(const value of [p.shipped.toFixed(1),p.hits+"/"+a.n+" · "+pct(p.meet),money(p.upfront),money(p.perShift),paybackText(p),check(p,c,a)])
        tr.insertCell().textContent=value;
    }
  }
  for(const id of Object.keys(M.limits)){
    $(id).value=M.defaults[id]; $(id).addEventListener("input",()=>{syncQuick(id);stale();});
  }
  for(const id of ["helper","moveOK"]){
    $(id).checked=M.defaults[id]; $(id).onchange=()=>{syncQuick(id);stale();};
  }
  function stopSettings(){
    const separate=$("stopMode").value==="separate";
    for(const id of ["stopsPerHour","stopSeconds"]) $(id).disabled=!separate;
    $("stopNote").textContent=separate?"Additional resets interrupt automatic tests at the entered rate and duration.":"Elapsed pilot times carry any observed stops. Additional reset time is zero.";
  }
  $("stopMode").onchange=()=>{stopSettings();stale();};stopSettings();
  $("pilot").oninput=()=>{fileName="";stale();};
  $("file").onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      if(f.size>1000000) throw Error("Choose a CSV smaller than 1 MB.");
      const s=await f.text();M.parseCSV(s);$("pilot").value=s;fileName=f.name;
      if (run()) {
        $("import-status").textContent="Imported " + f.name + ".";
        view("results");
        $("verdict").setAttribute("tabindex","-1");
        $("verdict").focus();
      } else {
        $("import-status").textContent=$("error").textContent;
      }
    }catch(error){$("error").textContent=error.message;$("import-status").textContent=error.message;}
    e.target.value="";
  };
  $("run").onclick=()=>run();
  for(const id of ["applyPilot","applySettings"]) $(id).onclick=()=>{if(run())view("results");};
  $("print").onclick=()=>{if(!$("analysis").classList.contains("stale"))window.print();else $("error").textContent="Apply the changed inputs before printing results.";};
  function restoreStudy(){
    try{
      const saved=JSON.parse(localStorage.getItem(studyKey));
      if(!saved || !M.plans.some(p=>p.id===saved.selected)) return false;
      M.validate(saved.c);M.parseCSV(saved.pilotText);
      for(const id of Object.keys(M.limits)) $(id).value=saved.c[id];
      for(const id of ["helper","moveOK"]) $(id).checked=saved.c[id];
      $("stopMode").value=saved.c.stopMode;stopSettings();
      $("pilot").value=saved.pilotText;fileName=saved.fileName;$("floorPlan").value=saved.selected;
      return run({trial:false});
    }catch{return false;}
  }
  // The same-origin studio uses the current applied pilot, including unsaved scenario previews.
  window.compareFactoryFlowHandoffs = feed => {
    if(!current || $("analysis").classList.contains("stale")) throw Error("Apply the Bay 04 settings before running the integrated shift.");
    const name = pilotKey ? M.presets[pilotKey].name+" (synthetic pilot)" : current.source;
    return {pilot:name, ...M.linkedShift(current.pilot,current.c,feed,selected)};
  };
  view("run");
  if(entryPilot) loadExample(entryPilot,false);
  else if(!restoreStudy()) loadExample("labor",false);
  if (location.hash === "#pilotPanel") {
    openLine("pilotPanel");
    $("file").focus({preventScroll:true});
  } else if (location.hash === "#resultsView") {
    view("results");
  }
})();
