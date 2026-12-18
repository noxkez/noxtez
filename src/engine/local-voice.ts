export const speechLanguages = {
  te: { name: "Telugu", tag: "te-IN", examples: [
    "నమస్కారం! మీ అపాయింట్‌మెంట్ రేపు ఉదయం పది గంటలకు ఉంది.",
    "ధన్యవాదాలు! మీ సందేశం మాకు అందింది."
  ] },
  kn: { name: "Kannada", tag: "kn-IN", examples: [
    "ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ನಾಳೆ ಬೆಳಿಗ್ಗೆ ಹತ್ತು ಗಂಟೆಗೆ ಇದೆ.",
    "ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ಸಂದೇಶ ನಮಗೆ ತಲುಪಿದೆ."
  ] },
  hi: { name: "Hindi", tag: "hi-IN", examples: [
    "नमस्ते! आपकी अपॉइंटमेंट कल सुबह दस बजे है।",
    "धन्यवाद! हमें आपका संदेश मिल गया है।"
  ] },
  ta: { name: "Tamil", tag: "ta-IN", examples: [
    "வணக்கம்! உங்கள் சந்திப்பு நாளை காலை பத்து மணிக்கு உள்ளது.",
    "நன்றி! உங்கள் செய்தி எங்களுக்குக் கிடைத்தது."
  ] }
} as const;
export type SpeechLanguage = keyof typeof speechLanguages;
export function matchingLocalVoices<T extends {lang:string; localService:boolean; name:string}>(voices: readonly T[], language:SpeechLanguage): T[] {
  return voices.filter(voice=>voice.localService===true&&voice.lang.toLowerCase().split(/[-_]/)[0]===language)
    .sort((a,b)=>Number(b.lang.toLowerCase()===speechLanguages[language].tag.toLowerCase())-Number(a.lang.toLowerCase()===speechLanguages[language].tag.toLowerCase())||a.name.localeCompare(b.name));
}
