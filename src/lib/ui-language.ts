export const languages = {en:"English",hi:"हिन्दी",te:"తెలుగు",kn:"ಕನ್ನಡ",ta:"தமிழ்"} as const;
export type UiLanguage = keyof typeof languages;
export const uiLanguageCookie = "noxtez_language";
export function normalizedUiLanguage(input: unknown): UiLanguage {
  return typeof input === "string" && Object.hasOwn(languages,input) ? input as UiLanguage : "en";
}

const english = {
  language:"Interface language", home:"Home", tools:"All tools", recent:"Recent", saved:"Saved tools",
  workspace:"Workspace", categories:"Categories", community:"Community", settings:"Settings",
  skip:"Skip to content", search:"Search {count} tools by name or task", about:"About", privacy:"Privacy", terms:"Terms", contact:"Contact",
  support:"Support Noxtez", donate:"Continue to Buy Me a Coffee",
  supportInfo:"If Noxtez helps you, you can support its development. This is optional.",
  close:"Close",
};
type Messages = {[K in keyof typeof english]:string};
export const uiMessages:Record<UiLanguage,Messages> = {
  en:english,
  hi:{language:"इंटरफ़ेस की भाषा",home:"होम",tools:"सभी टूल",recent:"हाल के टूल",saved:"सहेजे गए टूल",workspace:"कार्यस्थल",categories:"श्रेणियाँ",community:"समुदाय",settings:"सेटिंग्स",skip:"सीधे सामग्री पर जाएँ",search:"नाम या काम से {count} टूल खोजें",about:"परिचय",privacy:"गोपनीयता",terms:"शर्तें",contact:"संपर्क",support:"Noxtez का समर्थन करें",donate:"Buy Me a Coffee पर जाएँ",supportInfo:"अगर Noxtez आपके काम आता है, तो आप इसके विकास का समर्थन कर सकते हैं। यह वैकल्पिक है।",close:"बंद करें"},
  te:{language:"ఇంటర్‌ఫేస్ భాష",home:"హోమ్",tools:"అన్ని సాధనాలు",recent:"ఇటీవలి సాధనాలు",saved:"సేవ్ చేసిన సాధనాలు",workspace:"పని ప్రదేశం",categories:"వర్గాలు",community:"సమూహం",settings:"సెట్టింగ్‌లు",skip:"కంటెంట్‌కు వెళ్లండి",search:"పేరు లేదా పని ద్వారా {count} సాధనాలను వెతకండి",about:"గురించి",privacy:"గోప్యత",terms:"నిబంధనలు",contact:"సంప్రదించండి",support:"Noxtez కు మద్దతు ఇవ్వండి",donate:"Buy Me a Coffee కు వెళ్లండి",supportInfo:"Noxtez మీకు ఉపయోగపడితే, దాని అభివృద్ధికి మద్దతు ఇవ్వవచ్చు. ఇది ఐచ్ఛికం.",close:"మూసివేయండి"},
  kn:{language:"ಇಂಟರ್‌ಫೇಸ್ ಭಾಷೆ",home:"ಮುಖಪುಟ",tools:"ಎಲ್ಲಾ ಸಾಧನಗಳು",recent:"ಇತ್ತೀಚಿನ ಸಾಧನಗಳು",saved:"ಉಳಿಸಿದ ಸಾಧನಗಳು",workspace:"ಕಾರ್ಯಸ್ಥಳ",categories:"ವರ್ಗಗಳು",community:"ಸಮುದಾಯ",settings:"ಸೆಟ್ಟಿಂಗ್‌ಗಳು",skip:"ವಿಷಯಕ್ಕೆ ಹೋಗಿ",search:"ಹೆಸರು ಅಥವಾ ಕೆಲಸದ ಮೂಲಕ {count} ಸಾಧನಗಳನ್ನು ಹುಡುಕಿ",about:"ಕುರಿತು",privacy:"ಗೌಪ್ಯತೆ",terms:"ನಿಯಮಗಳು",contact:"ಸಂಪರ್ಕ",support:"Noxtez ಅನ್ನು ಬೆಂಬಲಿಸಿ",donate:"Buy Me a Coffee ಗೆ ಹೋಗಿ",supportInfo:"Noxtez ನಿಮಗೆ ಉಪಯುಕ್ತವಾಗಿದ್ದರೆ, ಅದರ ಅಭಿವೃದ್ಧಿಗೆ ಬೆಂಬಲ ನೀಡಬಹುದು. ಇದು ಐಚ್ಛಿಕ.",close:"ಮುಚ್ಚಿ"},
  ta:{language:"இடைமுக மொழி",home:"முகப்பு",tools:"அனைத்துக் கருவிகள்",recent:"சமீபத்திய கருவிகள்",saved:"சேமித்த கருவிகள்",workspace:"பணியிடம்",categories:"வகைகள்",community:"சமூகம்",settings:"அமைப்புகள்",skip:"நேரடியாக உள்ளடக்கத்திற்குச் செல்லவும்",search:"பெயர் அல்லது பணியின் மூலம் {count} கருவிகளைத் தேடுங்கள்",about:"அறிமுகம்",privacy:"தனியுரிமை",terms:"விதிமுறைகள்",contact:"தொடர்பு",support:"Noxtez ஐ ஆதரிக்கவும்",donate:"Buy Me a Coffee க்குச் செல்லவும்",supportInfo:"Noxtez உங்களுக்குப் பயனுள்ளதாக இருந்தால் அதன் வளர்ச்சிக்கு ஆதரவளிக்கலாம். இது விருப்பத்திற்குரியது.",close:"மூடு"},
};
