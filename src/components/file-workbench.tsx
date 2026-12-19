"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, ShieldCheck, Trash2, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fileSize, inspectFile, stageFiles, supportsInspectedFile, takeFiles, type FileInspection } from "@/lib/files";
import { clearActiveTabFiles,readActiveTabFileDraft,saveActiveTabFiles } from "@/lib/active-tab-files";
import { forgetWorkspaceFileDraft, restoreWorkspaceFileDraft } from "@/lib/workspace-drafts";
import { forgetWorkbenchCopy, readWorkbenchCopy, safeWorkbenchSteps, saveWorkbenchCopy, updateWorkbenchCopySteps, watchWorkbenchCopy, type WorkbenchCopy } from "@/lib/workbench-copy";
import styles from "./file-workbench.module.css";
import { TrayFilePreview } from "./tray-file-preview";
import { useCatalog } from "./catalog-context";

type Kind = "csv" | "json" | "image" | "pdf";
type Step = {id:string;options?:Record<string,string|number|boolean>};
type Action = {id:string;label:string;description:string;option?:{key:string;label:string;placeholder?:string};outputKind?:Kind};
type ActiveCopy = {revision:string;planRevision:string;pending:Promise<void>};
type LegacyCopy = {revision:string;file:File};
type SavedCopy = Pick<WorkbenchCopy,"revision"> & {name:string};
type Alternative = {id:string;path:string;label:string};
type Report = {kind:Kind;summary:string[];warnings:string[];recommended?:string[];links?:{label:string;href:string}[]};
type Result = {blob:Blob;name:string;summary:string[]};
type Engine = {inspect:(file:File)=>Promise<Report>;run:(file:File, steps:Step[])=>Promise<Result>;actions:Partial<Record<Kind,readonly Action[]>>};
const tool = "file-workbench";
const tabWorkspace="workbench:source";
const recoveryKey = "noxtez:workbench-plan:v1";
const recipePrefix = "noxtez:workbench-recipe:v1:";
const maxSteps = 10;

async function openEngine(kind:Kind):Promise<Engine> {
  if(kind==="csv" || kind==="json"){
    const data = await import("@/engine/file-workbench-data");
    return {inspect:data.inspectData,run:data.runData,actions:data.dataActions};
  }
  const media = await import("@/engine/file-workbench-media");
  return {inspect:media.inspectMedia,run:media.runMedia,actions:media.MEDIA_ACTIONS};
}

function after(actions:Engine["actions"], kind:Kind, steps:Step[]):Kind|null {
  let next = kind;
  for (const step of steps){
    const action = actions[next]?.find(item=>item.id===step.id);
    if (!action) return null;
    next = action.outputKind??next;
  }
  return next;
}

/** Recipes and recovery plans store IDs and harmless numeric settings, never input values, filenames, or data. */
function cleanPlan(raw:unknown, kind:Kind, engine:Engine):Step[] {
  const steps=safeWorkbenchSteps(raw);
  return after(engine.actions, kind, steps) ? steps : [];
}

function readPlan(storage:Storage, key:string):unknown {
  try{const value=storage.getItem(key);return value&&value.length<=4000?JSON.parse(value):null;}catch{return null;}
}
function savedPlan(kind:Kind,engine:Engine) {
  try{return cleanPlan(readPlan(localStorage,recipePrefix+kind),kind,engine);}catch{return [];}
}
function storedDraftPlan(revision:string) {
  try{const plan=readPlan(sessionStorage,recoveryKey) as {revision?:string;steps?:unknown}|null;return plan?.revision===revision?plan.steps:null;}catch{return null;}
}
function erasePlan() {
  try{sessionStorage.removeItem(recoveryKey);}catch{/* Storage may be unavailable. */}
}

function message(error:unknown, fallback:string) {
  return error instanceof Error&&error.message&&error.message.length<220?error.message:fallback;
}

const previewFormats=new Set(["PNG","JPEG","WebP","VIDEO","AUDIO","PDF","CSV","JSON"]);
function OriginalFilePreview({file,inspection}:{file:File;inspection:FileInspection}){
  const [open,setOpen]=useState(false);
  return <details className={styles.sourcePreview} onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Original file preview</summary>
    {open&&<div><TrayFilePreview file={file} inspected={inspection}/></div>}
  </details>;
}

export function FileWorkbench() {
  const router=useRouter();
  const catalog=useCatalog();
  const input=useRef<HTMLInputElement>(null);
  const started=useRef(false);
  const doing=useRef(false);
  const opened=useRef(0);
  const mounted=useRef(true);
  const inspection=useRef(0);
  const tabWrites=useRef<Promise<void>>(Promise.resolve());
  const [tabIssue,setTabIssue]=useState("");
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [drag,setDrag]=useState(false);
  const [file,setFile]=useState<File|null>(null);
  const [previewSource,setPreviewSource]=useState<{file:File;inspection:FileInspection}|null>(null);
  const [engine,setEngine]=useState<Engine|null>(null);
  const [report,setReport]=useState<Report|null>(null);
  const [steps,setSteps]=useState<Step[]>([]);
  const active=useRef<ActiveCopy|null>(null);
  const [saved,setSaved]=useState<SavedCopy|null>(null);
  const [activeRevision,setActiveRevision]=useState("");
  const [legacy,setLegacy]=useState<LegacyCopy|null>(null);
  const [activeLegacy,setActiveLegacy]=useState("");
  const [confirmReplace,setConfirmReplace]=useState<SavedCopy|null>(null);
  const [planConflict,setPlanConflict]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  const [issue,setIssue]=useState("");
  const [status,setStatus]=useState("");
  const [recipe,setRecipe]=useState<Step[]>([]);
  const [standalone,setStandalone]=useState(false);
  const [alternative,setAlternative]=useState<Alternative|null>(null);

  function begin(){
    if(doing.current)return false;
    doing.current=true;setBusy(true);return true;
  }
  function finish(){doing.current=false;setBusy(false);}
  function adopt(copy:WorkbenchCopy|null){
    active.current=copy?{revision:copy.revision,planRevision:copy.planRevision,pending:Promise.resolve()}:null;
    setActiveRevision(copy?.revision??"");
    setPlanConflict(false);
  }
  function displayCopy(copy:WorkbenchCopy|null){
    setSaved(copy?{revision:copy.revision,name:copy.file.name}:null);
    if(active.current&&active.current.revision!==copy?.revision)adopt(null);
  }
  async function refreshCopy(){try{displayCopy(await readWorkbenchCopy());}catch{/* Work can continue without recovery. */}}

  function storeTab(selected:File|null,plan:Step[]=[],revision?:string){
    tabWrites.current=tabWrites.current.then(async()=>{
      try{
        if(!selected){await clearActiveTabFiles(tabWorkspace);return;}
        if(await saveActiveTabFiles(tabWorkspace,[selected],JSON.stringify({plan,revision})))return;
        await clearActiveTabFiles(tabWorkspace);
        if(mounted.current)setTabIssue("This browser couldn’t keep this file for refresh. Keep your file handy.");
      }catch{if(mounted.current)setTabIssue("Could not confirm that the current tab copy was updated.");}
    });
    return tabWrites.current;
  }

  async function inspect(selected:File, copy:WorkbenchCopy|null=null, legacyRevision="",tabPlan?:unknown){
    const current=++inspection.current;
    adopt(copy);setActiveLegacy(legacyRevision);setConfirmReplace(null);
    setFile(selected);setPreviewSource(null);setReport(null);setEngine(null);setSteps([]);setRecipe([]);setResult(null);
    setIssue("");setStatus("");setStandalone(false);setAlternative(null);
    try{
      const info=await inspectFile(selected);
      if(!mounted.current||current!==inspection.current)return;
      setPreviewSource(!info.issue&&info.format&&previewFormats.has(info.format)?{file:selected,inspection:info}:null);
      const format=info.format;
      const kind:Kind|null=format==="CSV"?"csv":format==="JSON"?"json":format==="PDF"?"pdf":format==="PNG"||format==="JPEG"||format==="WebP"?"image":null;
      if(!kind||info.issue){
        setStandalone(!info.issue);
        const excel=info.format==="XLSX"?catalog.find(tool=>tool.id==="xlsx-to-csv"&&supportsInspectedFile(tool,selected,info)):undefined;
        if(excel)setAlternative({id:excel.id,path:"/tools/"+excel.id,label:excel.title});
        setIssue(info.issue?info.label:"This file type is not yet supported in Workbench. You can still use its dedicated tools.");
        return;
      }
      const worker=await openEngine(kind);
      const checked=await worker.inspect(selected);
      if(!mounted.current||current!==inspection.current)return;
      setEngine(worker);setReport(checked);setRecipe(savedPlan(checked.kind,worker));
      if(copy||legacyRevision||tabPlan!==undefined){
        setSteps(cleanPlan(copy?.steps??(legacyRevision?storedDraftPlan(legacyRevision):tabPlan),checked.kind,worker));
        setStatus("Recovered the file and its step list. Re-enter private options and review before running.");
      }
    }catch(error){if(mounted.current&&current===inspection.current)setIssue(message(error,"The file could not be inspected."));}
  }

  useEffect(()=>{
    mounted.current=true;
    const unwatch=watchWorkbenchCopy(()=>void refreshCopy());
    if(!started.current){
      started.current=true;
      const version=opened.current;
      const untouched=()=>mounted.current&&version===opened.current;
      const deadline=window.setTimeout(()=>{if(mounted.current)setReady(true);},2500);
      void (async ()=>{
        const selected=takeFiles(tool)[0];
        if(selected)await storeTab(selected.name.startsWith("clipboard.")?null:selected);
        const [copy,draft,tab]=await Promise.all([
          readWorkbenchCopy().catch(()=>null),restoreWorkspaceFileDraft(tool),readActiveTabFileDraft(tabWorkspace).catch(()=>null),
        ]);
        if(!mounted.current)return;
        displayCopy(copy);
        const earlier=draft?.consent==="tab"&&draft.revision&&draft.files[0]?{revision:draft.revision,file:draft.files[0]}:null;
        setLegacy(earlier);
        if(!untouched())return;
        if(selected){await inspect(selected);return;}
        if(tab){
          if(!tab.files[0])return; // Explicitly closed/cleared in this tab.
          let meta:{plan?:unknown;revision?:unknown}={};
          try{const raw=JSON.parse(tab.metadata??"null");if(raw&&typeof raw==="object")meta=raw;}catch{/* Still recover the original. */}
          if(meta.revision&&copy?.revision!==meta.revision)return;
          const current=await readActiveTabFileDraft(tabWorkspace).catch(()=>null);
          if(!untouched()||current?.revision!==tab.revision)return;
          await inspect(tab.files[0],meta.revision?copy:null,"",meta.plan??[]);
          return;
        }
        if(copy)await inspect(copy.file,copy);
        else if(earlier)await inspect(earlier.file,null,earlier.revision);
      })().finally(()=>{window.clearTimeout(deadline);if(mounted.current)setReady(true);});
    }
    return ()=>{mounted.current=false;unwatch();};
  },[]);

  function writeRecovery(plan:Step[]){
    const session=active.current;
    if(!engine||!report)return;
    const safePlan=cleanPlan(plan,report.kind,engine);
    if(file&&!file.name.startsWith("clipboard."))void storeTab(file,safePlan,session?.revision);
    if(!session)return;
    session.pending=session.pending.then(async()=>{
      if(active.current!==session)return;
      const next=await updateWorkbenchCopySteps(session.revision,session.planRevision,safePlan);
      if(active.current!==session)return;
      if(!next){setPlanConflict(true);return;}
      session.planRevision=next;
    }).catch(()=>{if(active.current===session)setPlanConflict(true);});
  }

  async function select(files:FileList|null){
    if(!files?.length||!ready)return;
    if(files.length!==1){setIssue("Choose one file for this workflow.");return;}
    const selected=files[0]; // Capture before the picker clears its live FileList.
    if(!begin())return;
    ++opened.current;++inspection.current;setTabIssue("");
    try{await active.current?.pending;await storeTab(selected);await inspect(selected);}
    finally{finish();}
  }

  async function clear(){
    if(!ready||!begin())return;
    ++opened.current;++inspection.current;
    try{
      await active.current?.pending;await storeTab(null);
      adopt(null);setActiveLegacy("");setConfirmReplace(null);
      setFile(null);setPreviewSource(null);setReport(null);setEngine(null);setSteps([]);setRecipe([]);setResult(null);setStandalone(false);setAlternative(null);setIssue("");setStatus("File closed.");
    }finally{finish();}
  }

  async function forgetLegacy(){
    if(!legacy||!begin())return;
    try{
      await forgetWorkspaceFileDraft(tool,legacy.revision);
      erasePlan();setLegacy(null);setActiveLegacy("");setStatus("The earlier tab copy was removed.");
    }catch{setIssue("Could not remove the earlier tab copy. Try again or clear this site's browser data.");}
    finally{finish();}
  }

  async function forgetSaved(){
    if(!saved||!begin())return;
    setIssue("");setStatus("");
    try{
      await active.current?.pending;
      if(!await forgetWorkbenchCopy(saved.revision)){
        await refreshCopy();
        setIssue("The saved copy changed in another tab. Review it and try again.");
        return;
      }
      if(active.current?.revision===saved.revision)await storeTab(null);
      displayCopy(null);setConfirmReplace(null);setStatus("Saved browser copy forgotten.");
    }catch{setIssue("Could not remove the saved copy. Try again or clear this site's browser data.");}
    finally{finish();}
  }

  async function openSaved(){
    if(!begin())return;
    try{
      await active.current?.pending;
      const copy=await readWorkbenchCopy();
      displayCopy(copy);
      if(copy){++opened.current;await storeTab(copy.file,copy.steps,copy.revision);await inspect(copy.file,copy);}
      else setIssue("The saved copy is no longer available in this browser.");
    }catch{setIssue("Could not reopen the saved copy.");}
    finally{finish();}
  }

  async function openLegacy(){
    if(!legacy||!begin())return;
    try{
      await active.current?.pending;
      const draft=await restoreWorkspaceFileDraft(tool);
      if(draft?.consent==="tab"&&draft.revision===legacy.revision&&draft.files[0])await inspect(draft.files[0],null,legacy.revision);
      else{setLegacy(null);setActiveLegacy("");setIssue("The earlier tab copy is no longer available.");}
    }finally{finish();}
  }

  async function keep(expectedRevision:string|null){
    if(!file||!report||!engine||!begin())return;
    setIssue("");setStatus("");
    try{
      const copy=await saveWorkbenchCopy(file,cleanPlan(steps,report.kind,engine),expectedRevision);
      if(!copy){
        await refreshCopy();setConfirmReplace(null);
        setIssue("The saved copy changed in another tab. Review it before replacing it.");
        return;
      }
      adopt(copy);displayCopy(copy);setConfirmReplace(null);
      await storeTab(file,copy.steps,copy.revision);
      setStatus("Saved a browser copy of this file and its step list.");
      if(activeLegacy){
        try{await forgetWorkspaceFileDraft(tool,activeLegacy);erasePlan();setLegacy(null);setActiveLegacy("");}
        catch{setIssue("The new browser copy is saved, but the earlier tab copy could not be removed.");}
      }
    }catch(error){setIssue(message(error,"This browser could not save a recovery copy."));}
    finally{finish();}
  }

  function edit(next:Step[]){
    if(!engine||!report||doing.current)return;
    if(!after(engine.actions,report.kind,next)){setIssue("That order does not work after conversion. Move or remove dependent steps first.");return;}
    setSteps(next);setResult(null);setIssue("");setStatus("");writeRecovery(next);
  }
  function change(i:number,key:string,value:string|number|boolean){edit(steps.map((step,j)=>j===i?{id:step.id,options:{...step.options,[key]:value}}:step));}
  function move(i:number,to:number){const next=steps.slice();[next[i],next[to]]=[next[to],next[i]];edit(next);}
  function saveRecipe(){
    if(!report||!engine||doing.current)return;
    const plan=cleanPlan(steps,report.kind,engine);
    if(!plan.length)return;
    try{
      localStorage.setItem(recipePrefix+report.kind,JSON.stringify(plan));setRecipe(plan);
      setStatus("Recipe saved in this browser. Files, fill values, and confirmations are not part of it.");
    }catch{setIssue("This browser could not save the recipe.");}
  }
  function deleteRecipe(){
    if(!report||doing.current)return;
    try{localStorage.removeItem(recipePrefix+report.kind);setRecipe([]);setStatus("Saved recipe deleted.");}
    catch{setIssue("This browser could not delete the recipe.");}
  }
  async function run(){
    if(!file||!engine||!report||!steps.length||!stepsAllowed||!begin())return;
    setIssue("");setStatus("");setResult(null);
    try{
      const validate=steps.find(step=>(step.id==="csv-fill-blanks"&&(typeof step.options?.value!=="string"||!step.options.value.trim()))||(step.id==="pdf-remove-blank"&&step.options?.confirmed!==true));
      if(validate){setIssue(validate.id==="csv-fill-blanks"?"Enter a fill value before running the steps.":"Review and confirm blank-page removal before running the steps.");return;}
      const output=await engine.run(file,steps);
      setResult(output);setStatus("Result ready. Review the summary before downloading.");
    }catch(error){setIssue(message(error,"Could not finish these steps. Your original file was not changed."));}
    finally{finish();}
  }
  function download(){
    if(!result)return;
    const url=URL.createObjectURL(result.blob), a=document.createElement("a");
    a.href=url;a.download=result.name;document.body.append(a);a.click();a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
  }
  let currentKind=report?.kind;
  const configured=steps.map(step=>{
    const found=currentKind?engine?.actions[currentKind]?.find(item=>item.id===step.id):undefined;
    if(found?.outputKind)currentKind=found.outputKind;
    return found;
  });
  const actions=(engine&&currentKind?engine.actions[currentKind]??[]:[])
    .filter(action=>report?.recommended===undefined||report.recommended.includes(action.id));
  const stepsAllowed=report?.recommended===undefined||steps.every(step=>report.recommended?.includes(step.id));
  return <div className={styles.shell}>
    <div className={styles.grid}>
      <section className={styles.card} aria-labelledby="workbench-inspect">
        <h2 id="workbench-inspect">1. Inspect</h2>
        <div className={styles.drop+(drag?" "+styles.drag:"")} onDragOver={e=>{e.preventDefault();setDrag(true);}}
          onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setDrag(false);}}
          onDrop={e=>{e.preventDefault();setDrag(false);void select(e.dataTransfer.files);}}>
          <UploadCloud size={24} aria-hidden="true"/>
          <p>Drop a PDF, CSV, TSV, PSV, JSON, JPEG (JPG), PNG, or WebP.</p>
          <input type="file" hidden ref={input} aria-label="Choose a file" accept=".pdf,.csv,.tsv,.psv,.json,.jpg,.jpeg,.png,.webp"
            onChange={e=>{void select(e.currentTarget.files);e.currentTarget.value="";}}/>
          <button className="button button-outline" type="button" disabled={!ready||busy} onClick={()=>input.current?.click()}>{file?"Choose another file":"Choose a file"}</button>
        </div>
        <p className={styles.row}><ShieldCheck size={16} aria-hidden="true"/> File contents are processed on this device.</p>
        {file&&<><h3>{file.name}</h3><p>{fileSize(file.size)}</p>
          {previewSource?.file===file&&<OriginalFilePreview file={file} inspection={previewSource.inspection}/>}
          {report&&<>
            <ul className={styles.list}>{report.summary.map((item,i)=><li key={i}>{item}</li>)}</ul>
            {report.warnings.length>0&&<><h3>What to check</h3><ul className={styles.list}>{report.warnings.map((item,i)=><li key={i}>{item}</li>)}</ul></>}
            {report.links?.map(link=>(link.href==="/tools/pdf-ocr"||link.href==="/tools/pdf-studio")?<div className={styles.row} key={link.href}>
              <button type="button" className="button button-outline" disabled={busy} onClick={()=>{stageFiles(link.href.slice("/tools/".length),[file]);router.push(link.href);}}>{link.label}</button>
              <p>Opens the dedicated tool with the original file, not any pending workflow changes.</p>
            </div>:null)}
            {activeRevision===saved?.revision&&saved
              ? <p>This file is saved in this browser.</p>
              : !confirmReplace&&<button className="button button-outline" type="button" disabled={busy||!ready}
                  onClick={()=>saved?setConfirmReplace(saved):void keep(null)}>{saved?"Replace saved copy":"Save browser copy"}</button>}
            {confirmReplace&&<div>
              <p>Replace the browser copy of <strong>{confirmReplace.name}</strong> with this file?</p>
              <div className={styles.row}>
                <button className="button button-outline" type="button" disabled={busy} onClick={()=>void keep(confirmReplace.revision)}>Confirm replacement</button>
                <button className="button button-outline" type="button" disabled={busy} onClick={()=>setConfirmReplace(null)}>Cancel replacement</button>
              </div>
            </div>}
            {planConflict&&<p role="alert" className={styles.alert}>These step changes could not be saved. Open the saved copy to load the last saved steps, or keep working in this tab.</p>}
          </>}
            {alternative&&<div className={styles.row}><button type="button" className="button button-outline" disabled={busy} onClick={()=>{stageFiles(alternative.id,[file]);router.push(alternative.path);}}>{alternative.label}</button>
            <p>Choose a worksheet and export it to CSV, then use its CSV in Workbench. Formulas are not recalculated.</p></div>}
          {standalone&&!alternative&&<Link href="/" className="button button-outline">Find dedicated tools on Home</Link>}
          <div className={styles.row}><button className="button button-outline" type="button" onClick={()=>void clear()} disabled={!ready||busy}>Close this file</button></div>
        </>}
        <div>
          <h3>Browser recovery</h3>
          <p>The current file and supported steps reopen after refresh in this tab. Save a browser copy to reopen in a different tab. Browser copies have no fixed expiry. Forget the copy here or clear site data to remove it. Your browser may clear it to free space. Results and private options aren’t saved. Avoid saving on shared devices.</p>
          {saved&&<div className={styles.row}>
            <p>Saved copy: <strong>{saved.name}</strong></p>
            {(activeRevision!==saved.revision||planConflict)&&<button className="button button-outline" type="button" disabled={busy||!ready} onClick={()=>void openSaved()}>Open saved copy</button>}
            <button className="button button-outline" type="button" disabled={busy||!ready} onClick={()=>void forgetSaved()}><Trash2 size={16} aria-hidden="true"/> Forget saved copy</button>
          </div>}
          {legacy&&<div className={styles.row}>
            <p>An earlier copy is only available in this tab under its original expiry. It won’t be kept unless you save it again.</p>
            {!activeLegacy&&<button className="button button-outline" type="button" disabled={busy||!ready} onClick={()=>void openLegacy()}>Open earlier tab copy</button>}
            <button className="button button-outline" type="button" disabled={busy||!ready} onClick={()=>void forgetLegacy()}>Forget earlier tab copy</button>
          </div>}
        </div>
      </section>
      <section className={styles.card} aria-labelledby="workbench-steps">
        <h2 id="workbench-steps">2. Build your workflow</h2>
        {!report&&<p>Choose a supported file to see compatible actions.</p>}
        {report&&<>
          <p>Actions run in order on a copy. Conversions change which steps are available next.</p>
          {steps.length>0&&<ol className={styles.steps}>{steps.map((step,i)=>{
            const action=configured[i];
            if(!action)return null;
            const option=action.option;
            const keepNumber=option?.key==="maxWidth"||option?.key==="quality";
            return <li key={i}><div className={styles.row}><strong>{action.label}</strong></div>
              {option&&<label className={styles.option}>{option.label}<input type={keepNumber?"number":"text"} maxLength={keepNumber?undefined:250} placeholder={option.placeholder}
                value={String(step.options?.[option.key]??"")} disabled={busy} onChange={e=>change(i,option.key,keepNumber&&e.currentTarget.value!==""?Number(e.currentTarget.value):e.currentTarget.value)}/></label>}
              {step.id==="pdf-remove-blank"&&<label className={styles.check}><input type="checkbox" checked={step.options?.confirmed===true} disabled={busy}
                onChange={e=>change(i,"confirmed",e.currentTarget.checked)}/> I reviewed the blank-page candidates and want to remove them from the copy.</label>}
              <div className={styles.row}>
                <button className={"icon-button "+styles.move} type="button" aria-label={"Move "+action.label+" up"} disabled={busy||i===0} onClick={()=>move(i,i-1)}><ArrowUp size={16} aria-hidden="true"/></button>
                <button className={"icon-button "+styles.move} type="button" aria-label={"Move "+action.label+" down"} disabled={busy||i===steps.length-1} onClick={()=>move(i,i+1)}><ArrowDown size={16} aria-hidden="true"/></button>
                <button className={"icon-button "+styles.move} type="button" aria-label={"Remove "+action.label} disabled={busy} onClick={()=>edit(steps.filter((_,j)=>i!==j))}><Trash2 size={16} aria-hidden="true"/></button>
              </div></li>;
          })}</ol>}
          <h3>Add a step</h3>
          {actions.length===0&&<p>No compatible steps are available for this file.</p>}
          {!stepsAllowed&&<p>A saved step is not safe for this file. Remove it to continue.</p>}
          <div className={styles.actions}>{actions.map(action=><button type="button" className={styles.action} key={action.id} aria-label={action.label}
            disabled={busy||steps.length>=maxSteps||steps.some(step=>step.id===action.id)} onClick={()=>edit([...steps,{id:action.id}])}><strong>{action.label}</strong><span>{action.description}</span></button>)}</div>
          {steps.length>=maxSteps&&<p>This workflow has reached its {maxSteps}-step limit.</p>}
          <div className={styles.row}>
            <button type="button" className="button button-primary" disabled={busy||!steps.length||!stepsAllowed} onClick={()=>void run()}>Run steps</button>
            <button type="button" className="button button-outline" disabled={busy||!steps.length} onClick={saveRecipe}>Save recipe</button>
            {recipe.length>0&&<>
              <button type="button" className="button button-outline" disabled={busy} onClick={()=>edit(recipe)}>Load saved recipe</button>
              <button type="button" className="button button-outline" disabled={busy} onClick={deleteRecipe}>Delete saved recipe</button>
            </>}
          </div>
        </>}
        {(!ready||busy)&&<p role="status">{!ready?"Checking for an open session…":"Working on this device…"}</p>}
        {issue&&<p role="alert" className={styles.alert}>{issue}</p>}
        {tabIssue&&<p role="status">{tabIssue}</p>}
        {status&&<p role="status">{status}</p>}
      </section>
    </div>
    {result&&<section className={styles.card} aria-labelledby="workbench-export">
      <h2 id="workbench-export">3. Review and export</h2>
      <p><strong>{result.name}</strong> · {fileSize(result.blob.size)}</p>
      <ul className={styles.list}>{result.summary.map((item,i)=><li key={i}>{item}</li>)}</ul>
      <div className={styles.row}><button type="button" className="button button-primary" onClick={download}><Download size={16} aria-hidden="true"/> Download result</button></div>
    </section>}
  </div>;
}
