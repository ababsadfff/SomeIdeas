/** 把像素缓冲画到 canvas，并处理本地图片读写。全部留在浏览器内。 */

export function paintToCanvas(canvas, img) {
  if (!canvas || !img) return;
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const imageData = ctx.createImageData(img.width, img.height);
  imageData.data.set(img.data);
  ctx.putImageData(imageData, 0, 0);
}

export function imageToDataUrl(img) {
  const canvas = document.createElement("canvas");
  paintToCanvas(canvas, img);
  return canvas.toDataURL("image/png");
}

export function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export function downloadText(text, filename, mime = "application/json") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function decodeDataUrl(dataUrl) {
  const img = await loadHtmlImage(dataUrl);
  return rasterizeImage(img, 640);
}

export async function fileToImage(file, maxSide = 640) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(url);
    return rasterizeImage(img, maxSide);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadHtmlImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("无法读取图片"));
    img.src = src;
  });
}

function rasterizeImage(img, maxSide) {
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: data.data };
}

export function clearCanvas(canvas, labelX = 0.5) {
  if (!canvas) return;
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0d0b09";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#b5a898";
  ctx.font = "16px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("无图像", canvas.width * labelX, canvas.height / 2);
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.objectFit = "contain";
}

export function fitCanvasContain(canvas, img, emptyLabelX = 0.5) {
  if (!img) {
    clearCanvas(canvas, emptyLabelX);
    return;
  }
  paintToCanvas(canvas, img);
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.objectFit = "contain";
}
