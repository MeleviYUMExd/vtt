import {interpretar} from "../src/youtube.js";
import assert from "node:assert/strict";
import test from "node:test";
test("Enlaces de YouTube, listas y selección individual",()=>{
 const url="https://music.youtube.com/watch?v=abcdefghijk&list=PLtest";
 assert.equal(interpretar(url).id,"PLtest");
 assert.equal(interpretar(url,"video").id,"abcdefghijk");
 assert.equal(interpretar("https://youtu.be/abcdefghijk?t=4").tipo,"video");
 assert.throws(()=>interpretar("https://example.org/watch?v=abcdefghijk"));
});
