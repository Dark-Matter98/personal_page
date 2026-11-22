// A forecast is fixed to a shift ID before its output enters the line history.
globalThis.createShiftRecords = function (getStudy) {
  "use strict";
  const $=id=>document.getElementById(id), key="factoryflow.bay04.shift-review.v1";
  const records=new Map(), forecasts=new Map();
  const localDay=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  const fmt=n=>n.toFixed(1);
  try {
    const saved=JSON.parse(localStorage.getItem(key)||"{}");
    for(const r of saved.history||[]) records.set(r.id,r);
    for(const f of saved.forecasts||[]) forecasts.set(f.shift_id,f);
    $("storageNote").textContent="History and frozen forecasts are saved in this browser for Bay 04.";
  } catch { $("storageNote").textContent="Browser storage is unavailable. Keep this page open and save a copy of the forecast."; }
  function persist() {
    try {localStorage.setItem(key,JSON.stringify({history:[...records.values()],forecasts:[...forecasts.values()]}));}
    catch { $("storageNote").textContent="This browser could not save the changes. Keep this page open and export the forecast."; }
  }
  function capacity(rows,c,p){
    const av=RampStudy.columns.map((_,i)=>rows.reduce((s,r)=>s+r[i],0)/rows.length);
    const [feed,load,dwell,unload,walk,pack]=av;
    const touch=load+unload+walk*(p.move?1-RampStudy.walkFraction(rows,c):1);
    const rate=Math.min(1/feed,(p.two?2:1)/(dwell+touch),1/(touch+(p.staff?0:pack)),1/pack);
    return Math.min(c.exitLimit||Infinity,Math.min(c.feedLimit||Infinity,c.minutes*rate)*c.yieldPct/100);
  }
  const eligible=(r,f)=>r && f && r.date>=f.frozen_local_date;
  function scoreMessage(r,f) {
    const {mean,p10,p90}=f.good_units, error=r.actual-mean;
    return "Observed "+r.actual+" good units · "+r.id+". Forecast "+fmt(mean)+" · actual minus forecast "+(error>0?"+":"")+fmt(error)+". Observation "+(r.actual>=p10 && r.actual<=p90?"inside":"outside")+" the "+p10+"–"+p90+" middle 80% range. Mean-rate capacity estimate "+fmt(f.mean_rate_capacity)+" · absolute error "+fmt(Math.abs(r.actual-f.mean_rate_capacity))+".";
  }
  function renderFrozen() {
    const f=forecasts.get($("frozenSelect").value);
    $("frozenPanel").hidden=!f;
    $("scoreText").textContent="";
    if (!f) return;
    const r=records.get(f.shift_id);
    $("prediction").textContent=f.plan_name+" · "+f.source+" · frozen "+new Date(f.frozen_utc).toLocaleString()+". Forecast "+fmt(f.good_units.mean)+" good units. Middle 80% range "+f.good_units.p10+"–"+f.good_units.p90+".";
    $("observed").disabled=$("observedDate").disabled=$("score").disabled=Boolean(r);
    $("observed").value=r?.actual??""; $("observedDate").value=r?.date??localDay();
    if (r) $("scoreText").textContent=eligible(r,f)?scoreMessage(r,f):"This observed shift predates the freeze and cannot be scored as held out.";
  }
  function renderHistory(){
    const sorted=[...records.values()].sort((a,b)=>a.date.localeCompare(b.date)), latest=sorted.at(-1);
    $("latestActual").textContent=latest?latest.actual+" good · "+latest.id:"No shift recorded";
    if (!latest) {
      $("historyRows").textContent=""; $("historyPlot").textContent="";
      return;
    }
    const checks=sorted.filter(r=>eligible(r,forecasts.get(r.id)));
    let summary=sorted.length+" observed shift"+(sorted.length===1?"":"s")+" · latest "+latest.date+".";
    if(checks.length){
      const signed=checks.reduce((s,r)=>s+forecasts.get(r.id).good_units.mean-r.actual,0)/checks.length;
      summary+=" Across "+checks.length+" frozen forecast check"+(checks.length===1?"":"s")+", predicted output averaged "+fmt(Math.abs(signed))+" units "+(signed>=0?"above":"below")+" actual.";
    }
    $("historyNote").textContent=summary+" CSV columns are shift_date, shift_id, good_units.";
    const rows=sorted.slice(-20), target=getStudy()?.c.demand??110;
    const max=Math.max(1,target,...rows.map(r=>Math.max(r.actual,eligible(r,forecasts.get(r.id))?forecasts.get(r.id).good_units.p90:0)));
    const x=i=>47+681*(rows.length===1?.5:i/(rows.length-1)), y=v=>127-99*v/max;
    const points=rows.map((r,i)=>x(i)+","+y(r.actual)).join(" ");
    const intervals=rows.map((r,i)=>{
      const f=forecasts.get(r.id);
      return eligible(r,f)?'<path d="M'+x(i)+' '+y(f.good_units.p10)+'V'+y(f.good_units.p90)+'" stroke="#889bba" stroke-width="7"/>':"";
    }).join("");
    const dots=rows.map((r,i)=>'<circle cx="'+x(i)+'" cy="'+y(r.actual)+'" r="4" fill="#176a54"><title>'+r.date+' · '+r.actual+' good</title></circle>').join("");
    $("historyPlot").innerHTML='<svg viewBox="0 0 760 155" role="img" aria-label="Recent observed shift outputs with current target and frozen forecast ranges"><path d="M33 '+y(target)+'H744" stroke="#9e744d" stroke-dasharray="4 4"/><g font-size="12" fill="#475b51"><text x="33" y="17">Current target '+target+' good units</text><text x="32" y="148">'+rows[0].date+'</text><text x="744" y="148" text-anchor="end">'+latest.date+'</text></g>'+intervals+'<polyline points="'+points+'" fill="none" stroke="#36836d" stroke-width="2"/>'+dots+'</svg>';
    const table=document.createElement("table"),header=table.createTHead().insertRow();
    for(const label of ["Shift","Date","Source","Observed good","Frozen forecast","Middle 80%","Actual − forecast"]){const th=document.createElement("th");th.textContent=label;header.append(th);}
    const body=table.createTBody();
    for(const r of rows.slice().reverse()){
      const tr=body.insertRow(),f=forecasts.get(r.id), pred=eligible(r,f)?f.good_units:null;
      for(const value of [r.id,r.date,r.source||"User supplied",r.actual,pred?fmt(pred.mean):"—",pred?pred.p10+"–"+pred.p90:"—",pred?fmt(r.actual-pred.mean):"—"]) tr.insertCell().textContent=value;
    }
    const note=document.createElement("p");note.textContent="Latest "+rows.length+" shifts · green marks show observed output. Blue ranges appear for shifts with a frozen forecast.";
    $("historyRows").replaceChildren(note,table);
  }
  $("freeze").onclick=()=>{
    const current=getStudy(),id=$("shiftId").value.trim();
    if(!current || $("analysis").classList.contains("stale")){$("freezeNotice").textContent="Apply your inputs before freezing a forecast.";return;}
    if(!id || /[,\r\n]/.test(id)){$("freezeNotice").textContent="Enter an upcoming shift ID that can be matched to your shift-history CSV.";return;}
    if(records.has(id)||forecasts.has(id)){$("freezeNotice").textContent="This shift already has an observation or a frozen forecast. Enter an upcoming shift ID.";return;}
    const {a,c,pilot,source}=current,p=a.results.find(p=>p.id===$("observedPlan").value),now=new Date();
    const f={version:2,cell:"Bay 04",shift_id:id,frozen_utc:now.toISOString(),frozen_local_date:localDay(now),source,pilot_columns:RampStudy.columns,pilot,
      assumptions:c,replications:a.n,seed:a.seed,plan:p.id,plan_name:p.name,good_units:{mean:p.shipped,p10:p.lo,p90:p.hi},
      mean_rate_capacity:capacity(pilot,c,p),service:p.meet,incremental_npv:p.value};
    forecasts.set(id,f); $("frozenSelect").add(new Option(id+" · "+p.name,id)); $("frozenSelect").value=id;
    persist(); $("freezeNotice").textContent="Prediction frozen for "+id+"."; renderFrozen();
  };
  $("exportFreeze").onclick=()=>{
    const f=forecasts.get($("frozenSelect").value);
    const url=URL.createObjectURL(new Blob([JSON.stringify(f,null,2)],{type:"application/json"}));
    const a=document.createElement("a"); a.href=url; a.download="FactoryFlow-forecast-"+f.shift_id.replace(/[^\w.-]/g,"_")+".json"; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  };
  $("score").onclick=()=>{
    const f=forecasts.get($("frozenSelect").value), date=$("observedDate").value, actual=$("observed").valueAsNumber;
    if(!Number.isSafeInteger(actual)||actual<0||!date||date<f.frozen_local_date||date>localDay()){
      $("scoreText").textContent="Enter a completed shift date on or after the freeze date and a nonnegative whole good count."; return;
    }
    records.set(f.shift_id,{id:f.shift_id,date,actual,source:"Manual entry"}); persist();renderHistory();renderFrozen();
  };
  $("historyFile").onchange=async e=>{
    const file=e.target.files[0]; if (!file) return;
    try {
      if(file.size>2e6) throw Error("Choose a shift-history CSV smaller than 2 MB.");
      const rows=RampCharts.parseHistory(await file.text());
      for(const r of rows){
        const prev=records.get(r.id);
        if(r.date>localDay()) throw Error("Shift "+r.id+" has a future date. Import completed shifts.");
        if(prev && (prev.actual!==r.actual||prev.date!==r.date)) throw Error("Shift "+r.id+" conflicts with an existing observation. Check its ID, date and output.");
      }
      for(const r of rows) if(!records.has(r.id)) records.set(r.id,{...r,source:file.name});
      persist();renderHistory();renderFrozen();$("historyStatus").textContent="Imported "+rows.length+" shift row"+(rows.length===1?"":"s")+" from "+file.name+".";
    } catch(error) { $("historyStatus").textContent=error.message; }
    e.target.value="";
  };
  $("frozenSelect").onchange=renderFrozen;
  for(const f of forecasts.values()) $("frozenSelect").add(new Option(f.shift_id+" · "+f.plan_name,f.shift_id));
  $("frozenSelect").selectedIndex=forecasts.size-1; renderFrozen();renderHistory();
  return {renderHistory};
};
