import {PDFDocument} from "pdf-lib";
import type {PageViewport} from "pdfjs-dist";
import {apply, type Action, type Point} from "./pdf-actions";

export type PageGeometry = Pick<PageViewport,"width"|"height"|"rotation"|"scale"|"convertToPdfPoint">;
export type AddedObject = {id:number; page:number; geometry:PageGeometry; action:Action};
export type EditorSnapshot = {bytes:Uint8Array; objects:AddedObject[]};

export async function composeAdded(snapshot:EditorSnapshot) {
  if (!snapshot.objects.length) return snapshot.bytes;
  const doc = await PDFDocument.load(snapshot.bytes);
  for (const object of snapshot.objects) await apply(doc,object.page,object.geometry,object.action);
  return doc.save();
}

export function objectLabel(obj: AddedObject) {
  const {kind,value}=obj.action;
  return kind + (value && ["Add text","Note"].includes(kind) ? ": " + value.trim().slice(0,50) : "") + " #" + obj.id;
}

export function bounds(obj:AddedObject):[number,number,number,number] {
  const {points, kind, size, value}=obj.action;
  const {width,height,scale}=obj.geometry;
  const [x,y]=points[0];
  let x1=Math.min(...points.map(point=>point[0])), y1=Math.min(...points.map(point=>point[1]));
  let x2=Math.max(...points.map(point=>point[0])), y2=Math.max(...points.map(point=>point[1]));
  if(kind==="Add text"){
    y1=y-size*scale/height;
    x2=x+Math.min(0.8, Math.max(0.03, Math.max(...value.split("\n").map(line=>line.length))*size*0.62*scale/width));
    y2=y+size*scale/height*(value.split("\n").length-1);
  } else if(kind==="Note") {x2=x+25/width;y2=y+25/height;}
  else if(kind==="Check") {x2=x+0.04;y2=y+0.015;y1=y-0.015;}
  return [x1,y1,x2,y2];
}

export function hitObject(objects:AddedObject[], [x,y]:Point) {
  return [...objects].reverse().find(obj=>{
    const [l,t,r,b]=bounds(obj), pad=8/obj.geometry.width;
    return x>=l-pad && x<=r+pad && y>=t-pad && y<=b+pad;
  });
}

export function moveObject(obj:AddedObject, dx:number, dy:number):AddedObject {
  const [l,t,r,b]=bounds(obj);
  const clamp=(d:number,low:number,high:number)=>d<0 ? Math.max(d,Math.min(0,low)) : Math.min(d,Math.max(0,high));
  const x=clamp(dx,-l,1-r), y=clamp(dy,-t,1-b);
  return {...obj, action:{...obj.action, points:obj.action.points.map(([a,b]):Point=>[a+x,b+y])}};
}
