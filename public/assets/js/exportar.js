// Gera o MP4 final no próprio aparelho, com o mesmo motor da prévia.
// Formato pensado para o Instagram aceitar sem conversão: H.264 (yuv420p), 30 fps,
// moov no começo do arquivo (fast start) e uma faixa de áudio AAC muda.
import { desenharQuadro, FORMATOS } from './render.js?v=dev';

const FPS = 30;
const TAXA_AUDIO = 48000;
// Do mais completo ao mais compatível; alguns Android só têm o Baseline em hardware.
const PERFIS_AVC = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f'];

let muxerPronto = null;
function carregarMuxer() {
  if (window.Mp4Muxer) return Promise.resolve();
  muxerPronto ??= new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = 'assets/vendor/mp4-muxer.js?v=dev';
    s.onload = ok;
    s.onerror = () => falha(new Error('Não conseguimos preparar o vídeo. Verifique a internet e tente de novo.'));
    document.head.appendChild(s);
  });
  return muxerPronto;
}

export function suportaExportacao() {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

async function escolherVideo(W, H) {
  for (const codec of PERFIS_AVC) {
    const cfg = { codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS, avc: { format: 'avc' } };
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {
      try {
        const r = await VideoEncoder.isConfigSupported({ ...cfg, hardwareAcceleration });
        if (r.supported) return r.config;
      } catch { /* tenta o próximo */ }
    }
  }
  return null;
}

async function escolherAudio() {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  const cfg = { codec: 'mp4a.40.2', sampleRate: TAXA_AUDIO, numberOfChannels: 1, bitrate: 64000 };
  try { return (await AudioEncoder.isConfigSupported(cfg)).supported ? cfg : null; } catch { return null; }
}

const pausa = () => new Promise(r => setTimeout(r, 0));

/**
 * @returns {Promise<{blob: Blob, codec: string, comAudio: boolean, ms: number}>}
 */
export async function exportarMP4({ roteiro, dados, tema, formato, duracao, previa, aoProgredir = () => {} }) {
  if (!suportaExportacao()) throw Object.assign(new Error('Este navegador não consegue gerar o vídeo. Abra o link no Chrome ou no Safari atualizado.'), { motivo: 'unsupported' });
  const inicio = performance.now();
  await carregarMuxer();
  await document.fonts?.ready;

  const [W, H] = FORMATOS[formato];
  const cfgVideo = await escolherVideo(W, H);
  if (!cfgVideo) throw Object.assign(new Error('Este aparelho não consegue gerar vídeo H.264 pelo navegador.'), { motivo: 'unsupported' });
  const cfgAudio = await escolherAudio();

  const { Muxer, ArrayBufferTarget } = window.Mp4Muxer;
  const alvo = new ArrayBufferTarget();
  const muxer = new Muxer({
    target: alvo,
    video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    audio: cfgAudio ? { codec: 'aac', numberOfChannels: 1, sampleRate: TAXA_AUDIO } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let erro = null;
  const video = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { erro = e; } });
  video.configure(cfgVideo);

  let audio = null;
  if (cfgAudio) {
    audio = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { erro = e; } });
    audio.configure(cfgAudio);
    // Silêncio: a pessoa coloca a música no próprio Instagram.
    const bloco = 4800;
    const total = Math.ceil(duracao * TAXA_AUDIO);
    for (let pos = 0; pos < total; pos += bloco) {
      const n = Math.min(bloco, total - pos);
      const dado = new AudioData({ format: 'f32-planar', sampleRate: TAXA_AUDIO, numberOfFrames: n, numberOfChannels: 1, timestamp: Math.round((pos / TAXA_AUDIO) * 1e6), data: new Float32Array(n) });
      audio.encode(dado);
      dado.close();
    }
  }

  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d', { alpha: false });
  const quadros = Math.round(duracao * FPS);
  const passo = 1e6 / FPS;

  for (let i = 0; i < quadros; i++) {
    if (erro) throw erro;
    // Último quadro um pouco antes do fim, para a cena final não "pular" para a primeira.
    const t = Math.min(i / FPS, duracao - 0.001);
    desenharQuadro(ctx, { W, H, roteiro, dados, tema, duracao, t, previa });
    const frame = new VideoFrame(canvas, { timestamp: Math.round(i * passo), duration: Math.round(passo) });
    video.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
    frame.close();
    // Não deixa a fila do codificador crescer: em celular simples a memória acaba.
    while (video.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 4));
    if (i % 5 === 0) { aoProgredir(i / quadros); await pausa(); }
  }

  await video.flush();
  if (audio) await audio.flush();
  if (erro) throw erro;
  video.close();
  audio?.close();
  muxer.finalize();
  aoProgredir(1);

  return {
    blob: new Blob([alvo.buffer], { type: 'video/mp4' }),
    codec: cfgVideo.codec,
    comAudio: !!cfgAudio,
    ms: Math.round(performance.now() - inicio),
  };
}

// No celular, o menu de compartilhar tem "Salvar vídeo" (vai direto para a galeria).
export async function entregarArquivo(blob, nome) {
  const arquivo = new File([blob], nome, { type: 'video/mp4' });
  if (navigator.canShare?.({ files: [arquivo] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [arquivo] }); return 'compartilhado'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'baixado';
}
