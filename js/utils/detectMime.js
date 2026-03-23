/**
 * @module detectMime
 * @description Detect MIME type by magic number bytes, not just file extension.
 */

/** @type {Array<{mime: string, ext: string, magic: number[], offset?: number}>} */
const SIGNATURES = [
  // Images
  { mime: 'image/jpeg',    ext: 'jpg',  magic: [0xFF, 0xD8, 0xFF] },
  { mime: 'image/png',     ext: 'png',  magic: [0x89, 0x50, 0x4E, 0x47] },
  { mime: 'image/gif',     ext: 'gif',  magic: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp',    ext: 'webp', magic: [0x52, 0x49, 0x46, 0x46], extraCheck: (buf) => {
    // RIFF....WEBP
    const view = new Uint8Array(buf);
    return view[8] === 0x57 && view[9] === 0x45 && view[10] === 0x42 && view[11] === 0x50;
  }},
  { mime: 'image/avif',    ext: 'avif', magic: [0x00, 0x00, 0x00], extraCheck: (buf) => {
    const view = new Uint8Array(buf);
    // ftypavif or ftypavis
    return view[4] === 0x66 && view[5] === 0x74 && view[6] === 0x79 && view[7] === 0x70;
  }},

  // Video
  { mime: 'video/mp4',     ext: 'mp4',  magic: [0x00, 0x00, 0x00], extraCheck: (buf) => {
    const view = new Uint8Array(buf);
    return view[4] === 0x66 && view[5] === 0x74 && view[6] === 0x79 && view[7] === 0x70;
  }},
  { mime: 'video/webm',    ext: 'webm', magic: [0x1A, 0x45, 0xDF, 0xA3] },
  { mime: 'video/x-matroska', ext: 'mkv', magic: [0x1A, 0x45, 0xDF, 0xA3] },
  { mime: 'video/avi',     ext: 'avi',  magic: [0x52, 0x49, 0x46, 0x46], extraCheck: (buf) => {
    const view = new Uint8Array(buf);
    return view[8] === 0x41 && view[9] === 0x56 && view[10] === 0x49;
  }},

  // Audio
  { mime: 'audio/mpeg',    ext: 'mp3',  magic: [0xFF, 0xFB] },
  { mime: 'audio/mpeg',    ext: 'mp3',  magic: [0xFF, 0xF3] },
  { mime: 'audio/mpeg',    ext: 'mp3',  magic: [0xFF, 0xF2] },
  { mime: 'audio/mpeg',    ext: 'mp3',  magic: [0x49, 0x44, 0x33] }, // ID3 tag
  { mime: 'audio/wav',     ext: 'wav',  magic: [0x52, 0x49, 0x46, 0x46], extraCheck: (buf) => {
    const view = new Uint8Array(buf);
    return view[8] === 0x57 && view[9] === 0x41 && view[10] === 0x56 && view[11] === 0x45;
  }},
  { mime: 'audio/ogg',     ext: 'ogg',  magic: [0x4F, 0x67, 0x67, 0x53] },
  { mime: 'audio/flac',    ext: 'flac', magic: [0x66, 0x4C, 0x61, 0x43] },
  { mime: 'audio/aac',     ext: 'aac',  magic: [0xFF, 0xF1] },
  { mime: 'audio/aac',     ext: 'aac',  magic: [0xFF, 0xF9] },

  // PDF
  { mime: 'application/pdf', ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
];

/**
 * Detect the real MIME type of a file by reading its magic bytes.
 * Falls back to File.type if detection fails.
 * @param {File} file
 * @returns {Promise<{mime: string, ext: string, category: string}>}
 */
export async function detectMime(file) {
  const buffer = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  for (const sig of SIGNATURES) {
    const offset = sig.offset || 0;
    let match = true;
    for (let i = 0; i < sig.magic.length; i++) {
      if (bytes[offset + i] !== sig.magic[i]) {
        match = false;
        break;
      }
    }
    if (match && sig.extraCheck && !sig.extraCheck(buffer)) {
      match = false;
    }
    if (match) {
      return {
        mime: sig.mime,
        ext: sig.ext,
        category: categorize(sig.mime),
      };
    }
  }

  // Fallback to browser-reported type
  const mime = file.type || 'application/octet-stream';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return { mime, ext, category: categorize(mime) };
}

/**
 * Categorize a MIME type into our supported types.
 * @param {string} mime
 * @returns {'image'|'video'|'audio'|'pdf'|'unknown'}
 */
function categorize(mime) {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  return 'unknown';
}

/**
 * Check if a file extension matches one of our supported formats.
 * @param {string} ext
 * @returns {string} category
 */
export function categoryFromExt(ext) {
  const map = {
    jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', avif: 'image',
    mp4: 'video', mkv: 'video', mov: 'video', avi: 'video', webm: 'video',
    mp3: 'audio', wav: 'audio', ogg: 'audio', aac: 'audio', flac: 'audio',
    pdf: 'pdf'
  };
  return map[ext?.toLowerCase()] || 'unknown';
}
