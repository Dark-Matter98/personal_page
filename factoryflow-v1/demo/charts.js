globalThis.RampCharts=(()=>{
  "use strict";
  const colors={Running:"#2c836c",Waiting:"#cb9750",Handling:"#7394a7",Reset:"#b76155",Idle:"#dce4dc",Packing:"#636d95",Loading:"#7394a7",Unloading:"#72a694"};
  function tracks(trace,minutes){
    const rows=[[],[]];
    function append(row,start,end,label){
      const last=row.at(-1);
      if(last&&last.label===label)last.end=end;
      else row.push({start,end,label});
    }
    trace.forEach((pt,i)=>{
      const end=trace[i+1]?.t??minutes;
      if(end<=pt.t)return;
      const state=pt.fixtures[0];
      const fixture=state==="testing"?"Running":state==="stopped"?"Reset":state==="ready"||(state==="free"&&pt.q>0)?"Waiting":state==="free"?"Idle":"Handling";
      append(rows[0],pt.t,end,fixture);
      append(rows[1],pt.t,end,({pack:"Packing",load:"Loading",unload:"Unloading"})[pt.operator]??"Idle");
    });
    return rows;
  }
  function timeline(rows,start,end,width){
    const left=76,right=width-10,scale=(right-left)/(end-start);
    const bars=rows.map((row,i)=>row.filter(s=>s.end>start && s.start<end).map(s=>{
      const a=Math.max(start,s.start), b=Math.min(end,s.end);
      return `<rect x="${left+(a-start)*scale}" y="${6+i*26}" width="${(b-a)*scale}" height="16" fill="${colors[s.label]}"><title>${s.label} · ${s.start.toFixed(1)}–${s.end.toFixed(1)} min</title></rect>`;
    }).join("")).join("");
    return `<svg viewBox="0 0 ${width} 73" role="img" aria-label="First tester and shared operator state by shift minute"><g font-size="14" fill="#455b50"><text x="2" y="20">Tester 01</text><text x="2" y="46">Operator</text><text x="${left}" y="67">${start.toFixed(0)} min</text><text x="${right}" y="67" text-anchor="end">${end.toFixed(0)} min</text></g>${bars}<path id="activityCursor" stroke="#162e24" stroke-width="2"/></svg>`;
  }
  function histogram(counts,target){
    const low=Math.min(...counts,target),high=Math.max(...counts,target),width=Math.max(1,Math.ceil((high-low+1)/24));
    const bins=[];
    for(let v=target;v>low;v-=width)bins.unshift({from:v-width,count:0});
    for(let v=target;v<=high;v+=width)bins.push({from:v,count:0});
    for(const count of counts)bins[Math.floor((count-bins[0].from)/width)].count++;
    const left=42,right=530,bottom=145,span=(right-left)/bins.length;
    const maximum=Math.max(...bins.map(b=>b.count));
    const bars=bins.map((b,i)=>{
      const h=105*b.count/maximum;
      return `<rect x="${left+i*span+1}" y="${bottom-h}" width="${Math.max(1,span-2)}" height="${h}" fill="${b.from<target?colors.Waiting:colors.Running}"><title>${b.from}–${b.from+width-1} good units · ${b.count} shifts</title></rect>`;
    }).join("");
    const cutoff=left+bins.findIndex(b=>b.from===target)*span;
    return `<svg viewBox="0 0 550 175" role="img" aria-label="Distribution of shipped good units. ${counts.filter(n=>n<target).length} shifts below ${target}."><g fill="#456051" font-size="12"><text x="3" y="30">Shifts</text><text x="6" y="46">${maximum}</text><text x="6" y="145">0</text><text x="42" y="163">${bins[0].from}</text><text x="530" y="163" text-anchor="end">${bins.at(-1).from+width-1}</text></g>${bars}<path d="M${cutoff} 25V147" stroke="#263b31" stroke-dasharray="4 3"/><text x="${Math.min(cutoff+3,460)}" y="19" fill="#263b31" font-size="13">Target ${target}</text></svg>`;
  }
  function parseHistory(text){
    const [header,...lines]=text.trim().replace(/^\uFEFF/,"").split(/\r?\n/);
    if(header.trim()!=="shift_date,shift_id,good_units"||!lines.length||lines.length>10000)
      throw Error("Use shift_date,shift_id,good_units with 1–10,000 completed shifts.");
    const ids=new Set();
    const rows=lines.map((line,i)=>{
      const cols=line.split(",").map(s=>s.trim()),[date,id,value]=cols;
      const instant=new Date(date+"T00:00:00Z");
      if(cols.length!==3||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(+instant)||instant.toISOString().slice(0,10)!==date||!id||ids.has(id)||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value)))
        throw Error("Check row "+(i+2)+". Enter YYYY-MM-DD, a unique shift ID, and a whole good-unit count.");
      ids.add(id);return {date,id,actual:Number(value)};
    });
    return rows.sort((a,b)=>a.date.localeCompare(b.date));
  }
  return {colors,tracks,timeline,histogram,parseHistory};
})();
