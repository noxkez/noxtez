import {fileSize,type FileInspection} from "./files";

const MAX_RASTER_THUMBNAIL_BYTES=12_000_000;
const rasterTypes={PNG:"image/png",JPEG:"image/jpeg",WebP:"image/webp"} as const;
export function trayRasterMime(file:Pick<File,"size">,inspected:FileInspection){
  if(inspected.issue||!file.size||file.size>MAX_RASTER_THUMBNAIL_BYTES)return;
  const format=inspected.format;
  if(format==="PNG"||format==="JPEG"||format==="WebP")return rasterTypes[format];
}
export function trayFileDetails(file:Pick<File,"size">,inspected:FileInspection){
  const label=inspected.format==="PDF"&&inspected.pdfVersion?"PDF "+inspected.pdfVersion:inspected.label;
  return file.size>0?label+" · "+fileSize(file.size):label;
}

type RasterMime = NonNullable<ReturnType<typeof trayRasterMime>>;
const MAX_THUMBNAIL_HEADER = 256 * 1024;
const MAX_THUMBNAIL_PIXELS = 16_000_000;
const MAX_THUMBNAIL_SIDE = 8192;

export async function canDecodeTrayThumbnail(file:Pick<File,"slice">,mime:RasterMime):Promise<boolean> {
  const data = new DataView(await file.slice(0,MAX_THUMBNAIL_HEADER).arrayBuffer());
  const dimensions=thumbnailDimensions(data,mime);
  return Boolean(dimensions&&dimensions.width>0&&dimensions.height>0
    &&dimensions.width<=MAX_THUMBNAIL_SIDE&&dimensions.height<=MAX_THUMBNAIL_SIDE
    &&dimensions.width*dimensions.height<=MAX_THUMBNAIL_PIXELS);
}
function thumbnailDimensions(data:DataView,mime:RasterMime) {
  const length=data.byteLength;
  const tag=(offset:number,value:string)=>offset+value.length<=length&&Array.from(value).every((character,index)=>data.getUint8(offset+index)===character.charCodeAt(0));
  if(mime==="image/png"){
    if(length<24||data.getUint32(0)!==0x89504e47||data.getUint32(4)!==0x0d0a1a0a||data.getUint32(8)!==13||!tag(12,"IHDR"))return;
    return {width:data.getUint32(16),height:data.getUint32(20)};
  }
  if(mime==="image/jpeg"){
    if(length<4||data.getUint16(0)!==0xffd8)return;
    let offset=2;
    while(offset<length){
      if(data.getUint8(offset)!==0xff)return;
      while(offset<length&&data.getUint8(offset)===0xff)offset++;
      if(offset+2>=length)return;
      const marker=data.getUint8(offset++);
      if(marker===0xda||marker===0xd9)return;
      const size=data.getUint16(offset);
      if(size<2||offset+size>length)return;
      if(marker>=0xc0&&marker<=0xcf&&marker!==0xc4&&marker!==0xc8&&marker!==0xcc){
        if(size<8)return;
        return {width:data.getUint16(offset+5),height:data.getUint16(offset+3)};
      }
      offset+=size;
    }
    return;
  }
  if(length<30||!tag(0,"RIFF")||!tag(8,"WEBP"))return;
  if(tag(12,"VP8X")&&data.getUint32(16,true)===10){
    if(data.getUint8(20)&2)return; // Avoid loading animated previews.
    const u24=(i:number)=>data.getUint8(i)+data.getUint8(i+1)*256+data.getUint8(i+2)*65536;
    return {width:u24(24)+1,height:u24(27)+1};
  }
  if(tag(12,"VP8L")&&data.getUint8(20)===0x2f){
    const size=data.getUint32(21,true);
    return {width:(size&0x3fff)+1,height:((size>>>14)&0x3fff)+1};
  }
  if(tag(12,"VP8 ")&&data.getUint8(23)===0x9d&&data.getUint8(24)===1&&data.getUint8(25)===0x2a){
    return {width:data.getUint16(26,true)&0x3fff,height:data.getUint16(28,true)&0x3fff};
  }
}
