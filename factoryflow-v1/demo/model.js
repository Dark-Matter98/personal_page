/* Portable tester-cell experiment. Units are minutes, good pieces and USD. */
globalThis.RampStudy = (() => {
  "use strict";
  const columns = ["feed_min", "load_min", "test_min", "unload_min", "walk_min", "pack_min"];
  const stampColumns = ["feed_start","feed_end","walk_start","load_start","test_start","test_end","unload_start","unload_end","pack_start","pack_end"];
  const presets = {
    labor: {name: "Queue at the tester", trial:"moveseq", means: [3.35, .75, 1.20, .55, 1.50, 1.75], batch: 3, demand: 110},
    fixture: {name: "Long automatic tests", trial:"testseq", means: [3.25, .42, 4.55, .31, .38, 1.15], batch: 2, demand: 110},
    batch: {name: "Parts arrive in batches", trial:"flow", means: [3.74, .37, 1.58, .35, .25, .80], batch: 16, demand: 110},
  };
  const defaults = {minutes: 450, demand: 110, target: 95, batch: 2, wip: 3, yieldPct: 99,
    weeks: 14, space: 6, helper: true, margin: 80, shifts: 250, years: 3, discount: 10,
    testerCost: 98000, wage: 48, walkSeconds:40, moveOK: true, budget: 125000,
    cartEquipment:0, cartSetup:0, cartMaterials:0, cartInterruption:0, cartWeeks:0,
    stopMode:"included", stopsPerHour:0, stopSeconds:20, shiftsPerDay:1, demandWeeks:156,
    feedLimit:0, exitLimit:0};
  const plans = [
    {id: "keep", name: "Keep current cell", cost: 0, weeks: 0},
    {id: "sequence", name: "Start test before packing", cost: 0, weeks: 0, reorder: true},
    {id: "flow", name: "Release one at a time", cost: 2000, weeks: 1, single: true},
    {id: "move", name: "Move kit beside tester", cost: 0, weeks: 0, move: true},
    {id: "moveseq", name: "Move cart + start test before packing", cost: 0, weeks: 0, move: true, reorder: true},
    {id: "staff", name: "Staff a packing position", cost: 0, weeks: 1, staff: true},
    {id: "tester", name: "Add second tester", cost: 98000, weeks: 10, two: true},
    {id: "testseq", name: "Second tester + resequence", cost: 98000, weeks: 10, two: true, reorder: true},
    {id: "both", name: "Second tester + packer", cost: 98000, weeks: 10, two: true, staff: true},
  ];
  const limits = {minutes:[30,720],demand:[1,500],target:[1,100],batch:[1,50],wip:[0,50],
    yieldPct:[1,100],weeks:[0,104],space:[0,100],margin:[0,5000],shifts:[1,1000],years:[1,15],
    discount:[0,50],testerCost:[0,2000000],wage:[0,250],walkSeconds:[0,10800],budget:[0,2000000],
    cartEquipment:[0,2000000],cartSetup:[0,200000],cartMaterials:[0,200000],cartInterruption:[0,200000],
    cartWeeks:[0,104],stopsPerHour:[0,120],stopSeconds:[0,600],shiftsPerDay:[1,3],demandWeeks:[1,780],
    feedLimit:[0,5000],exitLimit:[0,5000]};
  const integer = new Set(["demand","batch","wip","shifts","years","shiftsPerDay"]);
  function validate(c) {
    for (const [key,[low,high]] of Object.entries(limits)) {
      if (!Number.isFinite(c[key]) || c[key]<low || c[key]>high || (integer.has(key) && !Number.isInteger(c[key])))
        throw Error("Check " + key + " (" + low + "–" + high + ").");
    }
  }
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function example(key) {
    const p = presets[key], random = rng(1821);
    return Array.from({length:12}, () => p.means.map(m => +(m * (.74 + .52 * random())).toFixed(2)));
  }
  function csv(rows) { return [columns.join(","), ...rows.map(r => r.join(","))].join("\n"); }
  function parseCSV(s) {
    const lines = s.trim().replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim());
    const header=lines.shift()?.trim().split(",").map(s=>s.trim()).join(",");
    const stamps=header===stampColumns.join(",");
    if (!stamps && header!==columns.join(","))
      throw Error("Use the example duration header or the documented timestamp header.");
    if (lines.length < 3 || lines.length > 2000) throw Error("Enter 3–2,000 complete pilot rows.");
    return lines.map((line,i) => {
      const cells = line.split(",").map(x => x.trim()), values = cells.map(Number);
      if(cells.includes("") || values.some(v=>!Number.isFinite(v))) throw Error("Missing or invalid number on row "+(i+2)+".");
      if(stamps && (values.length!==10 || values.some((v,j)=>v<0 || (j>0 && v<values[j-1]))))
        throw Error("Row "+(i+2)+" requires ten ordered timestamps in elapsed minutes.");
      const r=stamps?[values[1]-values[0],values[4]-values[3],values[5]-values[4],values[7]-values[6],values[3]-values[2],values[9]-values[8]]:values;
      if (r.length !== 6 || r.some(x => !Number.isFinite(x) || x < 0 || x > 180)
          || r[0] < .25 || r[1] <= 0 || r[2] <= 0 || r[3] <= 0 || r[5] <= 0)
        throw Error("Row " + (i+2) + " needs six durations in minutes (feed ≥ 0.25, walk ≥ 0, other times > 0, maximum 180).");
      return r;
    });
  }
  // Paired shifts use identical arrivals, durations and quality marks across all plans.
  // An outer resample accounts for estimating a distribution from few pilot rows.
  function inputs(rows, c, seed, handoffs = null) {
    const random = rng(seed), sample = a => a[Math.floor(random()*a.length)];
    const stopRandom=rng(seed ^ 0x6ed9eba1), cut=walkFraction(rows,c);
    const stopRate=c.stopMode==="separate" && c.stopSeconds>0 ? c.stopsPerHour/60 : 0;
    const pilot = rows.map(() => sample(rows));
    const parts = [];
    let t = 0;
    const add = ready => {
      const x = sample(pilot);
      const stops=[];
      if(stopRate>0){
        const gap=()=>-Math.log(1-stopRandom())/stopRate;
        for(let elapsed=gap();elapsed<x[2];elapsed+=gap())stops.push(elapsed);
      }
      return {x, ready, good: random()*100 < c.yieldPct, stops, walkAfter:x[4]*(1-cut)};
    };
    if (handoffs !== null) {
      return handoffs.map(({part_id, minute}) => ({...add(minute), id:part_id}));
    }
    for (let i=0; i<c.wip; i++) parts.push(add(0));
    while (t<c.minutes) {
      const p = add(0);
      t += Math.max(p.x[0],c.feedLimit ? c.minutes/c.feedLimit : 0); p.ready = t;
      if (t <= c.minutes) parts.push(p);
    }
    return parts;
  }
  function walkFraction(rows,c){
    if(Number.isFinite(c.walkCut))return Math.min(1,Math.max(0,c.walkCut/100));
    const seconds=60*rows.reduce((sum,row)=>sum+row[4],0)/rows.length;
    return seconds>0?Math.min(1,c.walkSeconds/seconds):0;
  }
  function shift(parts, c, plan, trace = false) {
    const batch = plan.single ? 1 : c.batch;
    const released = [];
    for (let i=0; i<parts.length; i++) {
      const end = i<c.wip ? i : c.wip + (Math.floor((i-c.wip)/batch)+1)*batch-1;
      if (end < parts.length) released.push(parts[end].ready);
    }
    const fixtures = Array.from({length:plan.two?2:1}, () => ({state:"free",end:Infinity,part:null}));
    let clock=0, arrived=0, loaded=0, shipped=0, finished=0, busy=0, auto=0, peak=0, wait=0, waitN=0;
    let operator=null, packFree=0, outFree=0, pending=[], packHead=0;
    const snapshots=[], packing=[], dispatch=[], outcomes=new Map();
    let fed=c.wip, lastRelease=0, releasedNow=0;
    const span = (start,len) => Math.max(0,Math.min(len,c.minutes-start));
    const walk=p=>plan.move?(p.walkAfter??Math.max(0,p.x[4]-c.walkSeconds/60)):p.x[4];
    let stopMinutes=0;
    function resumeTest(f){
      const stops=f.part.stops??[];
      const next=stops[f.stopIndex]??f.part.x[2];
      const segment=next-(stops[f.stopIndex-1]??0);
      f.state="testing"; f.end=clock+segment; auto+=span(clock,segment);
    }
    const ship = (p,at) => {
      if(at>c.minutes)return;
      finished++;
      if(!p.good){
        if(trace && p.id) outcomes.set(p.id, {status:"rejected", minute:at});
        return;
      }
      outFree=Math.max(at,outFree+(c.exitLimit ? c.minutes/c.exitLimit : 0));
      if(outFree<=c.minutes){
        shipped++;
        if(trace) {
          dispatch.push(outFree);
          if(p.id) outcomes.set(p.id, {status:"shipped", minute:outFree});
        }
      }
    };
    function start(kind, f, p, len) {
      operator={kind,f,p,start:clock,end:clock+len}; busy+=span(clock,len);
      if (f) { f.state=kind; f.end=Infinity; }
    }
    while (clock<=c.minutes) {
      const priorArrived=arrived;
      while (arrived<released.length && released[arrived]<=clock) arrived++;
      if(arrived>priorArrived){lastRelease=clock;releasedNow=arrived-priorArrived;}
      peak=Math.max(peak,arrived-loaded);
      if (operator && operator.end<=clock) {
        const {kind,f,p}=operator; operator=null;
        if (kind==="load") {
          f.stopIndex=0; resumeTest(f);
        } else if (kind==="unload") {
          f.state="free"; f.part=null;
          if (plan.staff) {
            const startPack=Math.max(clock,packFree); packFree=startPack+p.x[5];
            if(trace)packing.push([startPack,packFree]); ship(p,packFree);
          }
          else pending.push(p);
        } else ship(p,clock);
      }
      for (const f of fixtures) if(f.end<=clock){
        if(f.state==="stopped"){f.stopIndex++;resumeTest(f);}
        else if(f.stopIndex<(f.part.stops?.length??0)){
          f.state="stopped"; f.end=clock+c.stopSeconds/60; stopMinutes+=span(clock,c.stopSeconds/60);
        }else{f.state="ready";f.end=Infinity;}
      }
      if (!operator) {
        const done=fixtures.find(f=>f.state==="ready"), free=fixtures.find(f=>f.state==="free");
        const canLoad=free && loaded<arrived;
        if (done) start("unload",done,done.part,done.part.x[3]);
        else if (packHead<pending.length && !(plan.reorder && canLoad)) {
          const p=pending[packHead++]; start("pack",null,p,p.x[5]);
        } else if (canLoad) {
          wait+=clock-released[loaded]; waitN++;
          const p=parts[loaded++]; free.part=p;
          start("load",free,p,p.x[1]+walk(p));
        }
      }
      if (trace) {
        while(fed<parts.length && parts[fed].ready<=clock)fed++;
        snapshots.push({t:clock,q:arrived-loaded,testing:fixtures.filter(f=>f.state==="testing").length,
          operator:operator?.kind || "idle", start:operator?.start??clock,end:operator?.end??clock,
          walk:operator?.kind==="load"?walk(operator.p):0,
          station:fixtures.indexOf(operator?.f), fixtures:fixtures.map(f=>f.state),
          staged:fed-arrived, arrived, loaded, lastRelease,releasedNow});
      }
      clock=Math.min(released[arrived]??Infinity,operator?.end??Infinity,...fixtures.map(f=>f.end),
        trace?(parts[fed]?.ready??Infinity):Infinity);
    }
    return {shipped,finished,peak,wait:waitN?wait/waitN:0,busy:busy/c.minutes,
      auto:auto/(c.minutes*fixtures.length),stopMinutes,snapshots,packing,dispatch,arrivals:arrived,outcomes};
  }

  // S4 completions replace pilot feed intervals. Each paired alternative gets the same physical pieces.
  function linkedShift(rows, settings, feed, planId) {
    const trial = plans.find(p => p.id === planId);
    if (!trial) throw Error("Choose an operating plan for Bay 04.");
    const c = {...settings, minutes:feed.minutes, wip:0};
    const parts = inputs(rows, c, feed.seed + 7919 * feed.replication, feed.arrivals);
    const compare = plan => {
      const run = shift(parts, c, plan, true);
      const ledger = parts.map(part => ({
        partId:part.id, arrival:part.ready,
        ...(run.outcomes.get(part.id) ?? {status:"in cell", minute:null})
      }));
      const rejected = ledger.filter(row => row.status === "rejected").length;
      const activePlan = plan.move ? {...plan, weeks:c.cartWeeks} : plan;
      return {plan:plan.name, constraints:constraints(activePlan,c), shipped:run.shipped, rejected,
        remaining:parts.length-run.shipped-rejected, ledger};
    };
    return {baseline:compare(plans[0]), trial:compare(trial)};
  }
  function costs(plan,c) {
    const capex=plan.two?c.testerCost:plan.move?c.cartEquipment:plan.cost;
    return {capex,upfront:capex+(plan.move?c.cartSetup+c.cartMaterials+c.cartInterruption:0),
      annual:(plan.staff?c.wage*c.minutes/60*c.shifts:0)+(plan.two?7000:0)};
  }
  function constraints(plan,c) {
    const reasons=[];
    if (plan.two && c.space<4.7) reasons.push("needs 4.7 m²");
    if (plan.move && !c.moveOK) reasons.push("move unavailable");
    if (costs(plan,c).capex>c.budget) reasons.push("above capital budget");
    if (plan.staff && !c.helper) reasons.push("packer unavailable");
    if (plan.weeks>c.weeks) reasons.push(plan.weeks+" wk lead exceeds deadline");
    return reasons;
  }
  function pv(plan,c,endWeeks) {
    let factor=0;
    for(let y=1;y<=c.years;y++){
      const active=Math.max(0,Math.min(y,endWeeks/52)-Math.max(y-1,plan.weeks/52));
      factor+=active/(1+c.discount/100)**y;
    }
    return factor;
  }
  const mean = a => a.reduce((s,x)=>s+x,0)/a.length;
  function quantile(a,p) { const sorted=[...a].sort((x,y)=>x-y); return sorted[Math.floor((a.length-1)*p)]; }
  function analyze(rows,c,n=160,seed=41003) {
    c={...defaults,...c};
    validate(c);
    const trials=plans.map(()=>[]);
    for(let i=0;i<n;i++) {
      const parts=inputs(rows,c,seed+7919*i);
      plans.forEach((p,j)=>trials[j].push(shift(parts,c,p,i===0)));
    }
    const results=plans.map((initial,j)=>{
      const p=initial.move?{...initial,weeks:c.cartWeeks}:initial;
      const tr=trials[j], counts=tr.map(s=>s.shipped), base=trials[0], {capex,upfront,annual}=costs(p,c);
      const delta=counts.map((x,i)=>Math.min(x,c.demand)-Math.min(base[i].shipped,c.demand));
      const perShift=annual/c.shifts, gross=mean(delta)*c.margin, net=gross-perShift;
      const horizon=c.years*52, window=Math.min(c.demandWeeks,horizon);
      const value=gross*c.shifts*pv(p,c,window)-annual*pv(p,c,horizon)-upfront;
      const recovery=net>0?upfront/net:Infinity, weeksFromApproval=p.weeks+recovery*52/c.shifts;
      const paybackShifts=upfront>0 && weeksFromApproval<=window?recovery:null;
      const gain=mean(counts.map((x,i)=>x-base[i].shipped))*c.shiftsPerDay;
      const hits=counts.filter(x=>x>=c.demand).length,meet=hits/n,reasons=constraints(p,c);
      return {...p,capex,upfront,annual,perShift,paybackShifts,paybackWeeks:paybackShifts===null?null:weeksFromApproval,
        counts,gain,capitalPerDailyUnit:gain>0?capex/gain:null,hits,
        stopMinutes:mean(tr.map(s=>s.stopMinutes)),shipped:mean(counts),lo:quantile(counts,.1),hi:quantile(counts,.9),
        meet,value,reasons,eligible:!reasons.length && meet*100>=c.target,
        busy:mean(tr.map(s=>s.busy)), auto:mean(tr.map(s=>s.auto)), wait:mean(tr.map(s=>s.wait)),
        peak:mean(tr.map(s=>s.peak)), trace:tr[0].snapshots,packing:tr[0].packing,dispatch:tr[0].dispatch};
    });
    const eligible=results.filter(p=>p.eligible).sort((a,b)=>b.value-a.value);
    const closest=[...results].filter(p=>!p.reasons.length).sort((a,b)=>b.meet-a.meet || b.value-a.value)[0];
    return {results, pick:eligible[0]??null, closest, n, seed};
  }
  function replay(rows,c,analysis,planId,index){
    c={...defaults,...c};
    if(!Number.isInteger(index)||index<0||index>=analysis.n)throw Error("Choose a shift from this forecast.");
    const selected=analysis.results.find(row=>row.id===planId);
    if(!selected)throw Error("Unknown operating plan.");
    const base=analysis.results[0],work=inputs(rows,c,analysis.seed+7919*index);
    const results=(selected===base?[base]:[base,selected]).map(plan=>{
      const run=shift(work,c,plan,true);
      if(run.shipped!==plan.counts[index])throw Error("Replay output differs from the forecast.");
      return {...plan,trace:run.snapshots,packing:run.packing,dispatch:run.dispatch};
    });
    return {results,index};
  }
  return {columns,presets,defaults,limits,plans,example,csv,parseCSV,validate,inputs,shift,analyze,walkFraction,replay,linkedShift};
})();
