// Platform presets. Every platform figure names the page it was read on and the date.
// These figures age: networks change their specs without notice. Read `checked` before trusting one.
// Figures that were only found on third-party blogs are left out and listed under `unconfirmed`.

export const CHECKED = '2026-12-03';

export const SOURCES = Object.freeze({
  'ig-help-reels': { title: 'Instagram Help Center: Reels requirements', url: 'https://help.instagram.com/1038071743007909', checked: CHECKED },
  'meta-ads-ig-reels': { title: 'Meta Ads Guide: Instagram Reels video', url: 'https://www.facebook.com/business/ads-guide/update/video/instagram-reels', checked: CHECKED },
  'meta-ads-fb-reels': { title: 'Meta Ads Guide: Facebook Reels video', url: 'https://www.facebook.com/business/ads-guide/update/video/facebook-facebook-reels', checked: CHECKED },
  'li-help-video': { title: 'LinkedIn Help: video specifications for Pages', url: 'https://www.linkedin.com/help/linkedin/answer/a1311816', checked: CHECKED },
  'li-ads-video': { title: 'LinkedIn Marketing Solutions Help: video ad specifications', url: 'https://www.linkedin.com/help/lms/answer/a424737', checked: CHECKED },
  'tiktok-ads-specs': { title: 'TikTok Ads Help: video ads specifications', url: 'https://ads.tiktok.com/help/article/video-ads-specifications', checked: CHECKED },
  'yt-shorts': { title: 'YouTube Help: Shorts', url: 'https://support.google.com/youtube/answer/10059070', checked: CHECKED },
  'yt-captions': { title: 'YouTube Help: supported subtitle and caption files', url: 'https://support.google.com/youtube/answer/2734698', checked: CHECKED },
  'meta-ai-label': { title: 'Meta: approach to labeling AI-generated content', url: 'https://about.fb.com/news/2024/04/metas-approach-to-labeling-ai-generated-content-and-manipulated-media/', checked: CHECKED },
  'yt-ai-label': { title: 'YouTube Help: disclosing altered or synthetic content', url: 'https://support.google.com/youtube/answer/14328491', checked: CHECKED },
  'tiktok-ai-label': { title: 'TikTok Community Guidelines: integrity and authenticity', url: 'https://www.tiktok.com/community-guidelines/en/integrity-authenticity', checked: CHECKED },
  'li-ai-label': { title: 'LinkedIn Help: Content Credentials', url: 'https://www.linkedin.com/help/linkedin/answer/a6282984', checked: CHECKED },
  'pack-default': { title: 'takesheet default, not a platform figure', url: null, checked: CHECKED },
});

// Meta publishes one safe zone for Reels ads: keep text and logos out of the top 14%, the bottom
// 35% and 6% on each side. It is the only vertical safe zone found on a platform's own page.
const META_REELS_ZONE = Object.freeze({ top: 0.14, bottom: 0.35, left: 0.06, right: 0.06 });
const PACK_MARGIN = 0.05;

const zone = (fractions, source, basis) => Object.freeze({ ...fractions, source, basis });
const packZone = (note) => ({
  vertical: zone(META_REELS_ZONE, 'pack-default', `${note} takesheet falls back to the Meta Reels ad zone for vertical video.`),
  other: zone({ top: PACK_MARGIN, bottom: PACK_MARGIN, left: PACK_MARGIN, right: PACK_MARGIN }, 'pack-default', `${note} takesheet keeps a 5% margin on every side.`),
});

const META_LABEL = Object.freeze({
  source: 'meta-ai-label',
  reminder: 'Meta shows an "AI info" label when it detects industry signals or when you declare it. Its update of 2026-12-02 says realistic AI content posted without a label, and in some cases the profile, can lose eligibility for recommendation. Declare realistic AI content when you post.',
});
const LINKEDIN_LABEL = Object.freeze({
  source: 'li-ai-label',
  reminder: 'LinkedIn shows a Content Credentials icon on media signed with C2PA and names the AI tool. The page read states no duty for the creator. Re-encoding a file can drop the C2PA manifest, so say in the post that the footage is AI-generated when it is realistic.',
});

export const PRESETS = Object.freeze([
  {
    id: 'instagram-reels',
    network: 'Instagram',
    placement: 'Reels, organic',
    recommended: [{ width: 1080, height: 1920, fps: 30 }],
    aspect: { min: 9 / 16, max: 1.91, source: 'ig-help-reels' },
    min_short_side: { value: 720, source: 'ig-help-reels' },
    fps: { min: 30, source: 'ig-help-reels' },
    containers: { allowed: ['mp4'], source: 'pack-default' },
    safe_zone: { vertical: zone(META_REELS_ZONE, 'meta-ads-ig-reels', 'Published for Reels ads; takesheet applies it to organic Reels too.'), other: packZone('No figure published for this shape.').other },
    cover: { width: 420, height: 654, source: 'ig-help-reels', note: 'Recommended cover size. The cover cannot be edited after upload.' },
    captions: { sidecar: null, note: 'Uploading a caption file to an organic Reel is not confirmed. Burn captions in and keep the SRT next to the video.' },
    ai_label: META_LABEL,
    unconfirmed: ['Maximum duration of an organic Reel: not on the page read; blogs disagree.'],
  },
  {
    id: 'instagram-reels-ad',
    network: 'Instagram',
    placement: 'Reels, ad',
    recommended: [{ width: 1440, height: 2560, fps: 30 }, { width: 1080, height: 1920, fps: 30 }],
    aspects: { allowed: ['9:16'], source: 'meta-ads-ig-reels' },
    duration_s: { min: 0, max: 900, source: 'meta-ads-ig-reels' },
    max_file_mb: { value: 4096, source: 'meta-ads-ig-reels' },
    containers: { allowed: ['mp4', 'mov'], source: 'meta-ads-ig-reels' },
    video_codecs: { allowed: ['h264'], source: 'meta-ads-ig-reels', note: 'Square pixels, fixed frame rate, progressive scan.' },
    audio: { codecs: ['aac'], min_kbps: 128, source: 'meta-ads-ig-reels' },
    safe_zone: { vertical: zone(META_REELS_ZONE, 'meta-ads-ig-reels', 'Published for Reels ads.'), other: packZone('No figure published for this shape.').other },
    captions: { sidecar: null, note: 'Burn captions in and keep the SRT next to the video.' },
    ai_label: META_LABEL,
    unconfirmed: [],
  },
  {
    id: 'facebook-reels-ad',
    network: 'Facebook',
    placement: 'Reels, ad',
    recommended: [{ width: 1440, height: 2560, fps: 30 }, { width: 1080, height: 1920, fps: 30 }],
    aspects: { allowed: ['9:16'], source: 'meta-ads-fb-reels' },
    max_file_mb: { value: 4096, source: 'meta-ads-fb-reels' },
    containers: { allowed: ['mp4', 'mov', 'gif'], source: 'meta-ads-fb-reels' },
    safe_zone: { vertical: zone(META_REELS_ZONE, 'meta-ads-fb-reels', 'Published for Facebook Reels ads (about 14%, 35% and 6%).'), other: packZone('No figure published for this shape.').other },
    captions: { sidecar: null, note: 'Burn captions in and keep the SRT next to the video.' },
    ai_label: META_LABEL,
    unconfirmed: ['Organic Facebook Reels specifications: not found on a Meta page.'],
  },
  {
    id: 'linkedin-video',
    network: 'LinkedIn',
    placement: 'Page video, organic',
    recommended: [{ width: 1080, height: 1080, fps: 30 }, { width: 1920, height: 1080, fps: 30 }, { width: 1080, height: 1350, fps: 30 }],
    aspect: { min: 1 / 2.4, max: 2.4, source: 'li-help-video' },
    resolution: { min_width: 256, min_height: 144, max_width: 4096, max_height: 2304, source: 'li-help-video' },
    fps: { min: 10, max: 60, source: 'li-help-video' },
    duration_s: { min: 3, max: 600, source: 'li-help-video' },
    max_file_mb: { value: 5120, source: 'li-help-video' },
    bitrate_kbps: { min: 192, max: 30000, source: 'li-help-video' },
    containers: { allowed: ['mp4', 'mkv', 'webm'], rejected: ['mov', 'avi', 'qt'], source: 'li-help-video', note: 'The page says AVI, QuickTime and MOV are no longer accepted.' },
    safe_zone: packZone('LinkedIn publishes no safe zone.'),
    captions: { sidecar: 'srt', note: 'Deliver an SRT file with the video.' },
    ai_label: LINKEDIN_LABEL,
    unconfirmed: [],
  },
  {
    id: 'linkedin-video-ad',
    network: 'LinkedIn',
    placement: 'Video ad',
    recommended: [{ width: 1080, height: 1350, fps: 25 }, { width: 1920, height: 1080, fps: 25 }, { width: 1080, height: 1080, fps: 25 }, { width: 1080, height: 1920, fps: 25 }],
    aspects: { allowed: ['16:9', '1:1', '4:5', '9:16'], max: { '16:9': [1920, 1080], '1:1': [1920, 1920], '4:5': [1080, 1350], '9:16': [1080, 1920] }, source: 'li-ads-video', note: '4:5 is the recommended shape.' },
    fps: { max: 30, max_exclusive: true, source: 'li-ads-video', note: 'The page says "less than 30 FPS". Whether exactly 30 passes is not confirmed.' },
    duration_s: { min: 3, max: 1800, source: 'li-ads-video', note: 'Recommended length: 15 to 30 seconds.' },
    max_file_mb: { value: 500, source: 'li-ads-video' },
    containers: { allowed: ['mp4'], source: 'li-ads-video' },
    video_codecs: { allowed: ['h264', 'vp8'], source: 'li-ads-video' },
    safe_zone: packZone('LinkedIn publishes no safe zone.'),
    captions: { sidecar: 'srt', note: 'SRT, text only. Thumbnail: JPG or PNG up to 2 MB in the same shape as the video.' },
    ai_label: LINKEDIN_LABEL,
    unconfirmed: ['Whether exactly 30 FPS is accepted in a video ad.'],
  },
  {
    id: 'tiktok-ad',
    network: 'TikTok',
    placement: 'In-feed ad',
    recommended: [{ width: 1080, height: 1920, fps: 30 }],
    aspects: { allowed: ['9:16', '16:9', '1:1'], min: { '9:16': [540, 960], '16:9': [960, 540], '1:1': [640, 640] }, source: 'tiktok-ads-specs', note: '9:16 is the recommended shape.' },
    duration_s: { max: 600, source: 'tiktok-ads-specs' },
    max_file_mb: { value: 500, source: 'tiktok-ads-specs' },
    bitrate_kbps: { min: 516, source: 'tiktok-ads-specs' },
    containers: { allowed: ['mp4', 'mov', 'mpeg', '3gp', 'avi'], source: 'tiktok-ads-specs' },
    safe_zone: packZone('TikTok gives no numbers on its page: it offers overlay files to download and says the zone depends on the shape and on the caption length.'),
    captions: { sidecar: null, note: 'Uploading a caption file is not confirmed. Burn captions in and keep the SRT next to the video.' },
    ai_label: { source: 'tiktok-ai-label', reminder: 'TikTok guidelines in force since 2026-09-24 require a label on AI-generated or heavily AI-edited content that shows realistic scenes or people. Unlabelled content can be removed, restricted or labelled by the platform. Turn the AI label on when you post.' },
    unconfirmed: ['Organic TikTok upload specifications: not found on a TikTok page.', 'Safe zone in pixels: third-party figures only.'],
  },
  {
    id: 'youtube-shorts',
    network: 'YouTube',
    placement: 'Shorts',
    recommended: [{ width: 1080, height: 1920, fps: 30 }],
    duration_s: { max: 180, source: 'yt-shorts' },
    max_short_side: { value: 1080, source: 'yt-shorts', note: 'Maximum resolution 1080p.' },
    orientation: { value: 'vertical', source: 'yt-shorts', note: 'The page says vertical and gives no exact ratio.' },
    containers: { allowed: ['mp4'], source: 'pack-default' },
    safe_zone: packZone('YouTube publishes no safe zone for Shorts.'),
    captions: { sidecar: 'srt', formats: ['srt', 'sbv', 'sub', 'mpsub', 'lrc', 'cap', 'smi', 'sami', 'rt', 'vtt', 'ttml', 'dfxp'], source: 'yt-captions', note: 'YouTube accepts caption files; the list is for YouTube uploads in general.' },
    ai_label: { source: 'yt-ai-label', reminder: 'YouTube requires you to disclose realistic content that was generated or altered with AI; clearly unrealistic content and cosmetic edits are exempt. Repeated failure to disclose can lead to removal or suspension from the partner programme. Answer the altered-content question when you upload.' },
    unconfirmed: ['Exact aspect ratio for Shorts.', 'Safe zone: third-party figures only.'],
  },
  {
    id: 'generic',
    network: 'Any other network',
    placement: 'No platform rules applied',
    recommended: [{ width: 1080, height: 1920, fps: 30 }, { width: 1080, height: 1080, fps: 30 }, { width: 1920, height: 1080, fps: 30 }],
    containers: { allowed: ['mp4'], source: 'pack-default' },
    safe_zone: packZone('No network selected.'),
    captions: { sidecar: 'srt', note: 'Burn captions in and deliver the SRT too: it works everywhere.' },
    ai_label: { source: 'pack-default', reminder: 'No network selected. If the footage is realistic and AI-generated, read the destination network\'s labelling rule before posting.' },
    unconfirmed: ['Everything: this preset carries no platform figure. Read the network\'s own specification page.'],
  },
]);

export const WEB_ENCODE_DEFAULT = Object.freeze({
  container: 'mp4', video_codec: 'h264', pixel_format: 'yuv420p', audio_codec: 'aac',
  note: 'MP4 with H.264, yuv420p and AAC, with the index at the start of the file (faststart), plays on every network listed here.',
  source: 'pack-default',
});

export const presetIds = () => PRESETS.map((p) => p.id);
export const findPreset = (id) => PRESETS.find((p) => p.id === id) ?? null;

const ASPECT_TOLERANCE = 0.01;
export const parseAspect = (label) => { const [w, h] = label.split(':').map(Number); return w / h; };
export const aspectLabelOf = (width, height, labels) => labels.find((l) => Math.abs(parseAspect(l) - width / height) <= ASPECT_TOLERANCE) ?? null;

// The published Reels zone describes a full-screen vertical video. 9:16 is 0.5625; 4:5 (0.8) and
// 2:3 (0.667) are shown with other interface around them and have no published zone.
const FULL_VERTICAL_MAX_RATIO = 0.6;
export const isFullVertical = (width, height) => width / height <= FULL_VERTICAL_MAX_RATIO;

// Broadcast rates sit a thousandth under the round number: 29.97 is delivered as "30 fps".
const NTSC_FACTOR = 1001 / 1000;
const NTSC_TOLERANCE = 0.01;

/** The round frame rate a broadcast rate stands for (29.97 -> 30, 23.976 -> 24); else the rate. */
export function nominalFps(fps) {
  const scaled = fps * NTSC_FACTOR;
  return Math.abs(scaled - Math.round(scaled)) <= NTSC_TOLERANCE ? Math.round(scaled) : fps;
}

/**
 * The safe zone of a preset for one canvas, in whole pixels. Margins round up, so the area never
 * grows. The vertical zone is used for full-screen vertical canvases only; any other shape gets
 * the preset's other zone, whose basis says when no figure is published for it.
 */
export function safeAreaFor(preset, width, height) {
  const z = isFullVertical(width, height) ? preset.safe_zone.vertical : preset.safe_zone.other;
  const top = Math.ceil(height * z.top - 1e-9);
  const bottom = Math.ceil(height * z.bottom - 1e-9);
  const left = Math.ceil(width * z.left - 1e-9);
  const right = Math.ceil(width * z.right - 1e-9);
  return {
    margins: { top, bottom, left, right },
    area: { x_min: left, x_max: width - right, y_min: top, y_max: height - bottom },
    fractions: { top: z.top, bottom: z.bottom, left: z.left, right: z.right },
    source: z.source,
    basis: z.basis,
  };
}

/** A preset with its sources expanded, and the safe zone resolved for a canvas when one is given. */
export function describePreset(preset, canvas) {
  const used = new Set(JSON.stringify(preset).match(/"source":"([^"]+)"/g)?.map((m) => m.slice(10, -1)) ?? []);
  const sources = Object.fromEntries([...used].sort().map((id) => [id, SOURCES[id]]));
  const size = canvas ?? preset.recommended[0];
  return { ...preset, safe_area: { canvas: { width: size.width, height: size.height }, ...safeAreaFor(preset, size.width, size.height) }, web_encode_default: WEB_ENCODE_DEFAULT, sources };
}
