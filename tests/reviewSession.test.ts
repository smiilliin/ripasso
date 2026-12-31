import test from "node:test";
import assert from "node:assert/strict";
import { collectDueCards, dueReviewRecords, advanceReview } from "../src/utils/reviewSession.ts";
import type { ReviewDocument } from "../src/types/review";
import type { CardData } from "../src/types/deck";

const now = 1000;
const review = (cardId: string, due = now): ReviewDocument => ({
  cardId, review: { due, level: 4, recoveryLevel: null }
});
const card = (id: string): CardData => ({
  id, index: Number(id), word: "word" + id, meaning: "meaning", pronunciation: "", examples: []
});
test("due only, including due now and previously failed level zero; sorted oldest first", () => {
  const failed = {cardId:"x",review:{due:999,level:0,recoveryLevel:null}};
  assert.deepEqual(dueReviewRecords([review("2",1000),review("1",500),review("3",1001),failed],now).map(r=>r.cardId),["1","x","2"]);
});
test("all due cards are collected with bounded 50-card requests and no new cards", async () => {
  const records = Array.from({length:137},(_,i)=>review(String(i),i));
  const calls:string[][] = [];
  const cards = await collectDueCards([...records,review("future",now+1),records[0]],async ids=>{
    calls.push(ids);
    return [...ids].reverse().map(card);
  },now);
  assert.deepEqual(calls.map(c=>c.length),[50,50,37]);
  assert.deepEqual(cards.map(c=>c.id),records.map(r=>r.cardId));
  assert.ok(cards.every(c=>c.review.level===4));
});
test("empty due list never fetches cards",async()=>{
  const cards = await collectDueCards([review("1",now+1)],async()=>{throw Error("unexpected fetch");},now);
  assert.deepEqual(cards,[]);
});
test("deleted cards are skipped without substituting unseen cards",async()=>{
  const cards=await collectDueCards([review("1"),review("2")],async()=>[card("2"),card("3")],now);
  assert.deepEqual(cards.map(c=>c.id),["2"]);
});
test("incorrect cards repeat, correct cards complete the session",async()=>{
  const cards=await collectDueCards([review("1"),review("2")],async ids=>ids.map(card),now);
  const first=advanceReview(cards,0,[],cards[0],false);
  assert.equal(first.index,1);assert.deepEqual(first.retry.map(c=>c.id),["1"]);
  const second=advanceReview(first.cards,first.index,first.retry,cards[1],true);
  assert.deepEqual(second.cards.map(c=>c.id),["1"]);assert.equal(second.index,0);
  const complete=advanceReview(second.cards,0,[],second.cards[0],true);
  assert.equal(complete.complete,true);assert.deepEqual(complete.cards,[]);
});
