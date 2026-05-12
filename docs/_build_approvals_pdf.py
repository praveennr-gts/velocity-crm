"""
Generates docs/PLATFORM_APPROVALS_CHECKLIST.pdf from the equivalent .md.

Run via Docker (Python isn't installed locally):
    docker run --rm -v "${pwd_win}:/work" -w /work python:3.12-slim \
        sh -c "pip install --quiet reportlab && python docs/_build_approvals_pdf.py"

Outputs a 8.5x11 PDF suitable to hand off to a coordinator or contractor.
"""
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle,
    KeepTogether,
)

OUT_PATH = "docs/PLATFORM_APPROVALS_CHECKLIST.pdf"

# Brand colors that match the CRM (indigo).
INDIGO = HexColor("#5a52e0")
DARK   = HexColor("#0f1720")
GRAY   = HexColor("#64748b")
LIGHT  = HexColor("#f1f5f9")
RED    = HexColor("#dc2626")
GREEN  = HexColor("#16a34a")

styles = getSampleStyleSheet()

H_TITLE = ParagraphStyle(
    "h_title", parent=styles["Title"], fontSize=22, textColor=DARK,
    spaceAfter=4, leading=26,
)
H_SUB = ParagraphStyle(
    "h_sub", parent=styles["Normal"], fontSize=11, textColor=GRAY,
    spaceAfter=18, leading=14,
)
H1 = ParagraphStyle(
    "h1", parent=styles["Heading1"], fontSize=16, textColor=INDIGO,
    spaceBefore=14, spaceAfter=8, leading=20,
)
H2 = ParagraphStyle(
    "h2", parent=styles["Heading2"], fontSize=13, textColor=DARK,
    spaceBefore=10, spaceAfter=6, leading=16,
)
H3 = ParagraphStyle(
    "h3", parent=styles["Heading3"], fontSize=11.5, textColor=DARK,
    spaceBefore=6, spaceAfter=4, leading=14,
)
BODY = ParagraphStyle(
    "body", parent=styles["BodyText"], fontSize=10, textColor=DARK,
    spaceAfter=6, leading=14,
)
BULLET = ParagraphStyle(
    "bullet", parent=BODY, leftIndent=14, bulletIndent=4, spaceAfter=3,
)
CODE = ParagraphStyle(
    "code", parent=BODY, fontName="Courier", fontSize=9, textColor=DARK,
    backColor=LIGHT, leftIndent=8, rightIndent=8, spaceBefore=4,
    spaceAfter=8, leading=12, borderPadding=4,
)
CALLOUT = ParagraphStyle(
    "callout", parent=BODY, backColor=HexColor("#fef3c7"), leftIndent=8,
    rightIndent=8, spaceBefore=4, spaceAfter=8, borderPadding=8,
    borderColor=HexColor("#f59e0b"), borderWidth=0.5,
)

def heading(text, style):
    return Paragraph(text, style)

def para(text):
    return Paragraph(text, BODY)

def bullet(text):
    return Paragraph("•  " + text, BULLET)

def code(text):
    return Paragraph("<font face='Courier'>" + text.replace("<", "&lt;").replace(">", "&gt;") + "</font>", CODE)

def callout(text):
    return Paragraph("<b>⚠</b>  " + text, CALLOUT)

def make_table(rows, col_widths=None):
    style = TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), INDIGO),
        ("TEXTCOLOR", (0, 0), (-1, 0), HexColor("#ffffff")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 9.5),
        ("FONTSIZE", (0, 1), (-1, -1), 9),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [HexColor("#ffffff"), LIGHT]),
        ("LINEBELOW", (0, 0), (-1, 0), 1, INDIGO),
        ("LINEBELOW", (0, -1), (-1, -1), 0.5, GRAY),
    ])
    return Table(rows, colWidths=col_widths, style=style, hAlign="LEFT")

# ─── Document content ────────────────────────────────────────────────
story = []

# Title block
story.append(heading("Platform Approvals Checklist", H_TITLE))
story.append(Paragraph(
    "Social Marketing · Velocity CRM · Handoff Doc",
    H_SUB,
))

# Intro / context
story.append(heading("What this is", H1))
story.append(para(
    "This document covers everything needed to get the Velocity CRM "
    "Social Marketing product approved by <b>Meta</b> (Instagram + Facebook), "
    "<b>TikTok</b>, and <b>LinkedIn</b> so it can publish posts on behalf of "
    "connected agent accounts."
))
story.append(para(
    "The code-side rendering pipeline is already in place and works in mock "
    "mode without these approvals. None of this work blocks development. "
    "However, the slowest platform (Meta) takes <b>2–6 weeks</b> to approve, "
    "so kicking off all three queues this week is the only way to keep launch "
    "on track."
))

story.append(callout(
    "<b>Action this week:</b> Begin Meta business verification (the slowest item). "
    "Sign up for TikTok for Developers and LinkedIn Developer accounts in parallel."
))

# Owner section
story.append(heading("Who owns this", H1))
story.append(para(
    "Best suited to a <b>coordinator</b> who can manage three parallel approval "
    "queues, draft business documentation, and coordinate between dev, legal, "
    "and product."
))
story.append(bullet("<b>Primary coordinator</b> drives the process across all three platforms"))
story.append(bullet("<b>Founder</b> approves privacy policy + ToS, provides business verification documents (LLC, EIN, business address)"))
story.append(bullet("<b>Developer (Alex)</b> records demo videos and provides technical specifics for use-case write-ups (~2 hours of his time total across the whole process)"))
story.append(bullet("<b>Legal counsel</b> drafts privacy policy and Terms of Service"))

story.append(Spacer(1, 6))
story.append(para(
    "<b>Alternative:</b> Agencies specialize in Meta/TikTok/LinkedIn app approval submissions. "
    "Typical cost is $500–1,500 for the full submission package across all three platforms. "
    'Search "social media API app approval consultant" or look on Upwork. Pros: faster, '
    "higher first-pass approval rate. Cons: cost, less internal knowledge built up."
))

# Prerequisites
story.append(PageBreak())
story.append(heading("Prerequisites (do these FIRST)", H1))
story.append(para(
    "These are reused across all three platforms. Tackle them before starting "
    "any platform-specific work."
))

story.append(heading("1. Public privacy policy URL", H2))
story.append(para("Drafted by legal counsel. Must explicitly cover:"))
story.append(bullet("What data we collect from connected social accounts (display name, posts, audience metrics)"))
story.append(bullet("How long we retain access tokens and the rotation policy"))
story.append(bullet("User's right to disconnect and delete data"))
story.append(bullet("Contact email for privacy questions"))
story.append(para("Hosted at a public URL (e.g., <font face='Courier' color='#5a52e0'>velocity-crm.com/privacy</font>). Cannot be behind a login."))

story.append(heading("2. Public Terms of Service URL", H2))
story.append(para("Standard SaaS terms drafted by legal counsel. Hosted publicly."))

story.append(heading("3. Data deletion endpoint URL", H2))
story.append(para("Meta requires this; the others appreciate it. A public URL that, given a user identifier, deletes their data."))

story.append(heading("4. Business verification documents", H2))
story.append(para("Meta requires; others may ask. Have ready:"))
story.append(bullet("LLC formation documents OR business registration certificate"))
story.append(bullet("Business address proof"))
story.append(bullet("Tax ID (EIN)"))
story.append(bullet("Phone number that Meta can call to verify"))

story.append(heading("5. Demo videos (5–7 minutes each)", H2))
story.append(para("For each platform, a screen recording showing:"))
story.append(bullet("An agent connecting their social account (full OAuth flow)"))
story.append(bullet("An agent composing a post in the Velocity composer"))
story.append(bullet("The agent clicking publish"))
story.append(bullet("The post appearing in the agent's connected account"))
story.append(bullet("The agent disconnecting their account"))
story.append(para(
    "<b>Filming notes:</b> Use a real test account. Record at 1080p. Narrate clearly. "
    "Showcase the use case in obvious terms ('Velocity is a CRM for real estate "
    "agents that helps them post listings to social media')."
))

story.append(heading("6. App icon assets", H2))
story.append(bullet("1024×1024 PNG (Meta + TikTok)"))
story.append(bullet("100×100 PNG (LinkedIn)"))
story.append(bullet("Should be the Velocity logo"))

# Meta
story.append(PageBreak())
story.append(heading("Meta — Instagram + Facebook (2–6 weeks)", H1))
story.append(para(
    "<b>Why slow:</b> Meta hand-reviews every app that posts on behalf of users. "
    "Standard permissions auto-approve in days; advanced permissions for content "
    "publishing take much longer."
))

story.append(heading("Steps", H2))
steps = [
    "Create a Meta Business Account at <font face='Courier'>business.facebook.com</font> (if not already)",
    "Create a Meta Developer Account at <font face='Courier'>developers.facebook.com</font>",
    "<b>Verify your business</b> at business.facebook.com/settings/security — submit LLC documents, EIN, business address. Meta calls the listed phone number to confirm (3–5 business days)",
    "Create a new Meta App with App Type = 'Business'",
    "Add <b>Instagram Graph API</b> product to the app",
    "Add <b>Facebook Login for Business</b> product to the app",
    "Configure OAuth redirect URI: <font face='Courier' color='#5a52e0'>https://api.velocity-crm.com/social-auth/meta/callback</font>",
    "Submit for App Review",
]
for i, s in enumerate(steps, 1):
    story.append(Paragraph(f"<b>{i}.</b> " + s, BULLET))

story.append(heading("Permissions to request in App Review", H2))
story.append(bullet("<font face='Courier'>instagram_basic</font> — read connected IG account"))
story.append(bullet("<font face='Courier' color='#dc2626'>instagram_content_publish</font> — <b>the critical one. Advanced Access required.</b>"))
story.append(bullet("<font face='Courier'>pages_show_list</font> — list FB pages the agent manages"))
story.append(bullet("<font face='Courier'>pages_manage_posts</font> — post to FB pages"))
story.append(bullet("<font face='Courier'>pages_read_engagement</font> — analytics (optional for v1)"))
story.append(bullet("<font face='Courier'>business_management</font> — for the business verification flow"))

story.append(heading("App Review submission requires", H2))
story.append(bullet("Demo video URL (the screen recording above)"))
story.append(bullet("Test Instagram Business / Creator account credentials"))
story.append(bullet("Test Facebook Page credentials"))
story.append(bullet("Written justification per permission (1–2 sentences each)"))
story.append(bullet("Privacy policy URL"))
story.append(bullet("Data deletion URL"))
story.append(bullet("App icon"))

story.append(callout(
    "<b>Expected outcome:</b> First submission has ~50% chance of revision requests. "
    "Common feedback: 'demo video doesn't clearly show why you need X permission' "
    "or 'use case unclear.' Don't be discouraged — revise and resubmit. "
    "Each round takes 5–10 business days."
))

# TikTok
story.append(PageBreak())
story.append(heading("TikTok (2–4 weeks)", H1))
story.append(para(
    "<b>Why slow:</b> Content Posting API is in restricted access. TikTok manually "
    "approves every app, mostly to ensure the use case is legitimate (not spam, "
    "not fake engagement)."
))

story.append(heading("Steps", H2))
tiktok_steps = [
    "Create a TikTok for Developers account at <font face='Courier'>developers.tiktok.com</font>",
    "Create a new app in the developer dashboard",
    "<b>Request access to the Content Posting API</b> (separate from app creation)",
    "Add Login Kit for OAuth (TikTok's OAuth product)",
    "Configure OAuth redirect URI: <font face='Courier' color='#5a52e0'>https://api.velocity-crm.com/social-auth/tiktok/callback</font>",
    "Submit for app review with: demo video, privacy policy URL, ToS URL, written use case description, app icon, test TikTok account credentials",
]
for i, s in enumerate(tiktok_steps, 1):
    story.append(Paragraph(f"<b>{i}.</b> " + s, BULLET))

story.append(callout(
    "<b>Tip:</b> Don't request all scopes at once. Start with the minimum needed "
    "for posting and add more later. Initial response typically arrives within "
    "5–10 business days, often with clarifying questions before full approval."
))

# LinkedIn
story.append(heading("LinkedIn (1–3 weeks)", H1))
story.append(para(
    "<b>Why slow:</b> LinkedIn restricts the Marketing Developer Platform to "
    "legitimate marketing tools. Approval gate is real but lighter than Meta or TikTok."
))

story.append(heading("Steps", H2))
linkedin_steps = [
    "Create a LinkedIn Developer account at <font face='Courier'>linkedin.com/developers</font>",
    "Create a new app linked to your company's LinkedIn Company Page (have one ready)",
    "Add OAuth 2.0 settings; configure redirect URI: <font face='Courier' color='#5a52e0'>https://api.velocity-crm.com/social-auth/linkedin/callback</font>",
    "Request access to the Marketing Developer Platform: linkedin.com/developers/apps/&lt;app-id&gt;/marketing-developer-platform",
    "Provide: company description, use case description (focus on 'marketing automation for real estate agents'), privacy policy URL, demo video",
]
for i, s in enumerate(linkedin_steps, 1):
    story.append(Paragraph(f"<b>{i}.</b> " + s, BULLET))

story.append(heading("Scopes to request", H2))
story.append(bullet("<font face='Courier'>r_liteprofile</font> — read user profile"))
story.append(bullet("<font face='Courier'>r_emailaddress</font> — read user email"))
story.append(bullet("<font face='Courier'>w_member_social</font> — post on behalf of the member"))
story.append(bullet("<font face='Courier'>w_organization_social</font> — post on behalf of a company page (optional v1)"))

# Hand-off vars table
story.append(PageBreak())
story.append(heading("What to hand back to dev after each approval", H1))
story.append(para(
    "Once each platform approves, give dev these values. They'll go into the "
    "CRM API's secrets manager and be wired into the OAuth + posting flows."
))

env_table = [
    ["Platform", "Env vars needed"],
    ["Meta", "META_APP_ID\nMETA_APP_SECRET\nMETA_REDIRECT_URI"],
    ["TikTok", "TIKTOK_CLIENT_KEY\nTIKTOK_CLIENT_SECRET\nTIKTOK_REDIRECT_URI"],
    ["LinkedIn", "LINKEDIN_CLIENT_ID\nLINKEDIN_CLIENT_SECRET\nLINKEDIN_REDIRECT_URI"],
]
# Convert string values to Paragraph for multi-line cells.
def cell(s, bold=False):
    style = ParagraphStyle("cell", parent=BODY, fontSize=9, leading=12)
    if bold:
        s = "<b>" + s + "</b>"
    return Paragraph(s.replace("\n", "<br/>"), style)
env_rows = [[cell(c, bold=(r == 0)) for c in row] for r, row in enumerate(env_table)]
story.append(make_table(env_rows, col_widths=[1.2 * inch, 4.8 * inch]))

# Tracking template
story.append(heading("Tracking sheet template", H1))
story.append(para(
    "Suggest the coordinator maintain a tracking sheet (Google Sheets / Notion / Airtable). "
    "Columns to include:"
))
tracking_table = [
    ["Platform", "Step", "Status", "Owner", "Submitted", "Approved", "Notes"],
    ["Meta", "Business Verification", "", "Coord + Founder", "", "", ""],
    ["Meta", "App Created", "", "Coord", "", "", ""],
    ["Meta", "App Review Submitted", "", "Coord + Dev", "", "", ""],
    ["Meta", "instagram_content_publish", "", "", "", "", ""],
    ["TikTok", "Account Created", "", "Coord", "", "", ""],
    ["TikTok", "Content Posting API Access", "", "", "", "", ""],
    ["LinkedIn", "Account + App", "", "Coord", "", "", ""],
    ["LinkedIn", "Marketing Platform", "", "", "", "", ""],
]
tracking_rows = [[cell(c, bold=(r == 0)) for c in row] for r, row in enumerate(tracking_table)]
story.append(make_table(tracking_rows, col_widths=[0.65*inch, 1.7*inch, 0.6*inch, 1.1*inch, 0.75*inch, 0.75*inch, 0.7*inch]))

# Closing
story.append(Spacer(1, 18))
story.append(heading("Questions?", H1))
story.append(para(
    "All approval-related questions should go to the project's coordinator. "
    "Technical questions about the OAuth integration code (once approvals land) "
    "go to Alex or the dev team. For each platform's documentation:"
))
story.append(bullet("Meta: <font color='#5a52e0'>developers.facebook.com/docs/app-review</font>"))
story.append(bullet("TikTok: <font color='#5a52e0'>developers.tiktok.com/doc/content-posting-api-get-started</font>"))
story.append(bullet("LinkedIn: <font color='#5a52e0'>learn.microsoft.com/en-us/linkedin/marketing/</font>"))

# Build
doc = SimpleDocTemplate(
    OUT_PATH, pagesize=letter,
    leftMargin=0.75*inch, rightMargin=0.75*inch,
    topMargin=0.75*inch, bottomMargin=0.75*inch,
    title="Platform Approvals Checklist - Velocity CRM",
    author="Velocity CRM",
)
doc.build(story)
print(f"Wrote {OUT_PATH}")
