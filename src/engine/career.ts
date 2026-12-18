export type Evidence = {line:number; excerpt:string};
type Result = {term:string; job:Evidence|null; resume:Evidence|null};

export function compareKeywordEvidence(job:string,resume:string,terms:string):Result[]{
  if(!job.trim() || !resume.trim()) throw Error("Paste both the job description and your résumé.");
  if(job.length>60_000 || resume.length>60_000 || terms.length>3_000)
    throw Error("Use up to 60,000 characters per document and 3,000 for the terms.");
  const rows=terms.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
  if(!rows.length || rows.length>40)throw Error("Enter 1 to 40 terms, one term or alias group per line.");
  const seen=new Set<string>();
  const source=[job,resume].map(text=>text.split(/\r\n?|\n/));
  return rows.flatMap(term=>{
    const aliases=term.split("|").map(value=>value.trim());
    if(aliases.length>5 || aliases.some(alias=>!alias || alias.length>100))
      throw Error("Use at most five nonempty aliases per line, up to 100 characters each.");
    const key=aliases.map(a=>a.toLowerCase()).sort().join("|");
    if(seen.has(key))return [];
    seen.add(key);
    const patterns=aliases.map(alias=>alias.split(/\s+/u).map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("[\\t ]+"));
    // Do not count SQL in NoSQL, C in C++, or R in R&D.
    const word="[\\p{L}\\p{N}\\p{M}_+#&]";
    const regex=new RegExp("(?<!"+word+")(?:"+patterns.join("|")+")(?!" + word + ")","iu");
    function first(lines:string[]):Evidence|null{
      for(const [i,line] of lines.entries()){
        const match=regex.exec(line);
        if(match){
          const start=Math.max(0,match.index-50), end=Math.min(line.length,match.index+match[0].length+50);
          return {line:i+1,excerpt:(start?"…":"")+line.slice(start,end).trim()+(end<line.length?"…":"")};
        }
      }
      return null;
    }
    return [{term,job:first(source[0]),resume:first(source[1])}];
  });
}

export const practicePrompts={
  "Behavioral":[
    "Tell me about a time you disagreed with a teammate. How did you reach a decision?",
    "Describe a mistake you made. How did you repair it and what changed afterward?",
    "Tell me about a time priorities changed unexpectedly. How did you decide what to do first?",
    "Describe a time you received difficult feedback. How did you put it into practice?",
  ],
  "Early-career":[
    "Walk me through a project from class, volunteering, or personal work that you are proud of.",
    "Describe how you learned a new skill under a deadline. How did you verify your understanding?",
    "Tell me about a time directions were unclear. What did you ask and what did you deliver?",
    "Describe a time you had to coordinate work with people who had different schedules.",
  ],
  "Data and analytics":[
    "Describe a time a report seemed wrong. How did you validate the inputs and communicate the correction?",
    "How would you reconcile two tables of orders and payments when the IDs are not always consistent?",
    "A metric moves sharply overnight. How would you separate a pipeline issue from a real business change?",
    "Walk through a data project where you had to choose between speed, precision, and clarity.",
  ],
} as const;
export const starPrompts=[
  ["Situation","What context did the interviewer need?"],
  ["Task","What were you responsible for?"],
  ["Action","What did you personally do, and why?"],
  ["Result","What happened? Include concrete evidence if you have it."],
] as const;
