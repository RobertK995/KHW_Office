// Temporary roster maintenance: anonymous, read-only Wikimedia requests on explicit user action.
// No roster writes, no automatic requests and no dependency on game state.
// APIs: https://www.mediawiki.org/wiki/API:Main_page
//       https://www.mediawiki.org/wiki/Extension:Wikibase/API
(function (K) {
  'use strict';
  const WIKI = 'https://en.wikipedia.org/w/api.php';
  const WD = 'https://www.wikidata.org/w/api.php';
  const COMMONS = 'https://commons.wikimedia.org/w/api.php';
  const wikiUrl = title => 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(title).replace(/ /g, '_'));
  const wdUrl = id => 'https://www.wikidata.org/wiki/' + encodeURIComponent(id);
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const bareTitle = s => String(s || '').replace(/\s*\((?:professional )?wrestler\)$/i, '');
  const pro = /\b(?:professional wrestler|pro wrestler|luchador(?:a)?)\b/i;
  const abortError = () => Object.assign(new Error('Suche abgebrochen.'), {name:'AbortError'});
  function checkAbort(signal) { if(signal?.aborted) throw abortError(); }
  async function api(endpoint, params, signal) {
    checkAbort(signal);
    const query = new URLSearchParams({format:'json',origin:'*',...params});
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(), 12000);
    const abort=()=>controller.abort();
    signal?.addEventListener('abort',abort,{once:true});
    try {
      checkAbort(signal);
      const response = await fetch(endpoint+'?'+query,{credentials:'omit',signal:controller.signal});
      if(!response.ok) throw new Error('HTTP '+response.status);
      const result = await response.json();
      if(result.error) throw new Error(String(result.error.code || 'API-Fehler'));
      checkAbort(signal);
      return result;
    } catch (e) {
      checkAbort(signal);
      throw e;
    } finally { clearTimeout(timer);signal?.removeEventListener('abort',abort); }
  }
  const pages = data => Object.values(data.query?.pages || []);
  const claims = (e,p) => {
    const all=(e?.claims?.[p]||[]).filter(s=>s.rank!=='deprecated'&&s.mainsnak?.snaktype==='value'&&s.mainsnak?.datavalue);
    const preferred=all.filter(s=>s.rank==='preferred');
    return (preferred.length?preferred:all).map(s=>s.mainsnak.datavalue.value);
  };
  const idClaim=(e,p,id)=>claims(e,p).some(v=>v?.id===id);
  const entityTitle=e=>e?.sitelinks?.enwiki?.title || e?.labels?.en?.value;
  const intro=p=>String(p?.extract||'').split('\n')[0].slice(0,2000);
  const pageWrestler=p=>p?.pageprops?.wikibase_item && !p.missing && !Object.prototype.hasOwnProperty.call(p.pageprops,'disambiguation') &&
    (pro.test(p.pageprops['wikibase-shortdesc']||'') || pro.test(intro(p)));
  const human=e=>idClaim(e,'P31','Q5');
  const wrestler=e=>human(e) && (idClaim(e,'P106','Q13474373') || pro.test(e?.descriptions?.en?.value||''));
  async function wikipedia(titles,signal) {
    return pages(await api(WIKI,{action:'query',titles:titles.join('|'),redirects:'1',prop:'pageprops|extracts',
      exintro:'1',explaintext:'1',exchars:'1800',exlimit:String(titles.length),formatversion:'2'},signal));
  }
  async function entities(ids,signal) {
    if(!ids.length)return [];
    const data=await api(WD,{action:'wbgetentities',ids:ids.join('|'),props:'claims|labels|descriptions|aliases|sitelinks',
      languages:'en',sitefilter:'enwiki'},signal);
    return Object.values(data.entities||{}).filter(e=>e.id && e.missing===undefined);
  }
  async function identity(name,signal) {
    // Exact article/title redirect plus the two common disambiguation suffixes.
    // Never use a fuzzy first search result as a person's biography.
    let wiki=[], warning='';
    try {wiki=await wikipedia([...new Set([name,name+' (wrestler)',name+' (professional wrestler)'])],signal);}
    catch(e){checkAbort(signal);warning='Wikipedia konnte nicht geladen werden.';}
    const valid=wiki.filter(pageWrestler);
    const ids=[...new Set(valid.map(p=>p.pageprops.wikibase_item))];
    if(ids.length) {
      let records=[];
      try {records=await entities(ids,signal);}
      catch(e){checkAbort(signal);warning=[warning,'Wikidata konnte nicht geladen werden.'].filter(Boolean).join(' ');}
      const matched=valid.filter(p=>{
        const e=records.find(x=>x.id===p.pageprops.wikibase_item);
        // Reject tag-team articles (also called wrestling articles) if their entity is not human.
        return e ? human(e) : /\b(?:is|was) (?:an?|the) [^.!?\n]{0,135}\b(?:wrestler|luchador(?:a)?)\b/i.test(intro(p));
      });
      const unique=[...new Set(matched.map(p=>p.pageprops.wikibase_item))];
      if(unique.length>1)return {warning:'Mehrere Wrestler mit diesem Namen gefunden. Bitte den Suchnamen präzisieren.'};
      if(unique.length===1) {
        const p=matched[0], e=records.find(x=>x.id===unique[0]);
        return {page:p,entity:e,match:p.title,source:wikiUrl(p.title),warning};
      }
    }
    // Wikidata labels/aliases are another exact identity route, e.g. some ring names.
    // A description containing only a name (or amateur wrestler) is not sufficient.
    try {
      const search=await api(WD,{action:'wbsearchentities',search:name,language:'en',type:'item',limit:'20'},signal);
      const candidates=(search.search||[]).filter(r=>norm(r.match?.text||r.label)===norm(name)&&pro.test(r.description||'')).slice(0,6);
      if(!candidates.length)return {warning:warning||'Kein eindeutiger professioneller Wrestler gefunden.'};
      const records=(await entities([...new Set(candidates.map(r=>r.id))],signal)).filter(wrestler);
      if(records.length!==1)return {warning:records.length?'Mehrere Wrestler mit diesem Namen gefunden. Bitte den Suchnamen präzisieren.':'Kein eindeutiger professioneller Wrestler gefunden.'};
      const entity=records[0], title=entityTitle(entity);
      let page=null;
      if(entity?.sitelinks?.enwiki?.title) {
        try {page=(await wikipedia([entity.sitelinks.enwiki.title],signal)).find(p=>p.pageprops?.wikibase_item===entity.id)||null;}
        catch(e){checkAbort(signal);warning=[warning,'Wikipedia-Karrieredaten konnten nicht geladen werden.'].filter(Boolean).join(' ');}
      }
      return {page,entity,match:title||name,source:page?wikiUrl(page.title):wdUrl(entity.id),warning};
    } catch(e){checkAbort(signal);return {warning:[warning,'Namenssuche momentan nicht erreichbar.'].filter(Boolean).join(' ')};}
  }
  function wdDate(raw) {
    if(!raw?.time || raw.precision<9 || (raw.calendarmodel&&!raw.calendarmodel.endsWith('/Q1985727')))return null;
    const m=/^\+(\d{4})-(\d{2})-(\d{2})T/.exec(raw.time);
    if(!m)return null;
    const year=Number(m[1]),month=raw.precision>=10?Number(m[2]):null,day=raw.precision>=11?Number(m[3]):null;
    if(year<1800 || year>2200 || (month!==null&&(month<1||month>12)) || (day!==null&&(day<1||day>31)))return null;
    if(day!==null){const d=new Date(Date.UTC(year,month-1,day));if(d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return null;}
    return {year,month,day};
  }
  function claimDate(entity,p) {
    // Multiple conflicting years cannot establish reliable identity age.
    const ds=claims(entity,p).map(wdDate).filter(Boolean);
    if(!ds.length||new Set(ds.map(d=>d.year)).size>1)return null;
    const knownMonth=ds.filter(d=>d.month!==null),knownDay=ds.filter(d=>d.day!==null);
    if(new Set(knownMonth.map(d=>d.month)).size>1||new Set(knownDay.map(d=>d.day)).size>1)return null;
    return knownDay[0]||knownMonth[0]||ds[0];
  }
  const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const datePattern='(?:('+months.join('|')+')\\s+(\\d{1,2}),?\\s+(\\d{4})|(\\d{1,2})\\s+('+months.join('|')+')\\s+(\\d{4}))';
  function textDate(match) {
    if(!match)return null;
    const month=months.findIndex(x=>x.toLowerCase()===String(match[1]||match[5]).toLowerCase())+1,day=Number(match[2]||match[4]),year=Number(match[3]||match[6]);
    return wdDate({time:'+'+year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0')+'T',precision:11});
  }
  function wikiDates(p) {
    // Only the lead's explicit birth/date span, never a year from the career narrative.
    const head=intro(p).slice(0,240);
    const born=textDate(new RegExp('\\bborn\\s+'+datePattern,'i').exec(head));
    if(born)return {birth:born,death:textDate(new RegExp('\\bdied\\s+'+datePattern,'i').exec(head))};
    const range=new RegExp('\\(\\s*'+datePattern+'\\s*[–—-]\\s*'+datePattern+'\\s*\\)','i').exec(head);
    if(range)return {birth:textDate(range.slice(0,7)),death:textDate([range[0],...range.slice(7,13)])};
    return {birth:null,death:null};
  }
  function documentedPeak(p) {
    const text=String(p?.extract||'').slice(0,2000);
    const peak=/\b(?:at the peak of (?:his|her|their) career|in (?:his|her|their) prime|(?:career|popularity) peaked)\b[^.!?\n]{0,100}?\b((?:19|20)\d{2})(?:\s*[–—-]\s*((?:19|20)\d{2}))?/i.exec(text);
    if(peak) {
      const first=+peak[1],last=+(peak[2]||peak[1]);
      if(last>=first&&last-first<=12)return {year:Math.round((first+last)/2),reason:'beschriebenes Karrierehoch '+first+(last!==first?'–'+last:'')};
    }
    const major=/\b(?:WWE|WWF|AEW|WCW|ECW|NWA|IWGP|TNA)?\s*(?:World\s+(?:Heavyweight\s+)?Championship|World Heavyweight Champion|(?:WWE|WWF|AEW|WCW|IWGP|TNA)\s+(?:Heavyweight\s+)?Championship)\b/i;
    for(const sentence of text.split(/[.!?\n]+/)){
      if(!major.test(sentence)||!/\b(?:won|captured|winning|became|defeated)\b/i.test(sentence))continue;
      const years=[...new Set(sentence.match(/\b(?:19|20)\d{2}\b/g)||[])];
      if(years.length===1)return {year:+years[0],reason:'beschriebener Haupttitel-Erfolg '+years[0]};
    }
    return null;
  }
  const utcDate=d=>({year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate()});
  function ageAt(birth,date) {
    if(!birth?.year||!date?.year)return null;
    let age=date.year-birth.year;
    if(birth.month&&date.month&&(date.month<birth.month||(date.month===birth.month&&birth.day&&date.day&&date.day<birth.day)))age--;
    return Number.isInteger(age)&&age>=0&&age<=125?age:null;
  }
  function rand(min,max,rng=Math.random) {return min+Math.min(max-min,Math.max(0,Math.floor(rng()*(max-min+1))));}
  function calculateAge({birth=null,death=null,start=null,end=null,peak=null,status='unknown'}={},now=new Date(),rng=Math.random) {
    const nowDate=utcDate(now), actual=ageAt(birth,nowDate);
    if(actual===null)return {age:rand(21,39,rng),ageInfo:'Zufallsalter (21–39): kein zuverlässiges Geburtsdatum.'};
    const died=death?ageAt(birth,death):null;
    const ended=status==='retired'||status==='deceased'||death;
    if(ended) {
      const ceiling=Number.isInteger(died)?Math.min(actual,died):actual;
      const first=ageAt(birth,start), last=ageAt(birth,end);
      let age, reason;
      const peakAge=ageAt(birth,peak);
      if(peakAge!==null&&peakAge<=ceiling&&peakAge>=12){age=peakAge;reason=peak.reason||'dokumentierter Karrierehöhepunkt';}
      else if(first!==null&&last!==null&&last>=first&&last<=ceiling){age=Math.round((first+last)/2);reason='Mitte der dokumentierten Karriere';}
      else if(first!==null&&first<=ceiling){age=first+8;reason='acht Jahre nach dokumentiertem Karrierebeginn';}
      else if(last!==null&&last<=ceiling){age=Math.min(32,last);reason='Richtwert 32, begrenzt durch Karriereende';}
      else {age=32;reason='Richtwert 32 ohne belegtes Karrierehoch';}
      age=Math.max(1,Math.min(ceiling,age));
      const why=death||status==='deceased'?'verstorben':'Karriere beendet';
      return {age,ageInfo:'Prime-Schätzung ('+why+'): '+reason+'. Kein belegtes exaktes Prime-Alter.'};
    }
    const age=Math.max(1,actual+rand(-4,4,rng));
    const base=actual+(birth.month&&birth.day?'':' (Geburtsdatum nur teilweise bekannt)');
    return {age,ageInfo:(status==='active'?'Aktiv':'Karrierestatus nicht eindeutig')+': reales Alter '+base+' ±4 Jahre.'};
  }
  function careerStatus(p,e,death,now) {
    const text=intro(p), description=String(e?.descriptions?.en?.value||'');
    if(death)return 'deceased';
    // Nationalities may sit between retired/former and professional wrestler.
    // Do not mistake 'retired mixed martial artist and professional wrestler' for wrestling retirement.
    const retired=/\b(?:retired|former)(?:\s+(?!(?:and|or|a|an|the|mixed|martial|artist|amateur|football|boxer|athlete)\b)[\p{L}-]+){0,3}\s+(?:professional\s+wrestler|luchador(?:a)?)\b/iu;
    const currently=/\b(?:is|currently)\b[^.!?\n]{0,150}\bprofessional wrestler\b/i;
    if(retired.test(text)||retired.test(description)||/\bretired from (?:professional wrestling|in-ring competition)\b/i.test(text))return 'retired';
    if(currently.test(text))return 'active';
    const end=claimDate(e,'P2032');
    if(end&&end.year<=now.getUTCFullYear())return 'retired';
    return 'unknown';
  }
  function plain(s) {
    // Metadata contains HTML links. Return display text, not markup.
    let t=String(s||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
    t=t.replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' '})[x]);
    t=t.replace(/&#(?:x([0-9a-f]+)|(\d+));/gi,(_,hex,dec)=>{
      const n=hex?parseInt(hex,16):Number(dec);
      return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'';
    });
    return t.replace(/\s+/g,' ').trim().slice(0,500);
  }
  function safeUrl(s,hosts) {
    try{const u=new URL(String(s||''));return u.protocol==='https:'&&hosts.includes(u.hostname)&&(!u.port||u.port==='443')&&!u.username&&!u.password?u.href:null;}catch(e){return null;}
  }
  const safeImage=s=>{const u=safeUrl(s,['upload.wikimedia.org','thumb.wikimedia.org']);if(!u)return null;const p=new URL(u);for(const k of [...p.searchParams.keys()])if(k.startsWith('utm_'))p.searchParams.delete(k);return p.href;};
  const safeSource=s=>safeUrl(s,['commons.wikimedia.org']);
  const safeLicense=s=>safeUrl(String(s||'').replace(/^http:\/\//i,'https://'),['creativecommons.org','www.creativecommons.org','commons.wikimedia.org']);
  const imageParams={prop:'imageinfo',iiprop:'url|mime|dimensions|extmetadata',iiurlwidth:'640',iiextmetadatafilter:'LicenseShortName|LicenseUrl|Artist|Credit',formatversion:'2'};
  function imageCandidate(p,explicit=false) {
    const i=p.imageinfo?.[0], title=String(p.title||'').replace(/^File:/i,'');
    if(!i||!/^image\/(?:jpeg|png|webp)$/i.test(i.mime||'')||!Number.isFinite(i.width)||!Number.isFinite(i.height)||i.width<220||i.height<220)return null;
    if(!explicit&&(/\b(?:signature|logo|shirt|t\s*shirt|action figure|belt|gear|poster|DVD|cover|merchandise|autograph|drawing|caricature|graffiti|statue|wax figure|illustration|fan art|memorial|gravestone|grave|mural|tattoo)\b/i.test(title)))return null;
    const url=safeImage(i.url),thumb=safeImage(i.thumburl)||url,source=safeSource(i.descriptionurl);
    const license=plain(i.extmetadata?.LicenseShortName?.value);
    // Commons is a free-media catalogue, but require a clear reusable licence.
    if(!url||!source||!license||!(/^(?:CC BY(?:-SA)?\b|CC0\b|Public domain\b|PDM\b)/i.test(license))||/(?:-NC|-ND|Noncommercial|No derivatives)/i.test(license))return null;
    const licenseUrl=safeLicense(i.extmetadata?.LicenseUrl?.value)||null;
    const credit=plain(i.extmetadata?.Artist?.value)||plain(i.extmetadata?.Credit?.value)||null;
    return {url:thumb,thumb,title,source,license,licenseUrl,credit};
  }
  async function imagesFor(name,found,signal) {
    const e=found.entity,p=found.page;
    const main=claims(e,'P18').find(v=>typeof v==='string')||p?.pageprops?.page_image_free;
    const category=claims(e,'P373').find(v=>typeof v==='string');
    const exact=bareTitle(found.match||name).replace(/["|]/g,'').trim();
    // A file-name search for a single-word alias is unsafe without a category;
    // a known Wikidata portrait is still a valid candidate.
    const search=exact.includes(' ') ? 'intitle:"'+exact+'" filetype:bitmap' :
      category ? 'deepcategory:"'+category.replace(/["|]/g,'')+'" filetype:bitmap' : null;
    const getPortrait=main?api(COMMONS,{action:'query',titles:'File:'+main,...imageParams},signal):Promise.resolve({});
    const getSearch=search?api(COMMONS,{action:'query',generator:'search',gsrsearch:search,gsrnamespace:'6',gsrlimit:'15',...imageParams},signal):Promise.resolve({});
    const [portrait,list]=await Promise.allSettled([getPortrait,getSearch]);
    checkAbort(signal);
    const out=[],seen=new Set(),seenNames=new Set();
    function add(page,explicit) {
      const v=imageCandidate(page,explicit);
      const n=v&&norm(v.title.replace(/\b(?:cropped|crop|retouched)\b/gi,''));
      if(v&&!seen.has(v.source)&&!seenNames.has(n)){seen.add(v.source);seenNames.add(n);out.push(v);}
    }
    const score=p=>{
      const title=norm(p.title),ring=norm(name);
      return ((' '+title+' ').includes(' '+ring+' ')?8:0)+(/portrait|headshot|crop/.test(title)?2:0)-(/(?:\band\b|\bwith\b|\bvs\b|&)/i.test(p.title)?8:0);
    };
    const ranked=data=>pages(data).sort((a,b)=>score(b)-score(a)||(a.index||0)-(b.index||0));
    if(portrait.status==='fulfilled')pages(portrait.value).forEach(p=>add(p,true));
    if(list.status==='fulfilled')ranked(list.value).forEach(p=>add(p,false));
    // Category search is a conservative fallback if a full name search yielded too few.
    if(out.length<3 && category && exact.includes(' ')){
      try {
        const data=await api(COMMONS,{action:'query',generator:'search',gsrsearch:'deepcategory:"'+category.replace(/["|]/g,'')+'" filetype:bitmap',
          gsrnamespace:'6',gsrlimit:'12',...imageParams},signal);
        ranked(data).forEach(p=>add(p,false));
      }catch(e){checkAbort(signal);}
    }
    if(out.length<3 && !exact.includes(' ')){
      const alias=[category,...(e?.aliases?.en||[]).map(x=>x.value)].find(x=>typeof x==='string'&&x.includes(' ')&&!x.includes('('));
      if(alias)try {
        const data=await api(COMMONS,{action:'query',generator:'search',gsrsearch:'intitle:"'+alias.replace(/["|]/g,'')+'" filetype:bitmap',
          gsrnamespace:'6',gsrlimit:'15',...imageParams},signal);
        ranked(data).forEach(p=>add(p,false));
      }catch(e){checkAbort(signal);}
    }
    return {images:out.slice(0,3),warning:portrait.status==='rejected'||list.status==='rejected'?'Commons-Bildersuche teilweise nicht erreichbar.':''};
  }
  function cleanPlace(markup) {
    // Don't instantiate article HTML: even a detached browser document could load embedded images.
    const html=String(markup||'').replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
    if(/<\s*(?:br|li|ul|ol)\b/i.test(html))return null; // more than one entry is ambiguous
    const place=plain(html).replace(/\s+([,;])/g,'$1').replace(/\[[^\]]*\]/g,'').trim();
    if(!place||place.length>120||!/[\p{L}]/u.test(place)||/\b(?:unknown|unspecified|undisclosed|various locations|multiple locations|not available)\b/i.test(place)||/[;/|]/.test(place))return null;
    return place;
  }
  function infoboxPlaces(html) {
    const values=[];
    const regex=/<th\b[^>]*>((?:(?!<\/th>)[\s\S])*)<\/th>\s*<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    for(const row of String(html||'').matchAll(regex)) {
      if(!/^(?:billed from|hometown|home town)$/i.test(plain(row[1])))continue;
      values.push(cleanPlace(row[2]));
    }
    const unique=[...new Set(values.filter(Boolean))];
    const birth=/<(?:div|span)\b[^>]*class=["'][^"']*\bbirthplace\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span)>/i.exec(String(html||''));
    return {billed:values.length&&values.every(Boolean)&&unique.length===1?unique[0]:null,birth:birth?cleanPlace(birth[1]):null};
  }
  async function hometownFor(found,signal) {
    if(!found.match)return {hometown:null,hometownInfo:'Kein eindeutig zugeordneter Heimatort. Bitte manuell ergänzen.'};
    let wikiBirth=null,warning='';
    if(found.page?.title){
      try{
        const data=await api(WIKI,{action:'parse',page:found.page.title,section:'0',prop:'text',formatversion:'2'},signal);
        const box=infoboxPlaces(typeof data.parse?.text==='string'?data.parse.text:data.parse?.text?.['*']);
        if(box.billed)return {hometown:box.billed,hometownInfo:'Angekündigter Herkunftsort (Billed from / Hometown).',hometownSource:wikiUrl(found.page.title)};
        wikiBirth=box.birth;
      }catch(e){checkAbort(signal);warning='Wikipedia-Heimatort konnte nicht geladen werden.';}
    }
    const ids=[...new Set(claims(found.entity,'P19').map(x=>x?.id).filter(x=>/^Q\d+$/.test(x||'')))];
    if(ids.length===1){
      try {
        const data=await api(WD,{action:'wbgetentities',ids:ids[0],props:'labels',languages:'de|en',languagefallback:'1'},signal);
        const labels=data.entities?.[ids[0]]?.labels;
        const place=String(labels?.de?.value||labels?.en?.value||'').trim();
        if(place&&place.length<=120&&!/[<>]/.test(place))return {hometown:place,hometownInfo:'Geburtsort (Vorschlag für Heimatort).',hometownSource:wdUrl(found.entity.id),warning};
      }catch(e){checkAbort(signal);warning=[warning,'Wikidata-Geburtsort konnte nicht geladen werden.'].filter(Boolean).join(' ');}
    }
    if(ids.length<=1&&wikiBirth)return {hometown:wikiBirth,hometownInfo:'Geburtsort (Vorschlag für Heimatort).',hometownSource:wikiUrl(found.page.title),warning};
    return {hometown:null,hometownInfo:'Kein eindeutig belegter Heimatort. Bitte manuell ergänzen.',warning};
  }
  async function lookup(rawName,{images=false,age=false,hometown=false,signal}={}) {
    const result={images:[],age:null,ageInfo:'',hometown:null,hometownInfo:'',source:null,match:null};
    if(!images&&!age&&!hometown)return result;
    const name=String(rawName||'').replace(/[\u0000-\u001f|]/g,' ').trim().slice(0,120);
    const found=name?await identity(name,signal):{warning:'Kein Suchname angegeben.'};
    checkAbort(signal);
    result.match=found.match||null;result.source=found.source||null;
    const notes=[found.warning].filter(Boolean);
    if(age) {
      const dates=wikiDates(found.page),e=found.entity;
      const birth=claimDate(e,'P569')||dates.birth, death=claimDate(e,'P570')||dates.death;
      const now=new Date();
      Object.assign(result,calculateAge({birth,death,start:claimDate(e,'P2031'),end:claimDate(e,'P2032'),peak:documentedPeak(found.page),status:careerStatus(found.page,e,death,now)},now));
    }
    const [imageResult,hometownResult]=await Promise.allSettled([
      images&&found.match?imagesFor(name,found,signal):Promise.resolve({images:[]}),
      hometown?hometownFor(found,signal):Promise.resolve(null),
    ]);
    checkAbort(signal);
    if(imageResult.status==='fulfilled'){
      result.images=imageResult.value.images;if(imageResult.value.warning)notes.push(imageResult.value.warning);
    }else if(images)notes.push('Commons-Bildersuche momentan nicht erreichbar.');
    if(hometownResult.status==='fulfilled'&&hometownResult.value){
      const h=hometownResult.value;result.hometown=h.hometown;result.hometownInfo=h.hometownInfo;
      if(h.hometownSource)result.hometownSource=h.hometownSource;if(h.warning)notes.push(h.warning);
    }else if(hometown){
      result.hometownInfo='Kein Heimatort ermittelt. Bitte manuell ergänzen.';notes.push('Heimatort-Suche momentan nicht erreichbar.');
    }
    if(images&&!result.images.length)notes.push('Keine verlässlich zugeordneten frei lizenzierten Bilder gefunden. Bild-URL kann manuell eingetragen werden.');
    else if(images&&result.images.length<3)notes.push('Weniger als drei passende frei lizenzierte Bilder gefunden.');
    if(notes.length)result.warning=notes.join(' ');
    return result;
  }
  K.rosterLookup={lookup,calculateAge,ageAt};
})(window.KHW);
