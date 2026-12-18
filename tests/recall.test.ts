import test from "node:test";
import assert from "node:assert/strict";
import {checkAnswer,missedCards,readDeck,resultsCsv} from "../src/engine/recall";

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
