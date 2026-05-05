"""
Add 3 new slides to Bodhi-Final-Presentation-v3.pptx after slide 5
("An agentic loop, grounded in scripture") and write speaker notes.

Style is matched to the existing deck:
  bg #0F1115  card #1C1F26  divider #2A2F38
  muted #8E939F  gold #D4AF6F  cream #F2EDE0
  Georgia (headers), Calibri (body)
"""

from copy import deepcopy
from lxml import etree
from pptx import Presentation
from pptx.util import Emu, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

SRC  = "/sessions/trusting-sharp-fermat/mnt/outputs/original.pptx"
DST  = "/sessions/trusting-sharp-fermat/mnt/outputs/bodhi_v4.pptx"

BG     = RGBColor(0x0F, 0x11, 0x15)
CARD   = RGBColor(0x1C, 0x1F, 0x26)
LINE   = RGBColor(0x2A, 0x2F, 0x38)
MUTED  = RGBColor(0x8E, 0x93, 0x9F)
GOLD   = RGBColor(0xD4, 0xAF, 0x6F)
CREAM  = RGBColor(0xF2, 0xED, 0xE0)

SLIDE_W = 12192000
SLIDE_H = 6858000

# --------- helpers ----------------------------------------------------------

def set_solid(shape, color):
    shape.fill.solid()
    shape.fill.fore_color.rgb = color

def no_line(shape):
    shape.line.fill.background()

def add_text(slide, x, y, w, h, text, *, font="Calibri", size=14, bold=False,
             color=CREAM, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=0,
             italic=False):
    tb = slide.shapes.add_textbox(Emu(x), Emu(y), Emu(w), Emu(h))
    tf = tb.text_frame
    tf.margin_left = Emu(0); tf.margin_right = Emu(0)
    tf.margin_top = Emu(0); tf.margin_bottom = Emu(0)
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.alignment = align
    r = p.add_run()
    r.text = text
    f = r.font
    f.name = font
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    f.color.rgb = color
    if spacing:
        # apply char spacing via XML
        rPr = r._r.get_or_add_rPr()
        rPr.set("spc", str(spacing))
    return tb

def add_card(slide, x, y, w, h, fill=CARD, border=LINE, radius=10):
    rect = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Emu(x), Emu(y),
                                  Emu(w), Emu(h))
    # round-corner adjustment (smaller value = subtler corners)
    sp = rect._element
    avLst = sp.find(".//{http://schemas.openxmlformats.org/drawingml/2006/main}avLst")
    if avLst is not None:
        ns = "http://schemas.openxmlformats.org/drawingml/2006/main"
        for child in list(avLst):
            avLst.remove(child)
        gd = etree.SubElement(avLst, f"{{{ns}}}gd")
        gd.set("name", "adj"); gd.set("fmla", f"val {radius * 1000}")
    set_solid(rect, fill)
    rect.line.color.rgb = border
    rect.line.width = Emu(9525)
    return rect

def add_circle(slide, x, y, d, color=GOLD):
    c = slide.shapes.add_shape(MSO_SHAPE.OVAL, Emu(x), Emu(y), Emu(d), Emu(d))
    set_solid(c, color)
    c.line.color.rgb = color
    c.line.width = Emu(12700)
    return c

def add_line(slide, x1, y1, x2, y2, color=LINE, weight=12700):
    ln = slide.shapes.add_connector(1, Emu(x1), Emu(y1), Emu(x2), Emu(y2))
    ln.line.color.rgb = color
    ln.line.width = Emu(weight)
    return ln

def set_bg(slide, color):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color

# --------- slide chrome (label, title, subtitle, footer) -------------------

def chrome(slide, label, title, subtitle, footer="Bodhi  ·  An Pham  ·  MGT 575", page=""):
    set_bg(slide, BG)

    # gold dot top-left
    add_circle(slide, 502920, 502920, 164592, GOLD)

    # section label (small caps, gold, spaced)
    add_text(slide, 777240, 420624, 7315200, 329184,
             label, font="Calibri", size=12, bold=True, color=GOLD,
             anchor=MSO_ANCHOR.MIDDLE, spacing=400)

    # title
    add_text(slide, 502920, 1051560, 10972800, 640080,
             title, font="Georgia", size=36, bold=True, color=CREAM,
             anchor=MSO_ANCHOR.MIDDLE)

    # subtitle (muted)
    add_text(slide, 502920, 1783080, 11155680, 365760,
             subtitle, font="Calibri", size=14, color=MUTED,
             anchor=MSO_ANCHOR.MIDDLE)

    # footer line + footer text + page number on the right
    add_line(slide, 502920, 6300000, 11689080, 6300000, color=LINE, weight=6350)
    add_text(slide, 502920, 6360000, 7315200, 280000,
             footer, font="Calibri", size=10, color=MUTED, italic=True)
    if page:
        add_text(slide, 11000000, 6360000, 689080, 280000,
                 page, font="Calibri", size=10, bold=True, color=GOLD,
                 align=PP_ALIGN.RIGHT)

# --------- shared section label helpers ------------------------------------

def label_with_dot(slide, x, y, label_text):
    """Small gold dot + tiny gold label text — used inside cards."""
    add_circle(slide, x, y + 22000, 90000, GOLD)
    add_text(slide, x + 140000, y, 3500000, 220000,
             label_text, font="Calibri", size=9, bold=True, color=GOLD,
             spacing=300)

def card_with_header(slide, x, y, w, h, label, headline, body):
    add_card(slide, x, y, w, h)
    pad_x = 280000
    pad_y = 240000
    # tiny gold label
    add_text(slide, x + pad_x, y + pad_y, w - 2 * pad_x, 220000,
             label, font="Calibri", size=9, bold=True, color=GOLD, spacing=300)
    # headline
    add_text(slide, x + pad_x, y + pad_y + 280000, w - 2 * pad_x, 360000,
             headline, font="Georgia", size=18, bold=True, color=CREAM)
    # body
    add_text(slide, x + pad_x, y + pad_y + 700000, w - 2 * pad_x, h - pad_y - 720000,
             body, font="Calibri", size=12, color=MUTED)

# --------- build the 3 new slides ------------------------------------------

prs = Presentation(SRC)
blank_layout = prs.slide_layouts[6] if len(prs.slide_layouts) > 6 else prs.slide_layouts[-1]

# ===========================================================================
# NEW SLIDE A — 04 · PERSONALIZATION — "Bodhi remembers, and adapts"
# Layout: 3 cards across the middle showing the loop;
#         arrows between them; a small "next session" callout on the right.
# ===========================================================================
slide_a = prs.slides.add_slide(blank_layout)
chrome(slide_a,
       "05  ·  PERSONALIZATION",
       "Bodhi remembers, and adapts",
       "Every conversation is read, tagged, and folded back into the next one — the flywheel.",
       page="06")

# Three cards across the middle (the loop steps)
card_y = 2500000
card_h = 2400000
card_w = 3300000
gap    = 400000
total_w = 3 * card_w + 2 * gap
left_x  = (SLIDE_W - total_w) // 2  # ~ centered

cards = [
    ("CLASSIFY",
     "Read the session",
     "After each chat, Claude Haiku tags topic and mood — peace, doubt, grief, curiosity — in a quick background pass."),
    ("REMEMBER",
     "Build a journey",
     "A user profile gathers recurring themes, scriptures returned to, and streak — a quiet record of practice."),
    ("GREET",
     "Pick up the thread",
     "The next system prompt is shaped by that profile, so Bodhi greets you knowing what you've been carrying."),
]

xs = []
for i, (label, head, body) in enumerate(cards):
    x = left_x + i * (card_w + gap)
    xs.append(x)
    card_with_header(slide_a, x, card_y, card_w, card_h, label, head, body)

# Numbered gold circles overlapping the top-left of each card
for i, x in enumerate(xs):
    cx = x - 80000; cy = card_y - 200000
    add_circle(slide_a, cx, cy, 480000, GOLD)
    add_text(slide_a, cx, cy + 80000, 480000, 320000,
             f"0{i+1}", font="Georgia", size=14, bold=True, color=BG,
             align=PP_ALIGN.CENTER)

# Arrows between cards (gold)
for i in range(2):
    x_start = xs[i] + card_w + 60000
    x_end   = xs[i+1] - 60000
    y_mid   = card_y + card_h // 2
    add_line(slide_a, x_start, y_mid, x_end, y_mid, color=GOLD, weight=15875)

# Loop-back arc indicator below the cards: → cycle text
add_text(slide_a, 502920, 5300000, 11155680, 320000,
         "↻   each chat updates the profile  ·  the next chat is shaped by it",
         font="Calibri", size=12, color=GOLD, italic=True, align=PP_ALIGN.CENTER, spacing=200)

# ===========================================================================
# NEW SLIDE B — 05 · VISION — "Snap a photo, learn the tradition"
# Layout: left = "phone-frame" mock with what user sees (Identify card).
#         right = 4 micro-callouts about how it works.
# ===========================================================================
slide_b = prs.slides.add_slide(blank_layout)
chrome(slide_b,
       "06  ·  VISION",
       "Snap a photo, learn the tradition",
       "The Identify feature uses Claude Vision to recognise Buddhist art — names, traditions, mudrās.",
       page="07")

# Left panel — a "phone frame" mock card
phone_x = 700000; phone_y = 2400000
phone_w = 4400000; phone_h = 3500000
add_card(slide_b, phone_x, phone_y, phone_w, phone_h, fill=CARD, border=LINE, radius=14)

# Inside-mock: small gold camera-icon circle + heading
add_circle(slide_b, phone_x + 280000, phone_y + 280000, 360000, GOLD)
add_text(slide_b, phone_x + 740000, phone_y + 320000, 2800000, 280000,
         "IDENTIFY", font="Calibri", size=10, bold=True, color=GOLD, spacing=300)

# Mock filename / status line
add_text(slide_b, phone_x + 280000, phone_y + 760000, phone_w - 560000, 280000,
         "uploaded · standing_buddha.jpg",
         font="Calibri", size=10, color=MUTED, italic=True)

# Mock "result" lines
result_y = phone_y + 1140000
add_text(slide_b, phone_x + 280000, result_y, phone_w - 560000, 380000,
         "Standing Buddha, Gandhāra",
         font="Georgia", size=18, bold=True, color=CREAM)

# Three info rows with subtle dividers
rows = [
    ("Tradition", "Mahāyāna · 1st–4th c. CE"),
    ("Mudrā",     "Abhayamudrā — fearlessness"),
    ("Symbolism", "Greco-Buddhist robe; reassurance to all beings"),
]
row_y = result_y + 480000
for k, v in rows:
    add_text(slide_b, phone_x + 280000, row_y, 1400000, 280000,
             k, font="Calibri", size=10, bold=True, color=GOLD, spacing=200)
    add_text(slide_b, phone_x + 1700000, row_y, phone_w - 1980000, 280000,
             v, font="Calibri", size=12, color=CREAM)
    add_line(slide_b, phone_x + 280000, row_y + 380000,
             phone_x + phone_w - 280000, row_y + 380000, color=LINE, weight=6350)
    row_y += 520000

# Right panel — 4 micro-callouts
right_x = 5500000
right_w = 6000000
title_y = 2400000
add_text(slide_b, right_x, title_y, right_w, 360000,
         "How it works",
         font="Georgia", size=20, bold=True, color=CREAM)

steps = [
    ("01", "User uploads a photo from a temple visit, museum, or street shrine."),
    ("02", "Claude Vision identifies the figure, posture, and stylistic period."),
    ("03", "A small system prompt frames the answer in respectful, plain language."),
    ("04", "Result returned with name, tradition, mudrā, and a one-line gloss."),
]
step_y = 2900000
for num, text in steps:
    add_circle(slide_b, right_x, step_y + 30000, 320000, GOLD)
    add_text(slide_b, right_x + 30000, step_y + 60000, 320000, 280000,
             num, font="Georgia", size=11, bold=True, color=BG, align=PP_ALIGN.CENTER)
    add_text(slide_b, right_x + 460000, step_y + 60000, right_w - 460000, 320000,
             text, font="Calibri", size=13, color=CREAM)
    step_y += 600000

# Bottom-of-right footnote
add_text(slide_b, right_x, step_y + 100000, right_w, 280000,
         "One model, four uses — chat, vision, classification, personalisation.",
         font="Calibri", size=11, color=MUTED, italic=True)

# ===========================================================================
# NEW SLIDE C — 06 · STACK — "What's running underneath"
# Layout: 3 columns — Frontend / AI / Data — each a tall card with a stack.
# ===========================================================================
slide_c = prs.slides.add_slide(blank_layout)
chrome(slide_c,
       "07  ·  STACK",
       "What's running underneath",
       "A small, focused set of services — built for a course, designed for one calm user.",
       page="08")

col_y = 2500000
col_h = 3300000
col_w = 3500000
col_gap = 400000
col_total_w = 3 * col_w + 2 * col_gap
col_left = (SLIDE_W - col_total_w) // 2

columns = [
    ("FRONTEND",
     "What you see",
     [("Next.js 14",   "App router, server actions"),
      ("Tailwind CSS", "Calm, mobile-first surfaces"),
      ("NextAuth",     "Google sign-in, sessions"),
      ("React + TS",   "All the components")]),
    ("THE BRAIN",
     "What thinks",
     [("Claude Sonnet 4", "Streaming chat with tools"),
      ("Claude Haiku",    "Background mood classifier"),
      ("Claude Vision",   "Identify Buddhist art"),
      ("Tavily",          "Live resource search")]),
    ("DATA",
     "What's stored",
     [("MongoDB",          "Chats, prayers, streaks"),
      ("Scripture corpus", "30+ canonical texts (JSON)"),
      ("TF-IDF index",     "In-memory retrieval"),
      ("Reddit dataset",   "3,624 posts, 200 classified")]),
]

for i, (label, head, items) in enumerate(columns):
    x = col_left + i * (col_w + col_gap)
    add_card(slide_c, x, col_y, col_w, col_h)
    pad_x = 320000
    add_text(slide_c, x + pad_x, col_y + 280000, col_w - 2 * pad_x, 220000,
             label, font="Calibri", size=9, bold=True, color=GOLD, spacing=300)
    add_text(slide_c, x + pad_x, col_y + 560000, col_w - 2 * pad_x, 360000,
             head, font="Georgia", size=18, bold=True, color=CREAM)
    # underline divider
    add_line(slide_c, x + pad_x, col_y + 1000000,
             x + col_w - pad_x, col_y + 1000000, color=LINE, weight=6350)

    item_y = col_y + 1120000
    for name, desc in items:
        add_text(slide_c, x + pad_x, item_y, col_w - 2 * pad_x, 240000,
                 name, font="Calibri", size=12, bold=True, color=CREAM)
        add_text(slide_c, x + pad_x, item_y + 240000, col_w - 2 * pad_x, 240000,
                 desc, font="Calibri", size=10, color=MUTED, italic=True)
        item_y += 540000

# Bottom callout
add_text(slide_c, 502920, 6010000, 11155680, 260000,
         "Total deployed surface: 1 Next.js app  ·  1 Mongo cluster  ·  Claude as the spine.",
         font="Calibri", size=11, color=GOLD, italic=True, align=PP_ALIGN.CENTER)

# --------- reorder slides so the new ones land at positions 6, 7, 8 -------
# python-pptx adds slides at the end. The original deck had 7 slides; we
# appended 3, so deck order is now: 1..7 (original) then 8,9,10 (new).
# We want: 1..5 (original), then 8,9,10 (new), then 6,7 (original What's
# Next + Thank You). Reorder via the underlying sldIdLst.
xml = prs.slides._sldIdLst   # CT_SlideIdList
ids = list(xml)
# ids is [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10] where s6=WhatsNext, s7=Thanks
new_order = [ids[0], ids[1], ids[2], ids[3], ids[4],
             ids[7], ids[8], ids[9],
             ids[5], ids[6]]
for child in ids:
    xml.remove(child)
for child in new_order:
    xml.append(child)

# --------- bump the existing "07 · WHAT'S NEXT" label to "08 · WHAT'S NEXT" -----
# It's now in the 9th slot of the deck (after the 3 new slides have been moved
# in). The label sits in a text run inside that slide.
NS_A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
whats_next = prs.slides[8]  # 0-based -> slide 9
for shape in whats_next.shapes:
    if not shape.has_text_frame:
        continue
    for para in shape.text_frame.paragraphs:
        for run in para.runs:
            if "WHAT" in run.text.upper() and "NEXT" in run.text.upper():
                # crude but safe: only this one run carries that label
                run.text = run.text.replace("07", "08")

prs.save(DST)
print("Saved", DST)
print("Slide count:", len(prs.slides))

NS_A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
whats_next = prs.slides[8]  # 0-based -> slide 9 in final order
for shape in whats_next.shapes:
    if not shape.has_text_frame:
        continue
    for para in shape.text_frame.paragraphs:
        for run in para.runs:
            if "WHAT" in run.text.upper() and "NEXT" in run.text.upper():
                run.text = run.text.replace("07", "08")

prs.save(DST)
print("Saved", DST)
print("Slide count:", len(prs.slides))
