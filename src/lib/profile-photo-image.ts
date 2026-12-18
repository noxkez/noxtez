import { canDecodeTrayThumbnail } from "./tray-preview";

export const MAX_LOCAL_PROFILE_SOURCE_BYTES = 10_000_000;
const PROFILE_SIZE=128;
const PROFILE_MAX_PIXELS=16_000_000;
const PROFILE_MAX_SIDE=8192;
const MAX_STORED_PHOTO_LENGTH=63_500;

export async function validateLocalProfilePhoto(file: Pick<File,"size"|"slice">) {
  if(!file.size || file.size>MAX_LOCAL_PROFILE_SOURCE_BYTES)throw new Error("Choose a PNG, JPEG or WebP image up to 10 MB.");
  // File.type may be blank or wrong. Inspect bytes before passing a local blob to the browser decoder.
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const has=(start:number,...values:number[])=>values.every((value,index)=>bytes[start+index]===value);
  const mime=has(0,137,80,78,71,13,10,26,10)?"image/png":
    has(0,255,216,255)?"image/jpeg":
    has(0,82,73,70,70)&&has(8,87,69,66,80)?"image/webp":null;
  if(!mime)throw new Error("Choose a valid PNG, JPEG or WebP image.");
  if(!await canDecodeTrayThumbnail(file,mime))throw new Error("Use a readable PNG, JPEG or WebP photo up to 16 megapixels.");
  return mime;
}

export async function prepareLocalProfilePhoto(file:File) {
  const mime=await validateLocalProfilePhoto(file);
  const bitmap=await createImageBitmap(file.type===mime?file:file.slice(0,file.size,mime));
  try {
    if(!bitmap.width||!bitmap.height||bitmap.width>PROFILE_MAX_SIDE||bitmap.height>PROFILE_MAX_SIDE||bitmap.width*bitmap.height>PROFILE_MAX_PIXELS)
      throw new Error("The picture dimensions are too large.");
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=PROFILE_SIZE;
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Your browser could not prepare this photo.");
    const size=Math.min(bitmap.width,bitmap.height);
    ctx.imageSmoothingQuality="high";
    ctx.fillStyle="#fff";ctx.fillRect(0,0,PROFILE_SIZE,PROFILE_SIZE);
    ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,PROFILE_SIZE,PROFILE_SIZE);
    const image=canvas.toDataURL("image/jpeg",.76);
    if(!image.startsWith("data:image/jpeg;base64,")||image.length>MAX_STORED_PHOTO_LENGTH)
      throw new Error("That local photo could not be saved. Choose another image.");
    return image;
  } finally { bitmap.close(); }
}
