import fs from "node:fs";
import path from "node:path";
const dir=process.argv[2];
if(!dir)throw Error("Supply a new output directory for two synthetic fixtures.");
fs.mkdirSync(dir);
const csv="item,quantity\nbasil,2\n";
fs.writeFileSync(path.join(dir,"before.csv"),csv);
fs.writeFileSync(path.join(dir,"after.csv"),"\ufeff"+csv.replaceAll("\n","\r\n"));
console.log("Created before.csv and after.csv in "+dir);
