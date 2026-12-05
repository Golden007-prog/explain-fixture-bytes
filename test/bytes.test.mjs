import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {compareBuffers,tracked} from "../skills/explain-fixture-bytes/scripts/explain.mjs";
const b=s=>Buffer.from(s,"utf8");
const script=fileURLToPath(new URL("../skills/explain-fixture-bytes/scripts/explain.mjs",import.meta.url));
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"fixture-bytes-"));t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));return dir;}
test("reports byte offset, disjoint newline classes and final terminator",()=>{
 const r=compareBuffers(b("a\nb\rc\r\n"),b("a\r\nb\rc\r\n"));
 assert.deepEqual(r.firstDifference,{offset:1,beforeHex:"0a",afterHex:"0d"});
 assert.deepEqual(r.before.lineEndings,{CRLF:1,LF:1,CR:1});
 assert.equal(r.after.finalNewline,"CRLF");assert.match(r.relation,/after line-ending/);
});
test("BOM is separate from text, absent final byte is EOF and changed payload remains distinct",()=>{
 assert.equal(compareBuffers(b("a"),b("\ufeffa")).relation,"identical decoded text");
 let r=compareBuffers(b("a"),b("a\n"));assert.deepEqual(r.firstDifference,{offset:1,beforeHex:null,afterHex:"0a"});assert.match(r.relation,/one final newline/);
 assert.equal(compareBuffers(b("a1\n"),b("a2\r\n")).relation,"decoded text also differs");
 assert.equal(compareBuffers(b(""),b("")).before.finalNewline,"none");
});
test("UTF-16 with BOM is decoded; invalid UTF-8, NUL and UTF-32 keep byte evidence",()=>{
 const utf16=Buffer.from("fffe61000d000a00","hex");
 let r=compareBuffers(b("a\n"),utf16);assert.equal(r.after.bom,"UTF-16LE");assert.equal(r.after.finalNewline,"CRLF");
 for(const hex of ["ff","000134","0000feff00000041"])assert.equal(compareBuffers(b("a"),Buffer.from(hex,"hex")).after.lineEndings,null);
});
test("Git mode uses the requested commit blob and the working tree without changing either",t=>{
 const dir=temp(t);
 function git(...args){const r=spawnSync("git",["-C",dir,...args],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
 git("init","--quiet");git("config","user.email","fixture@example.invalid");git("config","user.name","Fixture Test");git("config","commit.gpgsign","false");
 fs.writeFileSync(path.join(dir,".gitattributes"),"*.txt -text\n");
 const file=path.join(dir,"a [1].txt");
 fs.writeFileSync(file,"ok\n");git("add","--all");git("commit","--quiet","-m","Fixture baseline");
 const revision=git("rev-parse","HEAD");
 fs.writeFileSync(file,"ok\r\n");git("add","--all");git("commit","--quiet","-m","Fixture update");
 const old=tracked(dir,"a [1].txt",revision);assert.equal(old.attributes.text,"unset");assert.match(old.relation,/after line-ending/);
 assert.equal(tracked(dir,"a [1].txt").equal,true);assert.equal(git("status","--porcelain"),"");assert.throws(()=>tracked(dir,"../a"),/root-relative/);
});
test("command line --check and JSON modes agree with exact bytes",t=>{
 const dir=temp(t),x=path.join(dir,"x"),y=path.join(dir,"y");fs.writeFileSync(x,"one");fs.writeFileSync(y,"two");
 const args=[script,"compare","--before",x,"--after",y,"--json"];
 const normal=spawnSync(process.execPath,args,{encoding:"utf8"});assert.equal(normal.status,0);assert.equal(JSON.parse(normal.stdout).firstDifference.offset,0);
 assert.equal(spawnSync(process.execPath,[...args,"--check"]).status,1);
 assert.equal(spawnSync(process.execPath,[script,"tracked","--path","absent"]).status,2);
});
