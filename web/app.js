"use strict";
const $ = id => document.getElementById(id);
const {names, series, languages, aes, areas, points} = JSON.parse($("snapshot").textContent);
const escapeHTML = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const theme = getComputedStyle(document.documentElement);
const paint = name => theme.getPropertyValue("--"+name).trim();
const palette = [paint("wine"),paint("gold"),"#395baa","#2c7c66","#a64c96","#73602a","#c2424d","#116688"];
const mapColours = ["map-low","map-mid","map-high"].map(token =>
  paint(token).slice(1).match(/../g).map(pair => parseInt(pair,16))
);
const views = {summary:"Summary", compare:"Compare", trends:"Trends", map:"Map", languages:"Languages"};
const wb = "https://data.worldbank.org/indicator/";
const findex = "https://www.worldbank.org/en/publication/globalfindex/download-data";
const glottolog = "https://glottolog.org/resource/languoid/id/";
const F = "World Bank · Global Findex 2025";
const W = "World Bank · World Development Indicators";
const catalog = {
 net:["Internet use","%","Total population","IT.NET.USER.ZS",W+" / ITU","Share of individuals using the internet. A connection can be shared or intermittent."],
 smart:["Main phone is a smartphone","%","Aged 15+","con9a",F,"Adults whose main mobile phone is a smartphone, as a share of all adults."],
 mobile:["Mobile phone ownership","%","Aged 15+","con1",F,"Adults who have a mobile phone for personal calls, including basic phones."],
 adult:["Internet use among adults","%","Aged 15+ · past 3 months","internet",F,"Adults who used the internet in the three months before the survey. The age coverage differs from the total population series."],
 read:["Adult literacy","%","Aged 15+","SE.ADT.LITR.ZS",W+" / UNESCO UIS","Share of adults able to read and write a short, simple statement about everyday life. This gives no measure of literacy in a particular language."],
 cell:["Mobile subscriptions","per 100","Subscriptions per 100 people","IT.CEL.SETS.P2",W+" / ITU","Multiple subscriptions per person are possible. Values can exceed 100."],
 access:["Mobile phone access","%","Aged 15+ · 2017","gwp1_n","World Bank · archived 2017 series","Access may involve a shared phone. Keep this separate from the 2024 ownership measure."],
 web17:["Internet access","%","Aged 15+ · 2017","gwp2_n","World Bank · archived 2017 series","Reported access to the internet. This question differs from the internet use measures."],
 pc:["Computer at home","%","Households · historical","IT.PC.HOUS.ZS","World Bank · Africa Development Indicators","Homes with a personal computer. Very limited geographical and historical coverage."],
 speed:["Internet bandwidth","Mbps","International · historical","IT.NET.BNDW","World Bank · Africa Development Indicators","Aggregate international bandwidth in megabits per second. It cannot predict speed at a participant’s home."],
 piaac:["Literacy proficiency","points","Mean PIAAC score · historical","LO.PIAAC.LIT","World Bank · Education Statistics / OECD","Average score on the PIAAC adult literacy assessment, expressed in points."],
};
const keys = Object.keys(catalog);
const sourceURL = key => catalog[key][4] === F ? findex : ["cell","read","net"].includes(key) ? wb+catalog[key][3] : "https://databank.worldbank.org/";
const order = Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b],"en"));
const years = [...new Set(Object.values(series).flatMap(v=>Object.values(v).flatMap(Object.keys)))].sort().reverse();
const defaults = {places:["PHL","IDN"],metrics:keys.slice(0,5),date:"latest",view:"summary",metric:"net",includeExtinct:false};
let state, question=0, timer;
function readState(){
 const params=new URLSearchParams(location.hash.slice(1));
 const subset = (key, choices, fallback) => {
   const selected = [...new Set((params.get(key)||"").split(",").filter(id=>choices.includes(id)))];
   return selected.length ? selected : [...fallback];
 };
 const metrics=subset("indicators",keys,defaults.metrics);
 state = {
  includeExtinct:params.get("extinct")==="1",
  places:subset("places",order,defaults.places), metrics,
  date:years.includes(params.get("year"))?params.get("year"):"latest",
  view:Object.hasOwn(views,params.get("view"))?params.get("view"):"summary",
  metric:metrics.includes(params.get("map"))?params.get("map"):metrics[0]
 };
}
function fragment(){
 return "#"+new URLSearchParams({places:state.places.join(","),indicators:state.metrics.join(","),year:state.date,view:state.view,map:state.metric,...(state.includeExtinct?{extinct:"1"}:{})}).toString().replaceAll("%2C",",");
}
function notice(message){
 clearTimeout(timer);$("toast").hidden=false;$("toast").textContent=message;
 timer=setTimeout(()=>$("toast").hidden=true,3000);
}
const color = code => palette[state.places.indexOf(code)%palette.length];
const dot = code => '<span class="dot" style="--c:'+color(code)+'"></span>';
const country = code => escapeHTML(names[code]);
const num = v => v.toLocaleString("en-GB",{maximumFractionDigits:Math.abs(v)<1?3:1});
const fmt = (v,k) => v==null ? "—" : num(v)+(catalog[k][1]==="%"?"%":"");
function rows(code,key){return Object.entries(series[code][key]||{});}
function observation(code,key){
 const vals=series[code][key]||{};
 const date=state.date==="latest"?Object.keys(vals).at(-1):state.date;
 return [date,vals[date]];
}
function choices(){
 $("choices").innerHTML=state.places.map(code=>'<div class="tag"><span>'+dot(code)+country(code)+'</span><button class="plain" data-id="'+code+'" aria-label="Remove '+country(code)+'">×</button></div>').join("");
}
function toggleCountry(code){
 if(!order.includes(code))return;
 if(state.places.includes(code)){
  if(state.places.length===1)return notice("Keep one place selected. Add another first.");
  state.places=state.places.filter(k=>k!==code);
 }else state.places.push(code);
 choices();render();
}
const search=$("find"),list=$("options");
const normal=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const aliases={GBR:"UK Britain Great Britain",USA:"America",COD:"DR Congo Kinshasa",COG:"Brazzaville",KOR:"South Korea",PRK:"North Korea",TUR:"Turkey",CIV:"Ivory Coast",PSE:"Palestine",EGY:"Egypt",LAO:"Laos"};
let results=[],index;
function highlight(){
 [...list.children].forEach((el,i)=>el.setAttribute("aria-selected",i===index));
 if(results.length){
  list.children[index].scrollIntoView({block:"nearest"});
  search.setAttribute("aria-activedescendant","result"+index);
 }else search.removeAttribute("aria-activedescendant");
}
function suggest(){
 const term=normal(search.value);
 results=order.filter(id=>!state.places.includes(id)&&[id,names[id],aliases[id]||""].some(v=>normal(v).includes(term)));
 if(term)results.sort((a,b)=>Number(normal(names[b]).startsWith(term)||normal(b)===term)-Number(normal(names[a]).startsWith(term)||normal(a)===term));
 index=0;
 list.innerHTML=results.map((code,i)=>'<div id="result'+i+'" role="option" data-id="'+code+'">'+country(code)+' · '+code+'</div>').join("")||"<div>No matching places</div>";
 list.hidden=false;search.setAttribute("aria-expanded","true");highlight();
}
function hide(){list.hidden=true;search.setAttribute("aria-expanded","false");search.removeAttribute("aria-activedescendant");}
function add(code){if(!code)return;hide();search.value="";toggleCountry(code);search.blur();}
search.onfocus=search.oninput=search.onclick=suggest;
search.onblur=hide;
list.onmousedown=e=>e.preventDefault();
list.onclick=e=>add(e.target.dataset.id);
search.onkeydown=e=>{
 if(e.key==="Escape")hide();
 if(e.key==="Enter"&&!list.hidden){e.preventDefault();add(results[index]);}
 if(["ArrowUp","ArrowDown"].includes(e.key)){
  e.preventDefault();if(list.hidden)suggest();
  else if(results.length){index=(index+(e.key==="ArrowUp"?-1:1)+results.length)%results.length;highlight();}
 }
};
$("choices").onclick=e=>{if(e.target.dataset.id)toggleCountry(e.target.dataset.id);};
$("year").innerHTML='<option value="latest">Latest available</option>'+years.map(y=>'<option>'+y+'</option>').join("");
$("year").onchange=e=>{state.date=e.target.value;render();};
$("checks").innerHTML='<button class="plain" data-set="all">All</button><button class="plain" data-set="core">Core measures</button>'+keys.map((k,i)=>(i===6?"<h3>Historical series</h3>":"")+'<label><input type="checkbox" value="'+k+'">'+catalog[k][0]+'</label>').join("");
$("checks").onclick=e=>{
 if(e.target.dataset.set) {state.metrics=[...(e.target.dataset.set==="all"?keys:defaults.metrics)];render();}
};
$("checks").onchange=e=>{
 const selected=[...$("checks").querySelectorAll("input:checked")].map(el=>el.value);
 if(!selected.length){e.target.checked=true;return notice("Select at least one indicator.");}
 state.metrics=selected;render();
};
$("views").innerHTML=Object.entries(views).map(([id,name])=>'<button data-view="'+id+'">'+name+'</button>').join("");
$("views").onclick=e=>{if(e.target.dataset.view){state.view=e.target.dataset.view;render();}};
function table(){
 const head=state.places.map(c=>'<th scope="col">'+dot(c)+country(c)+'</th>').join("");
 const body=state.metrics.map(k=>{
  const values=state.places.map(c=>observation(c,k));
  const cap=catalog[k][1]==="%"?100:Math.max(...values.map(v=>v[1]||0),1);
  return '<tr><th scope="row">'+catalog[k][0]+'<small>'+catalog[k][2]+'</small></th>'+values.map(([year,v],i)=>
    v==null?'<td aria-label="No observation">—</td>':'<td>'+fmt(v,k)+'<small>'+year+'</small><div class="bar"><i style="--c:'+color(state.places[i])+';width:'+100*v/cap+'%"></i></div></td>').join("")+"</tr>";
 }).join("");
 return '<h2>Recruitment indicators</h2><p class="note">'+(state.date==="latest"?"Latest observations can come from different years.":"Showing "+state.date+" only.")+' A dash means no observation.</p><div class="scroll" tabindex="0"><table><thead><tr><th scope="col">Measure</th>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div><p class="note">Bars share a scale within each row. Check the year and age group before comparing values.</p>';
}
function compare(){
 return '<h2>Compare places</h2><p class="note">Each bar starts at zero. '+(state.date==="latest"?"Years vary by indicator and place.":"Values for "+state.date+".")+'</p>'+state.metrics.map(k=>{
  const vals=state.places.map(c=>observation(c,k));
  const cap=catalog[k][1]==="%"?100:Math.max(...vals.map(v=>v[1]||0),1);
  return '<figure><h3>'+catalog[k][0]+'</h3><small>'+catalog[k][2]+' · '+catalog[k][1]+'</small>'+vals.map(([year,v],i)=>{
   const c=state.places[i];
   return '<div class="heading">'+country(c)+'<strong>'+(v==null?"No observation":fmt(v,k)+" · "+year)+'</strong></div><div class="bar" style="height:12px;margin-bottom:14px"><i style="--c:'+color(c)+';width:'+(v==null?0:100*v/cap)+'%"></i></div>';
  }).join("")+'</figure>';
 }).join("");
}
function trends(){
 const w=Math.max(320,Math.min(960,$("panel").clientWidth-36));
 const head='<h2>Change over time</h2><p class="note">All available years. Lines connect recorded values, including across gaps. Single observations appear as dots.</p>';
 return head+state.metrics.map(k=>{
  const title='<figure><h3>'+catalog[k][0]+'</h3><small>'+catalog[k][2]+' · '+catalog[k][1]+'</small>';
  const data=state.places.map(c=>rows(c,k));
  const points=data.flat();
  if(!points.length)return title+"<p>No observations for these places.</p></figure>";
  const first=Math.min(...points.map(d=>+d[0])),last=Math.max(...points.map(d=>+d[0]));
  const limit=catalog[k][1]==="%"?100:Math.max(1,Math.ceil(Math.max(...points.map(d=>d[1]))/10)*10);
  const x=year=>first===last?w/2:70+(year-first)/(last-first)*(w-100);
  const y=val=>190-val/limit*166;
  let svg="";
  for(let i=0;i<=4;i++){
   const v=i/4*limit;
   svg+='<path stroke="var(--line)" d="M65 '+y(v)+'H'+(w-25)+'"/><text x="59" text-anchor="end" y="'+(y(v)+4)+'">'+num(v)+'</text>';
  }
  const ticks=Math.min(Math.floor((w-95)/65),last-first);
  for(let i=0;i<=ticks;i++){
   const yr=first+Math.round((last-first)*i/(ticks||1));
   svg+='<text y="216" x="'+x(yr)+'" text-anchor="middle">'+yr+'</text>';
  }
  const legends=data.map((a,i)=>{
   const c=state.places[i];
   if(a.length){
    svg+='<polyline stroke="'+color(c)+'" stroke-width="2.4" fill="none" points="'+a.map(([t,v])=>x(t)+","+y(v)).join(" ")+'"/>';
    svg+=a.map(([t,v])=>'<circle cx="'+x(t)+'" cy="'+y(v)+'" r="'+(a.length===1?5:3)+'" fill="'+color(c)+'"><title>'+country(c)+' · '+t+' · '+fmt(v,k)+'</title></circle>').join("");
   }
   return '<span>'+dot(c)+country(c)+(a.length?' · '+fmt(a.at(-1)[1],k)+' ('+a.at(-1)[0]+')':' · No data')+'</span>';
  }).join("");
  return title+'<svg role="img" aria-label="'+catalog[k][0]+', '+first+' to '+last+'" class="figure" viewBox="0 0 '+w+' 228">'+svg+'</svg><figcaption class="key">'+legends+'</figcaption></figure>';
 }).join("");
}
const listings = Object.fromEntries(Object.entries(languages).map(([code, names])=>{
 const all=Object.entries(names);
 return [code,{all,filtered:all.filter(([id])=>aes[id]!=="extinct")}];
}));
const langList = code=>listings[code]?.[state.includeExtinct?"all":"filtered"]||[];
const langCount = code=>listings[code]?langList(code).length:undefined;
$("includeExtinct").onchange=e=>{
 state.includeExtinct=e.target.checked;
 render();
};
function drawMap(lang=false){
 const query=lang?$("langSearch")?.value||"":"";
 const k=state.metric;
 const values=order.map(c=>lang?langCount(c):observation(c,k)[1]).filter(v=>v!=null);
 const cap=lang?Math.max(...values):catalog[k][1]==="%"?100:Math.max(1,...values);
 const shade=v=>{
  if(v==null)return paint("no-data");
  const fraction=lang?Math.sqrt(v/cap):v/cap;
  const rgb=mapColours,i=fraction<.5?0:1;
  return "rgb("+rgb[i].map((a,j)=>Math.round(a+(rgb[i+1][j]-a)*(2*fraction-i))).join(",")+")";
 };
 const legend='<div class="legend">0 <span class="ramp"></span>'+num(cap)+(lang?" records · square root scale":" "+catalog[k][1])+' <span>Grey · no data</span></div>';
 const descr=c=>{
  const [year,v]=lang?["Glottolog",langCount(c)]:observation(c,k);
  return names[c]+" · "+(v==null?"No data":lang?num(v)+" listings":fmt(v,k)+" "+(catalog[k][1]==="%"?"":catalog[k][1])+" · "+year);
 };
 let dots="";
 const paths=[...order.filter(c=>!state.places.includes(c)),...state.places].map(c=>{
  const selected=state.places.includes(c);
  const attrs=' data-id="'+c+'" class="'+(selected?"selected":"")+'" fill="'+shade(lang?langCount(c):observation(c,k)[1])+'"';
  const path=areas[c]||"";
  if(points[c]&&(path.length<60||selected)){
   const [x,y]=points[c];
   dots+='<circle cx="'+x+'" cy="'+y+'" r="'+(selected?5:2.6)+'" '+attrs+'/>';
  }
  return path?'<path'+attrs+' d="'+path+'"/>':"";
 }).join("");
 const svg='<svg class="world" role="img" aria-label="World map. Use country search for keyboard selection." viewBox="0 0 1080 440" fill-rule="evenodd"><path d="'+areas.other+'" fill="var(--no-data)"/>'+paths+dots+'</svg>';
 const stats=state.places.map(c=>'<span>'+dot(c)+escapeHTML(descr(c))+'</span>').join("");
 const selector=lang?"":'<label for="mapSelect">Map indicator</label><select id="mapSelect">'+state.metrics.map(id=>'<option value="'+id+'" '+(k===id?"selected":"")+'>'+catalog[id][0]+' · '+catalog[id][2]+'</option>').join("")+'</select>';
 const label=lang?"Language listings by country":"World map";
 const scope=state.includeExtinct?"All Glottolog listings, including those marked extinct.":"Glottolog listings excluding those marked extinct. Endangered and unassessed entries remain visible.";
 const sub=lang?scope+" A language can appear in several places.":(state.date==="latest"?"Each place shows its latest observation. Years may differ.":"Observations for "+state.date+".");
 const hint="Point to a place for details. Click to add or remove it.";
 $("panel").innerHTML='<h2>'+label+'</h2><p class="note">'+sub+'</p>'+selector+legend+svg+'<p class="mapLabel">'+hint+'</p><div class="key">'+stats+'</div>';
 if(!lang)$("mapSelect").onchange=e=>{state.metric=e.target.value;render();};
 const el=document.querySelector(".world"),info=document.querySelector(".mapLabel");
 el.onpointermove=e=>{const c=e.target.dataset.id;info.textContent=c?descr(c):hint;};
 el.onpointerleave=()=>info.textContent=hint;
 el.onclick=e=>{const c=e.target.dataset.id;if(c)toggleCountry(c);};
 if(!values.length)info.textContent="No records for this year. Try Latest available.";
 if(lang){
  const group=document.createElement("div");
  group.innerHTML='<label for="langSearch">Find a language in the selected places</label><input type="search" id="langSearch" placeholder="Search names or Glottocodes"><div id="langLists"></div>';
  $("panel").append(group);
  const filter=()=>{
   const term=normal($("langSearch").value);
   $("langLists").innerHTML=state.places.map(c=>{
    const languages=langList(c).filter(([id,n])=>normal(n+" "+id).includes(term)).sort((a,b)=>a[1].localeCompare(b[1]));
    return '<details class="language" open><summary>'+country(c)+' · '+(listings[c]?languages.length+" matches":"No listings")+'</summary><ul>'+languages.map(([id,name])=>'<li><a href="'+glottolog+id+'" target="_blank" rel="noopener">'+escapeHTML(name)+'</a>'+(aes[id]==="extinct"?"<small>Marked extinct</small>":!aes[id]?"<small>Status unassessed</small>":"")+'</li>').join("")+'</ul></details>';
   }).join("");
  };
  $("langSearch").value=query;
  $("langSearch").oninput=filter;filter();
 }
}
function render(update=true){
 const lang=state.view==="languages";
 if(!state.metrics.includes(state.metric))state.metric=state.metrics[0];
 $("yearBlock").hidden=lang||state.view==="trends";
 $("includeExtinct").checked=state.includeExtinct;
 $("indicators").hidden=lang;$("langNote").hidden=!lang;
 $("year").value=state.date;
 $("total").textContent=state.metrics.length+" / "+keys.length;
 $("checks").querySelectorAll("input").forEach(el=>el.checked=state.metrics.includes(el.value));
 $("views").querySelectorAll("button").forEach(el=>el.setAttribute("aria-pressed",el.dataset.view===state.view));
 $("csv").title=lang?"Download language listings":state.view==="trends"?"Download all years":"Download selected values";
 if(lang||state.view==="map")drawMap(lang);
 else $("panel").innerHTML=({summary:table,compare,trends})[state.view]();
 if(update){
  try{history.replaceState(null,"",fragment());}catch{ /* Sandbox previews can block history. */ }
 }
}
function download(){
 const records=[];
 if(state.view==="languages"){
  records.push(["country_code","place","glottocode","language","aes_status","source"]);
  for(const c of state.places)for(const [id,n] of langList(c))records.push([c,names[c],id,n,aes[id]||"unassessed","Glottolog 5.4"]);
 }else{
  records.push(["country_code","place","measure","population_or_unit","indicator","year","value","unit","source"]);
  for(const c of state.places)for(const k of state.view==="map"?[state.metric]:state.metrics){
   const [label,unit,population,id,src]=catalog[k];
   const vals=state.view==="trends"?rows(c,k):[observation(c,k)];
   for(const [date,v] of vals)records.push([c,names[c],label,population,id,date||"",v??"",unit,src]);
  }
 }
 if(records.length===1)return notice("No data for this selection.");
 const quote=val=>'"'+String(val).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
 const blob=new Blob(["\uFEFF"+records.map(row=>row.map(quote).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="non-weird-"+state.view+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
$("csv").onclick=download;
$("share").onclick=async()=>{
 const url="https://jensroes.github.io/Non-WEIRD-WEB/"+fragment();
 try{await navigator.clipboard.writeText(url);notice("Link to this selection copied.");}catch{window.prompt("Copy the link to this selection",url);}
};
$("reset").onclick=()=>{state=structuredClone(defaults);search.value="";choices();render();};
$("definitions").innerHTML=keys.map(k=>{
 const [label,unit,pop,id,src,explanation]=catalog[k];
 return '<details><summary>'+label+' · '+unit+'</summary><p>'+pop+'. '+explanation+'</p><a href="'+sourceURL(k)+'">'+src+' · '+id+'</a></details>';
}).join("");
$("about").onclick=()=>$("details").showModal();
$("close").onclick=()=>$("details").close();
const prompts=[
 ["An experiment needs a working microphone. Who could use the internet and still be screened out?","In a pilot with Tagalog speakers, opening the study inside a social media app could prevent microphone detection. Ask people to try a browser before excluding them."],
 ["Does a high national literacy rate tell us who can read the consent form?","Ask which languages and writing systems participants use. Consider an oral option and check comprehension with the community."],
 ["Can we estimate the percentage of people who both have a smartphone and use the internet?","Separate percentages cannot tell us who meets both conditions. Check the age groups and years, then look for joint data."],
 ["Would a longer list of languages imply a more diverse sample?","A catalogue describes a place. To describe the sample, ask participants about their own language histories and who could access the study."],
 ["What changes if you select a single year instead of the latest figures?","Look for places that disappear from a comparison. Missing data can change the apparent pattern. Check coverage before comparing estimates."]
];
function ask(){
 $("question").textContent=prompts[question][0];$("answer").textContent=prompts[question][1];
 $("answer").parentElement.open=false;
}
$("next").onclick=()=>{question=(question+1)%prompts.length;ask();};
if(location.protocol==="file:")$("offline").hidden=true;
if(innerWidth<=780)$("indicators").open=false;
let resize;
window.addEventListener("resize",()=>{clearTimeout(resize);resize=setTimeout(()=>{if(state.view==="trends")render(false);},140);});
function init(){readState();choices();render(false);}
window.addEventListener("hashchange",init);
ask();init();
