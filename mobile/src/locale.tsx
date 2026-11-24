import { createContext, useContext, type ReactNode } from "react";
import type { Language } from "./types";

const Locale = createContext<Language>("en");
export function LocaleProvider({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return <Locale.Provider value={language}>{children}</Locale.Provider>;
}
export function useLocale() {
  const language = useContext(Locale);
  return (text: string) => localize(text, language);
}
export function localize(text: string, language: Language) {
  if (language === "en") return text;
  return (
    phrases[text.trim().replace(/\s+/g, " ")]?.[language === "hi" ? 0 : 1] ??
    text
  );
}

export const phrases: Record<string, [string, string]> = {
  "Share this account ID with your administrator to get access:": [
    "पहुँच पाने के लिए यह खाता ID अपने प्रशासक को भेजें:",
    "ಪ್ರವೇಶ ಪಡೆಯಲು ಈ ಖಾತೆ ID ಅನ್ನು ನಿಮ್ಮ ನಿರ್ವಾಹಕರಿಗೆ ಕಳುಹಿಸಿ:",
  ],
  "Completed / resolved": ["पूरा / समाधान किया", "ಪೂರ್ಣಗೊಂಡ / ಪರಿಹರಿಸಿದ"],
  "Resolve with reason": ["कारण देकर समाधान करें", "ಕಾರಣ ನೀಡಿ ಪರಿಹರಿಸಿ"],
  "Resolution reason": ["समाधान का कारण", "ಪರಿಹಾರದ ಕಾರಣ"],
  "Confirm resolution": ["समाधान की पुष्टि करें", "ಪರಿಹಾರ ದೃಢೀಕರಿಸಿ"],
  "A resolution reason is required.": [
    "समाधान का कारण ज़रूरी है।",
    "ಪರಿಹಾರದ ಕಾರಣ ಅಗತ್ಯವಿದೆ.",
  ],
  "Interface language": ["ऐप की भाषा", "ಆ್ಯಪ್ ಭಾಷೆ"],
  "Response language & playback voice": [
    "उत्तर की भाषा और आवाज़",
    "ಉತ್ತರದ ಭಾಷೆ ಮತ್ತು ಧ್ವನಿ",
  ],
  "Next 7 days": ["अगले 7 दिन", "ಮುಂದಿನ 7 ದಿನಗಳು"],
  "Review report & source records": [
    "रिपोर्ट और मूल रिकॉर्ड जाँचें",
    "ವರದಿ ಮತ್ತು ಮೂಲ ದಾಖಲೆ ಪರಿಶೀಲಿಸಿ",
  ],
  "Choose a supervisor or clinician": [
    "पर्यवेक्षक या चिकित्सक चुनें",
    "ಮೇಲ್ವಿಚಾರಕ ಅಥವಾ ವೈದ್ಯರನ್ನು ಆಯ್ಕೆಮಾಡಿ",
  ],
  "Choose a worker": ["कार्यकर्ता चुनें", "ಕಾರ್ಯಕರ್ತರನ್ನು ಆಯ್ಕೆಮಾಡಿ"],
  "Workspace hidden while inactive.": [
    "ऐप निष्क्रिय होने पर कार्यक्षेत्र छिपा है।",
    "ಆ್ಯಪ್ ಸಕ್ರಿಯವಿಲ್ಲದಾಗ ಕಾರ್ಯಕ್ಷೇತ್ರ ಮರೆಮಾಡಲಾಗಿದೆ.",
  ],
  "Three steps, one accurate record.": [
    "तीन कदम, एक सही रिकॉर्ड।",
    "ಮೂರು ಹಂತಗಳು, ಒಂದು ಸರಿಯಾದ ದಾಖಲೆ.",
  ],
  "1. Dictate or type what happened.": [
    "1. क्या हुआ, बोलें या लिखें।",
    "1. ಏನಾಯಿತು ಎಂದು ಹೇಳಿ ಅಥವಾ ಬರೆಯಿರಿ.",
  ],
  "2. Choose the exact household and check every field.": [
    "2. सही घर चुनें और हर फ़ील्ड जाँचें।",
    "2. ಸರಿಯಾದ ಮನೆ ಆಯ್ಕೆಮಾಡಿ, ಎಲ್ಲ ಕ್ಷೇತ್ರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
  ],
  "3. Confirm, then sync. Reports count server-confirmed records only.": [
    "3. पुष्टि करें, फिर सिंक करें। रिपोर्ट में केवल सर्वर से पुष्टि किए रिकॉर्ड गिने जाते हैं।",
    "3. ದೃಢೀಕರಿಸಿ, ನಂತರ ಸಿಂಕ್ ಮಾಡಿ. ವರದಿಯಲ್ಲಿ ಸರ್ವರ್ ದೃಢೀಕೃತ ದಾಖಲೆಗಳನ್ನು ಮಾತ್ರ ಎಣಿಸಲಾಗುತ್ತದೆ.",
  ],
  "Clinical advice and automatic medical schedules are disabled until approved guidance and rules are available.":
    [
      "अनुमोदित मार्गदर्शन और नियम उपलब्ध होने तक स्वास्थ्य सलाह और स्वचालित चिकित्सा समय-सारणी बंद हैं।",
      "ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ನಿಯಮಗಳು ದೊರೆಯುವವರೆಗೆ ಆರೋಗ್ಯ ಸಲಹೆ ಮತ್ತು ಸ್ವಯಂಚಾಲಿತ ವೈದ್ಯಕೀಯ ವೇಳಾಪಟ್ಟಿ ನಿಷ್ಕ್ರಿಯವಾಗಿವೆ.",
    ],
  "Next on your route": ["आपके रास्ते में अगली मुलाक़ात", "ನಿಮ್ಮ ಮಾರ್ಗದ ಮುಂದಿನ ಭೇಟಿ"],
  "See all →": ["सभी देखें →", "ಎಲ್ಲವನ್ನೂ ನೋಡಿ →"],
  "Speak. Review.": ["बोलें। जाँचें।", "ಹೇಳಿ. ಪರಿಶೀಲಿಸಿ."],
  "Confirm.": ["पुष्टि करें।", "ದೃಢೀಕರಿಸಿ."],
  "Use the microphone below to transcribe with Wispr, or type. An installed Wispr Flow floating bubble can also insert text in this field.":
    [
      "नीचे के माइक्रोफ़ोन से Wispr द्वारा बोलकर लिखें, या टाइप करें। स्थापित Wispr Flow का फ़्लोटिंग बबल भी यहाँ पाठ डाल सकता है।",
      "ಕೆಳಗಿನ ಮೈಕ್ರೋಫೋನ್ ಮೂಲಕ Wispr ಬಳಸಿ ಪಠ್ಯಕ್ಕೆ ಪರಿವರ್ತಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ. ಸ್ಥಾಪಿತ Wispr Flow ತೇಲುವ ಬಬಲ್ ಕೂಡ ಈ ಕ್ಷೇತ್ರದಲ್ಲಿ ಪಠ್ಯ ಸೇರಿಸಬಹುದು.",
    ],
  "Text drafts are encrypted on this device. Wispr transcription and AI interpretation are separate services with separate consent. Offline speech recognition is not included.":
    [
      "पाठ के ड्राफ़्ट इस डिवाइस पर एन्क्रिप्टेड हैं। Wispr और AI अलग सेवाएँ हैं और दोनों के लिए अलग अनुमति चाहिए। ऑफ़लाइन आवाज़ पहचान उपलब्ध नहीं है।",
      "ಪಠ್ಯ ಕರಡುಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಎನ್‌ಕ್ರಿಪ್ಟ್ ಆಗಿವೆ. Wispr ಮತ್ತು AI ಪ್ರತ್ಯೇಕ ಸೇವೆಗಳು; ಪ್ರತ್ಯೇಕ ಒಪ್ಪಿಗೆ ಬೇಕು. ಆಫ್‌ಲೈನ್ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಇಲ್ಲ.",
    ],
  "Offline. Your text stays here; AI needs a connection.": [
    "ऑफ़लाइन। आपका पाठ यहीं रहेगा; AI के लिए इंटरनेट चाहिए।",
    "ಆಫ್‌ಲೈನ್. ನಿಮ್ಮ ಪಠ್ಯ ಇಲ್ಲೇ ಉಳಿಯುತ್ತದೆ; AIಗೆ ಸಂಪರ್ಕ ಬೇಕು.",
  ],
  "AI has not been enabled by your operator. Manual visit and follow-up forms still work.":
    [
      "संचालक ने AI चालू नहीं किया है। मुलाक़ात और फ़ॉलो-अप के फ़ॉर्म फिर भी काम करते हैं।",
      "ನಿರ್ವಾಹಕರು AI ಸಕ್ರಿಯಗೊಳಿಸಿಲ್ಲ. ಭೇಟಿ ಮತ್ತು ಅನುಸರಣೆ ನಮೂನೆಗಳು ಇನ್ನೂ ಕೆಲಸ ಮಾಡುತ್ತವೆ.",
    ],
  "No matching pending tasks.": [
    "कोई संबंधित लंबित कार्य नहीं।",
    "ಹೊಂದುವ ಬಾಕಿ ಕಾರ್ಯಗಳಿಲ್ಲ.",
  ],
  "Playback uses the chosen voice; it does not translate the text.": [
    "पाठ चुनी हुई आवाज़ में पढ़ा जाएगा; मूल नोट का अनुवाद नहीं होता।",
    "ಆಯ್ದ ಧ್ವನಿಯಲ್ಲಿ ಪಠ್ಯ ಓದಲಾಗುತ್ತದೆ; ಮೂಲ ಟಿಪ್ಪಣಿ ಅನುವಾದವಾಗುವುದಿಲ್ಲ.",
  ],
  "Only record information you are authorized to collect. New records belong to your assignment.":
    [
      "केवल वही जानकारी दर्ज करें जिसे एकत्र करने की अनुमति है। नए रिकॉर्ड आपके कार्यक्षेत्र के हैं।",
      "ಸಂಗ್ರಹಿಸಲು ನಿಮಗೆ ಅನುಮತಿ ಇರುವ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ದಾಖಲಿಸಿ. ಹೊಸ ದಾಖಲೆಗಳು ನಿಮ್ಮ ನಿಯೋಜನೆಗೆ ಸೇರಿವೆ.",
    ],
  "An assigned clinician must review routine-care eligibility before schedule proposals are available.":
    [
      "समय-सारणी का प्रस्ताव मिलने से पहले नियुक्त चिकित्सक को नियमित देखभाल की पात्रता जाँचनी होगी।",
      "ವೇಳಾಪಟ್ಟಿ ಪ್ರಸ್ತಾವನೆ ಲಭ್ಯವಾಗುವ ಮೊದಲು ನಿಯೋಜಿತ ವೈದ್ಯರು ಸಾಮಾನ್ಯ ಆರೈಕೆಯ ಅರ್ಹತೆ ಪರಿಶೀಲಿಸಬೇಕು.",
    ],
  "Firebase/Google processes your phone number for authentication and abuse prevention. SMS charges may apply. Only administrator-approved accounts can access care records.":
    [
      "Firebase/Google पहचान सत्यापन और दुरुपयोग रोकने के लिए आपका फ़ोन नंबर इस्तेमाल करता है। SMS शुल्क लग सकता है। केवल प्रशासक द्वारा अनुमोदित खाते देखभाल रिकॉर्ड खोल सकते हैं।",
      "Firebase/Google ದೃಢೀಕರಣ ಮತ್ತು ದುರುಪಯೋಗ ತಡೆಯಲು ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಬಳಸುತ್ತದೆ. SMS ಶುಲ್ಕ ಅನ್ವಯಿಸಬಹುದು. ನಿರ್ವಾಹಕರು ಅನುಮೋದಿಸಿದ ಖಾತೆಗಳು ಮಾತ್ರ ಆರೈಕೆ ದಾಖಲೆ ನೋಡಬಹುದು.",
    ],
  "Not an emergency or diagnostic service. Contact your ANM/PHC for clinical decisions.":
    [
      "यह आपात सहायता या निदान सेवा नहीं है। स्वास्थ्य संबंधी निर्णयों के लिए ANM/PHC से संपर्क करें।",
      "ಇದು ತುರ್ತು ನೆರವು ಅಥವಾ ರೋಗನಿರ್ಣಯ ಸೇವೆಯಲ್ಲ. ವೈದ್ಯಕೀಯ ನಿರ್ಧಾರಗಳಿಗೆ ANM/PHC ಸಂಪರ್ಕಿಸಿ.",
    ],
  "Assignments are verified by an administrator. A language change never changes your state or assignment.":
    [
      "कार्यक्षेत्र प्रशासक द्वारा सत्यापित है। भाषा बदलने से आपका राज्य या कार्यक्षेत्र नहीं बदलता।",
      "ನಿಯೋಜನೆಯನ್ನು ನಿರ್ವಾಹಕರು ದೃಢೀಕರಿಸುತ್ತಾರೆ. ಭಾಷೆ ಬದಲಿಸಿದರೂ ನಿಮ್ಮ ರಾಜ್ಯ ಅಥವಾ ನಿಯೋಜನೆ ಬದಲಾಗುವುದಿಲ್ಲ.",
    ],
  "Wispr handles speech input. Device playback uses the selected voice. Approved guidance is provided in your selected language.":
    [
      "Wispr आवाज़ को पाठ में बदलता है। डिवाइस चुनी हुई आवाज़ में पढ़ता है। अनुमोदित मार्गदर्शन आपकी चुनी भाषा में मिलता है।",
      "Wispr ಧ್ವನಿಯನ್ನು ಪಠ್ಯಕ್ಕೆ ಪರಿವರ್ತಿಸುತ್ತದೆ. ಸಾಧನವು ಆಯ್ದ ಧ್ವನಿಯಲ್ಲಿ ಓದುತ್ತದೆ. ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶನ ಆಯ್ದ ಭಾಷೆಯಲ್ಲಿ ದೊರೆಯುತ್ತದೆ.",
    ],
  "Only synchronized changes count in reports. Conflicts are kept here, never silently overwritten. Compare with the refreshed server record before discarding and re-entering a conflicting change.":
    [
      "रिपोर्ट में केवल सिंक किए बदलाव गिने जाते हैं। विरोधी बदलाव यहाँ सुरक्षित रहते हैं; बिना बताए पुराने रिकॉर्ड नहीं मिटते। हटाने और दोबारा दर्ज करने से पहले ताज़ा सर्वर रिकॉर्ड से तुलना करें।",
      "ಸಿಂಕ್ ಆದ ಬದಲಾವಣೆಗಳು ಮಾತ್ರ ವರದಿಯಲ್ಲಿ ಎಣಿಸಲ್ಪಡುತ್ತವೆ. ಸಂಘರ್ಷಗಳನ್ನು ಇಲ್ಲೇ ಉಳಿಸಲಾಗುತ್ತದೆ; ಮೌನವಾಗಿ ತಿದ್ದಲಾಗುವುದಿಲ್ಲ. ಸಂಘರ್ಷದ ಬದಲಾವಣೆ ತೆಗೆದು ಮತ್ತೆ ನಮೂದಿಸುವ ಮೊದಲು ಹೊಸ ಸರ್ವರ್ ದಾಖಲೆ ಜೊತೆ ಹೋಲಿಸಿ.",
    ],
  "SMS requires configured Twilio service and may incur charges. Notifications never include patient names or clinical details.":
    [
      "SMS के लिए Twilio की व्यवस्था चाहिए और शुल्क लग सकता है। सूचनाओं में रोगी के नाम या स्वास्थ्य विवरण नहीं होते।",
      "SMSಗೆ Twilio ಸೇವೆಯ ಸಂರಚನೆ ಬೇಕು; ಶುಲ್ಕ ಇರಬಹುದು. ಸೂಚನೆಗಳಲ್ಲಿ ರೋಗಿಯ ಹೆಸರು ಅಥವಾ ವೈದ್ಯಕೀಯ ವಿವರ ಇರುವುದಿಲ್ಲ.",
    ],
  "No match. Add this beneficiary in Families first.": [
    "मेल नहीं मिला। पहले इस लाभार्थी को परिवार में जोड़ें।",
    "ಹೊಂದಾಣಿಕೆ ಇಲ್ಲ. ಮೊದಲು ಈ ಫಲಾನುಭವಿಯನ್ನು ಕುಟುಂಬಗಳಲ್ಲಿ ಸೇರಿಸಿ.",
  ],
  "Check the household, date and details carefully. This records your work, not an AI diagnosis. Follow-up dates are worker-entered, not clinically calculated.":
    [
      "घर, तारीख और विवरण ध्यान से जाँचें। यह आपके काम का रिकॉर्ड है, AI का निदान नहीं। इस फ़ॉर्म में फ़ॉलो-अप की तारीख कार्यकर्ता चुनता है, चिकित्सकीय गणना नहीं होती।",
      "ಮನೆ, ದಿನಾಂಕ ಮತ್ತು ವಿವರಗಳನ್ನು ಜಾಗರೂಕತೆಯಿಂದ ಪರಿಶೀಲಿಸಿ. ಇದು ನಿಮ್ಮ ಕೆಲಸದ ದಾಖಲೆ, AI ರೋಗನಿರ್ಣಯವಲ್ಲ. ಈ ನಮೂನೆಯಲ್ಲಿ ಅನುಸರಣೆ ದಿನಾಂಕ ಕಾರ್ಯಕರ್ತರು ಆಯ್ಕೆಮಾಡುತ್ತಾರೆ; ವೈದ್ಯಕೀಯ ಲೆಕ್ಕಾಚಾರವಲ್ಲ.",
    ],
  "Reports need an online, synchronized record set. Sync pending drafts first.":
    [
      "रिपोर्ट के लिए ऑनलाइन, सिंक किए रिकॉर्ड चाहिए। पहले लंबित ड्राफ़्ट सिंक करें।",
      "ವರದಿಗೆ ಆನ್‌ಲೈನ್, ಸಿಂಕ್ ಆದ ದಾಖಲೆಗಳು ಬೇಕು. ಮೊದಲು ಬಾಕಿ ಕರಡು ಸಿಂಕ್ ಮಾಡಿ.",
    ],
  "confirmed visits, each backed by a record.": [
    "पुष्टि की गई मुलाक़ातें, हर एक का मूल रिकॉर्ड है।",
    "ದೃಢೀಕೃತ ಭೇಟಿಗಳು; ಪ್ರತಿಯೊಂದಕ್ಕೂ ಮೂಲ ದಾಖಲೆ ಇದೆ.",
  ],
  "No official incentive rates, claim status or payment system are connected. These counts describe confirmed work only.":
    [
      "कोई आधिकारिक प्रोत्साहन दर, दावा स्थिति या भुगतान प्रणाली नहीं जुड़ी है। ये आँकड़े केवल पुष्टि किए काम के हैं।",
      "ಅಧಿಕೃತ ಪ್ರೋತ್ಸಾಹಧನ ದರ, ಹಕ್ಕು ಸ್ಥಿತಿ ಅಥವಾ ಪಾವತಿ ವ್ಯವಸ್ಥೆ ಸಂಪರ್ಕಗೊಂಡಿಲ್ಲ. ಈ ಎಣಿಕೆಗಳು ದೃಢೀಕೃತ ಕೆಲಸದವು ಮಾತ್ರ.",
    ],
  "Completing a task does not invent a visit. Record the visit separately. Queued offline changes appear after synchronization.":
    [
      "कार्य पूरा करने से मुलाक़ात का रिकॉर्ड अपने-आप नहीं बनता। मुलाक़ात अलग दर्ज करें। ऑफ़लाइन बदलाव सिंक के बाद दिखते हैं।",
      "ಕಾರ್ಯ ಪೂರ್ಣಗೊಳಿಸಿದರೆ ಭೇಟಿ ದಾಖಲೆ ತಾನೇ ರಚನೆಯಾಗುವುದಿಲ್ಲ. ಭೇಟಿಯನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ದಾಖಲಿಸಿ. ಆಫ್‌ಲೈನ್ ಬದಲಾವಣೆಗಳು ಸಿಂಕ್ ನಂತರ ಕಾಣುತ್ತವೆ.",
    ],
  "SUPPORT, NOT RANKINGS": ["सहयोग, न कि रैंकिंग", "ನೆರವು, ಶ್ರೇಯಾಂಕವಲ್ಲ"],
  "Where is help": ["कहाँ सहायता", "ಎಲ್ಲಿ ನೆರವು"],
  "needed?": ["चाहिए?", "ಬೇಕು?"],
  "Only workers assigned to you are visible. Counts describe confirmed records, not worker performance.":
    [
      "केवल आपके नियुक्त कार्यकर्ता दिखते हैं। आँकड़े पुष्टि किए रिकॉर्ड बताते हैं, कार्यकर्ता का प्रदर्शन नहीं।",
      "ನಿಮಗೆ ನಿಯೋಜಿತ ಕಾರ್ಯಕರ್ತರು ಮಾತ್ರ ಕಾಣುತ್ತಾರೆ. ಎಣಿಕೆಗಳು ದೃಢೀಕೃತ ದಾಖಲೆಗಳವು, ಕಾರ್ಯಕರ್ತರ ಕಾರ್ಯಕ್ಷಮತೆಯವಲ್ಲ.",
    ],
  "Connect to load your current team.": [
    "अपनी टीम देखने के लिए इंटरनेट से जुड़ें।",
    "ನಿಮ್ಮ ತಂಡವನ್ನು ನೋಡಲು ಸಂಪರ್ಕಿಸಿ.",
  ],
  "Loading assigned workers…": [
    "नियुक्त कार्यकर्ता लोड हो रहे हैं…",
    "ನಿಯೋಜಿತ ಕಾರ್ಯಕರ್ತರನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  ],
  "Check whether this worker needs help resolving overdue follow-ups.": [
    "जाँचें कि क्या कार्यकर्ता को विलंबित फ़ॉलो-अप निपटाने में सहायता चाहिए।",
    "ಅವಧಿ ಮೀರಿದ ಅನುಸರಣೆ ನಿರ್ವಹಿಸಲು ಕಾರ್ಯಕರ್ತರಿಗೆ ನೆರವು ಬೇಕೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.",
  ],
  "No workers assigned yet. Ask your programme administrator to create an assignment.":
    [
      "अभी कोई कार्यकर्ता नियुक्त नहीं है। कार्यक्रम प्रशासक से नियुक्ति बनाने को कहें।",
      "ಇನ್ನೂ ಕಾರ್ಯಕರ್ತರ ನಿಯೋಜನೆ ಇಲ್ಲ. ಕಾರ್ಯಕ್ರಮ ನಿರ್ವಾಹಕರಿಗೆ ನಿಯೋಜನೆ ರಚಿಸಲು ತಿಳಿಸಿ.",
    ],
  "PROGRAMME ADMINISTRATION": ["कार्यक्रम प्रशासन", "ಕಾರ್ಯಕ್ರಮ ಆಡಳಿತ"],
  "Connect your team": ["अपनी टीम जोड़ें", "ನಿಮ್ಮ ತಂಡವನ್ನು ಸಂಪರ್ಕಿಸಿ"],
  "Provision phone-verified workers using the backend operator CLI. Administrators manage assignments without unrestricted access to patient records.":
    [
      "बैकएंड संचालक CLI से फ़ोन-सत्यापित खाते बनाएँ। प्रशासक नियुक्तियाँ संभालते हैं; उन्हें रोगी रिकॉर्ड का असीमित प्रवेश नहीं मिलता।",
      "ಬ್ಯಾಕ್‌ಎಂಡ್ ನಿರ್ವಾಹಕ CLI ಮೂಲಕ ಫೋನ್ ದೃಢೀಕೃತ ಖಾತೆ ರಚಿಸಿ. ನಿರ್ವಾಹಕರು ನಿಯೋಜನೆ ನಿರ್ವಹಿಸುತ್ತಾರೆ; ರೋಗಿ ದಾಖಲೆಗಳಿಗೆ ಅನಿಯಂತ್ರಿತ ಪ್ರವೇಶವಿಲ್ಲ.",
    ],
  "Record up to 90 seconds. Upload happens only after your permission. Audio is temporary on this device and converted on the backend; no raw audio is retained by ASHA Saathi.":
    [
      "अधिकतम 90 सेकंड रिकॉर्ड करें। आपकी अनुमति के बाद ही अपलोड होता है। आवाज़ डिवाइस पर अस्थायी है और बैकएंड पर बदली जाती है; ASHA Saathi मूल ऑडियो नहीं रखता।",
      "ಗರಿಷ್ಠ 90 ಸೆಕೆಂಡ್ ದಾಖಲಿಸಿ. ನಿಮ್ಮ ಅನುಮತಿ ನಂತರ ಮಾತ್ರ ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತದೆ. ಧ್ವನಿ ಸಾಧನದಲ್ಲಿ ತಾತ್ಕಾಲಿಕವಾಗಿದ್ದು ಬ್ಯಾಕ್‌ಎಂಡ್‌ನಲ್ಲಿ ಪರಿವರ್ತಿಸಲಾಗುತ್ತದೆ; ASHA Saathi ಮೂಲ ಧ್ವನಿ ಉಳಿಸಿಕೊಳ್ಳುವುದಿಲ್ಲ.",
    ],
  "The operator must configure approved Wispr API access.": [
    "संचालक को अनुमोदित Wispr API प्रवेश की व्यवस्था करनी होगी।",
    "ನಿರ್ವಾಹಕರು ಅನುಮೋದಿತ Wispr API ಪ್ರವೇಶ ಸಂರಚಿಸಬೇಕು.",
  ],
  "These connected workflows need internet. Your local visit drafts remain available.":
    [
      "इन कार्यों के लिए इंटरनेट चाहिए। आपके स्थानीय मुलाक़ात ड्राफ़्ट उपलब्ध रहते हैं।",
      "ಈ ಕಾರ್ಯವಿಧಾನಗಳಿಗೆ ಇಂಟರ್ನೆಟ್ ಬೇಕು. ನಿಮ್ಮ ಸ್ಥಳೀಯ ಭೇಟಿ ಕರಡುಗಳು ಲಭ್ಯವಿರುತ್ತವೆ.",
    ],
  "Only clinician-approved, versioned guidance for your state is shown. This is not a diagnosis or prescribing service. Use established emergency pathways for urgent concerns.":
    [
      "केवल आपके राज्य का चिकित्सक-अनुमोदित, संस्करण वाला मार्गदर्शन दिखता है। यह निदान या दवा लिखने की सेवा नहीं है। आपात स्थिति में स्थापित सहायता प्रक्रिया अपनाएँ।",
      "ನಿಮ್ಮ ರಾಜ್ಯಕ್ಕೆ ವೈದ್ಯರು ಅನುಮೋದಿಸಿದ, ಆವೃತ್ತಿಯ ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ಇದು ರೋಗನಿರ್ಣಯ ಅಥವಾ ಔಷಧ ಸೂಚಿಸುವ ಸೇವೆಯಲ್ಲ. ತುರ್ತು ಸಂದರ್ಭಗಳಲ್ಲಿ ನಿಗದಿತ ತುರ್ತು ನೆರವು ಕ್ರಮ ಅನುಸರಿಸಿ.",
    ],
  "No approved guidance yet. Your authorized clinician must review and approve the cited drafts.":
    [
      "अभी कोई अनुमोदित मार्गदर्शन नहीं है। अधिकृत चिकित्सक को स्रोत सहित ड्राफ़्ट जाँचकर अनुमोदित करने होंगे।",
      "ಇನ್ನೂ ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶನ ಇಲ್ಲ. ಅಧಿಕೃತ ವೈದ್ಯರು ಮೂಲ ಉಲ್ಲೇಖದ ಕರಡು ಪರಿಶೀಲಿಸಿ ಅನುಮೋದಿಸಬೇಕು.",
    ],
  "Newborn plans require date of birth, delivery setting, clinical routine-care review, and an approved state rule. Special-care babies need an individual clinician plan.":
    [
      "नवजात योजना के लिए जन्म तारीख, प्रसव स्थान, नियमित देखभाल की चिकित्सकीय समीक्षा और राज्य का अनुमोदित नियम चाहिए। विशेष देखभाल वाले शिशुओं के लिए चिकित्सक की व्यक्तिगत योजना चाहिए।",
      "ನವಜಾತ ಯೋಜನೆಗೆ ಜನ್ಮ ದಿನಾಂಕ, ಹೆರಿಗೆ ಸ್ಥಳ, ಸಾಮಾನ್ಯ ಆರೈಕೆಯ ವೈದ್ಯಕೀಯ ಪರಿಶೀಲನೆ ಮತ್ತು ಅನುಮೋದಿತ ರಾಜ್ಯ ನಿಯಮ ಬೇಕು. ವಿಶೇಷ ಆರೈಕೆ ಶಿಶುಗಳಿಗೆ ವೈದ್ಯರ ವೈಯಕ್ತಿಕ ಯೋಜನೆ ಬೇಕು.",
    ],
  "Internal evidence review, not official payment status. Configured rates are potential amounts subject to all documented eligibility conditions.":
    [
      "यह प्रमाणों की आंतरिक समीक्षा है, आधिकारिक भुगतान स्थिति नहीं। निर्धारित राशि संभावित है और सभी दर्ज पात्रता शर्तों पर निर्भर है।",
      "ಇದು ಪುರಾವೆಯ ಆಂತರಿಕ ಪರಿಶೀಲನೆ, ಅಧಿಕೃತ ಪಾವತಿ ಸ್ಥಿತಿಯಲ್ಲ. ಸಂರಚಿತ ಮೊತ್ತ ಸಂಭಾವ್ಯವಾಗಿದ್ದು ಎಲ್ಲ ದಾಖಲಿತ ಅರ್ಹತಾ ಷರತ್ತುಗಳಿಗೆ ಒಳಪಟ್ಟಿದೆ.",
    ],
  "Each report revision retains its source snapshot. Correct visit records and generate a new revision when corrections are requested.":
    [
      "हर रिपोर्ट संस्करण अपने मूल रिकॉर्ड का स्नैपशॉट रखता है। सुधार माँगे जाने पर मुलाक़ात रिकॉर्ड सुधारें और नया संस्करण बनाएँ।",
      "ಪ್ರತಿ ವರದಿ ಪರಿಷ್ಕರಣೆ ತನ್ನ ಮೂಲ ದಾಖಲೆ ಪ್ರತಿಯನ್ನು ಉಳಿಸುತ್ತದೆ. ತಿದ್ದುಪಡಿ ಕೇಳಿದಾಗ ಭೇಟಿ ದಾಖಲೆ ತಿದ್ದಿ ಹೊಸ ಪರಿಷ್ಕರಣೆ ರಚಿಸಿ.",
    ],
  "The persistent worker process must be running. Failed jobs can be retried from the web operations console after configuration is corrected.":
    [
      "बैकग्राउंड कार्य प्रक्रिया चालू होनी चाहिए। व्यवस्था सुधारने के बाद विफल कार्य वेब संचालन कंसोल से दोबारा चलाए जा सकते हैं।",
      "ಬ್ಯಾಕ್‌ಗ್ರೌಂಡ್ ಕಾರ್ಯ ಪ್ರಕ್ರಿಯೆ ಚಾಲನೆಯಲ್ಲಿರಬೇಕು. ಸಂರಚನೆ ಸರಿಪಡಿಸಿದ ನಂತರ ವಿಫಲ ಕಾರ್ಯಗಳನ್ನು ವೆಬ್ ಕಾರ್ಯಾಚರಣೆ ಕನ್ಸೋಲ್‌ನಿಂದ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಬಹುದು.",
    ],
  "Mobile number": ["मोबाइल नंबर", "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ"],
  "Mobile number · international format": [
    "मोबाइल नंबर · अंतरराष्ट्रीय प्रारूप",
    "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ · ಅಂತರರಾಷ್ಟ್ರೀಯ ರೂಪ",
  ],
  "SMS verification code": ["SMS सत्यापन कोड", "SMS ದೃಢೀಕರಣ ಕೋಡ್"],
  "Verify & continue": ["सत्यापन करके आगे बढ़ें", "ದೃಢೀಕರಿಸಿ ಮುಂದುವರಿಯಿರಿ"],
  "Send verification code": ["सत्यापन कोड भेजें", "ದೃಢೀಕರಣ ಕೋಡ್ ಕಳುಹಿಸಿ"],
  "Use another number / resend": [
    "दूसरा नंबर / दोबारा भेजें",
    "ಬೇರೆ ಸಂಖ್ಯೆ / ಮತ್ತೆ ಕಳುಹಿಸಿ",
  ],
  "Check your messages": ["अपने संदेश देखें", "ನಿಮ್ಮ ಸಂದೇಶಗಳನ್ನು ನೋಡಿ"],
  "Welcome, care starts here": [
    "स्वागत है, देखभाल यहाँ से शुरू होती है",
    "ಸ್ವಾಗತ, ಆರೈಕೆ ಇಲ್ಲಿಂದ ಆರಂಭವಾಗುತ್ತದೆ",
  ],
  "I accept phone verification": [
    "फ़ोन सत्यापन स्वीकार है",
    "ಫೋನ್ ದೃಢೀಕರಣಕ್ಕೆ ಒಪ್ಪುತ್ತೇನೆ",
  ],
  "Accepted · phone verification notice": [
    "फ़ोन सत्यापन सूचना स्वीकार की",
    "ಫೋನ್ ದೃಢೀಕರಣ ಸೂಚನೆಗೆ ಒಪ್ಪಲಾಗಿದೆ",
  ],
  "A COMPANION FOR COMMUNITY CARE": [
    "समुदाय की देखभाल का साथी",
    "ಸಮುದಾಯ ಆರೈಕೆಯ ಸಂಗಾತಿ",
  ],
  "YOUR FIELDWORK COMPANION": [
    "आपके क्षेत्र कार्य का साथी",
    "ನಿಮ್ಮ ಕ್ಷೇತ್ರ ಕಾರ್ಯದ ಸಂಗಾತಿ",
  ],
  "One visit. In your own words.": [
    "एक मुलाक़ात। अपने शब्दों में।",
    "ಒಂದು ಭೇಟಿ. ನಿಮ್ಮದೇ ಮಾತುಗಳಲ್ಲಿ.",
  ],
  "In-app Wispr voice input": [
    "ऐप में Wispr आवाज़ इनपुट",
    "ಆ್ಯಪ್‌ನಲ್ಲೇ Wispr ಧ್ವನಿ ಇನ್‌ಪುಟ್",
  ],
  "Record voice note": ["आवाज़ नोट रिकॉर्ड करें", "ಧ್ವನಿ ಟಿಪ್ಪಣಿ ದಾಖಲಿಸಿ"],
  "Stop recording": ["रिकॉर्डिंग रोकें", "ಧ್ವನಿ ದಾಖಲೆ ನಿಲ್ಲಿಸಿ"],
  "Transcribe with Wispr": [
    "Wispr से लिखित पाठ बनाएँ",
    "Wispr ಮೂಲಕ ಪಠ್ಯಕ್ಕೆ ಪರಿವರ್ತಿಸಿ",
  ],
  "Discard recording": ["रिकॉर्डिंग हटाएँ", "ಧ್ವನಿ ದಾಖಲೆ ತೆಗೆದುಹಾಕಿ"],
  "Allow this recording to be sent to Wispr": [
    "यह रिकॉर्डिंग Wispr को भेजने की अनुमति दें",
    "ಈ ಧ್ವನಿ ದಾಖಲೆಯನ್ನು Wisprಗೆ ಕಳುಹಿಸಲು ಅನುಮತಿಸಿ",
  ],
  "Allowed for this recording · send to Wispr": [
    "इस रिकॉर्डिंग के लिए अनुमति · Wispr को भेजें",
    "ಈ ದಾಖಲೆಗೆ ಅನುಮತಿ · Wisprಗೆ ಕಳುಹಿಸಿ",
  ],
  "Visit notes or a request": ["मुलाक़ात के नोट या अनुरोध", "ಭೇಟಿ ಟಿಪ್ಪಣಿ ಅಥವಾ ವಿನಂತಿ"],
  "Prepare a draft": ["ड्राफ़्ट तैयार करें", "ಕರಡು ತಯಾರಿಸಿ"],
  "Allow this transcript to be sent to the AI service": [
    "यह पाठ AI सेवा को भेजने की अनुमति दें",
    "ಈ ಪಠ್ಯವನ್ನು AI ಸೇವೆಗೆ ಕಳುಹಿಸಲು ಅನುಮತಿಸಿ",
  ],
  "Allowed for this request · send transcript to the AI service": [
    "इस अनुरोध के लिए अनुमति · AI सेवा को पाठ भेजें",
    "ಈ ವಿನಂತಿಗೆ ಅನುಮತಿ · AI ಸೇವೆಗೆ ಪಠ್ಯ ಕಳುಹಿಸಿ",
  ],
  "Review all fields": ["सभी फ़ील्ड जाँचें", "ಎಲ್ಲ ಕ್ಷೇತ್ರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ"],
  "ASSISTANT RESULT · REVIEW REQUIRED": [
    "सहायक का परिणाम · जाँच ज़रूरी",
    "ಸಹಾಯಕ ಫಲಿತಾಂಶ · ಪರಿಶೀಲನೆ ಅಗತ್ಯ",
  ],
  "Stop speaking": ["बोलना रोकें", "ಮಾತು ನಿಲ್ಲಿಸಿ"],
  "Read result aloud (original text)": ["मूल पाठ सुनें", "ಮೂಲ ಪಠ್ಯವನ್ನು ಕೇಳಿ"],
  "NOTHING IS FINAL UNTIL YOU CONFIRM": [
    "आपकी पुष्टि के बिना कुछ अंतिम नहीं है",
    "ನಿಮ್ಮ ದೃಢೀಕರಣವಿಲ್ಲದೆ ಯಾವುದೂ ಅಂತಿಮವಲ್ಲ",
  ],
  "Review your visit": ["अपनी मुलाक़ात जाँचें", "ನಿಮ್ಮ ಭೇಟಿಯನ್ನು ಪರಿಶೀಲಿಸಿ"],
  "Plan a follow-up": ["अगली मुलाक़ात की योजना बनाएँ", "ಮುಂದಿನ ಭೇಟಿಯ ಯೋಜನೆ ಮಾಡಿ"],
  "Find the beneficiary": ["लाभार्थी खोजें", "ಫಲಾನುಭವಿಯನ್ನು ಹುಡುಕಿ"],
  "Name or household": ["नाम या परिवार संख्या", "ಹೆಸರು ಅಥವಾ ಕುಟುಂಬ ಸಂಖ್ಯೆ"],
  "Care programme": ["देखभाल कार्यक्रम", "ಆರೈಕೆ ಕಾರ್ಯಕ್ರಮ"],
  Antenatal: ["गर्भावस्था देखभाल", "ಗರ್ಭಾವಸ್ಥೆಯ ಆರೈಕೆ"],
  Newborn: ["नवजात", "ನವಜಾತ ಶಿಶು"],
  Immunization: ["टीकाकरण", "ಲಸಿಕಾಕರಣ"],
  General: ["सामान्य", "ಸಾಮಾನ್ಯ"],
  "Visit date · YYYY-MM-DD": [
    "मुलाक़ात की तारीख · YYYY-MM-DD",
    "ಭೇಟಿ ದಿನಾಂಕ · YYYY-MM-DD",
  ],
  "Follow-up date · YYYY-MM-DD": [
    "अगली मुलाक़ात की तारीख · YYYY-MM-DD",
    "ಮುಂದಿನ ಭೇಟಿ ದಿನಾಂಕ · YYYY-MM-DD",
  ],
  "Use today's date": ["आज की तारीख लें", "ಇಂದಿನ ದಿನಾಂಕ ಬಳಸಿ"],
  "Follow-up activity": ["अगली मुलाक़ात का कार्य", "ಮುಂದಿನ ಭೇಟಿ ಚಟುವಟಿಕೆ"],
  "Completed activities, observations, counselling or referral": [
    "पूरा कार्य, अवलोकन, सलाह या रेफ़रल",
    "ಪೂರ್ಣಗೊಂಡ ಚಟುವಟಿಕೆ, ಗಮನಿಸಿದ ಮಾಹಿತಿ, ಸಲಹೆ ಅಥವಾ ರೆಫರಲ್",
  ],
  "Referral facility": ["रेफ़रल स्वास्थ्य केंद्र", "ರೆಫರಲ್ ಆರೋಗ್ಯ ಕೇಂದ್ರ"],
  "Confirm & save": ["पुष्टि करके सहेजें", "ದೃಢೀಕರಿಸಿ ಉಳಿಸಿ"],
  Cancel: ["रद्द करें", "ರದ್ದುಮಾಡಿ"],
  Save: ["सहेजें", "ಉಳಿಸಿ"],
  Close: ["बंद करें", "ಮುಚ್ಚಿ"],
  Dismiss: ["हटाएँ", "ತೆಗೆದುಹಾಕಿ"],
  Refresh: ["ताज़ा करें", "ನವೀಕರಿಸಿ"],
  "Try again": ["फिर प्रयास करें", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"],
  "Sign out": ["साइन आउट", "ಸೈನ್ ಔಟ್"],
  "PEOPLE, NOT PAPERWORK": [
    "परिवार पहले, कागज़ी काम बाद में",
    "ಜನರಿಗೆ ಆದ್ಯತೆ, ಕಾಗದದ ಕೆಲಸಕ್ಕಲ್ಲ",
  ],
  "Your families": ["आपके परिवार", "ನಿಮ್ಮ ಕುಟುಂಬಗಳು"],
  "Search assigned beneficiaries": [
    "अपने निर्धारित लाभार्थी खोजें",
    "ನಿಯೋಜಿತ ಫಲಾನುಭವಿಗಳನ್ನು ಹುಡುಕಿ",
  ],
  "Name or household identifier": [
    "नाम या परिवार पहचान संख्या",
    "ಹೆಸರು ಅಥವಾ ಕುಟುಂಬ ಗುರುತು",
  ],
  "+ Add a beneficiary": ["+ लाभार्थी जोड़ें", "+ ಫಲಾನುಭವಿ ಸೇರಿಸಿ"],
  "Add a beneficiary": ["लाभार्थी जोड़ें", "ಫಲಾನುಭವಿ ಸೇರಿಸಿ"],
  "Full name": ["पूरा नाम", "ಪೂರ್ಣ ಹೆಸರು"],
  "Household identifier": ["परिवार पहचान संख्या", "ಕುಟುಂಬ ಗುರುತು"],
  "Village / locality": ["गाँव / क्षेत्र", "ಗ್ರಾಮ / ಪ್ರದೇಶ"],
  "Name aliases in other languages (comma-separated)": [
    "अन्य भाषाओं में नाम (कॉमा से अलग)",
    "ಇತರ ಭಾಷೆಗಳ ಹೆಸರುಗಳು (ಅಲ್ಪವಿರಾಮದಿಂದ ಬೇರ್ಪಡಿಸಿ)",
  ],
  "Date of birth · YYYY-MM-DD": [
    "जन्म तारीख · YYYY-MM-DD",
    "ಜನ್ಮ ದಿನಾಂಕ · YYYY-MM-DD",
  ],
  "Institutional delivery": ["स्वास्थ्य संस्थान में प्रसव", "ಆರೋಗ್ಯ ಸಂಸ್ಥೆಯಲ್ಲಿ ಹೆರಿಗೆ"],
  "Home delivery": ["घर में प्रसव", "ಮನೆಯಲ್ಲಿ ಹೆರಿಗೆ"],
  "Confirm beneficiary": ["लाभार्थी की पुष्टि करें", "ಫಲಾನುಭವಿಯನ್ನು ದೃಢೀಕರಿಸಿ"],
  History: ["इतिहास", "ಇತಿಹಾಸ"],
  "Record visit": ["मुलाक़ात दर्ज करें", "ಭೇಟಿ ದಾಖಲಿಸಿ"],
  "CONFIRMED VISIT HISTORY": ["पुष्ट मुलाक़ातों का इतिहास", "ದೃಢೀಕೃತ ಭೇಟಿಗಳ ಇತಿಹಾಸ"],
  "Correct notes": ["नोट सुधारें", "ಟಿಪ್ಪಣಿ ಸರಿಪಡಿಸಿ"],
  "Corrected notes": ["सुधारे गए नोट", "ಸರಿಪಡಿಸಿದ ಟಿಪ್ಪಣಿ"],
  "Reason for correction": ["सुधार का कारण", "ತಿದ್ದುಪಡಿಯ ಕಾರಣ"],
  "Confirm correction": ["सुधार की पुष्टि करें", "ತಿದ್ದುಪಡಿ ದೃಢೀಕರಿಸಿ"],
  "Cancel correction": ["सुधार रद्द करें", "ತಿದ್ದುಪಡಿ ರದ್ದುಮಾಡಿ"],
  "ONE HOUSEHOLD AT A TIME": ["एक समय पर एक परिवार", "ಒಂದು ಸಲ ಒಂದು ಕುಟುಂಬ"],
  "Your schedule": ["आपकी कार्यसूची", "ನಿಮ್ಮ ವೇಳಾಪಟ್ಟಿ"],
  Today: ["आज", "ಇಂದು"],
  Overdue: ["विलंबित", "ಬಾಕಿ ಉಳಿದ"],
  "All pending": ["सभी बाकी काम", "ಎಲ್ಲ ಬಾಕಿ ಕೆಲಸ"],
  Completed: ["पूरा हुआ", "ಪೂರ್ಣಗೊಂಡಿದೆ"],
  "Mark completed": ["पूरा हुआ चिह्नित करें", "ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಿ"],
  Reschedule: ["तारीख बदलें", "ದಿನಾಂಕ ಬದಲಿಸಿ"],
  "New date · YYYY-MM-DD": ["नई तारीख · YYYY-MM-DD", "ಹೊಸ ದಿನಾಂಕ · YYYY-MM-DD"],
  "Why is the date changing?": ["तारीख क्यों बदल रही है?", "ದಿನಾಂಕ ಏಕೆ ಬದಲಾಗುತ್ತಿದೆ?"],
  "Confirm new date": ["नई तारीख की पुष्टि करें", "ಹೊಸ ದಿನಾಂಕ ದೃಢೀಕರಿಸಿ"],
  "YOUR WORK, CLEARLY COUNTED": ["आपके काम की स्पष्ट गिनती", "ನಿಮ್ಮ ಕೆಲಸದ ಸ್ಪಷ್ಟ ಲೆಕ್ಕ"],
  "Activity reports": ["कार्य रिपोर्ट", "ಚಟುವಟಿಕೆ ವರದಿಗಳು"],
  "From · YYYY-MM-DD": ["से · YYYY-MM-DD", "ಇಂದ · YYYY-MM-DD"],
  "Through · YYYY-MM-DD": ["तक · YYYY-MM-DD", "ವರೆಗೆ · YYYY-MM-DD"],
  "Generate draft report": ["ड्राफ़्ट रिपोर्ट बनाएँ", "ಕರಡು ವರದಿ ರಚಿಸಿ"],
  "Save report revision for review": [
    "जाँच के लिए रिपोर्ट संस्करण सहेजें",
    "ಪರಿಶೀಲನೆಗಾಗಿ ವರದಿ ಆವೃತ್ತಿ ಉಳಿಸಿ",
  ],
  "Queue report generation in background": [
    "पृष्ठभूमि में रिपोर्ट बनाने का अनुरोध दें",
    "ಹಿನ್ನೆಲೆಯಲ್ಲಿ ವರದಿ ರಚನೆಗೆ ವಿನಂತಿಸಿ",
  ],
  "Show source visit records": [
    "स्रोत मुलाक़ात रिकॉर्ड दिखाएँ",
    "ಮೂಲ ಭೇಟಿ ದಾಖಲೆಗಳನ್ನು ತೋರಿಸಿ",
  ],
  "Hide source records": ["स्रोत रिकॉर्ड छिपाएँ", "ಮೂಲ ದಾಖಲೆಗಳನ್ನು ಮರೆಮಾಡಿ"],
  "Export / share English PDF": [
    "अंग्रेज़ी PDF निर्यात / साझा करें",
    "ಇಂಗ್ಲಿಷ್ PDF ರಫ್ತು / ಹಂಚಿಕೊಳ್ಳಿ",
  ],
  "Activity evidence, not payment promises.": [
    "कार्य का प्रमाण, भुगतान का वादा नहीं।",
    "ಚಟುವಟಿಕೆಯ ಸಾಕ್ಷ್ಯ, ಪಾವತಿಯ ಭರವಸೆಯಲ್ಲ.",
  ],
  "YOUR WORKSPACE": ["आपका कार्यक्षेत्र", "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ"],
  "Language & account": ["भाषा और खाता", "ಭಾಷೆ ಮತ್ತು ಖಾತೆ"],
  "Interface language (navigation & home)": [
    "ऐप इंटरफ़ेस की भाषा",
    "ಆ್ಯಪ್ ಇಂಟರ್‌ಫೇಸ್ ಭಾಷೆ",
  ],
  "Dictation / interpretation language": [
    "बोलने / समझने की भाषा",
    "ಮಾತು / ಅರ್ಥೈಸುವ ಭಾಷೆ",
  ],
  "Spoken playback voice": ["सुनने की आवाज़", "ಕೇಳುವ ಧ್ವನಿ"],
  "Report language": ["रिपोर्ट की भाषा", "ವರದಿ ಭಾಷೆ"],
  "Save language preferences": ["भाषा पसंद सहेजें", "ಭಾಷೆ ಆಯ್ಕೆ ಉಳಿಸಿ"],
  "Reminder preferences": ["अनुस्मारक पसंद", "ಜ್ಞಾಪನೆ ಆಯ್ಕೆಗಳು"],
  "Device reminders: enabled": ["फ़ोन अनुस्मारक: चालू", "ಫೋನ್ ಜ್ಞಾಪನೆಗಳು: ಸಕ್ರಿಯ"],
  "Device reminders: disabled": ["फ़ोन अनुस्मारक: बंद", "ಫೋನ್ ಜ್ಞಾಪನೆಗಳು: ನಿಷ್ಕ್ರಿಯ"],
  "SMS reminders: opted in": ["SMS अनुस्मारक: अनुमति है", "SMS ಜ್ಞಾಪನೆಗಳು: ಅನುಮತಿ ಇದೆ"],
  "SMS reminders: not opted in": [
    "SMS अनुस्मारक: अनुमति नहीं",
    "SMS ಜ್ಞಾಪನೆಗಳು: ಅನುಮತಿ ಇಲ್ಲ",
  ],
  "Enable notifications on this device": [
    "इस फ़ोन पर सूचनाएँ चालू करें",
    "ಈ ಫೋನ್‌ನಲ್ಲಿ ಸೂಚನೆಗಳನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಿ",
  ],
  "Save reminder preferences": ["अनुस्मारक पसंद सहेजें", "ಜ್ಞಾಪನೆ ಆಯ್ಕೆ ಉಳಿಸಿ"],
  "Sync now": ["अभी सिंक करें", "ಈಗ ಸಿಂಕ್ ಮಾಡಿ"],
  "Discard this local change": [
    "यह स्थानीय बदलाव हटाएँ",
    "ಈ ಸ್ಥಳೀಯ ಬದಲಾವಣೆ ತೆಗೆದುಹಾಕಿ",
  ],
  "Activity history": ["कार्य इतिहास", "ಚಟುವಟಿಕೆ ಇತಿಹಾಸ"],
  "Load recent audit events": [
    "हाल का बदलाव इतिहास देखें",
    "ಇತ್ತೀಚಿನ ಬದಲಾವಣೆ ಇತಿಹಾಸ ನೋಡಿ",
  ],
  "CONNECTED FIELDWORK": ["जुड़ा हुआ क्षेत्र कार्य", "ಸಂಪರ್ಕಿತ ಕ್ಷೇತ್ರ ಕಾರ್ಯ"],
  "More tools": ["और उपकरण", "ಇನ್ನಷ್ಟು ಸಾಧನಗಳು"],
  "Approved guidance": ["स्वीकृत मार्गदर्शन", "ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶನ"],
  "Care plans": ["देखभाल योजनाएँ", "ಆರೈಕೆ ಯೋಜನೆಗಳು"],
  Referrals: ["रेफ़रल", "ರೆಫರಲ್‌ಗಳು"],
  "Activity evidence": ["कार्य प्रमाण", "ಚಟುವಟಿಕೆ ಸಾಕ್ಷ್ಯ"],
  "Report review": ["रिपोर्ट जाँच", "ವರದಿ ಪರಿಶೀಲನೆ"],
  Notifications: ["सूचनाएँ", "ಸೂಚನೆಗಳು"],
  "Support & corrections": ["सहायता और सुधार", "ಸಹಾಯ ಮತ್ತು ತಿದ್ದುಪಡಿಗಳು"],
  Operations: ["संचालन", "ಕಾರ್ಯಾಚರಣೆ"],
  "Open official source": ["आधिकारिक स्रोत खोलें", "ಅಧಿಕೃತ ಮೂಲ ತೆರೆಯಿರಿ"],
  "Show approved follow-up proposals": [
    "स्वीकृत अगली मुलाक़ात प्रस्ताव दिखाएँ",
    "ಅನುಮೋದಿತ ಮುಂದಿನ ಭೇಟಿ ಪ್ರಸ್ತಾವನೆ ತೋರಿಸಿ",
  ],
  "Clinical review note": ["चिकित्सकीय जाँच का नोट", "ವೈದ್ಯಕೀಯ ಪರಿಶೀಲನೆ ಟಿಪ್ಪಣಿ"],
  "Approve for routine newborn schedule": [
    "नियमित नवजात कार्यसूची के लिए स्वीकृति दें",
    "ನಿಯಮಿತ ನವಜಾತ ವೇಳಾಪಟ್ಟಿಗೆ ಅನುಮೋದಿಸಿ",
  ],
  "Requires individual clinical plan": [
    "व्यक्तिगत चिकित्सकीय योजना चाहिए",
    "ವೈಯಕ್ತಿಕ ವೈದ್ಯಕೀಯ ಯೋಜನೆ ಅಗತ್ಯ",
  ],
  "Open schedule source": ["कार्यसूची का स्रोत खोलें", "ವೇಳಾಪಟ್ಟಿ ಮೂಲ ತೆರೆಯಿರಿ"],
  "Confirm these follow-ups": [
    "इन अगली मुलाक़ातों की पुष्टि करें",
    "ಈ ಮುಂದಿನ ಭೇಟಿಗಳನ್ನು ದೃಢೀಕರಿಸಿ",
  ],
  "Record a sent referral": ["भेजा गया रेफ़रल दर्ज करें", "ಕಳುಹಿಸಿದ ರೆಫರಲ್ ದಾಖಲಿಸಿ"],
  "Reason / referral observations": [
    "कारण / रेफ़रल अवलोकन",
    "ಕಾರಣ / ರೆಫರಲ್ ಗಮನಿಸಿದ ಮಾಹಿತಿ",
  ],
  "Confirm today's referral": ["आज के रेफ़रल की पुष्टि करें", "ಇಂದಿನ ರೆಫರಲ್ ದೃಢೀಕರಿಸಿ"],
  "Clinical referral update": ["चिकित्सकीय रेफ़रल अपडेट", "ವೈದ್ಯಕೀಯ ರೆಫರಲ್ ನವೀಕರಣ"],
  "Acknowledge referral": ["रेफ़रल प्राप्ति स्वीकार करें", "ರೆಫರಲ್ ಸ್ವೀಕರಿಸಿ"],
  "Complete referral": ["रेफ़रल पूरा करें", "ರೆಫರಲ್ ಪೂರ್ಣಗೊಳಿಸಿ"],
  "Submit evidence for review": [
    "जाँच के लिए कार्य प्रमाण भेजें",
    "ಪರಿಶೀಲನೆಗಾಗಿ ಸಾಕ್ಷ್ಯ ಸಲ್ಲಿಸಿ",
  ],
  "Evidence review note": ["कार्य प्रमाण जाँच का नोट", "ಸಾಕ್ಷ್ಯ ಪರಿಶೀಲನೆ ಟಿಪ್ಪಣಿ"],
  "Verify internal evidence": ["आंतरिक कार्य प्रमाण जाँचें", "ಆಂತರಿಕ ಸಾಕ್ಷ್ಯ ಪರಿಶೀಲಿಸಿ"],
  "Request evidence correction": ["कार्य प्रमाण में सुधार माँगें", "ಸಾಕ್ಷ್ಯ ತಿದ್ದುಪಡಿ ಕೇಳಿ"],
  "View source snapshot": ["सहेजे गए स्रोत रिकॉर्ड देखें", "ಉಳಿಸಿದ ಮೂಲ ದಾಖಲೆ ನೋಡಿ"],
  "Export this revision as PDF": [
    "इस संस्करण का PDF निर्यात करें",
    "ಈ ಆವೃತ್ತಿಯ PDF ರಫ್ತು ಮಾಡಿ",
  ],
  "Submit report": ["रिपोर्ट भेजें", "ವರದಿ ಸಲ್ಲಿಸಿ"],
  "Report review note": ["रिपोर्ट जाँच का नोट", "ವರದಿ ಪರಿಶೀಲನೆ ಟಿಪ್ಪಣಿ"],
  "Approve report": ["रिपोर्ट स्वीकृत करें", "ವರದಿ ಅನುಮೋದಿಸಿ"],
  "Request report corrections": ["रिपोर्ट में सुधार माँगें", "ವರದಿ ತಿದ್ದುಪಡಿ ಕೇಳಿ"],
  "Mark as read": ["पढ़ा हुआ चिह्नित करें", "ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ"],
  "Ask for help / request a correction": [
    "सहायता / सुधार माँगें",
    "ಸಹಾಯ / ತಿದ್ದುಪಡಿ ಕೇಳಿ",
  ],
  "Source visit ID (optional)": [
    "स्रोत मुलाक़ात ID (वैकल्पिक)",
    "ಮೂಲ ಭೇಟಿ ID (ಐಚ್ಛಿಕ)",
  ],
  "Support request or correction explanation": [
    "सहायता अनुरोध या सुधार का विवरण",
    "ಸಹಾಯ ವಿನಂತಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ವಿವರಣೆ",
  ],
  "Send support request": ["सहायता अनुरोध भेजें", "ಸಹಾಯ ವಿನಂತಿ ಕಳುಹಿಸಿ"],
  "Support response": ["सहायता का जवाब", "ಸಹಾಯ ಪ್ರತಿಕ್ರಿಯೆ"],
  "Reply and resolve": ["जवाब देकर समाधान करें", "ಪ್ರತಿಕ್ರಿಯಿಸಿ ಪರಿಹರಿಸಿ"],
  "Delivery & background jobs": [
    "संदेश वितरण और पृष्ठभूमि कार्य",
    "ಸಂದೇಶ ವಿತರಣೆ ಮತ್ತು ಹಿನ್ನೆಲೆ ಕೆಲಸ",
  ],
  "More tools · care plans, guidance, referrals & review": [
    "और उपकरण · देखभाल, मार्गदर्शन, रेफ़रल और जाँच",
    "ಇನ್ನಷ್ಟು ಸಾಧನಗಳು · ಆರೈಕೆ, ಮಾರ್ಗದರ್ಶನ, ರೆಫರಲ್ ಮತ್ತು ಪರಿಶೀಲನೆ",
  ],
  "Operations & notifications": ["संचालन और सूचनाएँ", "ಕಾರ್ಯಾಚರಣೆ ಮತ್ತು ಸೂಚನೆಗಳು"],
  "Choose the exact beneficiary and household.": [
    "सही लाभार्थी और परिवार चुनें।",
    "ಸರಿಯಾದ ಫಲಾನುಭವಿ ಮತ್ತು ಕುಟುಂಬ ಆಯ್ಕೆಮಾಡಿ.",
  ],
  "Choose the care programme before confirming.": [
    "पुष्टि से पहले देखभाल कार्यक्रम चुनें।",
    "ದೃಢೀಕರಿಸುವ ಮೊದಲು ಆರೈಕೆ ಕಾರ್ಯಕ್ರಮ ಆಯ್ಕೆಮಾಡಿ.",
  ],
  "Enter a real date in YYYY-MM-DD format.": [
    "YYYY-MM-DD प्रारूप में सही तारीख डालें।",
    "YYYY-MM-DD ರೂಪದಲ್ಲಿ ಸರಿಯಾದ ದಿನಾಂಕ ನಮೂದಿಸಿ.",
  ],
  "Completed visits cannot be in the future.": [
    "पूरी हुई मुलाक़ात की तारीख भविष्य की नहीं हो सकती।",
    "ಪೂರ್ಣಗೊಂಡ ಭೇಟಿ ದಿನಾಂಕ ಮುಂದಿನ ದಿನದ್ದಾಗಿರಬಾರದು.",
  ],
  "Describe the completed activity.": [
    "पूरा हुआ कार्य बताएँ।",
    "ಪೂರ್ಣಗೊಂಡ ಚಟುವಟಿಕೆ ವಿವರಿಸಿ.",
  ],
  "Describe the follow-up activity.": [
    "अगली मुलाक़ात का कार्य बताएँ।",
    "ಮುಂದಿನ ಭೇಟಿ ಚಟುವಟಿಕೆ ವಿವರಿಸಿ.",
  ],
  "Confirm the referral facility.": [
    "रेफ़रल केंद्र की पुष्टि करें।",
    "ರೆಫರಲ್ ಕೇಂದ್ರ ದೃಢೀಕರಿಸಿ.",
  ],
  "No confirmed visits yet.": [
    "अभी कोई पुष्ट मुलाक़ात नहीं है।",
    "ಇನ್ನೂ ದೃಢೀಕೃತ ಭೇಟಿಗಳಿಲ್ಲ.",
  ],
  "No matching families.": ["कोई परिवार नहीं मिला।", "ಹೊಂದುವ ಕುಟುಂಬಗಳು ಸಿಗಲಿಲ್ಲ."],
  "No tasks here. A little breathing room.": [
    "यहाँ कोई बाकी काम नहीं है।",
    "ಇಲ್ಲಿ ಯಾವುದೇ ಬಾಕಿ ಕೆಲಸಗಳಿಲ್ಲ.",
  ],
  "Loading…": ["खुल रहा है…", "ಲೋಡ್ ಆಗುತ್ತಿದೆ…"],
  "Updated.": ["अपडेट हो गया।", "ನವೀಕರಿಸಲಾಗಿದೆ."],
};
