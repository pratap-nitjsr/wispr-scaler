from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

LABELS = {
    "en": [
        "Activity report",
        "Confirmed visits",
        "Currently overdue",
        "Source visit records",
        "Internal activity evidence. Not official payment confirmation.",
    ],
    "hi": [
        "कार्य रिपोर्ट",
        "पुष्ट मुलाक़ातें",
        "वर्तमान विलंबित कार्य",
        "स्रोत मुलाक़ात रिकॉर्ड",
        "आंतरिक कार्य प्रमाण। आधिकारिक भुगतान की पुष्टि नहीं।",
    ],
    "kn": [
        "ಚಟುವಟಿಕೆ ವರದಿ",
        "ದೃಢೀಕೃತ ಭೇಟಿಗಳು",
        "ಪ್ರಸ್ತುತ ಬಾಕಿ ಕೆಲಸ",
        "ಮೂಲ ಭೇಟಿ ದಾಖಲೆಗಳು",
        "ಆಂತರಿಕ ಚಟುವಟಿಕೆಯ ಸಾಕ್ಷ್ಯ. ಅಧಿಕೃತ ಪಾವತಿ ದೃಢೀಕರಣವಲ್ಲ.",
    ],
}


def render_pdf(snapshot, language="en", status="draft", revision=None):
    language = language if language in LABELS else "en"
    fonts = Path(__file__).resolve().parents[1] / "assets" / "fonts"
    name = "Helvetica"
    if language != "en":
        name = "SaathiHindi" if language == "hi" else "SaathiKannada"
        filename = (
            "NotoSansDevanagari-Regular.ttf" if language == "hi" else "NotoSansKannada-Regular.ttf"
        )
        if name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(name, str(fonts / filename), shapable=True))
    style = ParagraphStyle("Body", fontName=name, fontSize=10, leading=18, shaping=True)
    heading = ParagraphStyle("Heading", parent=style, fontSize=18, leading=28)
    labels = LABELS[language]
    title = snapshot.get("template", {}).get("headings", {}).get(language, labels[0])
    lines = [
        (title, heading),
        (
            f"{status.upper()} | revision {revision or '-'} | {snapshot['start']} – {snapshot['end']}",
            style,
        ),
        (f"{labels[1]}: {snapshot['completed_visits']}", style),
        (f"{labels[2]} ({snapshot['overdue_as_of']}): {snapshot['overdue_tasks']}", style),
        (labels[4], style),
        *[(f"{key}: {value}", style) for key, value in snapshot["programmes"].items()],
        (labels[3], heading),
        *[
            (f"{visit['date']} | {visit['programme']} | {visit['id']}", style)
            for visit in snapshot["visits"]
        ],
    ]
    output = BytesIO()
    document = SimpleDocTemplate(output, title="ASHA Saathi report")
    story = []
    for text, paragraph_style in lines:
        story.extend([Paragraph(escape(text), paragraph_style), Spacer(1, 8)])
    document.build(story)
    return output.getvalue()
