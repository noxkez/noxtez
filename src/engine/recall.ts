import {encodeCsv} from "./csv";

export type Card={id:number;prompt:string;answers:string[]};
export type Attempt={card:Card;value:string;status:"correct"|"incorrect"|"revealed"};
export const maxDeckBytes=100_000;
const normalize=(value:string,matchCase:boolean)=>{
  const cleaned=value.normalize("NFC").trim().replace(/\s+/gu," ");
  return matchCase?cleaned:cleaned.toLowerCase();
};

export function readDeck(text:string):Card[]{
  if(text.length>maxDeckBytes || new TextEncoder().encode(text).length>maxDeckBytes)
    throw Error("Use a deck no larger than 100 KB.");
  const cards:Card[]=[];
  const prompts=new Set<string>();
  text.replace(/^\uFEFF/,"").split(/\r\n?|\n/).forEach((line,index)=>{
    if(!line.trim())return;
    const columns=line.includes("\t")?line.split("\t"):line.split(/\s+::\s+/u);
    if(columns.length!==2)throw Error("Line "+(index+1)+": separate the question and answer with one tab or a spaced ::.");
    const prompt=columns[0].trim(), answers=columns[1].split("|").map(value=>value.trim());
    if(!prompt || prompt.length>1000 || answers.length>8 || answers.some(answer=>!answer||answer.length>1000))
      throw Error("Line "+(index+1)+": use a question and 1 to 8 nonempty answers, each up to 1,000 characters.");
    if(prompts.has(normalize(prompt,false)))throw Error("Line "+(index+1)+": this question already appears in the deck.");
    prompts.add(normalize(prompt,false));
    cards.push({id:index+1,prompt,answers});
    if(cards.length>200)throw Error("Use up to 200 cards per deck.");
  });
  if(!cards.length)throw Error("Add at least one question and answer.");
  return cards;
}

export function checkAnswer(card:Card,value:string,matchCase=false):Attempt{
  if(!value.trim())throw Error("Type an answer, or choose Reveal answer to mark it for review.");
  const expected=normalize(value,matchCase);
  return {card,value,status:card.answers.some(answer=>normalize(answer,matchCase)===expected)?"correct":"incorrect"};
}
export function missedCards(attempts:Attempt[]){
  return attempts.filter(({status})=>status!=="correct").map(({card})=>card);
}
export function resultsCsv(attempts:Attempt[]){
  return encodeCsv([["Question","Your answer","Accepted answers","Result"],...attempts.map(({card,value,status})=>[card.prompt,value,card.answers.join(" | "),status])]);
}

export type RecallSettings={strict:boolean; mode:"practice"|"test"; shuffle:boolean};
export type PortableRecall={format:"noxtez-recall";version:1;settings:RecallSettings;cards:Card[]};
export const recallLocalKey="noxtez:recall-saved-v1";
export const maxPortableDeckBytes=640_000;

export function readPortableDeck(text:string):PortableRecall{
  if(text.length>maxPortableDeckBytes||new TextEncoder().encode(text).length>maxPortableDeckBytes)
    throw Error("Use a portable JSON deck no larger than 640 KB.");
  let raw:unknown;
  try{raw=JSON.parse(text.replace(/^\uFEFF/,""));} catch{throw Error("The portable deck is not valid JSON.");}
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("This is not a Noxtez Recall deck.");
  const {format,version,settings,cards}=raw as Record<string,unknown>;
  if(format!=="noxtez-recall"||version!==1)throw Error("Use a Noxtez Recall version 1 deck.");
  if(!settings||typeof settings!=="object"||Array.isArray(settings))throw Error("The portable deck settings are missing.");
  const {strict,mode,shuffle}=settings as Record<string,unknown>;
  if(typeof strict!=="boolean"||(mode!=="test"&&mode!=="practice")||typeof shuffle!=="boolean")
    throw Error("The portable deck settings are invalid.");
  if(!Array.isArray(cards)||!cards.length||cards.length>200)throw Error("Use 1 to 200 cards per deck.");
  const seen=new Set<string>();
  let contentBytes=0;
  const encoder=new TextEncoder();
  const checked=cards.map((card,i):Card=>{
    const invalid=()=>Error("Card "+(i+1)+": use one question and 1 to 8 nonempty answers, each up to 1,000 characters.");
    if(!card||typeof card!=="object"||Array.isArray(card))throw invalid();
    const {prompt,answers}=card as Record<string,unknown>;
    const valid=(value:unknown):value is string=>typeof value==="string"&&!!value.trim()&&value.length<=1000;
    if(!valid(prompt)||!Array.isArray(answers)||!answers.length||answers.length>8||!answers.every(valid))throw invalid();
    const key=normalize(prompt,false);
    if(seen.has(key))throw Error("Card "+(i+1)+": this question already appears in the deck.");
    seen.add(key);
    contentBytes+=encoder.encode(prompt).length+answers.reduce((total,answer)=>total+encoder.encode(answer).length,0);
    if(contentBytes>maxDeckBytes)throw Error("Use up to 100 KB of question and answer text per deck.");
    return {id:i+1,prompt,answers};
  });
  return {format,version,settings:{strict,mode,shuffle},cards:checked};
}

export function portableDeck(cards:Card[],settings:RecallSettings){
  const json=JSON.stringify({format:"noxtez-recall",version:1,settings,cards:cards.map(({prompt,answers})=>({prompt,answers}))});
  readPortableDeck(json);
  return json;
}

export function orderCards(cards:Card[],shuffle:boolean,random:()=>number=Math.random){
  const order=[...cards];
  if(shuffle)for(let i=order.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}
