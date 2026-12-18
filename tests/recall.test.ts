import test from "node:test";
import assert from "node:assert/strict";
import {checkAnswer,missedCards,readDeck,resultsCsv,readPortableDeck,portableDeck,orderCards} from "../src/engine/recall";

test("reads UTF-8 TSV and the plain-text notation without inventing answers",()=>{
  const [a,b]=readDeck("\uFEFFcapital of Japan?\tTokyo | 東京\r\n\r\naccent :: café\r\n");
  assert.deepEqual(a,{id:1,prompt:"capital of Japan?",answers:["Tokyo","東京"]});
  assert.deepEqual(b,{id:3,prompt:"accent",answers:["café"]});
  assert.equal(checkAnswer(a," TOKYO ").status,"correct");
  assert.equal(checkAnswer(a," TOKYO ",true).status,"incorrect");
  assert.equal(checkAnswer(b,"cafe\u0301").status,"correct");
  assert.equal(checkAnswer(b,"cafe").status,"incorrect");
});
test("enforces authored one-card-per-line data with clear diagnostics",()=>{
  assert.throws(()=>readDeck("nonsense"),/Line 1/);
  assert.throws(()=>readDeck("Question :: answer\nquestion\tanswer"),/Line 2.*already/);
  assert.throws(()=>readDeck("q :: a |"),/nonempty/);
  assert.throws(()=>readDeck(""),/at least one/);
  assert.throws(()=>readDeck("é".repeat(50001)),/100 KB/);
  assert.throws(()=>readDeck(Array.from({length:201},(_,i)=>i+"\ta").join("\n")),/200 cards/);
});
test("grades only accepted answers; revealed and incorrect cards can be practiced again",()=>{
  const cards=readDeck("Question A\tGreat example\nQuestion B\t=X\nQuestion C\tC");
  const attempts=[checkAnswer(cards[0],"great \n EXAMPLE"),checkAnswer(cards[1],"=WRONG"),{card:cards[2],value:"",status:"revealed" as const}];
  assert.deepEqual(attempts.map(attempt=>attempt.status),["correct","incorrect","revealed"]);
  assert.deepEqual(missedCards(attempts).map(card=>card.id),[2,3]);
  assert.throws(()=>checkAnswer(cards[0],"  "),/Type an answer/);
  assert.match(resultsCsv(attempts),/Question B,'=WRONG,'=X,incorrect/);
});

test("portable decks preserve literal separators, scripts and exact settings, but no attempt data",()=>{
  const deck=[{id:9,prompt:"Pipe | or tab\t?",answers:["पाइप |","a :: b"]}];
  const settings={strict:true,mode:"test",shuffle:true} as const;
  const json=portableDeck(deck,settings);
  const restored=readPortableDeck(json);
  assert.deepEqual(restored.settings,settings);
  assert.deepEqual(restored.cards,[{...deck[0],id:1}]);
  assert.doesNotMatch(json,/attempts|"id"/);
  assert.equal(checkAnswer(restored.cards[0],"पाइप |",true).status,"correct");
});
test("portable import rejects corrupt data and shuffle preserves original order",()=>{
  assert.throws(()=>readPortableDeck("{broken}"),/not valid JSON/);
  assert.throws(()=>readPortableDeck('{"format":"noxtez-recall","version":2}'),/version 1/);
  const deck=readDeck("A\t1\nB\t2\nC\t3");
  const settings={strict:false,mode:"practice",shuffle:true} as const;
  const bad=JSON.parse(portableDeck(deck,settings));
  bad.cards[0].answers=[42];
  assert.throws(()=>readPortableDeck(JSON.stringify(bad)),/Card 1/);
  assert.deepEqual(orderCards(deck,true,()=>0).map(card=>card.prompt),["B","C","A"]);
  assert.deepEqual(deck.map(card=>card.prompt),["A","B","C"]);
  assert.deepEqual(orderCards(deck,false,()=>0),deck);
});
