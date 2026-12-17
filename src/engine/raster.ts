import { detectFile } from "@/lib/files";
import { fileSize } from "@/lib/files";
import { numeric, type ToolRequest, type ToolOutput } from "./types";

export async function inspectRaster(file: File) {
  const format = await detectFile(file);
  const data = new DataView(await file.arrayBuffer());
  const ascii = (offset: number, length: number) => Array.from({ length }, (_,index) => String.fromCharCode(data.getUint8(offset+index))).join("");
  let width = 0, height = 0;
  if (format === "PNG" && data.byteLength >= 33 && ascii(12,4) === "IHDR") {
    width = data.getUint32(16); height = data.getUint32(20);
  } else if (format === "JPEG") {
    for (let offset = 2; offset + 8 < data.byteLength;) {
      if (data.getUint8(offset++) !== 255) break;
      while (offset < data.byteLength && data.getUint8(offset) === 255) offset++;
      const marker = data.getUint8(offset++);
      if (marker === 0xda || offset + 7 >= data.byteLength) break;
      const length = data.getUint16(offset);
      if (length < 2) break;
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
        height = data.getUint16(offset+3); width = data.getUint16(offset+5); break;
      }
      offset += length;
    }
  } else if (format === "WebP" && data.byteLength >= 30) {
    const chunk = ascii(12,4);
    const uint24 = (offset: number) => data.getUint16(offset,true) + data.getUint8(offset+2) * 65536;
    if (chunk === "VP8X") { width = uint24(24) + 1; height = uint24(27) + 1; }
    if (chunk === "VP8 ") { width = data.getUint16(26,true) & 16383; height = data.getUint16(28,true) & 16383; }
    if (chunk === "VP8L" && data.getUint8(20) === 47) {
      const bits = data.getUint32(21,true);
      width = (bits & 16383) + 1; height = ((bits >>> 14) & 16383) + 1;
    }
  }
  if (!format || !width || !height) throw new Error("Unable to read image dimensions from " + file.name + ".");
  if (width > 12000 || height > 12000 || width * height > 24_000_000) throw new Error("Use images up to 24 megapixels and 12,000 pixels per side.");
  return { format,width,height };
}

export async function runImage({ id, values, files }: ToolRequest): Promise<ToolOutput> {
  const output: NonNullable<ToolOutput["files"]> = [];
  for (const file of files) {
    const { format } = await inspectRaster(file);
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(file); }
    catch { throw new Error("Unable to decode " + file.name + "."); }
    try {
      if (id === "image-info") {
        return { text: JSON.stringify({ format, width: bitmap.width, height: bitmap.height, bytes: file.size },null,2) };
      }
      let { width, height } = bitmap;
      if (id === "image-resize") {
        const pixels = numeric(values.pixels,"Target pixels",1,4096,true);
        const ratio = pixels / (values.edge === "Height" ? height : width);
        width = Math.max(1,Math.round(width * ratio)); height = Math.max(1,Math.round(height * ratio));
      }
      const angle = id === "image-rotate" ? Number(values.angle) : 0;
      if (![0,90,180,270].includes(angle)) throw new Error("Choose a valid rotation.");
      const swap = angle % 180 !== 0;
      if (width * height > 24_000_000 || width > 12000 || height > 12000) throw new Error("The output dimensions are too large.");
      const canvas = new OffscreenCanvas(swap ? height : width, swap ? width : height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image processing requires canvas support.");
      const target = id === "image-convert" || id === "image-compress" ? values.format : "PNG";
      const mime = target === "WebP" ? "image/webp" : target === "JPEG" ? "image/jpeg" : "image/png";
      if (mime === "image/jpeg") { context.fillStyle = "white"; context.fillRect(0,0,canvas.width,canvas.height); }
      context.translate(canvas.width / 2,canvas.height / 2);
      context.rotate(angle * Math.PI / 180);
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap,-width / 2,-height / 2,width,height);
      const quality = id === "image-compress" ? numeric(values.quality,"Quality",1,100,true) / 100 : 0.92;
      const blob = await canvas.convertToBlob({ type:mime, quality });
      if (blob.type !== mime) throw new Error("This browser cannot create the selected output format.");
      output.push({ name: file.name.replace(/\.[^.]+$/,"") + "-noxtez." + (target === "JPEG" ? "jpg" : (target ?? "PNG").toLowerCase()), blob });
    } finally { bitmap.close(); }
  }
  return { files:output, text: id === "image-compress" ? output.map((item,index) => files[index].name + " · " + fileSize(files[index].size) + " → " + fileSize(item.blob.size) + (item.blob.size >= files[index].size ? " (no size reduction)" : "")).join("\n") : undefined };
}

