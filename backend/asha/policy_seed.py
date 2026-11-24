from datetime import date

from sqlalchemy import select

from .db import Policy, User

SOURCE = "https://nhm.gov.in/index4.php?lang=1&level=0&linkid=491&lid=760"


def seed_policies(db, admin_uid):
    author = db.get(User, admin_uid)
    if not author or author.role != "admin":
        raise ValueError("Provision a programme administrator first")
    definitions = [
        (
            "schedule",
            "hbnc-routine",
            {
                "en": "Routine HBNC follow-up",
                "hi": "नियमित नवजात घर भेंट",
                "kn": "ನಿಯಮಿತ ನವಜಾತ ಶಿಶು ಮನೆ ಭೇಟಿ",
            },
            {
                "delivery_offsets": {
                    "institutional": [3, 7, 14, 21, 28, 42],
                    "home": [0, 3, 7, 14, 21, 28, 42],
                },
                "review_required": "Validate day-offset conventions and current state guidance. "
                "Home delivery's first visit is within 24 hours, not just a date. "
                "Pre-term, ill, low-birth-weight or SNCU-discharge cases need an "
                "individual clinician plan. Routine eligibility needs clinical review.",
            },
        ),
        (
            "guidance",
            "hbnc-documentation",
            {
                "en": "Documenting a newborn home visit",
                "hi": "नवजात घर भेंट का दस्तावेज़",
                "kn": "ನವಜಾತ ಶಿಶುವಿನ ಮನೆ ಭೇಟಿ ದಾಖಲೆ",
            },
            {
                "tags": ["newborn", "hbnc", "visit", "नवजात", "ಭೇಟಿ", "ಶಿಶು"],
                "texts": {
                    "en": "Record the date, household, completed counselling, observations and any "
                    "referral you actually made. Confirm unclear information with the family. "
                    "Use the approved HBNC checklist and consult ANM/PHC for clinical decisions. "
                    "Babies needing extra care require an individual clinical plan.",
                    "hi": "तारीख, परिवार, की गई सलाह, अवलोकन और वास्तव में किए गए रेफ़रल दर्ज करें। "
                    "अस्पष्ट जानकारी परिवार से जाँचें। स्वीकृत HBNC सूची का उपयोग करें और "
                    "चिकित्सकीय निर्णय के लिए ANM/PHC से संपर्क करें। अतिरिक्त देखभाल वाले "
                    "शिशुओं को व्यक्तिगत चिकित्सकीय योजना चाहिए।",
                    "kn": "ದಿನಾಂಕ, ಕುಟುಂಬ, ನೀಡಿದ ಸಲಹೆ, ಗಮನಿಸಿದ ಮಾಹಿತಿ ಮತ್ತು ಮಾಡಿದ ರೆಫರಲ್ ದಾಖಲಿಸಿ. "
                    "ಅಸ್ಪಷ್ಟ ಮಾಹಿತಿಯನ್ನು ಕುಟುಂಬದೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ. ಅನುಮೋದಿತ HBNC ಪಟ್ಟಿಯನ್ನು "
                    "ಬಳಸಿ, ವೈದ್ಯಕೀಯ ನಿರ್ಧಾರಗಳಿಗೆ ANM/PHC ಸಂಪರ್ಕಿಸಿ. ಹೆಚ್ಚುವರಿ ಆರೈಕೆ ಬೇಕಾದ "
                    "ಶಿಶುಗಳಿಗೆ ವೈಯಕ್ತಿಕ ವೈದ್ಯಕೀಯ ಯೋಜನೆ ಬೇಕು.",
                },
            },
        ),
        (
            "report_template",
            "activity",
            {
                "en": "Activity report",
                "hi": "कार्य रिपोर्ट",
                "kn": "ಚಟುವಟಿಕೆ ವರದಿ",
            },
            {
                "headings": {
                    "en": "ASHA Saathi activity report",
                    "hi": "आशा साथी कार्य रिपोर्ट",
                    "kn": "ಆಶಾ ಸಾಥಿ ಚಟುವಟಿಕೆ ವರದಿ",
                }
            },
        ),
    ]
    for kind, key, title, content in definitions:
        if not db.scalar(
            select(Policy).where(
                Policy.state == author.state,
                Policy.kind == kind,
                Policy.key == key,
                Policy.version == 1,
            )
        ):
            db.add(
                Policy(
                    kind=kind,
                    key=key,
                    state=author.state,
                    version=1,
                    title=title,
                    content=content,
                    source_url=SOURCE,
                    effective_from=date(2020, 1, 1),
                    author_id=admin_uid,
                )
            )
    db.commit()
