// Achica una imagen elegida desde el celu. `attempts` son [lado máximo, calidad]
// y se prueban en orden hasta que `accept` devuelve algo.
export async function shrinkImage(file, attempts, accept, background) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    for (const [side, quality] of attempts) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (background) {
        context.fillStyle = background;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = await accept(canvas, quality);
      if (result) return result;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error('imagen muy pesada');
}
