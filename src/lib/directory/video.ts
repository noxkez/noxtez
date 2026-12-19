import type {Definition} from "../catalog";

export const videoTools:Definition[]=[
  {
    id:"video-compress",title:"Video Compressor",category:"media",icon:"media",studio:"video-compress",input:"file",formats:["VIDEO"],output:"WebM",
    description:"Reduce video resolution or bitrate and compare the original and exported file sizes.",
    keywords:"compress shrink video smaller filesize bitrate quality phone webm mp4 reduce size",
    guide:"Open a browser-playable video up to 25 MB, 120 seconds and 1080p-class resolution. Choose quality or target size, then compare the actual WebM export. A smaller result is not guaranteed. Keep the tab visible until encoding finishes.",
  },
  {
    id:"video-resize",title:"Resize Video",category:"media",icon:"media",studio:"video-compress",input:"file",formats:["VIDEO"],output:"WebM",
    description:"Fit a video to smaller dimensions without stretching the frame.",
    keywords:"video resize resolution scale downsize dimension aspect ratio pixels height width 480p 720p",
    guide:"Choose a browser-playable video up to 25 MB, 120 seconds and 1080p-class resolution. Set the maximum output size and export WebM in a compatible browser.",
  },
  {
    id:"video-mute",title:"Mute Video",category:"media",icon:"media",studio:"video-compress",input:"file",formats:["VIDEO"],output:"WebM without audio",
    description:"Make a silent video copy by exporting without an audio track.",
    keywords:"video mute silent remove sound strip audio track remove music",
    guide:"Choose a browser-playable video up to 25 MB, 120 seconds and 1080p-class resolution. Export a separate WebM without audio. Your original stays unchanged.",
  },
  {
    id:"video-extract-audio",title:"Extract Audio from Video",category:"media",icon:"media",studio:"video-extract-audio",input:"file",formats:["VIDEO"],output:"WAV",
    description:"Save the audio track from a supported video as a WAV file.",
    keywords:"extract video sound convert video to wav audio track export offline",
    guide:"Choose a browser-decodable video up to 25 MB and 60 seconds. Preview its extracted audio and download the WAV. Videos without a decodable audio track cannot be converted.",
  },
  {
    id:"video-metadata",title:"Video Metadata Viewer",category:"media",icon:"media",studio:"video-inspection",input:"file",formats:["VIDEO"],output:"Video details / JSON",
    description:"Inspect the duration, dimensions, aspect ratio and size of a local video.",
    keywords:"video info dimensions duration metadata resolution aspect ratio size bitrate inspect mp4 webm",
    guide:"Open a browser-playable video up to 25 MB to inspect its properties. Values the browser does not expose are not guessed.",
  },
  {
    id:"video-contact-sheet",title:"Video Contact Sheet",category:"media",icon:"media",studio:"video-inspection",input:"file",formats:["VIDEO"],output:"PNG",
    description:"Capture evenly spaced moments in a timestamped grid for a quick visual overview.",
    keywords:"video storyboard contact sheet frame grid timestamp preview screenshots frames",
    guide:"Choose a seekable, browser-playable video up to 25 MB. Choose how many frames to sample, generate the sheet and download the PNG.",
  },
  {
    id:"video-thumbnails",title:"Video Thumbnail Extractor",category:"media",icon:"media",studio:"video-inspection",input:"file",formats:["VIDEO"],output:"ZIP of PNG frames",
    description:"Sample multiple frames from a video and download them as individual PNGs in a ZIP.",
    keywords:"video extract thumbnails frame sequence images png zip grab frames batch",
    guide:"Open a seekable, browser-playable video up to 25 MB and select a frame count. Review the sampled frames and download the archive.",
  },
];
