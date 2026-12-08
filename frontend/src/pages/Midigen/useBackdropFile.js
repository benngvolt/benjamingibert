import { useCallback, useEffect, useRef, useState } from 'react';
import { compressVideo, openVideo, closeVideo } from '../../lib/midi/backgroundVideo';
import { readPhoto, PHOTO_ACCEPTED, VIDEO_ACCEPTED } from '../../lib/midi/readBackground';
import { offlineExportSupported } from '../../components/MidiVisualizer/offlineExport';

const megabytes = (bytes) => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0).replace('.', ',') + ' Mo';

/*
Import d'un fond (atelier et montage) : photo lue telle quelle, vidéo compressée d'abord. `onPicked` reçoit le fond
prêt, `onStatus` les messages d'avancement.
*/
export function useBackdropFile({ onPicked, onStatus }) {
  const [videoQuality, setVideoQuality] = useState('balanced');
  const [compressing, setCompressing] = useState(false);
  const jobRef = useRef(null); // pour annuler, et ignorer un résultat devenu inutile
  const pickedRef = useRef(onPicked);
  useEffect(() => { pickedRef.current = onPicked; });
  useEffect(() => () => jobRef.current?.abort(), []);

  const cancel = useCallback(() => {
    jobRef.current?.abort();
    jobRef.current = null;
    setCompressing(false);
  }, []);

  const pick = async (file) => {
    const isVideo = VIDEO_ACCEPTED.test(file.name);
    if (!isVideo && !PHOTO_ACCEPTED.test(file.name)) {
      onStatus('Fond accepté : une photo JPG, PNG ou WebP, ou une vidéo MP4, MOV ou WebM.');
      return;
    }
    if (isVideo && !offlineExportSupported()) {
      onStatus('Ce navigateur ne sait pas compresser la vidéo : essaie avec Chrome.');
      return;
    }
    cancel();
    const job = new AbortController();
    jobRef.current = job;
    try {
      if (!isVideo) {
        const picture = await readPhoto(file);
        if (jobRef.current !== job) return;
        pickedRef.current(picture);
        onStatus('');
        return;
      }
      setCompressing(true);
      onStatus('Compression de la vidéo (0 %)…');
      const result = await compressVideo(file, videoQuality, {
        signal: job.signal,
        onProgress: (p) => { if (!job.signal.aborted) onStatus(`Compression de la vidéo (${Math.round(p * 100)} %)…`); },
      });
      const image = await openVideo(result.file);
      if (jobRef.current !== job) { closeVideo(image); return; }
      const note = result.kept
        ? `Vidéo déjà assez légère, gardée telle quelle : ${megabytes(file.size)}.`
        : `Vidéo compressée : ${megabytes(file.size)} → ${megabytes(result.file.size)}.`;
      pickedRef.current({ id: `${Date.now()}`, name: result.file.name, file: result.file, image, note });
      onStatus(note);
    } catch {
      if (job.signal.aborted) onStatus('Compression annulée.');
      else onStatus(isVideo ? 'Impossible de lire cette vidéo : essaie un MP4 (H.264).' : 'Impossible de lire cette image.');
    } finally {
      if (jobRef.current === job || job.signal.aborted) setCompressing(false);
    }
  };

  return { pick, cancel, compressing, videoQuality, setVideoQuality };
}
