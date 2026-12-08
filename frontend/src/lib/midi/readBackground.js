// Lecture d'un fichier de fond : photo réduite, ou vidéo prête à être dessinée.
import { openVideo } from './backgroundVideo';

export const PHOTO_ACCEPTED = /\.(jpe?g|png|webp)$/i;
export const VIDEO_ACCEPTED = /\.(mp4|m4v|mov|webm)$/i;
const PHOTO_MAX_SIDE = 3000;
const newId = () => Date.now() + '-' + Math.random().toString(36).slice(2, 8);

// La photo, réduite une fois pour toutes : une image d'appareil photo serait trop lourde à redessiner.
export async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const image = document.createElement('canvas');
    image.width = Math.max(1, Math.round(img.naturalWidth * k));
    image.height = Math.max(1, Math.round(img.naturalHeight * k));
    image.getContext('2d').drawImage(img, 0, 0, image.width, image.height);
    return { id: newId(), name: file.name, file, image };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Une vidéo ici est déjà compressée (voir useBackdropFile).
export const readBackground = async (file) => (
  VIDEO_ACCEPTED.test(file.name) ? { id: newId(), name: file.name, file, image: await openVideo(file) } : readPhoto(file)
);
