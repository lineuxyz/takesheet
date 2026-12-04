# Platform figures

**Read on 2026-12-03 from each network's own page. They age.** The same figures, with the link
behind each one, are in `presets.mjs`:

```bash
node <skill-dir>/scripts/presets.mjs --list
node <skill-dir>/scripts/presets.mjs --preset linkedin-video-ad
```

When the date above is more than a few months old, or the upload matters (a paid campaign), open
the network's page with the user and confirm. A figure marked **not confirmed** was not on a page
of the network itself; do not present it as a rule.

## Limits

| Preset | Shape | Size and rate | Length and file | Format |
|---|---|---|---|---|
| `instagram-reels` (organic) | between 1.91:1 and 9:16 | at least 720 px, at least 30 fps | maximum length **not confirmed** (blogs disagree) | MP4 is the takesheet default |
| `instagram-reels-ad` | 9:16 | 1440 x 2560 recommended | up to 15 min, up to 4 GB | MP4 or MOV; H.264, square pixels, fixed frame rate, progressive; AAC stereo at 128 kbps or more |
| `facebook-reels-ad` | 9:16 | 1440 x 2560 recommended | no maximum length stated, up to 4 GB | MP4, MOV or GIF |
| `linkedin-video` (organic, page) | between 1:2.4 and 2.4:1 | 256 x 144 to 4096 x 2304, 10 to 60 fps | 3 s to 10 min, 75 KB to 5 GB, 192 kbps to 30 Mbps | MP4, MKV, WebM. **MOV, AVI and QuickTime are rejected** |
| `linkedin-video-ad` | 16:9, 1:1, 4:5 (recommended), 9:16 | up to 1920 x 1080, 1920 x 1920, 1080 x 1350, 1080 x 1920 | 3 s to 30 min (15 to 30 s recommended), 75 KB to 500 MB | MP4; H.264 or VP8; **"less than 30 fps"** |
| `tiktok-ad` (in-feed) | 9:16 (recommended), 16:9, 1:1 | at least 540 x 960, 960 x 540, 640 x 640 | up to 10 min, up to 500 MB, 516 kbps or more | MP4, MOV, MPEG, 3GP, AVI |
| `youtube-shorts` | vertical; exact ratio **not confirmed** | up to 1080p | up to 3 minutes | MP4 is the takesheet default |
| `generic` | any | none | none | No platform figure at all. Read the network's page |

Not found on a page of the network itself, so not in the presets: organic Facebook Reels
specifications, organic TikTok upload specifications.

Two figures pull in opposite directions: organic Reels ask for at least 30 fps and the LinkedIn
ad page says less than 30. Whether exactly 30 passes on a LinkedIn ad is not confirmed, so the
`linkedin-video-ad` preset recommends 25 fps and `check-export.mjs` warns when an export for it is at
exactly 30. A broadcast rate counts as its round number against a minimum, so 29.97 fps passes
where 30 is asked; against a maximum it stays 29.97.

## Safe zones

| Where | Keep clear of text and logos | Status |
|---|---|---|
| Instagram Reels ad, Facebook Reels ad (9:16) | 14% at the top, 35% at the bottom, 6% on each side | Published by Meta |
| Organic Instagram Reels (9:16) | the same figures | takesheet applies the ad figures; Meta publishes none for organic |
| TikTok, YouTube Shorts, LinkedIn vertical (9:16) | the same figures | **takesheet default.** TikTok offers overlay files instead of numbers; pixel figures for TikTok and Shorts exist only on third-party pages |
| A vertical canvas that does not fill the screen (4:5, 2:3) | 5% on every side | **takesheet default.** No network publishes a zone for these shapes, and the Reels figures describe 9:16 only |
| Any non-vertical canvas | 5% on every side | **takesheet default**, no published figure |

On 1080 x 1920 the Meta figures leave x 65 to 1015 and y 269 to 1248. `presets.mjs` prints the
pixels for any canvas and names the source of each figure.

## Caption files

| Network | Takes a caption file | Note |
|---|---|---|
| LinkedIn (organic and ad) | SRT | The ad page says SRT, text only |
| YouTube | SRT, SBV, VTT and others | Shorts use the same uploader |
| Instagram Reels, Facebook Reels, TikTok | **not confirmed** | Burn the captions in and keep the SRT next to the video |

## Covers and thumbnails

- Instagram Reels: recommended cover 420 x 654 px; it cannot be edited after upload.
- LinkedIn video ad: thumbnail in JPG or PNG up to 2 MB, in the same shape as the video.

## AI labelling, as read on 2026-12-03

| Network | What its page says | Source |
|---|---|---|
| Instagram, Facebook | Meta shows an "AI info" label when it detects industry signals or when the poster declares. Its update of 2026-12-02 says realistic AI content posted without a label, and in some cases the profile, can lose eligibility for recommendation | about.fb.com, "Our approach to labeling AI-generated content and manipulated media" |
| YouTube | Realistic generated or altered content must be declared. Clearly unreal content and cosmetic adjustments need not be. Files with provenance data are labelled automatically. Repeated omission can lead to removal or suspension from the partner programme | support.google.com/youtube/answer/14328491 |
| TikTok | The guidelines in force since 2026-09-24 require labelling AI-generated or heavily edited content that shows realistic scenes or people. Unlabelled content can be removed, restricted or labelled by the platform. Automatic labelling from provenance data: **not confirmed** | tiktok.com/community-guidelines, Integrity and Authenticity |
| LinkedIn | Shows an icon on images and video signed with Content Credentials, naming the AI tool. States no explicit duty for the poster | linkedin.com/help/linkedin/answer/a6282984 |

The label is applied by the person who posts. This pack can only remind them.

## Not researched

Music licensing rules for business accounts on each network. Treat any music the user did not
make or license for this use as unsafe for an ad, and say that this pack did not check.
