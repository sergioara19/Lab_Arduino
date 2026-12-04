/**
 * Grabador de vídeo de pantalla completa de la pestaña ArduinoLab
 * (captura circuito, código, estado de pines y monitor serie en un solo vídeo).
 */

export class CircuitRecorder {
  constructor() {
    this.recording = false;
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this._tickTimer = null;
    this.startTime = 0;
    this.mimeType = 'video/webm';
    this.extension = 'webm';
  }

  _pickMimeType() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];
    for (const c of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
        return c;
      }
    }
    return { mime: '', ext: 'webm' };
  }

  async start(onTick, onStop) {
    if (this.recording) return false;
    if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === 'undefined') {
      alert('Tu navegador no soporta la grabación de pantalla.');
      onStop?.();
      return false;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'browser',
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
        preferCurrentTab: true,
      });
    } catch {
      // El usuario canceló el diálogo de compartir pestaña
      onStop?.();
      return false;
    }

    this.stream = stream;
    const picked = this._pickMimeType();
    this.mimeType = picked.mime || 'video/webm';
    this.extension = picked.ext;
    this.chunks = [];

    const options = picked.mime ? { mimeType: picked.mime, videoBitsPerSecond: 3000000 } : {};
    this.mediaRecorder = new MediaRecorder(stream, options);

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };

    this.mediaRecorder.onstop = () => {
      if (this._tickTimer) {
        clearInterval(this._tickTimer);
        this._tickTimer = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach(t => t.stop());
        this.stream = null;
      }
      this.recording = false;

      if (this.chunks.length > 0) {
        const blob = new Blob(this.chunks, { type: this.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `arduinolab-simulacion.${this.extension}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      onStop?.();
    };

    // Si el usuario pulsa "Dejar de compartir" en la barra del navegador, detener limpiamente
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.addEventListener('ended', () => {
        if (this.recording) this.stop();
      });
    }

    this.recording = true;
    this.startTime = performance.now();
    this.mediaRecorder.start(250);

    this._tickTimer = setInterval(() => {
      if (!this.recording) return;
      onTick?.(Math.floor((performance.now() - this.startTime) / 1000));
    }, 250);

    return true;
  }

  stop() {
    if (!this.recording) return;
    this.recording = false;
    if (this._tickTimer) {
      clearInterval(this._tickTimer);
      this._tickTimer = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }
}
