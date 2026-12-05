import fs from "node:fs";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";

const LIMIT=8*1024*1024;
function fileBytes(file){
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>LIMIT)throw Error("Use a regular file of at most 8 MiB: "+file);
  return fs.readFileSync(file);
}
function textual(buffer) {
  const start=buffer.subarray(0,4).toString("hex");
  if(start==="fffe0000"||start==="0000feff")return {bom:start==="fffe0000"?"UTF-32LE":"UTF-32BE",encoding:"unexamined",text:null};
  let bom="none",encoding="utf-8",offset=0;
  if(start.startsWith("efbbbf")){bom="UTF-8";offset=3;}
  else if(start.startsWith("fffe")){bom="UTF-16LE";encoding="utf-16le";offset=2;}
  else if(start.startsWith("feff")){bom="UTF-16BE";encoding="utf-16be";offset=2;}
  else if(buffer.includes(0))return {bom,encoding:"unexamined",text:null};
  try{return {bom,encoding,text:new TextDecoder(encoding,{fatal:true,ignoreBOM:true}).decode(buffer.subarray(offset))};}
  catch{return {bom,encoding:"unexamined",text:null};}
}
function summarize(buffer,decoded){
  const result={bytes:buffer.length,sha256:createHash("sha256").update(buffer).digest("hex"),bom:decoded.bom,encoding:decoded.encoding,lineEndings:null,finalNewline:null};
  if(decoded.text===null)return result;
  const endings={CRLF:0,LF:0,CR:0};
  const last=/\r\n$|\r$|\n$/.exec(decoded.text);
  for(const match of decoded.text.matchAll(/\r\n|\r|\n/g)){
    const type=match[0]==="\r\n"?"CRLF":match[0]==="\n"?"LF":"CR";
    endings[type]++;
  }
  result.lineEndings=endings;
  result.finalNewline=last ? last[0]==="\r\n"?"CRLF":last[0]==="\n"?"LF":"CR" : "none";
  return result;
}
export function compareBuffers(before,after){
  const a=textual(before),b=textual(after);
  let at=0;
  const n=Math.min(before.length,after.length);
  while(at<n && before[at]===after[at])at++;
  const equal=at===n&&before.length===after.length;
  const octet=(buf,i)=>i<buf.length?buf[i].toString(16).padStart(2,"0"):null;
  let relation="different bytes";
  if(equal)relation="byte-identical";
  else if(a.text!==null&&b.text!==null){
    const normalize=s=>s.replace(/\r\n?/g,"\n");
    if(a.text===b.text)relation="identical decoded text";
    else if(normalize(a.text)===normalize(b.text))relation="identical after line-ending normalization";
    else if(normalize(a.text).replace(/\n$/,"")===normalize(b.text).replace(/\n$/,""))relation="identical after normalizing line endings and one final newline";
    else relation="decoded text also differs";
  }
  return {equal,relation,firstDifference:equal?null:{offset:at,beforeHex:octet(before,at),afterHex:octet(after,at)},before:summarize(before,a),after:summarize(after,b)};
}
function git(cwd,args){
  const r=spawnSync("git",["--no-optional-locks","--literal-pathspecs","-C",cwd,...args],{
    encoding:null,maxBuffer:LIMIT+1_000_000,windowsHide:true,env:{...process.env,GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0"}
  });
  if(r.error)throw r.error;
  if(r.status!==0)throw Error("Git could not read "+args[0]+": "+(r.stderr?.toString("utf8")||"").trim());
  return r.stdout;
}
export function tracked(repo,rel,ref="HEAD"){
  const root=fs.realpathSync(repo);
  if(git(root,["rev-parse","--show-prefix"]).toString("utf8").trim())throw Error("--repo must be the checkout root.");
  if(!rel||path.isAbsolute(rel)||rel.includes("\\")||rel.split("/").some(part=>!part||part==="."||part==="..")||rel.includes("\0"))throw Error("Use a root-relative tracked path with forward slashes.");
  const absolute=path.join(root,rel);
  const resolved=fs.realpathSync(absolute);
  const under=path.relative(root,resolved);
  if(path.isAbsolute(under)||under===".."||under.startsWith(".."+path.sep))throw Error("The checkout path resolves outside the project.");
  if(!ref||ref.startsWith("-")||/[\x00-\x1f]/.test(ref))throw Error("Invalid Git reference.");
  const tree=git(root,["rev-parse","--verify","--end-of-options",ref+"^{tree}"]).toString("ascii").trim();
  const entry=git(root,["ls-tree","-z",tree,"--",rel]);
  const tab=entry.indexOf(9);
  if(tab<0)throw Error("No file at that path in the selected Git tree.");
  const [mode,type,oid]=entry.subarray(0,tab).toString("ascii").split(" ");
  if(type!=="blob"||!["100644","100755"].includes(mode))throw Error("Expected a tracked regular-file blob.");
  if(Number(git(root,["cat-file","-s",oid]).toString("ascii"))>LIMIT)throw Error("Tracked blob exceeds 8 MiB.");
  const blob=git(root,["cat-file","blob",oid]);
  const attr=git(root,["check-attr","-z","text","eol","working-tree-encoding","--",rel]).toString("utf8").split("\0");
  const attributes={};for(let i=0;i+2<attr.length;i+=3)attributes[attr[i+1]]=attr[i+2];
  return {mode:"tracked",ref,path:rel,blob:oid,attributes,...compareBuffers(blob,fileBytes(absolute))};
}
function render(result){
  if(result.mode==="tracked")console.log(result.ref+":"+result.path+"  "+result.blob+"\nCurrent checkout attributes: "+JSON.stringify(result.attributes));
  console.log(result.relation);
  for(const name of ["before","after"]){
    const s=result[name],ending=s.lineEndings?JSON.stringify(s.lineEndings)+", final "+s.finalNewline:"not characterized";
    console.log(name+": "+s.bytes+" bytes, BOM "+s.bom+", line endings "+ending+"\n  SHA-256 "+s.sha256);
  }
  const d=result.firstDifference;
  if(d)console.log("First unequal byte (zero-based) at "+d.offset+": "+(d.beforeHex??"EOF")+" -> "+(d.afterHex??"EOF"));
}
function main(args){
  if(args.includes("--help")){console.log("node explain.mjs tracked --repo DIR --path FILE [--ref HEAD] [--check] [--json]\nnode explain.mjs compare --before FILE --after FILE [--check] [--json]");return 0;}
  const mode=args.shift();
  if(!["compare","tracked"].includes(mode))throw Error("Choose compare or tracked. Use --help for syntax.");
  const allowed=mode==="tracked"?["--repo","--path","--ref"]:["--before","--after"];
  const options={};let json=false,check=false;
  for(let i=0;i<args.length;i++){
    const key=args[i];
    if(key==="--json"){json=true;continue;}
    if(key==="--check"){check=true;continue;}
    if(!allowed.includes(key)||!args[i+1]||args[i+1].startsWith("--"))throw Error("Invalid argument: "+key);
    options[key.slice(2)]=args[++i];
  }
  let result;
  if(mode==="tracked"){
    if(!options.repo||!options.path)throw Error("Supply --repo and --path.");
    result=tracked(options.repo,options.path,options.ref);
  }else{
    if(!options.before||!options.after)throw Error("Supply --before and --after.");
    result={mode,...compareBuffers(fileBytes(options.before),fileBytes(options.after))};
  }
  if(json)console.log(JSON.stringify(result,null,2));else render(result);
  return check&&!result.equal?1:0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  try{process.exitCode=main(process.argv.slice(2));}catch(error){console.error(error.message);process.exitCode=2;}
}
