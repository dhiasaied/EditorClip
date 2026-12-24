/** Records the screen, the camera or the microphone into a File. */
const KINDS = {
    screen: { label: 'Screen', video: true, open: () => navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }) },
    camera: { label: 'Camera', video: true, open: () => navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true }) },
    voice: { label: 'Voice', video: false, open: () => navigator.mediaDevices.getUserMedia({ audio: true }) },
};
export { KINDS as RECORDINGS };

/** Cameras need a moment to wake up. A recording started before the first frame has sound but no picture. */
async function firstFrame(stream) {
    const probe = document.createElement('video');
    Object.assign(probe, { muted: true, playsInline: true, srcObject: stream });
    const frame = new Promise((resolve) => { probe.addEventListener('timeupdate', resolve, { once: true }); });
    probe.play().catch(() => {});
    await Promise.race([frame, new Promise((resolve) => { setTimeout(resolve, 6000); })]);
    probe.srcObject = null;
}

export async function record(kind, onEnd) {
    const { video, open, label } = KINDS[kind];
    const stream = await open();
    video && await firstFrame(stream);
    const type = (video ? ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'] : ['audio/mp4', 'audio/webm']).find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : {});
    const parts = [];
    let kept = true;
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const mime = (recorder.mimeType || type).split(';')[0];
        const when = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        onEnd(kept && parts.length ? new File(parts, `${label} recording ${when}.${mime.split('/')[1]}`, { type: mime }) : null);
    };
    // The browser has its own "stop sharing" button.
    stream.getTracks()[0].addEventListener('ended', () => recorder.state !== 'inactive' && recorder.stop());
    recorder.start(1000);
    return { stream, video, stop: () => recorder.stop(), discard: () => { kept = false; recorder.stop(); } };
}
