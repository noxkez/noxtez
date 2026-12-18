import { canDecodeTrayThumbnail } from "./tray-preview";

export const SPONSOR_LOGO_SOURCE_BYTES = 10_000_000;
export const SPONSOR_LOGO_OUTPUT_BYTES = 32_000;
export const SPONSOR_LOGO_ACCEPT = "image/jpeg,image/png,image/webp";
const prefix = "data:image/jpeg;base64,";
export function jpegLogoBytes(url:string){
  if(!url.startsWith(prefix))return Infinity;
  const data=url.slice(prefix.length);
  return data.length/4*3-(data.endsWith("==")?2:data.endsWith("=")?1:0);
}

export async function prepareSponsorLogo(file:File):Promise<string>{
  const mime=file.type;
  if(mime!=="image/jpeg"&&mime!=="image/png"&&mime!=="image/webp")
    throw new Error("Choose a JPEG, PNG or WebP logo.");
  if(!file.size||file.size>SPONSOR_LOGO_SOURCE_BYTES)
    throw new Error("Choose a nonempty logo up to 10 MB.");
  if(!await canDecodeTrayThumbnail(file,mime))
    throw new Error("Use a readable still image up to 16 megapixels and 8,192 pixels per side.");

  let bitmap:ImageBitmap;
  try{bitmap=await createImageBitmap(file);}
  catch{throw new Error("Couldn’t read this logo. Try a different image.");}
  try{
    if(!bitmap.width||!bitmap.height||bitmap.width>8192||bitmap.height>8192||bitmap.width*bitmap.height>16_000_000)
      throw new Error("This logo exceeds the supported image dimensions.");
    const canvas=document.createElement("canvas");
    for(const edge of [144,112,88]){
      const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d");
      if(!context)throw new Error("This browser cannot resize the logo.");
      context.fillStyle="#fff";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.imageSmoothingQuality="high";
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [.88,.76,.62]){
        const data=canvas.toDataURL("image/jpeg",quality);
        const bytes=jpegLogoBytes(data);
        if(bytes>=4&&bytes<=SPONSOR_LOGO_OUTPUT_BYTES)return data;
      }
    }
    throw new Error("Couldn’t fit this logo into 32 KB. Try a simpler image.");
  }finally{bitmap.close();}
}
