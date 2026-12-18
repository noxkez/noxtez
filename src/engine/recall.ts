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
