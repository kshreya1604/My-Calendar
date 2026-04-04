"use client";

import { useState, useRef, useEffect } from "react";

const DAY_NAMES   = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const PRIORITY_ORDER  = { high: 1, medium: 2, low: 3, "": 4 };
const DEFAULT_CATEGORIES = [
  { id:1, name:"Work",         color:"#4a43c8" },
  { id:2, name:"Personal",     color:"#16a34a" },
  { id:3, name:"Documents",    color:"#b45309" },
  { id:4, name:"Coding",       color:"#0891b2" },
  { id:5, name:"Social Media", color:"#9333ea" },
  { id:6, name:"Exercise",     color:"#dc2626" },
];
const PRIORITY_CONFIG = {
  high:   { label:"High",   dot:"bg-red-500",   chip:"bg-red-50 border-l-[3px] border-l-red-500 border border-red-200" },
  medium: { label:"Medium", dot:"bg-amber-500", chip:"bg-amber-50 border-l-[3px] border-l-amber-500 border border-amber-200" },
  low:    { label:"Low",    dot:"bg-green-600",  chip:"bg-green-50 border-l-[3px] border-l-green-600 border border-green-200" },
};

// ── Helpers ────────────────────────────────────────────────────────────────
function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function formatDisplay(key) {
  if (!key) return "";
  const [y,m,d] = key.split("-").map(Number);
  return new Date(y,m-1,d).toLocaleDateString("default",{weekday:"short",month:"short",day:"numeric"});
}
function formatLong(key) {
  if (!key) return "";
  const [y,m,d] = key.split("-").map(Number);
  return new Date(y,m-1,d).toLocaleDateString("default",{weekday:"long",month:"long",day:"numeric",year:"numeric"});
}
function shiftDateKey(key, days) {
  const [y,m,d] = key.split("-").map(Number);
  const dt = new Date(y,m-1,d); dt.setDate(dt.getDate()+days); return toDateKey(dt);
}
function sortByPriority(arr) {
  return [...arr].sort((a,b)=>(PRIORITY_ORDER[a.priority]||4)-(PRIORITY_ORDER[b.priority]||4));
}
function isEventOnDay(ev, dateKey) {
  return ev.startDate <= dateKey && ev.endDate >= dateKey;
}
function getEventColumns(ev, weekDays) {
  const w0 = toDateKey(weekDays[0]), w6 = toDateKey(weekDays[6]);
  if (ev.endDate < w0 || ev.startDate > w6) return null;
  let si = weekDays.findIndex(d => toDateKey(d) >= ev.startDate);
  if (si === -1) si = 0;
  let ei = -1;
  for (let i=6;i>=0;i--) { if (toDateKey(weekDays[i]) <= ev.endDate){ei=i;break;} }
  if (ei === -1) ei = 6;
  return { colStart:si+1, colEnd:ei+2, startsHere: ev.startDate >= w0, endsHere: ev.endDate <= w6 };
}
function daysBetween(k1, k2) {
  const [y1,m1,d1]=k1.split("-").map(Number), [y2,m2,d2]=k2.split("-").map(Number);
  return Math.round((new Date(y2,m2-1,d2)-new Date(y1,m1-1,d1))/86400000);
}
function formatTime(t) {
  if (!t) return "";
  const [h,m] = t.split(":").map(Number);
  const ampm = h>=12?"PM":"AM", hr=h%12||12;
  return `${hr}:${String(m).padStart(2,"0")} ${ampm}`;
}
function getOverlappingEvents(events) {
  const overlaps = [];
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = events[i], b = events[j];
      if (a.startDate <= b.endDate && b.startDate <= a.endDate) {
        overlaps.push([a, b]);
      }
    }
  }
  return overlaps;
}
function getScoreMessage(completed, total) {
  if (total === 0) return null;
  const pct = Math.round((completed/total)*100);
  if (pct===100) return { pct, label:"Perfect",     color:"green", message:`You completed all ${total} task${total>1?"s":""}. Flawless! 🏆` };
  if (pct>=90)   return { pct, label:"Excellent",   color:"green", message:`You completed ${completed}/${total} tasks — ${pct}% success rate. Outstanding! 🎉` };
  if (pct>=70)   return { pct, label:"Good",        color:"green", message:`You completed ${completed}/${total} tasks — ${pct}% success rate. Keep it up! 👍` };
  if (pct>=50)   return { pct, label:"Fair",        color:"amber", message:`You completed ${completed}/${total} tasks — ${pct}% success rate. You can do better tomorrow!` };
  if (pct>=30)   return { pct, label:"Needs work",  color:"amber", message:`You completed ${completed}/${total} tasks — ${pct}% success rate. Don't give up! 💪` };
  if (!completed) return { pct:0, label:"No completions", color:"red", message:"No tasks completed. Tomorrow is a fresh start! 🌱" };
  return { pct, label:"Try harder", color:"red", message:`You completed ${completed}/${total} tasks — ${pct}% success rate. Keep pushing! 💪` };
}

// ── Task chip ──────────────────────────────────────────────────────────────
function TaskChip({ todo, onDragStart, onDelete, onEdit, onToggleDone, size="sm", showDate=false }) {
  const cfg    = todo.priority ? PRIORITY_CONFIG[todo.priority] : null;
  const base   = cfg ? `${cfg.chip} rounded-lg` : "bg-[--color-surface-alt] border border-[--color-border] rounded-lg";
  const isDone = !!todo.done;
  return (
    <div draggable={!isDone} onDragStart={!isDone ? onDragStart : undefined}
      className={`flex items-start gap-1.5 px-2 py-1.5 group transition-shadow ${base} ${size==="lg"?"text-sm":"text-xs"}
        ${isDone ? "opacity-50 cursor-default" : "cursor-grab active:cursor-grabbing hover:shadow-sm"}`}>
      <button onMouseDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();onToggleDone();}}
        title={isDone?"Mark undone":"Mark done"}
        className={`mt-[2px] shrink-0 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center transition-colors
          ${isDone?"bg-green-500 border-green-500":"border-[--color-text-muted] hover:border-green-500"}`}>
        {isDone && <span className="text-[0.5rem] leading-none text-green-50">✓</span>}
      </button>
      <div className="flex-1 min-w-0">
        <div className={`break-all leading-snug text-[--color-text-primary] ${isDone?"line-through":""}`}>{todo.text}</div>
        {todo.description && <div className={`text-[--color-text-muted] mt-0.5 ${size==="lg"?"text-xs":"text-[0.6rem]"} ${isDone?"line-through":"truncate"}`}>{todo.description}</div>}
        {showDate && todo.date && <div className="text-[0.6rem] text-[--color-text-muted] mt-0.5 font-medium opacity-0 group-hover:opacity-100 transition-opacity">{formatDisplay(todo.date)}</div>}
      </div>
      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {!isDone && <button onClick={onEdit} className="text-[--color-text-muted] hover:text-[--color-accent] leading-none px-0.5">✎</button>}
        <button onClick={onDelete} className="text-[--color-text-muted] hover:text-[--color-danger] leading-none px-0.5">×</button>
      </div>
    </div>
  );
}

// ── Event chip (single-day list display) ──────────────────────────────────
function EventChip({ event, onDelete, onEdit, onDragStart, showRange=false, cat=null }) {
  const accent = cat ? cat.color : "#7c3aed";
  const timeLabel = event.startTime ? `${formatTime(event.startTime)}${event.endTime?` – ${formatTime(event.endTime)}`:""}` : "";
  return (
    <div draggable onDragStart={onDragStart}
      className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg border text-xs group hover:shadow-sm transition-shadow cursor-grab active:cursor-grabbing"
      style={{backgroundColor:`${accent}12`, borderColor:`${accent}40`, borderLeftColor:accent, borderLeftWidth:"3px"}}>
      <div className="flex-1 min-w-0">
        <div className="truncate font-medium" style={{color:accent}}>{event.title}</div>
        {timeLabel && <div className="text-[0.6rem] mt-0.5 font-semibold" style={{color:`${accent}99`}}>{timeLabel}</div>}
        {cat && <div className="text-[0.6rem] mt-0.5" style={{color:`${accent}80`}}>{cat.name}</div>}
        {showRange && event.startDate !== event.endDate && (
          <div className="text-[0.6rem] mt-0.5 text-[--color-text-muted]">{formatDisplay(event.startDate)} → {formatDisplay(event.endDate)}</div>
        )}
      </div>
      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={e=>{e.stopPropagation();onEdit();}} className="leading-none px-0.5 hover:opacity-70" style={{color:accent}}>✎</button>
        <button onClick={e=>{e.stopPropagation();onDelete();}} className="text-[--color-text-muted] hover:text-[--color-danger] leading-none px-0.5">×</button>
      </div>
    </div>
  );
}

// ── Shared style constants ─────────────────────────────────────────────────
const IC = "border border-[--color-border] rounded-lg px-3 py-2 text-sm text-[--color-text-primary] bg-[--color-page-bg] focus:outline-none focus:ring-2 focus:ring-[--color-accent] focus:border-transparent transition-shadow";
const LC = "text-[0.65rem] font-semibold text-[--color-text-secondary] uppercase tracking-widest";

// ── Category select ────────────────────────────────────────────────────────
function CategorySelect({ categories, value, onChange }) {
  const [open, setOpen] = useState(false);
  const sel = categories.find(c => c.id === value) || null;
  return (
    <div className="relative">
      <button type="button" onClick={()=>setOpen(v=>!v)}
        className={`flex items-center gap-2 w-full text-left ${IC} ${sel?"border-[--color-accent] bg-[--color-accent-bg]":"text-[--color-text-muted] hover:border-[--color-accent] hover:text-[--color-text-secondary]"}`}>
        {sel
          ? <><span className="w-3 h-3 rounded-full shrink-0" style={{backgroundColor:sel.color}}/><span className="flex-1 font-medium" style={{color:sel.color}}>{sel.name}</span></>
          : <span className="flex-1">No category</span>
        }
        <span className="text-[--color-text-muted] text-[0.6rem] shrink-0">▾</span>
      </button>
      {open&&(
        <>
          <div className="fixed inset-0 z-40" onClick={()=>setOpen(false)}/>
          <div className="absolute top-full left-0 right-0 mt-1 bg-[#faf7f2] border border-[--color-border] rounded-xl shadow-xl z-50 py-1 overflow-hidden min-w-full">
            <button type="button" onClick={()=>{onChange("");setOpen(false);}}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-[--color-surface-alt] transition-colors ${!value?"bg-[--color-surface-alt] font-semibold text-[--color-text-primary]":"text-[--color-text-muted]"}`}>
              <span className="w-3 h-3 rounded-full border border-[--color-border] shrink-0"/>
              No category
            </button>
            {categories.map(c=>(
              <button key={c.id} type="button" onClick={()=>{onChange(c.id);setOpen(false);}}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-[--color-text-primary] hover:bg-[--color-surface-alt] transition-colors ${value===c.id?"bg-[--color-surface-alt] font-semibold":""}`}>
                <span className="w-3 h-3 rounded-full shrink-0" style={{backgroundColor:c.color}}/>
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Time button ────────────────────────────────────────────────────────────
function TimeBtn({ time, onChange, placeholder="Set time" }) {
  const ref = useRef(null);
  const open = () => { try { ref.current.showPicker(); } catch { ref.current.click(); } };
  return (
    <div className="relative">
      <button type="button" onClick={open}
        className={`flex items-center gap-2 whitespace-nowrap ${IC} ${time?"border-[--color-accent] bg-[--color-accent-bg] text-[--color-accent] font-medium":"text-[--color-text-muted] hover:border-[--color-accent] hover:text-[--color-text-secondary]"}`}>
        <span>🕐</span>
        <span>{time ? formatTime(time) : placeholder}</span>
        {time&&<span role="button" onClick={e=>{e.stopPropagation();onChange("");}} className="text-[--color-text-muted] hover:text-[--color-danger] transition-colors leading-none ml-0.5">×</span>}
      </button>
      <input ref={ref} type="time" value={time} onChange={e=>onChange(e.target.value)}
        className="sr-only" tabIndex={-1} aria-hidden="true"/>
    </div>
  );
}

// ── Mini calendar ──────────────────────────────────────────────────────────
function MiniCalendar({ selectedDate, todayKey, onSelect }) {
  const init = selectedDate
    ? (()=>{const[y,m]=selectedDate.split("-").map(Number);return{m:m-1,y};})()
    : { m:new Date().getMonth(), y:new Date().getFullYear() };
  const [month,setMonth] = useState(init.m);
  const [year,setYear]   = useState(init.y);
  const firstDay = new Date(year,month,1).getDay();
  const dim      = new Date(year,month+1,0).getDate();
  const cells    = [...Array(firstDay).fill(null),...Array.from({length:dim},(_,i)=>i+1)];
  while(cells.length%7!==0) cells.push(null);
  const prev=()=>{if(month===0){setMonth(11);setYear(y=>y-1);}else setMonth(m=>m-1);};
  const next=()=>{if(month===11){setMonth(0);setYear(y=>y+1);}else setMonth(m=>m+1);};
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button onClick={prev} className="w-7 h-7 flex items-center justify-center rounded-lg text-[--color-text-secondary] hover:bg-[--color-surface-alt] transition-colors text-lg">‹</button>
        <span className="text-xs font-semibold text-[--color-text-primary]">{MONTH_NAMES[month]} {year}</span>
        <button onClick={next} className="w-7 h-7 flex items-center justify-center rounded-lg text-[--color-text-secondary] hover:bg-[--color-surface-alt] transition-colors text-lg">›</button>
      </div>
      <div className="grid grid-cols-7 mb-1">
        {DAY_NAMES.map(d=><div key={d} className="text-center text-[0.55rem] font-semibold text-[--color-text-muted] uppercase py-0.5">{d[0]}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((day,i)=>{
          if(!day) return <div key={i}/>;
          const key=`${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
          const isSel=key===selectedDate, isToday=key===todayKey;
          return(
            <button key={i} onClick={()=>onSelect(key)}
              className={`mx-auto w-7 h-7 flex items-center justify-center rounded-full text-xs transition-colors
                ${isSel?"bg-[--color-text-primary] text-[--color-surface] font-semibold"
                :isToday?"border-2 border-[--color-accent] text-[--color-accent] font-bold hover:bg-[--color-accent-bg]"
                :"text-[--color-text-primary] hover:bg-[--color-surface-alt]"}`}>{day}</button>
          );
        })}
      </div>
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────
export default function Home() {
  const [todos,      setTodos]      = useState([]);
  const [events,     setEvents]     = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);

  // Add form
  const [addMode,       setAddMode]      = useState("task");
  const [input,         setInput]        = useState("");
  const [description,   setDescription] = useState("");
  const [priority,      setPriority]    = useState("");
  const [selectedDate,  setSelectedDate]= useState("");
  const [showAddPicker, setShowAddPicker]= useState(false);
  const [showAddDesc,   setShowAddDesc] = useState(false);
  // Event add
  const [evTitle,      setEvTitle]      = useState("");
  const [evDesc,       setEvDesc]       = useState("");
  const [evStart,      setEvStart]      = useState("");
  const [evEnd,        setEvEnd]        = useState("");
  const [evStartTime,  setEvStartTime]  = useState("");
  const [evEndTime,    setEvEndTime]    = useState("");
  const [evCategoryId, setEvCategoryId] = useState("");
  const [showEvStartPicker, setShowEvStartPicker] = useState(false);
  const [showEvEndPicker,   setShowEvEndPicker]   = useState(false);

  // Edit task
  const [editIndex,      setEditIndex]     = useState(null);
  const [editText,       setEditText]      = useState("");
  const [editDesc,       setEditDesc]      = useState("");
  const [editPriority,   setEditPriority]  = useState("");
  const [editDate,       setEditDate]      = useState("");
  const [showEditPicker, setShowEditPicker]= useState(false);

  // Edit event
  const [editEvId,         setEditEvId]         = useState(null);
  const [editEvTitle,      setEditEvTitle]      = useState("");
  const [editEvDesc,       setEditEvDesc]       = useState("");
  const [editEvStart,      setEditEvStart]      = useState("");
  const [editEvEnd,        setEditEvEnd]        = useState("");
  const [editEvCategoryId,  setEditEvCategoryId]  = useState("");
  const [editEvStartTime,   setEditEvStartTime]   = useState("");
  const [editEvEndTime,     setEditEvEndTime]     = useState("");
  const [showEditEvStartPicker, setShowEditEvStartPicker] = useState(false);
  const [showEditEvEndPicker,   setShowEditEvEndPicker]   = useState(false);

  // Category settings
  const [showCatSettings,  setShowCatSettings]  = useState(false);
  const [draftCategories,  setDraftCategories]  = useState([]);

  // Calendar
  const [view,       setView]       = useState("week");
  const [viewDate,   setViewDate]   = useState(()=>new Date());
  const [showTasks,  setShowTasks]  = useState(true);
  const [showEvents, setShowEvents] = useState(true);

  // Recap
  const [showRecap, setShowRecap] = useState(false);
  const [recapKey,  setRecapKey]  = useState(()=>toDateKey(new Date()));

  const dragIndex    = useRef(null);
  const dragEventRef = useRef(null); // { id, fromDate }
  const [pendingEventMove, setPendingEventMove] = useState(null); // { ev, toDate }
  const now          = new Date();
  const todayKey  = toDateKey(now);

  // ── Persistence ──
  useEffect(()=>{
    try {
      const raw = localStorage.getItem("todos-calendar");
      if(raw){
        const parsed = JSON.parse(raw);
        const savedTodos      = Array.isArray(parsed) ? parsed : (parsed.todos  || []);
        const savedEvents     = Array.isArray(parsed) ? []     : (parsed.events || []);
        const savedCategories = Array.isArray(parsed) ? null   : (parsed.categories || null);
        const cutoff = shiftDateKey(todayKey,-30);
        setTodos(savedTodos.filter(t=>!t.done||!t.completedAt||t.completedAt>=cutoff));
        setEvents(savedEvents);
        if(savedCategories) setCategories(savedCategories);
      }
    } catch(_){}
  },[]);

  useEffect(()=>{
    localStorage.setItem("todos-calendar", JSON.stringify({todos,events,categories}));
  },[todos,events,categories]);

  // ── Navigation ──
  function navigate(dir){
    const d=new Date(viewDate);
    if(view==="day") d.setDate(d.getDate()+dir);
    else if(view==="week") d.setDate(d.getDate()+dir*7);
    else d.setMonth(d.getMonth()+dir);
    setViewDate(d);
  }

  // ── Week ──
  const weekStart = new Date(viewDate.getFullYear(),viewDate.getMonth(),viewDate.getDate());
  weekStart.setDate(weekStart.getDate()-weekStart.getDay());
  const weekDays = Array.from({length:7},(_,i)=>{const d=new Date(weekStart);d.setDate(weekStart.getDate()+i);return d;});

  // ── Month ──
  const mvYear=viewDate.getFullYear(), mvMonth=viewDate.getMonth();
  const monthCells=[...Array(new Date(mvYear,mvMonth,1).getDay()).fill(null),...Array.from({length:new Date(mvYear,mvMonth+1,0).getDate()},(_,i)=>i+1)];
  while(monthCells.length%7!==0) monthCells.push(null);

  const isViewingToday =
    view==="day"  ? toDateKey(viewDate)===todayKey :
    view==="week" ? weekDays.some(d=>toDateKey(d)===todayKey) :
    viewDate.getFullYear()===now.getFullYear()&&viewDate.getMonth()===now.getMonth();

  const headerLabel =
    view==="day"  ? viewDate.toLocaleDateString("default",{weekday:"long",month:"long",day:"numeric",year:"numeric"}) :
    view==="week" ? `${weekDays[0].toLocaleDateString("default",{month:"short",day:"numeric"})} – ${weekDays[6].toLocaleDateString("default",{month:"short",day:"numeric",year:"numeric"})}` :
    viewDate.toLocaleDateString("default",{month:"long",year:"numeric"});

  // ── Derived task lists ──
  const withIndex   = todos.map((t,i)=>({...t,index:i}));
  const unscheduled = sortByPriority(withIndex.filter(t=>!t.date&&!t.done));
  const carryForward= sortByPriority(withIndex.filter(t=>t.date&&t.date<todayKey&&!t.done));
  function todosForKey(key){
    if (!showTasks) return [];
    return sortByPriority(withIndex.filter(t=>t.date===key&&!t.done&&t.date>=todayKey));
  }
  // ── Derived event lists ──
  function eventsForDay(key)  { return showEvents ? events.filter(e=>isEventOnDay(e,key)) : []; }
  function eventsForWeek()    { return showEvents ? events.filter(e=>getEventColumns(e,weekDays)!==null) : []; }
  const overlappingPairs = getOverlappingEvents(events);

  // ── Recap stats ──
  const scheduledOnRecap   = todos.filter(t=>t.date===recapKey);
  const completedScheduled = scheduledOnRecap.filter(t=>t.done);
  const completedOnRecap   = sortByPriority(withIndex.filter(t=>t.done&&t.completedAt===recapKey));
  const scoreData = getScoreMessage(completedScheduled.length, scheduledOnRecap.length);
  const scoreBarColor = !scoreData?"bg-[--color-border]":scoreData.color==="green"?"bg-green-500":scoreData.color==="amber"?"bg-amber-500":"bg-red-400";

  // ── Task mutations ──
  function addTodo(){
    const trimmed=input.trim(); if(!trimmed) return;
    setTodos([...todos,{text:trimmed,description:description.trim(),date:selectedDate,priority,done:false,completedAt:""}]);
    setInput("");setDescription("");setSelectedDate("");setPriority("");setShowAddDesc(false);
  }
  function deleteTodo(idx)  { setTodos(todos.filter((_,i)=>i!==idx)); }
  function markDone(idx)    {
    setTodos(todos.map((t,i)=>{
      if(i!==idx) return t;
      const nd=!t.done; return{...t,done:nd,completedAt:nd?todayKey:""};
    }));
  }
  function openEdit(todo){
    setEditIndex(todo.index);setEditText(todo.text);setEditDesc(todo.description||"");
    setEditPriority(todo.priority||"");setEditDate(todo.date||"");setShowEditPicker(false);
  }
  function saveEdit(){
    if(!editText.trim()) return;
    setTodos(todos.map((t,i)=>i===editIndex?{...t,text:editText.trim(),description:editDesc.trim(),priority:editPriority,date:editDate}:t));
    setEditIndex(null);
  }
  function closeEdit(){ setEditIndex(null);setShowEditPicker(false); }

  // ── Event mutations ──
  function addEvent(){
    const title=evTitle.trim(); if(!title||!evStart) return;
    const end = evEnd && evEnd>=evStart ? evEnd : evStart;
    setEvents([...events,{id:Date.now(),title,description:evDesc.trim(),startDate:evStart,endDate:end,startTime:evStartTime,endTime:evEndTime,categoryId:evCategoryId||null}]);
    setEvTitle("");setEvDesc("");setEvStart("");setEvEnd("");setEvStartTime("");setEvEndTime("");setEvCategoryId("");
  }
  function deleteEvent(id)  { setEvents(events.filter(e=>e.id!==id)); }
  function openEditEvent(ev){
    setEditEvId(ev.id);setEditEvTitle(ev.title);setEditEvDesc(ev.description||"");
    setEditEvStart(ev.startDate);setEditEvEnd(ev.endDate);setEditEvCategoryId(ev.categoryId||"");
    setEditEvStartTime(ev.startTime||"");setEditEvEndTime(ev.endTime||"");
    setShowEditEvStartPicker(false);setShowEditEvEndPicker(false);
  }
  function saveEditEvent(){
    if(!editEvTitle.trim()||!editEvStart) return;
    const end = editEvEnd && editEvEnd>=editEvStart ? editEvEnd : editEvStart;
    setEvents(events.map(e=>e.id===editEvId?{...e,title:editEvTitle.trim(),description:editEvDesc.trim(),startDate:editEvStart,endDate:end,startTime:editEvStartTime,endTime:editEvEndTime,categoryId:editEvCategoryId||null}:e));
    setEditEvId(null);
  }
  function closeEditEvent(){ setEditEvId(null);setShowEditEvStartPicker(false);setShowEditEvEndPicker(false); }

  // ── Category helpers ──
  function getCat(id){ return categories.find(c=>c.id===id)||null; }
  function openCatSettings(){ setDraftCategories(categories.map(c=>({...c}))); setShowCatSettings(true); }
  function saveCatSettings(){
    const valid = draftCategories.filter(c=>c.name.trim());
    setCategories(valid);
    // clear categoryId refs on events whose category was deleted
    const validIds = new Set(valid.map(c=>c.id));
    setEvents(events.map(e=>validIds.has(e.categoryId)?e:{...e,categoryId:null}));
    setShowCatSettings(false);
  }

  // ── Drag & drop ──
  function handleDragStart(idx){ dragIndex.current=idx; dragEventRef.current=null; }
  function handleEventDragStart(id, fromDate){ dragEventRef.current={id,fromDate}; dragIndex.current=null; }
  function handleDropOnDate(key){
    if(dragEventRef.current!==null){
      const {id,fromDate}=dragEventRef.current; dragEventRef.current=null;
      if(fromDate===key) return;
      const ev=events.find(e=>e.id===id); if(!ev) return;
      setPendingEventMove({ev,toDate:key});
      return;
    }
    if(dragIndex.current===null) return;
    setTodos(todos.map((t,i)=>i===dragIndex.current?{...t,date:key}:t));
    dragIndex.current=null;
  }
  function confirmEventMove(){
    const {ev,toDate}=pendingEventMove;
    const delta=daysBetween(ev.startDate,toDate);
    setEvents(events.map(e=>e.id===ev.id?{...e,startDate:shiftDateKey(e.startDate,delta),endDate:shiftDateKey(e.endDate,delta)}:e));
    setPendingEventMove(null);
  }
  function handleDropOnUnscheduled(){
    dragEventRef.current=null;
    if(dragIndex.current===null) return;
    setTodos(todos.map((t,i)=>i===dragIndex.current?{...t,date:""}:t));
    dragIndex.current=null;
  }

  // ── Shared styles ──
  const VB  = (v)=>`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${view===v?"bg-[--color-text-primary] text-[--color-surface]":"text-[--color-text-secondary] hover:bg-[--color-surface-alt]"}`;
  const PS  = (p)=>({color:p==="high"?"#b91c1c":p==="medium"?"#b45309":p==="low"?"#15803d":undefined,fontWeight:p?"600":undefined});
  function chipProps(todo){ return{todo,onDragStart:()=>handleDragStart(todo.index),onDelete:()=>deleteTodo(todo.index),onEdit:()=>openEdit(todo),onToggleDone:()=>markDone(todo.index)}; }

  function DateBtn({date,onClick,onClear,placeholder="Set date"}){
    return(
      <button onClick={onClick} className={`flex items-center gap-2 whitespace-nowrap ${IC} ${date?"border-[--color-accent] bg-[--color-accent-bg] text-[--color-accent] font-medium":"text-[--color-text-muted] hover:border-[--color-accent] hover:text-[--color-text-secondary]"}`}>
        <span>📅</span><span>{date?formatDisplay(date):placeholder}</span>
        {date&&<span role="button" onClick={e=>{e.stopPropagation();onClear();}} className="text-[--color-text-muted] hover:text-[--color-danger] transition-colors leading-none ml-0.5">×</span>}
      </button>
    );
  }

  function DayHeader({date,isToday}){
    return(
      <div className={`px-2 py-3 text-center border-b shrink-0 ${isToday?"bg-[--color-accent-bg] border-[--color-accent]":"bg-[--color-surface-alt] border-[--color-border]"}`}>
        <div className={`text-[0.6rem] font-bold uppercase tracking-widest ${isToday?"text-[--color-accent]":"text-[--color-text-secondary]"}`}>{DAY_NAMES[date.getDay()]}</div>
        <div className={`text-2xl font-black leading-tight mt-0.5 ${isToday?"text-[--color-accent]":"text-[--color-text-primary]"}`}>{date.getDate()}</div>
        <div className={`text-[0.6rem] mt-0.5 ${isToday?"text-[--color-text-secondary]":"text-[--color-text-muted]"}`}>{date.toLocaleDateString("default",{month:"short"})}</div>
      </div>
    );
  }

  // ── Inline date picker block ──
  function PickerBlock({date,todayKey,onSelect,show,setShow,onClear,placeholder}){
    return(
      <div className="flex flex-col gap-1.5">
        <DateBtn date={date} onClick={()=>setShow(v=>!v)} onClear={onClear} placeholder={placeholder}/>
        {show&&<div className="border border-[--color-border] rounded-xl p-3 bg-[#f0ebe0]">
          <MiniCalendar selectedDate={date} todayKey={todayKey} onSelect={k=>{onSelect(k);setShow(false);}}/>
        </div>}
      </div>
    );
  }

  return (
    <main className="max-w-7xl mx-auto mt-10 px-6 pb-12">
      <h1 className="text-2xl font-semibold tracking-tight text-[--color-text-primary] mb-6">Todo Calendar</h1>

      {/* ── Add bar ── */}
      <div className="bg-[--color-surface] rounded-xl border border-[--color-border] p-4 mb-6 shadow-sm">
        {/* Mode toggle */}
        <div className="flex gap-1 mb-4 bg-[--color-page-bg] p-1 rounded-lg w-fit border border-[--color-border]">
          {["task","event"].map(m=>(
            <button key={m} onClick={()=>setAddMode(m)}
              className={`px-5 py-1.5 rounded-md text-xs font-semibold transition-colors capitalize
                ${addMode===m?"bg-[--color-surface] shadow-sm text-[--color-text-primary] border border-[--color-border]":"text-[--color-text-muted] hover:text-[--color-text-secondary]"}`}>
              {m==="task"?"📋 Task":"📅 Event"}
            </button>
          ))}
        </div>

        {addMode==="task" && (
          <>
            <div className="flex gap-3 items-end flex-wrap">
              <div className="flex-1 min-w-52 flex flex-col gap-1.5">
                <label className={LC}>Task</label>
                <input type="text" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addTodo()}
                  placeholder="What needs to be done?" className={`${IC} placeholder:text-[--color-text-muted]`}/>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={LC}>Priority</label>
                <select value={priority} onChange={e=>setPriority(e.target.value)} className={`${IC} pr-8 cursor-pointer`} style={PS(priority)}>
                  <option value="">No priority</option>
                  <option value="high">🔴 High</option>
                  <option value="medium">🟡 Medium</option>
                  <option value="low">🟢 Low</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={LC}>Date</label>
                <DateBtn date={selectedDate} onClick={()=>setShowAddPicker(true)} onClear={()=>setSelectedDate("")}/>
              </div>
              <button onClick={addTodo} className="bg-[--color-text-primary] text-[--color-surface] px-6 py-2 rounded-lg text-sm font-semibold hover:opacity-80 active:opacity-60 transition-opacity self-end">Add Task</button>
            </div>
            <div className="mt-2">
              {!showAddDesc
                ?<button onClick={()=>setShowAddDesc(true)} className="text-xs text-[--color-text-muted] hover:text-[--color-accent] transition-colors">＋ Add description</button>
                :<textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Add a description…" rows={2} autoFocus className={`w-full mt-1 resize-none ${IC} text-xs placeholder:text-[--color-text-muted]`}/>
              }
            </div>
          </>
        )}

        {addMode==="event" && (
          <div className="flex gap-3 items-end flex-wrap">
            <div className="flex-1 min-w-52 flex flex-col gap-1.5">
              <label className={LC}>Event title</label>
              <input type="text" value={evTitle} onChange={e=>setEvTitle(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addEvent()}
                placeholder="e.g. Team conference, Client trip…" className={`${IC} placeholder:text-[--color-text-muted]`}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Category</label>
              <CategorySelect categories={categories} value={evCategoryId} onChange={setEvCategoryId}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Start date</label>
              <DateBtn date={evStart} onClick={()=>{setShowEvStartPicker(v=>!v);setShowEvEndPicker(false);}} onClear={()=>setEvStart("")} placeholder="Start"/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>End date</label>
              <DateBtn date={evEnd} onClick={()=>{setShowEvEndPicker(v=>!v);setShowEvStartPicker(false);}} onClear={()=>setEvEnd("")} placeholder="End (optional)"/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Start time</label>
              <TimeBtn time={evStartTime} onChange={setEvStartTime} placeholder="Start time"/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>End time</label>
              <TimeBtn time={evEndTime} onChange={setEvEndTime} placeholder="End time"/>
            </div>
            <button onClick={addEvent} className="bg-[--color-text-primary] text-[--color-surface] px-6 py-2 rounded-lg text-sm font-semibold hover:opacity-80 active:opacity-60 transition-opacity self-end">Add Event</button>
          </div>
        )}
      </div>

      {/* Date picker modals for event add */}
      {showEvStartPicker&&(
        <><div className="fixed inset-0 z-20 bg-black/50" onClick={()=>setShowEvStartPicker(false)}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-5 w-72">
          <MiniCalendar selectedDate={evStart} todayKey={todayKey} onSelect={k=>{setEvStart(k);if(!evEnd||evEnd<k)setEvEnd(k);setShowEvStartPicker(false);}}/>
          <div className="mt-3 pt-3 border-t border-[--color-border] flex gap-2">
            <input type="text" value={evStart} onChange={e=>setEvStart(e.target.value)} placeholder="YYYY-MM-DD" className="flex-1 border border-[--color-border] rounded-lg px-3 py-1.5 text-xs text-[--color-text-primary] placeholder:text-[--color-text-muted] bg-[#f0ebe0] focus:outline-none focus:ring-2 focus:ring-[--color-accent]"/>
            <button onClick={()=>setShowEvStartPicker(false)} className="bg-[#1a1610] text-[#faf7f2] px-3 py-1.5 rounded-lg text-xs font-semibold hover:opacity-80">Done</button>
          </div>
        </div></>
      )}
      {showEvEndPicker&&(
        <><div className="fixed inset-0 z-20 bg-black/50" onClick={()=>setShowEvEndPicker(false)}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-5 w-72">
          <MiniCalendar selectedDate={evEnd||evStart} todayKey={todayKey} onSelect={k=>{setEvEnd(k);setShowEvEndPicker(false);}}/>
          <div className="mt-3 pt-3 border-t border-[--color-border] flex gap-2">
            <input type="text" value={evEnd} onChange={e=>setEvEnd(e.target.value)} placeholder="YYYY-MM-DD" className="flex-1 border border-[--color-border] rounded-lg px-3 py-1.5 text-xs text-[--color-text-primary] placeholder:text-[--color-text-muted] bg-[#f0ebe0] focus:outline-none focus:ring-2 focus:ring-[--color-accent]"/>
            <button onClick={()=>setShowEvEndPicker(false)} className="bg-[#1a1610] text-[#faf7f2] px-3 py-1.5 rounded-lg text-xs font-semibold hover:opacity-80">Done</button>
          </div>
        </div></>
      )}

      {/* ── Body ── */}
      <div className="flex gap-5 items-start">
        {/* Sidebar */}
        <div className="w-52 shrink-0 flex flex-col gap-4">
          <div className="bg-[--color-surface] border border-dashed border-[--color-border-dashed] rounded-xl p-3 min-h-[8rem] shadow-sm"
            onDragOver={e=>e.preventDefault()} onDrop={handleDropOnUnscheduled}>
            <p className={`${LC} mb-3`}>Unscheduled</p>
            {unscheduled.length===0&&<p className="text-xs text-[--color-text-muted] italic">Drop tasks here</p>}
            <div className="space-y-1.5">{unscheduled.map(t=><TaskChip key={t.index} {...chipProps(t)}/>)}</div>
          </div>
          {carryForward.length>0&&(
            <div className="bg-[--color-surface] border border-amber-200 rounded-xl p-3 shadow-sm"
              onDragOver={e=>e.preventDefault()}
              onDrop={()=>{if(dragIndex.current===null)return;setTodos(todos.map((t,i)=>i===dragIndex.current?{...t,date:""}:t));dragIndex.current=null;}}>
              <div className="flex items-center gap-2 mb-1">
                <p className="text-[0.65rem] font-semibold text-amber-700 uppercase tracking-widest">Carry Forward</p>
                <span className="bg-amber-100 text-amber-700 text-[0.6rem] font-bold px-1.5 py-0.5 rounded-full border border-amber-200">{carryForward.length}</span>
              </div>
              <p className="text-[0.6rem] text-amber-600 mb-2">Drag to reschedule</p>
              <div className="space-y-1.5">{carryForward.map(t=><TaskChip key={t.index} {...chipProps(t)} showDate/>)}</div>
            </div>
          )}
        </div>

        {/* Calendar */}
        <div className="flex-1 bg-[--color-surface] rounded-2xl border border-[--color-border] p-4 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <button onClick={()=>navigate(-1)} className="w-8 h-8 flex items-center justify-center rounded-lg text-[--color-text-secondary] hover:bg-[--color-surface-alt] transition-colors text-xl">‹</button>
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-[--color-text-primary]">{headerLabel}</span>
              {!isViewingToday&&<button onClick={()=>setViewDate(new Date())} className="text-xs font-semibold text-[--color-text-secondary] border border-[--color-border] rounded-full px-2.5 py-0.5 hover:bg-[--color-surface-alt] transition-colors">Today</button>}
            </div>
            <button onClick={()=>navigate(1)} className="w-8 h-8 flex items-center justify-center rounded-lg text-[--color-text-secondary] hover:bg-[--color-surface-alt] transition-colors text-xl">›</button>
          </div>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              {/* Tasks toggle */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-xs font-semibold text-[--color-text-secondary]">Tasks</span>
                <button role="switch" aria-checked={showTasks} onClick={()=>setShowTasks(v=>!v)}
                  className={`relative w-8 h-4 rounded-full transition-colors ${showTasks?"bg-amber-500":"bg-[--color-border]"}`}>
                  <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${showTasks?"translate-x-4":"translate-x-0.5"}`}/>
                </button>
              </label>
              {/* Events toggle */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-xs font-semibold text-[--color-text-secondary]">Events</span>
                <button role="switch" aria-checked={showEvents} onClick={()=>setShowEvents(v=>!v)}
                  className={`relative w-8 h-4 rounded-full transition-colors ${showEvents?"bg-violet-500":"bg-[--color-border]"}`}>
                  <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${showEvents?"translate-x-4":"translate-x-0.5"}`}/>
                </button>
              </label>
              <button onClick={openCatSettings} title="Manage categories"
                className="text-xs text-[--color-text-muted] hover:text-[--color-text-secondary] border border-[--color-border] rounded-lg px-2 py-1 hover:bg-[--color-surface-alt] transition-colors">
                ⚙ Categories
              </button>
            </div>
            <div className="flex gap-1">
              {["day","week","month"].map(v=><button key={v} onClick={()=>setView(v)} className={VB(v)}>{v.charAt(0).toUpperCase()+v.slice(1)}</button>)}
            </div>
          </div>

          {/* Overlap warning */}
          {showEvents && overlappingPairs.length>0&&(
            <div className="mb-4 flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <span className="shrink-0 font-bold mt-0.5">⚠</span>
              <div>
                <span className="font-semibold">Overlapping events: </span>
                {overlappingPairs.map(([a,b],i)=>(
                  <span key={i}>{i>0?" · ":""}<span className="font-medium">"{a.title}"</span> &amp; <span className="font-medium">"{b.title}"</span></span>
                ))}
              </div>
            </div>
          )}

          {/* ── Week view ── */}
          {view==="week"&&(
            <div className="grid grid-cols-7 gap-2">
              {weekDays.map((date,i)=>{
                const key=toDateKey(date), isToday=key===todayKey;
                const dayEvs=eventsForDay(key);
                return(
                  <div key={i} className={`flex flex-col rounded-xl overflow-hidden min-h-[24rem] ${isToday?"border-2 border-[--color-accent]":"border border-[--color-border]"}`}
                    onDragOver={e=>e.preventDefault()} onDrop={()=>handleDropOnDate(key)}>
                    <DayHeader date={date} isToday={isToday}/>
                    <div className="flex-1 p-1.5 space-y-1.5">
                      {dayEvs.map(ev=>{
                        const cat=getCat(ev.categoryId); const accent=cat?cat.color:"#7c3aed";
                        const timeLabel = ev.startTime ? `${formatTime(ev.startTime)}${ev.endTime?` – ${formatTime(ev.endTime)}`:""}` : "";
                        return(
                        <div key={ev.id} draggable
                          onDragStart={e=>{e.stopPropagation();handleEventDragStart(ev.id,key);}}
                          className="flex items-start gap-1 px-1.5 py-1 rounded-lg text-[0.65rem] font-medium group transition-colors cursor-grab active:cursor-grabbing"
                          style={{backgroundColor:`${accent}15`,border:`1px solid ${accent}40`,borderLeftColor:accent,borderLeftWidth:"3px"}}>
                          <div className="flex-1 min-w-0">
                            <div className="truncate" style={{color:accent}}>{ev.title}</div>
                            {timeLabel&&<div className="text-[0.55rem] mt-0.5 opacity-70" style={{color:accent}}>{timeLabel}</div>}
                          </div>
                          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            <button onClick={e=>{e.stopPropagation();openEditEvent(ev);}} className="leading-none px-0.5 hover:opacity-70" style={{color:accent}}>✎</button>
                            <button onClick={e=>{e.stopPropagation();deleteEvent(ev.id);}} className="text-[--color-text-muted] hover:text-[--color-danger] leading-none px-0.5">×</button>
                          </div>
                        </div>
                        );
                      })}
                      {todosForKey(key).map(t=><TaskChip key={t.index} {...chipProps(t)}/>)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Month view ── */}
          {view==="month"&&(
            <>
              <div className="grid grid-cols-7 border-b border-[--color-border]">
                {DAY_NAMES.map(d=><div key={d} className="text-center text-[0.65rem] font-semibold text-[--color-text-secondary] uppercase tracking-wide py-2">{d}</div>)}
              </div>
              <div className="grid grid-cols-7 border-l border-t border-[--color-border]">
                {monthCells.map((day,i)=>{
                  const key=day?`${mvYear}-${String(mvMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`:null;
                  const isToday=key===todayKey;
                  const dayEvents=key?eventsForDay(key):[];
                  return(
                    <div key={i} className={`border-r border-b border-[--color-border] min-h-24 p-1.5 ${isToday?"bg-[--color-accent-bg]":"bg-[--color-surface]"}`}
                      onDragOver={e=>e.preventDefault()} onDrop={()=>key&&handleDropOnDate(key)}>
                      {day&&(
                        <>
                          <div className={`text-xs font-bold mb-1 w-6 h-6 flex items-center justify-center rounded-full leading-none ${isToday?"bg-[--color-accent] text-[--color-surface] ring-2 ring-offset-1 ring-[--color-accent]":"text-[--color-text-secondary]"}`}>{day}</div>
                          {/* Events first */}
                          <div className="space-y-0.5 mb-0.5">
                            {dayEvents.map(ev=>{
                              const cat=getCat(ev.categoryId); const accent=cat?cat.color:"#7c3aed";
                              return(
                              <div key={ev.id} draggable
                                onDragStart={e=>{e.stopPropagation();handleEventDragStart(ev.id,key);}}
                                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[0.6rem] font-medium truncate group cursor-grab active:cursor-grabbing"
                                style={{backgroundColor:`${accent}15`,border:`1px solid ${accent}40`,borderLeftColor:accent,borderLeftWidth:"3px"}}>
                                <span className="truncate flex-1" style={{color:accent}}>{ev.title}</span>
                                <div className="flex gap-0.5 opacity-0 group-hover:opacity-100">
                                  <button onClick={e=>{e.stopPropagation();openEditEvent(ev);}} className="hover:opacity-70" style={{color:accent}}>✎</button>
                                  <button onClick={e=>{e.stopPropagation();deleteEvent(ev.id);}} className="text-[--color-text-muted] hover:text-[--color-danger]">×</button>
                                </div>
                              </div>
                              );
                            })}
                          </div>
                          {/* Tasks */}
                          <div className="space-y-0.5">
                            {todosForKey(key).map(t=><TaskChip key={t.index} {...chipProps(t)}/>)}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ── Day view ── */}
          {view==="day"&&(()=>{
            const key=toDateKey(viewDate), isToday=key===todayKey;
            const dayEvs=eventsForDay(key), dayTasks=todosForKey(key);
            return(
              <div className={`rounded-xl border overflow-hidden ${isToday?"border-2 border-[--color-accent]":"border border-[--color-border]"}`}
                onDragOver={e=>e.preventDefault()} onDrop={()=>handleDropOnDate(key)}>
                <div className={`px-5 py-4 border-b ${isToday?"bg-[--color-accent-bg] border-[--color-accent]":"bg-[--color-surface-alt] border-[--color-border]"}`}>
                  <div className={`text-xs font-bold uppercase tracking-widest mb-0.5 ${isToday?"text-[--color-accent]":"text-[--color-text-secondary]"}`}>{viewDate.toLocaleDateString("default",{weekday:"long"})}</div>
                  <div className={`text-3xl font-black ${isToday?"text-[--color-accent]":"text-[--color-text-primary]"}`}>{viewDate.toLocaleDateString("default",{month:"long",day:"numeric",year:"numeric"})}</div>
                </div>
                <div className="p-4 space-y-4">
                  {dayEvs.length>0&&(
                    <div>
                      <p className={`${LC} mb-2`}>Events</p>
                      <div className="space-y-2">
                        {dayEvs.map(ev=><EventChip key={ev.id} event={ev} showRange cat={getCat(ev.categoryId)} onDelete={()=>deleteEvent(ev.id)} onEdit={()=>openEditEvent(ev)} onDragStart={e=>{e.stopPropagation();handleEventDragStart(ev.id,key);}}/>)}
                      </div>
                    </div>
                  )}
                  <div>
                    {(dayEvs.length>0)&&<p className={`${LC} mb-2`}>Tasks</p>}
                    {dayTasks.length===0
                      ?<p className="text-sm text-[--color-text-muted] italic">No tasks for this day.</p>
                      :dayTasks.map(t=><TaskChip key={t.index} size="lg" {...chipProps(t)}/>)
                    }
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ── Recap ── */}
      <div className="mt-6 bg-[--color-surface] rounded-2xl border border-[--color-border] shadow-sm overflow-hidden">
        <button onClick={()=>setShowRecap(v=>!v)} className="w-full flex items-center justify-between px-5 py-4 hover:bg-[--color-surface-alt] transition-colors">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold text-[--color-text-primary]">Daily Recap</span>
            {completedOnRecap.length>0&&<span className="bg-green-100 text-green-800 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-green-200">{completedOnRecap.length} completed</span>}
          </div>
          <span className={`text-[--color-text-secondary] text-lg transition-transform duration-200 ${showRecap?"rotate-180":""}`}>⌄</span>
        </button>
        {showRecap&&(
          <div className="border-t border-[--color-border]">
            <div className="flex items-center justify-between px-5 py-3 border-b border-[--color-border] bg-[--color-page-bg]">
              <button onClick={()=>setRecapKey(shiftDateKey(recapKey,-1))} className="w-8 h-8 flex items-center justify-center rounded-lg text-[--color-text-secondary] hover:bg-[--color-surface-alt] transition-colors text-xl">‹</button>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-[--color-text-primary]">{formatLong(recapKey)}</span>
                {recapKey!==todayKey&&<button onClick={()=>setRecapKey(todayKey)} className="text-xs font-semibold text-[--color-text-secondary] border border-[--color-border] rounded-full px-2.5 py-0.5 hover:bg-[--color-surface-alt] transition-colors">Today</button>}
              </div>
              <button onClick={()=>setRecapKey(shiftDateKey(recapKey,1))} className="w-8 h-8 flex items-center justify-center rounded-lg text-[--color-text-secondary] hover:bg-[--color-surface-alt] transition-colors text-xl">›</button>
            </div>
            <div className="px-5 py-5">
              {scheduledOnRecap.length>0&&(
                <div className="bg-[--color-page-bg] rounded-xl border border-[--color-border] p-4 mb-6">
                  <div className="flex items-start justify-between gap-6 mb-4">
                    <div>
                      <div className={`${LC} mb-1`}>Tasks Completed</div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-4xl font-black text-[--color-text-primary] leading-none">{completedScheduled.length}</span>
                        <span className="text-xl font-semibold text-[--color-text-muted] leading-none mb-0.5">/ {scheduledOnRecap.length}</span>
                      </div>
                    </div>
                    {scoreData&&(
                      <div className="text-right">
                        <div className={`${LC} mb-1`}>Score</div>
                        <div className={`text-4xl font-black leading-none ${scoreData.color==="green"?"text-green-600":scoreData.color==="amber"?"text-amber-600":"text-red-500"}`}>{scoreData.pct}%</div>
                        <div className={`text-xs font-semibold mt-0.5 ${scoreData.color==="green"?"text-green-600":scoreData.color==="amber"?"text-amber-600":"text-red-500"}`}>{scoreData.label}</div>
                      </div>
                    )}
                  </div>
                  <div className="w-full bg-[--color-border] rounded-full h-2.5 mb-3 overflow-hidden">
                    <div className={`h-2.5 rounded-full transition-all duration-500 ${scoreBarColor}`} style={{width:`${scheduledOnRecap.length>0?(completedScheduled.length/scheduledOnRecap.length)*100:0}%`}}/>
                  </div>
                  {scoreData&&<p className="text-sm text-[--color-text-primary] font-medium">{scoreData.message}</p>}
                </div>
              )}
              {scheduledOnRecap.length===0&&<p className="text-sm text-[--color-text-muted] italic mb-5">No tasks were scheduled for this day.</p>}
              {completedOnRecap.length===0
                ?<p className="text-sm text-[--color-text-muted] italic">No tasks were completed on this day.</p>
                :<>
                  <p className={`${LC} mb-3`}>Completed on this day</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {completedOnRecap.map(todo=>{
                      const cfg=todo.priority?PRIORITY_CONFIG[todo.priority]:null;
                      return(
                        <div key={todo.index} className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-green-50 border border-green-200">
                          <span className="text-green-500 font-bold text-sm mt-0.5 shrink-0">✓</span>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm text-[--color-text-primary] font-medium line-through truncate">{todo.text}</div>
                            {todo.description&&<div className="text-xs text-[--color-text-muted] truncate mt-0.5">{todo.description}</div>}
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              {cfg&&<span className={`text-[0.6rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full ${cfg.chip}`}>{cfg.label}</span>}
                              {todo.date&&<span className="text-[0.6rem] text-[--color-text-muted]">{formatDisplay(todo.date)}</span>}
                            </div>
                          </div>
                          <button onClick={()=>deleteTodo(todo.index)} className="text-[--color-text-muted] hover:text-[--color-danger] transition-colors text-sm leading-none shrink-0 opacity-0 hover:opacity-100">×</button>
                        </div>
                      );
                    })}
                  </div>
                </>
              }
            </div>
          </div>
        )}
      </div>

      {/* ── Add task date picker ── */}
      {showAddPicker&&(
        <><div className="fixed inset-0 bg-black/50 z-20 backdrop-blur-[2px]" onClick={()=>setShowAddPicker(false)}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-5 w-72">
          <MiniCalendar selectedDate={selectedDate} todayKey={todayKey} onSelect={k=>{setSelectedDate(k);setShowAddPicker(false);}}/>
          <div className="mt-4 pt-4 border-t border-[--color-border] flex gap-2">
            <input type="text" value={selectedDate} onChange={e=>setSelectedDate(e.target.value)} placeholder="YYYY-MM-DD" className="flex-1 border border-[--color-border] rounded-lg px-3 py-1.5 text-xs text-[--color-text-primary] placeholder:text-[--color-text-muted] bg-[#f0ebe0] focus:outline-none focus:ring-2 focus:ring-[--color-accent]"/>
            <button onClick={()=>setShowAddPicker(false)} className="bg-[#1a1610] text-[#faf7f2] px-3 py-1.5 rounded-lg text-xs font-semibold hover:opacity-80">Done</button>
          </div>
        </div></>
      )}

      {/* ── Edit task modal ── */}
      {editIndex!==null&&(
        <><div className="fixed inset-0 bg-black/50 z-20 backdrop-blur-[2px]" onClick={closeEdit}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-5 w-80 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-semibold text-[--color-text-primary]">Edit Task</h2>
            <button onClick={closeEdit} className="text-[--color-text-muted] hover:text-[--color-text-primary] text-xl leading-none">×</button>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Task name</label>
              <input type="text" value={editText} onChange={e=>setEditText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&saveEdit()} autoFocus className={`${IC} placeholder:text-[--color-text-muted]`}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Description</label>
              <textarea value={editDesc} onChange={e=>setEditDesc(e.target.value)} placeholder="Add a description…" rows={3} className={`resize-none ${IC} text-sm placeholder:text-[--color-text-muted]`}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Priority</label>
              <select value={editPriority} onChange={e=>setEditPriority(e.target.value)} className={`${IC} pr-8 cursor-pointer`} style={PS(editPriority)}>
                <option value="">No priority</option>
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Date</label>
              <PickerBlock date={editDate} todayKey={todayKey} onSelect={setEditDate} show={showEditPicker} setShow={setShowEditPicker} onClear={()=>setEditDate("")} placeholder="No date"/>
            </div>
          </div>
          <div className="flex gap-2 mt-5">
            <button onClick={saveEdit} className="flex-1 bg-[--color-text-primary] text-[--color-surface] py-2 rounded-lg text-sm font-semibold hover:opacity-80">Save</button>
            <button onClick={closeEdit} className="flex-1 border border-[--color-border] text-[--color-text-secondary] py-2 rounded-lg text-sm font-semibold hover:bg-[--color-surface-alt]">Cancel</button>
          </div>
        </div></>
      )}

      {/* ── Edit event modal ── */}
      {editEvId!==null&&(
        <><div className="fixed inset-0 bg-black/50 z-20 backdrop-blur-[2px]" onClick={closeEditEvent}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-5 w-80 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <span className="text-violet-500">◆</span>
              <h2 className="text-base font-semibold text-[--color-text-primary]">Edit Event</h2>
            </div>
            <button onClick={closeEditEvent} className="text-[--color-text-muted] hover:text-[--color-text-primary] text-xl leading-none">×</button>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Event title</label>
              <input type="text" value={editEvTitle} onChange={e=>setEditEvTitle(e.target.value)} onKeyDown={e=>e.key==="Enter"&&saveEditEvent()} autoFocus className={`${IC} placeholder:text-[--color-text-muted]`}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Description</label>
              <textarea value={editEvDesc} onChange={e=>setEditEvDesc(e.target.value)} placeholder="Add a description…" rows={2} className={`resize-none ${IC} text-sm placeholder:text-[--color-text-muted]`}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Category</label>
              <CategorySelect categories={categories} value={editEvCategoryId} onChange={setEditEvCategoryId}/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>Start date</label>
              <PickerBlock date={editEvStart} todayKey={todayKey} onSelect={k=>{setEditEvStart(k);if(!editEvEnd||editEvEnd<k)setEditEvEnd(k);}} show={showEditEvStartPicker} setShow={setShowEditEvStartPicker} onClear={()=>setEditEvStart("")} placeholder="Start date"/>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LC}>End date</label>
              <PickerBlock date={editEvEnd} todayKey={todayKey} onSelect={setEditEvEnd} show={showEditEvEndPicker} setShow={setShowEditEvEndPicker} onClear={()=>setEditEvEnd("")} placeholder="End date"/>
            </div>
            <div className="flex gap-3">
              <div className="flex-1 flex flex-col gap-1.5">
                <label className={LC}>Start time</label>
                <TimeBtn time={editEvStartTime} onChange={setEditEvStartTime} placeholder="Start time"/>
              </div>
              <div className="flex-1 flex flex-col gap-1.5">
                <label className={LC}>End time</label>
                <TimeBtn time={editEvEndTime} onChange={setEditEvEndTime} placeholder="End time"/>
              </div>
            </div>
          </div>
          <div className="flex gap-2 mt-5">
            <button onClick={saveEditEvent} className="flex-1 bg-[--color-text-primary] text-[--color-surface] py-2 rounded-lg text-sm font-semibold hover:opacity-80">Save</button>
            <button onClick={closeEditEvent} className="flex-1 border border-[--color-border] text-[--color-text-secondary] py-2 rounded-lg text-sm font-semibold hover:bg-[--color-surface-alt]">Cancel</button>
          </div>
        </div></>
      )}

      {/* ── Move event confirmation ── */}
      {pendingEventMove&&(
        <><div className="fixed inset-0 bg-black/50 z-20 backdrop-blur-[2px]" onClick={()=>setPendingEventMove(null)}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-6 w-80">
          <div className="mb-1 text-base font-semibold text-[--color-text-primary]">Move event?</div>
          <p className="text-sm text-[--color-text-secondary] mb-1">
            <span className="font-medium text-[--color-text-primary]">"{pendingEventMove.ev.title}"</span>
          </p>
          <p className="text-sm text-[--color-text-muted] mb-5">
            {formatLong(pendingEventMove.ev.startDate)}{pendingEventMove.ev.startDate!==pendingEventMove.ev.endDate&&` → ${formatLong(pendingEventMove.ev.endDate)}`}
            {" "}&rarr; starting <span className="font-medium text-[--color-text-primary]">{formatLong(pendingEventMove.toDate)}</span>
          </p>
          <div className="flex gap-2">
            <button onClick={confirmEventMove} className="flex-1 bg-[--color-text-primary] text-[--color-surface] py-2 rounded-lg text-sm font-semibold hover:opacity-80">Move</button>
            <button onClick={()=>setPendingEventMove(null)} className="flex-1 border border-[--color-border] text-[--color-text-secondary] py-2 rounded-lg text-sm font-semibold hover:bg-[--color-surface-alt]">Cancel</button>
          </div>
        </div></>
      )}

      {/* ── Category settings modal ── */}
      {showCatSettings&&(
        <><div className="fixed inset-0 bg-black/50 z-20 backdrop-blur-[2px]" onClick={()=>setShowCatSettings(false)}/>
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 bg-[#faf7f2] border border-[--color-border] rounded-2xl shadow-2xl p-5 w-96 max-h-[85vh] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[--color-text-primary]">Event Categories</h2>
            <button onClick={()=>setShowCatSettings(false)} className="text-[--color-text-muted] hover:text-[--color-text-primary] text-xl leading-none">×</button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 mb-4">
            {draftCategories.map((cat,i)=>(
              <div key={cat.id} className="flex items-center gap-2">
                <input type="color" value={cat.color}
                  onChange={e=>setDraftCategories(d=>d.map((c,j)=>j===i?{...c,color:e.target.value}:c))}
                  className="w-8 h-8 rounded-lg border border-[--color-border] cursor-pointer p-0.5 bg-[#f0ebe0]"/>
                <input type="text" value={cat.name}
                  onChange={e=>setDraftCategories(d=>d.map((c,j)=>j===i?{...c,name:e.target.value}:c))}
                  className="flex-1 border border-[--color-border] rounded-lg px-3 py-1.5 text-sm text-[--color-text-primary] bg-[#f0ebe0] focus:outline-none focus:ring-2 focus:ring-[--color-accent]"/>
                <button onClick={()=>setDraftCategories(d=>d.filter((_,j)=>j!==i))}
                  className="text-[--color-text-muted] hover:text-[--color-danger] transition-colors text-lg leading-none px-1">×</button>
              </div>
            ))}
          </div>
          <button onClick={()=>setDraftCategories(d=>[...d,{id:Date.now(),name:"New category",color:"#6366f1"}])}
            className="w-full border border-dashed border-[--color-border-dashed] rounded-lg py-2 text-sm text-[--color-text-muted] hover:text-[--color-accent] hover:border-[--color-accent] transition-colors mb-3">
            + Add category
          </button>
          <div className="flex gap-2">
            <button onClick={saveCatSettings} className="flex-1 bg-[--color-text-primary] text-[--color-surface] py-2 rounded-lg text-sm font-semibold hover:opacity-80">Save</button>
            <button onClick={()=>setShowCatSettings(false)} className="flex-1 border border-[--color-border] text-[--color-text-secondary] py-2 rounded-lg text-sm font-semibold hover:bg-[--color-surface-alt]">Cancel</button>
          </div>
        </div></>
      )}
    </main>
  );
}
